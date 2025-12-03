<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import Swal from 'sweetalert2';
import confetti from 'canvas-confetti';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();

// State
const quiz = ref(null);
const loading = ref(true);
const answers = ref({});
const isSubmitting = ref(false);
const quizResult = ref(null);
const generatedAt = ref('');
const isActionBarExpanded = ref(false);

// Computed
const answeredCount = computed(() => {
  if (!quiz.value || !quiz.value.questions) return 0;
  return quiz.value.questions.reduce((count, q) => {
    let isAnswered = false;
    if (q.type === 'checkbox') {
      isAnswered = answers.value[q.id] && answers.value[q.id].length > 0;
    } else {
      const val = answers.value[q.id];
      isAnswered = val !== '' && val !== null && val !== undefined;
    }
    return count + (isAnswered ? 1 : 0);
  }, 0);
});

// Methods
const loadPreviewData = () => {
  try {
    const storedData = localStorage.getItem('preview_quiz_data');
    if (!storedData) {
      throw new Error('No hay datos de vista previa disponibles.');
    }
    
    const data = JSON.parse(storedData);
    quiz.value = data;
    generatedAt.value = new Date().toLocaleString();
    
    // Initialize answers
    if (data.questions) {
        data.questions.forEach(q => {
        if (['multiple-choice', 'checkbox'].includes(q.type)) {
            answers.value[q.id] = [];
        } else if (q.type === 'scale') {
            answers.value[q.id] = q.min; // Default to min value
        } else {
            answers.value[q.id] = '';
        }
        });
    }

  } catch (error) {
    console.error(error);
    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: error.message,
      confirmButtonText: 'Cerrar Pestaña'
    }).then(() => {
      window.close();
    });
  } finally {
    loading.value = false;
  }
};

const submitQuiz = async () => {
  // Validate required fields
  for (const q of quiz.value.questions) {
    if (q.required) {
      const ans = answers.value[q.id];
      
      if (q.type === 'checkbox') {
        if (!ans || ans.length === 0) {
           Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
           return;
        }
      } else {
        if (!ans) {
          Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
          return;
        }
      }
    }
  }

  isSubmitting.value = true;

  // Simulate submission and calculation
  setTimeout(() => {
      calculateResult();
      isSubmitting.value = false;
      launchConfetti();
  }, 1000);
};

const calculateResult = () => {
    let score = 0;
    let maxScore = 0;

    quiz.value.questions.forEach(q => {
        // Calculate Max Score
        if (['text-input', 'date'].includes(q.type)) {
            maxScore += Number(q.total_score) || 0;
        } else if (['multiple-choice', 'checkbox', 'radio-button', 'dropdown'].includes(q.type)) {
             // Sum of correct options scores
             const qMax = q.options.filter(o => o.is_correct).reduce((sum, o) => sum + (Number(o.score) || 0), 0);
             maxScore += qMax > 0 ? qMax : (Number(q.total_score) || 0);
        } else if (q.type === 'scale') {
             maxScore += Number(q.total_score) || 0;
        }

        // Calculate User Score (Simplified logic for preview)
        const ans = answers.value[q.id];
        if (!ans) return;

        if (q.type === 'text-input') {
            // Check against correct_answers_list (which is just an array of strings in preview data usually, or object)
            // In CreateQuizView we map it to `answer` property as array of strings
            // But here we are using the raw data from CreateQuizView before saving? 
            // Actually CreateQuizView saves `correct_answers_list` in the `questions` array.
            // Let's check CreateQuizView logic. It has `correct_answers_list` array of objects {text: ''}.
            
            if (q.correct_answers_list && q.correct_answers_list.some(a => a.text.trim().toLowerCase() === ans.trim().toLowerCase())) {
                score += Number(q.total_score) || 0;
            }
        } else if (q.type === 'date') {
            if (q.answer === ans) {
                score += Number(q.total_score) || 0;
            }
        } else if (q.type === 'scale') {
             if (Number(q.answer) === Number(ans)) {
                 score += Number(q.total_score) || 0;
             }
        } else if (['multiple-choice', 'checkbox', 'radio-button'].includes(q.type)) {
             // Check selected options
             const selected = Array.isArray(ans) ? ans : [ans];
             
             // In preview data, options have `is_correct` and `score`
             const selectedOptions = q.options.filter(o => selected.includes(o.text));
             
             selectedOptions.forEach(opt => {
                 if (opt.is_correct) {
                     score += Number(opt.score) || 0;
                 }
             });
        }
    });

    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

    quizResult.value = {
        score,
        max_score: maxScore,
        percentage
    };
};

