<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Swal from 'sweetalert2';
import confetti from 'canvas-confetti';
import { useApi } from '../composables/useApi';

const route = useRoute();
const router = useRouter();
const api = useApi();
const code = route.params.code;

// State
const quiz = ref(null);
const loading = ref(true);
const answers = ref({});
const isSubmitting = ref(false);
const alreadyResponded = ref(false);
const formDetails = ref(null);
const quizResult = ref(null);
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
const fetchQuiz = async () => {
  try {
    const token = localStorage.getItem('jwtToken');
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const permResponse = await fetch(api.forms.permissionResolve(code), { headers });
    const permData = await permResponse.json();

    if (!permResponse.ok) throw new Error(permData.error || 'Error al verificar permisos');

    if (permData.status === 'ya respondido') {
      alreadyResponded.value = true;
      formDetails.value = permData;
      loading.value = false;
      return;
    }

    if (permData.type !== 'quiz') {
      Swal.fire('Error', 'Este código no corresponde a un quiz.', 'error').then(() => router.push('/'));
      return;
    }

    const response = await fetch(api.forms.getQuestions(code), {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
    });

    if (!response.ok) throw new Error('Quiz no encontrado');
    
    const data = await response.json();
    quiz.value = data;
    
    data.questions.forEach(q => {
      if (['multiple-choice', 'checkbox'].includes(q.type)) {
        answers.value[q.id] = [];
      } else if (q.type === 'scale') {
        answers.value[q.id] = q.scale_min;
      } else {
        answers.value[q.id] = '';
      }
    });

  } catch (error) {
    console.error(error);
    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: error.message || 'No se pudo cargar el quiz.',
      confirmButtonText: 'Ir al Inicio'
    }).then(() => router.push('/'));
  } finally {
    loading.value = false;
  }
};

const submitQuiz = async () => {
  for (const q of quiz.value.questions) {
    if (q.required) {
      const ans = answers.value[q.id];
      if ((q.type === 'checkbox' && (!ans || ans.length === 0)) || (!ans && q.type !== 'checkbox')) {
         Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
         return;
      }
    }
  }

  isSubmitting.value = true;

  try {
    const token = localStorage.getItem('jwtToken');
    const payload = {
        answers: Object.keys(answers.value).map(qId => ({
            question_id: qId,
            value: answers.value[qId]
        }))
    };

    const response = await fetch(api.quiz.submit(code), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Error al enviar respuestas');

    quizResult.value = result;
    launchConfetti();

  } catch (error) {
    console.error(error);
    Swal.fire('Error', error.message || 'No se pudieron guardar las respuestas', 'error');
  } finally {
    isSubmitting.value = false;
  }
};

const launchConfetti = () => {
    var duration = 3 * 1000;
    var animationEnd = Date.now() + duration;
    var defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };
    function random(min, max) { return Math.random() * (max - min) + min; }
    var interval = setInterval(function() {
    var timeLeft = animationEnd - Date.now();
    if (timeLeft <= 0) return clearInterval(interval);
    var particleCount = 50 * (timeLeft / duration);
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: random(0.1, 0.3), y: Math.random() - 0.2 } }));
    confetti(Object.assign({}, defaults, { particleCount, origin: { x: random(0.7, 0.9), y: Math.random() - 0.2 } }));
    }, 250);
};

// Helper for Kahoot-style colors
const getOptionColorClass = (index) => {
  const colors = ['btn-danger', 'btn-primary', 'btn-warning text-dark', 'btn-success'];
  return colors[index % colors.length];
};

const getOptionIcon = (index) => {
  const icons = ['square', 'circle', 'play', 'star']; // FontAwesome icons mapping
  return icons[index % icons.length];
};

onMounted(() => {
  fetchQuiz();
});
</script>