const launchConfetti = () => {
    var duration = 3 * 1000;
    var animationEnd = Date.now() + duration;
    var defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

    function random(min, max) {
    return Math.random() * (max - min) + min;
    }

    var interval = setInterval(function() {
    var timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
        return clearInterval(interval);
    }

    var particleCount = 50 * (timeLeft / duration);
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: random(0.1, 0.3), y: Math.random() - 0.2 } }));
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: random(0.7, 0.9), y: Math.random() - 0.2 } }));
    }, 250);
};

onMounted(() => {
  loadPreviewData();
});

const calculateQuestionMaxScore = (question) => {
    if (['multiple-choice', 'checkbox', 'radio-button', 'dropdown'].includes(question.type)) {
        const qMax = question.options.filter(o => o.is_correct).reduce((sum, o) => sum + (Number(o.score) || 0), 0);
        return qMax > 0 ? qMax : (Number(question.total_score) || 0);
    }
    return Number(question.total_score) || 0;
};
</script>

<template>
  <div class="take-quiz-container">
    <AppNavbar />
    
    <!-- Preview Banner -->
    <div class="bg-warning text-dark text-center py-2 fw-bold shadow-sm z-3 mb-4">
        <font-awesome-icon icon="eye" class="me-2" /> MODO VISTA PREVIA - Las respuestas no se guardarán
        <span class="ms-3 badge bg-dark text-white opacity-75">Generado: {{ generatedAt }}</span>
    </div>

    <div v-if="loading" class="d-flex justify-content-center align-items-center vh-100">
      <div class="spinner-border text-white" role="status">
        <span class="visually-hidden">Cargando...</span>
      </div>
    </div>

    <!-- Result View -->
    <div v-else-if="quizResult" class="container py-3 mt-3">
        <div class="row justify-content-center">
            <div class="col-lg-8 text-center">
                <div class="card shadow-lg border-0 rounded-4 p-5 glass-card animate__animated animate__zoomIn">
                    <div class="mb-4">
                        <font-awesome-icon icon="trophy" class="text-warning display-1 drop-shadow" />
                    </div>
                    <h1 class="fw-bold text-white mb-2">¡Quiz Completado!</h1>
                    <p class="text-white-50 lead mb-5">Aquí están tus resultados preliminares</p>

                    <div class="row justify-content-center mb-5">
                        <div class="col-md-6">
                            <div class="score-circle mx-auto d-flex flex-column justify-content-center align-items-center">
                                <span class="display-3 fw-bold text-white">{{ quizResult.score }}</span>
                                <span class="text-white-50">de {{ quizResult.max_score }} puntos</span>
                            </div>
                        </div>
                    </div>

                    <div class="progress mb-4" style="height: 30px;">
                        <div 
                            class="progress-bar progress-bar-striped progress-bar-animated bg-success" 
                            role="progressbar" 
                            :style="{ width: `${quizResult.percentage}%` }" 
                            :aria-valuenow="quizResult.percentage" 
                            aria-valuemin="0" 
                            aria-valuemax="100"
                        >
                            {{ quizResult.percentage }}%
                        </div>
                    </div>

                    <p class="text-white h4 mb-5">
                        {{ quizResult.percentage >= 60 ? '¡Excelente trabajo!' : '¡Sigue practicando!' }}
                    </p>

                    <button @click="router.back()" class="btn btn-light btn-lg rounded-pill px-5 fw-bold text-primary shadow-lg">
                        Cerrar Vista Previa
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- Quiz Taking View -->
    <div v-else-if="quiz" class="container py-3 mt-5">
      <!-- Header -->
      <div class="row justify-content-center mb-5">
        <div class="col-lg-8 text-center text-white">
          <h1 class="display-4 fw-bold mb-3 text-shadow">{{ quiz.title }}</h1>
          <p class="lead opacity-75">{{ quiz.description }}</p>
        </div>
      </div>

      <!-- Questions -->
      <div class="row justify-content-center">
        <div class="col-lg-8">
          <form @submit.prevent="submitQuiz">
            
            <div v-for="(question, index) in quiz.questions" :key="question.id" class="card border-0 shadow-lg mb-4 question-card animate__animated animate__fadeInUp" :style="{ animationDelay: `${index * 0.1}s` }">
              <div class="card-body p-4 p-md-5">
                
                <div class="d-flex justify-content-between align-items-start mb-4">
                    <div>
                        <span class="badge bg-primary-subtle text-primary rounded-pill mb-2">Pregunta {{ index + 1 }}</span>
                        <h4 class="fw-bold text-dark mb-1">
                            {{ question.text }}
                            <span v-if="question.required" class="text-danger" title="Obligatoria">*</span>
                        </h4>
                    </div>
                    <span class="badge bg-warning text-dark rounded-pill">
                        {{ question.total_score || calculateQuestionMaxScore(question) }} pts
                    </span>
                </div>

                <!-- Input Types -->
                
                <!-- Text Input -->
                <div v-if="question.type === 'text-input'">
                  <input 
                    type="text"
                    v-model="answers[question.id]" 
                    class="form-control bg-light border-0 p-3" 
                    :placeholder="'Escribe tu respuesta aquí...'"
                    :minlength="question.min_length"
                    :maxlength="question.max_length"
                  >
                </div>

                <!-- Date Input -->
                <div v-if="question.type === 'date'">
                  <input 
                    type="date"
                    v-model="answers[question.id]" 
                    class="form-control bg-light border-0 p-3" 
                  >
                </div>

                <!-- Multiple Choice & Checkbox -->
                <div v-if="question.type === 'multiple-choice' || question.type === 'checkbox'">
                  <div v-for="(option, idx) in question.options" :key="idx" class="mb-3 position-relative">
                    <input 
                      class="form-check-input option-input position-absolute opacity-0" 
                      type="checkbox" 
                      :value="option.text" 
                      v-model="answers[question.id]"
                      :id="`opt-${question.id}-${idx}`"
                    >
                    <label class="form-check-label w-100 p-4 rounded-3 bg-light cursor-pointer option-label d-flex align-items-center" :for="`opt-${question.id}-${idx}`">
                      <div class="flex-grow-1 fw-bold text-dark">{{ option.text }}</div>
                      <font-awesome-icon v-if="answers[question.id] && answers[question.id].includes(option.text)" icon="check-square" class="text-warning fs-4 animate__animated animate__rubberBand" />
                    </label>
                  </div>
                </div>

                <!-- Radio Button -->
                <div v-if="question.type === 'radio-button'">
                  <div v-for="(option, idx) in question.options" :key="idx" class="mb-3 position-relative">
                    <input 
                      class="form-check-input option-input position-absolute opacity-0" 
                      type="radio" 
                      :name="`question-${question.id}`" 
                      :value="option.text" 
                      v-model="answers[question.id]"
                      :id="`opt-${question.id}-${idx}`"
                    >
                    <label class="form-check-label w-100 p-4 rounded-3 bg-light cursor-pointer option-label d-flex align-items-center" :for="`opt-${question.id}-${idx}`">
                      <div class="flex-grow-1 fw-bold text-dark">{{ option.text }}</div>
                      <font-awesome-icon v-if="answers[question.id] === option.text" icon="check-circle" class="text-warning fs-4 animate__animated animate__rubberBand" />
                    </label>
                  </div>
                </div>

                <!-- Dropdown -->
                <div v-if="question.type === 'dropdown'">
                  <select v-model="answers[question.id]" class="form-select bg-light border-0 p-3">
                    <option value="" disabled selected>Selecciona una opción</option>
                    <option v-for="option in question.options" :key="option.id" :value="option.text">
                      {{ option.text }}
                    </option>
                  </select>
                </div>

                <!-- Scale -->
                <div v-if="question.type === 'scale'" class="py-4">
                    <div class="bg-white p-4 rounded-3 shadow-sm">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <span class="fw-bold text-muted">{{ question.labels?.min || question.min }}</span>
                            <span class="fw-bold text-muted">{{ question.labels?.max || question.max }}</span>
                        </div>
                        <input type="range" class="form-range" :min="question.min" :max="question.max" step="1" v-model="answers[question.id]">
                        <div class="text-center mt-3">
                            <span class="badge bg-primary fs-5">{{ answers[question.id] !== '' ? answers[question.id] : 'Desliza para seleccionar' }}</span>
                        </div>
                    </div>
                </div>

              </div>
            </div>

            <!-- Spacer for bottom bar -->
            <div class="mb-5 pb-5"></div>

          </form>
        </div>
      </div>
    </div>

    <!-- Bottom Action Bar -->
    <div v-if="quiz && !quizResult" class="action-bar fixed-bottom bg-white shadow-lg z-3" :class="{ 'expanded': isActionBarExpanded }">
      <div class="action-bar-content p-3">
        <!-- Desktop -->
        <div class="d-none d-md-flex justify-content-between align-items-center">
          <div class="d-flex align-items-center gap-3">
            <div class="fw-bold text-secondary">
              <font-awesome-icon icon="list" class="me-2" />
              {{ answeredCount }} / {{ quiz.questions.length }} Resueltas
            </div>
            <div class="progress" style="width: 150px; height: 8px;">
              <div class="progress-bar bg-success rounded-pill" role="progressbar" :style="{ width: `${(answeredCount / quiz.questions.length) * 100}%` }"></div>
            </div>
          </div>
          <div class="d-flex gap-2">
            <button type="button" @click="router.back()" class="btn btn-outline-secondary rounded-pill px-4 fw-bold d-flex align-items-center">
              <font-awesome-icon icon="times" class="me-2" />Cerrar Vista Previa
            </button>
            <button @click="submitQuiz" :disabled="isSubmitting" class="btn btn-primary btn-lg rounded-pill px-5 fw-bold shadow">
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Simulando...' : 'Enviar Respuestas (Simulado)' }}
            </button>
          </div>
        </div>

        <!-- Mobile -->
        <div class="d-md-none">
          <div @click="isActionBarExpanded = !isActionBarExpanded" class="mobile-action-header d-flex justify-content-between align-items-center py-2 px-1 cursor-pointer">
            <div class="d-flex align-items-center gap-3">
              <div class="fw-bold text-secondary">
                <font-awesome-icon icon="list" class="me-1" />
                {{ answeredCount }} / {{ quiz.questions.length }}
              </div>
              <div class="progress flex-grow-1" style="width: 80px; height: 6px;">
                <div class="progress-bar bg-success rounded-pill" role="progressbar" :style="{ width: `${(answeredCount / quiz.questions.length) * 100}%` }"></div>
              </div>
            </div>
            <button @click.stop="submitQuiz" :disabled="isSubmitting" class="btn btn-primary rounded-pill px-4 fw-bold">
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Enviar' : 'Enviar' }}
            </button>
          </div>

          <div v-show="isActionBarExpanded" class="expanded-content pt-3 border-top mt-2">
            <div class="d-flex flex-column gap-3 px-1">
              <div class="quiz-info-mobile">
                <div class="fw-bold text-dark mb-1" style="font-size: 0.95rem;">{{ quiz.title }}</div>
                <p class="text-muted small mb-0 text-truncate">{{ quiz.description }}</p>
              </div>
              <div class="d-flex gap-2">
                <button @click.stop="router.back()" class="btn btn-outline-secondary rounded-pill flex-grow-1 fw-bold">
                  <font-awesome-icon icon="times" class="me-2" />Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.take-quiz-container {
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #4614bc 0%, #2c097e 100%); /* Kahoot-ish purple */
  min-height: 100vh;
  padding-top: 2rem;
  padding-bottom: 120px;
}