<template>
  <div class="take-quiz-container">
    <div v-if="loading" class="d-flex justify-content-center align-items-center vh-100">
      <div class="spinner-border text-white" role="status">
        <span class="visually-hidden">Cargando...</span>
      </div>
    </div>

    <!-- Already Responded View -->
    <div v-else-if="alreadyResponded" class="container py-5">
      <div class="row justify-content-center">
        <div class="col-lg-6 text-center">
          <div class="card shadow-lg border-0 rounded-4 p-5 glass-card">
            <div class="mb-4">
               <font-awesome-icon icon="check-circle" class="text-success display-1" />
            </div>
            <h2 class="fw-bold mb-3 text-white">{{ formDetails.title }}</h2>
            <p class="text-white-50 mb-4">{{ formDetails.description }}</p>
            <div class="alert alert-info rounded-pill">Ya respondiste este quiz</div>
            <button @click="router.push('/')" class="btn btn-light btn-lg rounded-pill px-5 mt-3 fw-bold text-primary">
              Volver al inicio
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Result View -->
    <div v-else-if="quizResult" class="container py-5">
        <div class="row justify-content-center">
            <div class="col-lg-8 text-center">
                <div class="card shadow-lg border-0 rounded-4 p-5 glass-card animate__animated animate__zoomIn">
                    <div class="mb-4">
                        <font-awesome-icon icon="trophy" class="text-warning display-1 drop-shadow" />
                    </div>
                    <h1 class="fw-bold text-white mb-2">¡Quiz Completado!</h1>
                    <p class="text-white-50 lead mb-5">Aquí están tus resultados</p>
                    <div class="row justify-content-center mb-5">
                        <div class="col-md-6">
                            <div class="score-circle mx-auto d-flex flex-column justify-content-center align-items-center">
                                <span class="display-3 fw-bold text-white">{{ quizResult.score }}</span>
                                <span class="text-white-50">de {{ quizResult.max_score }} puntos</span>
                            </div>
                        </div>
                    </div>
                    <div class="progress mb-4" style="height: 30px;">
                        <div class="progress-bar progress-bar-striped progress-bar-animated bg-success" role="progressbar" :style="{ width: `${quizResult.percentage}%` }">
                            {{ quizResult.percentage }}%
                        </div>
                    </div>
                    <p class="text-white h4 mb-5">
                        {{ quizResult.percentage >= 60 ? '¡Excelente trabajo!' : '¡Sigue practicando!' }}
                    </p>
                    <button @click="router.push('/')" class="btn btn-light btn-lg rounded-pill px-5 fw-bold text-primary shadow-lg">
                        Volver al Inicio
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- Quiz Taking View -->
    <div v-else-if="quiz" class="container py-5 pb-5 mb-5">
      <!-- Header -->
      <div class="row justify-content-center mb-5">
        <div class="col-lg-10 text-center text-white">
          <h1 class="display-3 fw-black mb-3 text-shadow animate__animated animate__bounceInDown">{{ quiz.title }}</h1>
          <p class="lead opacity-90 fw-medium">{{ quiz.description }}</p>
        </div>
      </div>

      <!-- Questions -->
      <div class="row justify-content-center">
        <div class="col-lg-8">
          <form @submit.prevent="submitQuiz">
            
            <div v-for="(question, index) in quiz.questions" :key="question.id" class="card border-0 shadow-lg mb-5 question-card animate__animated animate__fadeInUp" :style="{ animationDelay: `${index * 0.1}s` }">
              <div class="card-body p-4 p-md-5">
                
                <div class="d-flex justify-content-between align-items-start mb-4">
                    <div>
                        <span class="badge bg-dark text-white rounded-pill mb-2 px-3 py-2">Pregunta {{ index + 1 }}</span>
                        <h3 class="fw-bold text-dark mb-1">
                            {{ question.text }}
                            <span v-if="question.required" class="text-danger" title="Obligatoria">*</span>
                        </h3>
                    </div>
                    <span class="badge bg-warning text-dark rounded-pill fs-6 px-3 py-2 shadow-sm">
                        <font-awesome-icon icon="star" class="me-1" /> {{ question.total_score || 0 }} pts
                    </span>
                </div>

                <!-- Input Types -->
                
                <!-- Text Input -->
                <div v-if="question.type === 'text-input'">
                  <input 
                    type="text"
                    v-model="answers[question.id]" 
                    class="form-control form-control-lg bg-light border-0 p-4 shadow-inner fw-bold text-center fs-4" 
                    :placeholder="question.placeholder || 'Escribe tu respuesta aquí...'"
                    :minlength="question.min_length"
                    :maxlength="question.max_length"
                  >
                </div>

                <!-- Date Input -->
                <div v-if="question.type === 'date'">
                  <input 
                    type="date"
                    v-model="answers[question.id]" 
                    class="form-control form-control-lg bg-white border-0 p-4 shadow-inner text-center fs-4 text-dark"
                    style="opacity: 1;" 
                  >
                </div>

                <!-- Multiple Choice (Kahoot Grid - Multi Select) -->
                <div v-if="question.type === 'multiple-choice'">
                  <div class="row g-3">
                    <div v-for="(option, optIndex) in question.options" :key="option.id" class="col-md-6">
                      <input 
                        type="checkbox" 
                        :id="`opt-${question.id}-${option.id}`" 
                        :value="option.text" 
                        v-model="answers[question.id]"
                        class="btn-check"
                      >
                      <label 
                        :for="`opt-${question.id}-${option.id}`" 
                        class="btn w-100 h-100 p-4 rounded-4 fw-bold fs-5 text-start d-flex align-items-center shadow transition-transform"
                        :class="[getOptionColorClass(optIndex), {'opacity-50': answers[question.id] && answers[question.id].length > 0 && !answers[question.id].includes(option.text)}]"
                      >
                        <div class="icon-shape me-3 bg-black bg-opacity-25 rounded-circle d-flex align-items-center justify-content-center" style="width: 40px; height: 40px;">
                            <font-awesome-icon :icon="getOptionIcon(optIndex)" />
                        </div>
                        {{ option.text }}
                      </label>
                    </div>
                  </div>
                </div>

                <!-- Radio Button (True/False - Single Select) -->
                <div v-if="question.type === 'radio-button'">
                  <div class="row g-3">
                    <div v-for="(option, optIndex) in question.options" :key="option.id" class="col-md-6">
                      <input 
                        type="radio" 
                        :id="`opt-${question.id}-${option.id}`" 
                        :name="`question-${question.id}`" 
                        :value="option.text" 
                        v-model="answers[question.id]"
                        class="btn-check"
                      >
                      <label 
                        :for="`opt-${question.id}-${option.id}`" 
                        class="btn w-100 h-100 p-4 rounded-4 fw-bold fs-5 text-start d-flex align-items-center shadow transition-transform"
                        :class="getOptionColorClass(optIndex)"
                      >
                        <div class="icon-shape me-3 bg-black bg-opacity-25 rounded-circle d-flex align-items-center justify-content-center" style="width: 40px; height: 40px;">
                            <font-awesome-icon :icon="getOptionIcon(optIndex)" />
                        </div>
                        {{ option.text }}
                      </label>
                    </div>
                  </div>
                </div>

                <!-- Checkbox (Kahoot Grid) -->
                <div v-if="question.type === 'checkbox'">
                  <div class="row g-3">
                    <div v-for="(option, optIndex) in question.options" :key="option.id" class="col-md-6">
                      <input 
                        type="checkbox" 
                        :id="`chk-${question.id}-${option.id}`" 
                        :value="option.text" 
                        v-model="answers[question.id]"
                        class="btn-check"
                      >
                      <label 
                        :for="`chk-${question.id}-${option.id}`" 
                        class="btn w-100 h-100 p-4 rounded-4 fw-bold fs-5 text-start d-flex align-items-center shadow transition-transform"
                        :class="[getOptionColorClass(optIndex), {'opacity-50': answers[question.id] && answers[question.id].length > 0 && !answers[question.id].includes(option.text)}]"
                      >
                         <div class="icon-shape me-3 bg-black bg-opacity-25 rounded-circle d-flex align-items-center justify-content-center" style="width: 40px; height: 40px;">
                            <font-awesome-icon :icon="getOptionIcon(optIndex)" />
                        </div>
                        {{ option.text }}
                      </label>
                    </div>
                  </div>
                </div>

                <!-- Dropdown -->
                <div v-if="question.type === 'dropdown'">
                  <select v-model="answers[question.id]" class="form-select form-select-lg bg-light border-0 p-4 shadow-sm fs-5 fw-bold text-center">
                    <option value="" disabled selected>Selecciona una opción</option>
                    <option v-for="option in question.options" :key="option.id" :value="option.text">
                      {{ option.text }}
                    </option>
                  </select>
                </div>

                <!-- Scale -->
                <div v-if="question.type === 'scale'">
                  <div class="d-flex justify-content-between mb-2 fw-bold text-muted">
                    <span>{{ question.scale_label_min || question.scale_min }}</span>
                    <span>{{ question.scale_label_max || question.scale_max }}</span>
                  </div>
                  <input 
                    type="range" 
                    class="form-range custom-range" 
                    :min="question.scale_min" 
                    :max="question.scale_max" 
                    v-model="answers[question.id]"
                  >
                  <div class="text-center display-4 fw-bold text-primary mt-3">{{ answers[question.id] }}</div>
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
    <div v-if="quiz" class="action-bar fixed-bottom bg-white shadow-lg z-3" :class="{ 'expanded': isActionBarExpanded }">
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
            <button type="button" @click="router.push('/')" class="btn btn-outline-secondary rounded-pill px-4 fw-bold d-flex align-items-center">
              <font-awesome-icon icon="times" class="me-2" />Cancelar
            </button>
            <button @click="submitQuiz" :disabled="isSubmitting" class="btn btn-primary btn-lg rounded-pill px-5 fw-bold shadow">
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Enviando...' : 'Enviar' }}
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
                <button @click.stop="router.push('/')" class="btn btn-outline-secondary rounded-pill flex-grow-1 fw-bold">
                  <font-awesome-icon icon="times" class="me-2" />Cancelar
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
</style>