.fw-black {
  font-weight: 900;
}

.text-shadow {
  text-shadow: 0 4px 10px rgba(0,0,0,0.3);
}

.glass-card {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.question-card {
  border-radius: 1.5rem;
  background: white;
  transition: transform 0.3s ease;
}

.transition-transform {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.transition-transform:active {
  transform: scale(0.98);
}

.btn-check:checked + .btn {
  border: 4px solid white;
  box-shadow: 0 0 0 4px rgba(0,0,0,0.2), inset 0 0 20px rgba(0,0,0,0.2);
  transform: scale(1.02);
}

/* Input Effects */
.form-control:focus {
  box-shadow: 0 0 0 0.25rem rgba(13, 110, 253, 0.25);
  transform: scale(1.01);
  transition: all 0.2s ease;
}

input[type="date"]:focus {
  background-color: #e8f0fe !important;
  color: #0d6efd !important;
}

.shadow-inner {
  box-shadow: inset 0 2px 4px rgba(0,0,0,0.06);
}

/* Action Bar Styles */
.action-bar {
  transition: all 0.3s ease;
  border-top: 1px solid rgba(0,0,0,0.05);
}

.action-bar.expanded {
  padding-bottom: 0;
}

.mobile-action-header {
  user-select: none;
  transition: background-color 0.2s ease;
}

.mobile-action-header:active {
  background-color: rgba(0,0,0,0.02);
}

.cursor-pointer {
  cursor: pointer;
}

.expanded-content {
  animation: slideUp 0.3s ease-out;
}

@keyframes slideUp {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.score-circle {
  width: 200px;
  height: 200px;
  border-radius: 50%;
  border: 8px solid rgba(255,255,255,0.2);
  background: rgba(255,255,255,0.1);
}

.option-label {
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  border: 2px solid transparent;
}

.option-label:hover {
  transform: translateX(10px);
  background-color: rgba(255, 255, 255, 0.8) !important;
  box-shadow: 0 4px 15px rgba(0,0,0,0.1);
}

.option-input:checked + .option-label {
  background-color: #fff !important;
  border-color: #ffc107;
  box-shadow: 0 0 0 4px rgba(255, 193, 7, 0.2);
  transform: scale(1.02);
}

.form-check {
  padding: 0; /* Reset padding to handle label styling */
}
</style>
