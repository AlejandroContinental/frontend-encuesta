<script setup>
import { ref, computed, getCurrentInstance, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import flashy from '@pablotheblink/flashyjs';
import { Modal } from 'bootstrap';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();
const api = useApi();
const { proxy } = getCurrentInstance();

// State
const quizTitle = ref('');
const quizDescription = ref('');
const quizStatus = ref('publico');
const questions = ref([]);
const isSubmitting = ref(false);
const isActionBarExpanded = ref(false);

// Modal State
const createdCode = ref('');
const copied = ref(false);
const successModalRef = ref(null);
let modalInstance = null;

// Constants
const QUESTION_TYPES = [
  { value: "multiple-choice", label: "Opción Múltiple", color: "#e21b3c", icon: "list" },
  { value: "checkbox", label: "Casillas (Varios)", color: "#1368ce", icon: "check-square" },
  { value: "radio-button", label: "Verdadero/Falso", color: "#d89e00", icon: "circle-dot" },
  { value: "text-input", label: "Respuesta Corta", color: "#26890c", icon: "font" },
  { value: "scale", label: "Escala", color: "#864cbf", icon: "sliders" },
  { value: "date", label: "Fecha", color: "#0aa3a3", icon: "calendar" },
];

// Computed
const totalMaxScore = computed(() => {
  return questions.value.reduce((total, q) => {
    if (isChoiceType(q.type)) {
      const correctOptions = q.options.filter(o => o.is_correct);
      const scoreSum = correctOptions.reduce((sum, o) => sum + (Number(o.score) || 0), 0);
      return total + scoreSum;
    } else {
      return total + (Number(q.total_score) || 0);
    }
  }, 0);
});

// Methods
onMounted(() => {
  const token = localStorage.getItem('jwtToken');
  const storedName = localStorage.getItem('userName');
  // if (storedName) userName.value = storedName; // userName is not defined in script setup? Ah, it was in CreateSurveyView. Let's check if CreateQuizView has userName.
  // CreateQuizView doesn't seem to have userName ref in the snippet I saw.
  // Wait, I saw "const userName = ref('Usuario');" in CreateSurveyView, but not in CreateQuizView snippet.
  // Let's check lines 1-20 again.
  
  // Restore Draft if exists
  const draft = localStorage.getItem('quiz_draft');
  if (draft) {
    try {
      const parsed = JSON.parse(draft);
      quizTitle.value = parsed.title || '';
      quizDescription.value = parsed.description || '';
      quizStatus.value = parsed.status || 'publico';
      questions.value = parsed.questions || [];
      
      // Clear draft after restoring? Maybe not immediately, in case they refresh.
      // We can clear it on successful save.
    } catch (e) {
      console.error("Error restoring draft", e);
    }
  }
});

const addQuestion = () => {
  const newQuestion = {
    id: Date.now(),
    type: 'multiple-choice',
    text: '',
    required: false, // Default to false (Strict Grading off)
    total_score: 10,
    options: [
      { text: '', is_correct: false, score: 0 },
      { text: '', is_correct: false, score: 0 }
    ],
    min_length: 1,
    max_length: 100,
    min: 1,
    max: 5,
    labels: { min: 'minimo', max: 'maximo' }, // Default labels
    answer: '', // For Date and Scale (correct value)
    correct_answers_list: [] // For Short Answer synonyms
  };
  questions.value.push(newQuestion);
  
  scrollToBottom();
};

const handleTypeChange = (question) => {
  if (question.type === 'radio-button') {
    question.options = [
      { text: 'Verdadero', is_correct: false, score: 0 },
      { text: 'Falso', is_correct: false, score: 0 }
    ];
  } else if (question.type === 'scale') {
    question.answer = question.min; // Default correct answer to min
  }
};

const removeQuestion = (index) => {
  questions.value.splice(index, 1);
};

const addOption = (question) => {
  question.options.push({ text: '', is_correct: false, score: 0 });
};

const removeOption = (question, optionIndex) => {
  question.options.splice(optionIndex, 1);
};

const moveQuestion = (fromIndex, toIndex) => {
  if (toIndex < 0 || toIndex >= questions.value.length) return;
  const item = questions.value.splice(fromIndex, 1)[0];
  questions.value.splice(toIndex, 0, item);
};

// Handle Radio Button (True/False) single selection
const handleRadioChange = (question, selectedIndex) => {
  if (question.type === 'radio-button') {
    question.options.forEach((opt, idx) => {
      if (idx !== selectedIndex) {
        opt.is_correct = false;
      }
    });
  }
};

// Short Answer Synonyms Logic
const addSynonym = (question) => {
  question.correct_answers_list.push({ text: '' });
};

const removeSynonym = (question, index) => {
  question.correct_answers_list.splice(index, 1);
};

const addCorrectAnswer = (question) => {
  question.correct_answers_list.push({ text: '' });
};

const removeCorrectAnswer = (question, index) => {
  question.correct_answers_list.splice(index, 1);
};

const isChoiceType = (type) => {
  return ["multiple-choice", "checkbox", "radio-button"].includes(type);
};

const getQuestionColor = (type) => {
  const t = QUESTION_TYPES.find(t => t.value === type);
  return t ? t.color : '#333';
};

const scrollToBottom = () => {
  setTimeout(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }, 100);
};

const saveQuiz = async () => {
  // Validation
  if (!quizTitle.value.trim()) {
    flashy('El título es obligatorio', { type: 'error', position: 'top-right' });
    return;
  }
  if (!quizDescription.value.trim()) {
    flashy('La descripción es obligatoria', { type: 'error', position: 'top-right' });
    return;
  }
  if (questions.value.length === 0) {
    flashy('Debe agregar al menos una pregunta', { type: 'error', position: 'top-right' });
    return;
  }

  for (const q of questions.value) {
    if (!q.text.trim()) {
      flashy('Hay preguntas sin texto', { type: 'error', position: 'top-right' });
      return;
    }
    
    if (isChoiceType(q.type)) {
      if (q.options.some(o => !o.text.trim())) {
        flashy('Hay opciones vacías', { type: 'error', position: 'top-right' });
        return;
      }
      if (q.options.length < 2) {
        flashy('Las preguntas de opción deben tener al menos 2 opciones', { type: 'error', position: 'top-right' });
        return;
      }
      if (!q.options.some(o => o.is_correct)) {
        flashy('Debes marcar al menos una respuesta correcta en las preguntas de opción', { type: 'error', position: 'top-right' });
        return;
      }
    }

    if (q.type === 'date' && !q.answer) {
      flashy('Debes seleccionar una fecha correcta para la pregunta de fecha', { type: 'error', position: 'top-right' });
      return;
    }

    if (q.type === 'text-input') {
      if (q.correct_answers_list.length === 0 || q.correct_answers_list.some(a => !a.text.trim())) {
        flashy('Debes agregar al menos una respuesta correcta válida para preguntas de texto', { type: 'error', position: 'top-right' });
        return;
      }
    }
  }

  // Build Payload
  const payload = {
    title: quizTitle.value,
    description: quizDescription.value,
    status: quizStatus.value,
    type: 'quiz',
    questions: questions.value.map(q => {
      const base = {
        type: q.type,
        text: q.text,
        required: q.required
      };

      if (isChoiceType(q.type)) {
        base.options = q.options.map(o => ({
          text: o.text,
          is_correct: o.is_correct,
          score: Number(o.score) || 0
        }));
      } else {
        base.total_score = Number(q.total_score) || 0;
      }
      
      if (q.type === 'text-input') {
        base.min_length = q.min_length;
        base.max_length = q.max_length;
        // Convert synonyms list to JSON string array
        const answers = q.correct_answers_list.map(a => a.text.trim()).filter(t => t);
        base.answer = answers; // Controller will json_encode this
      }
      
      if (q.type === 'scale') {
        base.min = q.min;
        base.max = q.max;
        base.labels = {
          min: q.labels.min || String(q.min),
          max: q.labels.max || String(q.max)
        };
        base.answer = q.answer; // Add correct answer for Scale
      }

      if (q.type === 'date') {
        base.answer = q.answer;
      }

      return base;
    })
  };

  isSubmitting.value = true;
  const token = localStorage.getItem('jwtToken');

  try {
    const response = await fetch(`${api.apiUrl}/createQuiz`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (response.ok && data.form_code) {
      flashy('✅ Quiz creado correctamente', { type: 'success', position: 'top-right' });
      showSuccessModal(data.form_code);
    } else {
      throw new Error(data.message || 'Error al crear el quiz');
    }
  } catch (error) {
    console.error(error);
    flashy('❌ Error al crear el quiz', { type: 'error', position: 'top-right' });
  } finally {
    isSubmitting.value = false;
  }
};

const handlePreview = () => {
  // Basic Validation
  if (!quizTitle.value.trim()) {
    flashy('El título es obligatorio para la vista previa', { type: 'warning', position: 'top-right' });
    return;
  }
  if (questions.value.length === 0) {
    flashy('Agrega al menos una pregunta para la vista previa', { type: 'warning', position: 'top-right' });
    return;
  }

  // Build Preview Payload
  const payload = {
    title: quizTitle.value,
    description: quizDescription.value || 'Sin descripción',
    questions: questions.value.map(q => {
      const base = {
        id: q.id,
        type: q.type,
        text: q.text || 'Pregunta sin texto',
        required: q.required
      };

      if (isChoiceType(q.type)) {
        base.options = q.options.map(o => ({
          text: o.text || 'Opción',
          is_correct: o.is_correct,
          score: Number(o.score) || 0
        }));
      } else {
        base.total_score = Number(q.total_score) || 0;
      }
      
      if (q.type === 'text-input') {
        base.min_length = q.min_length;
        base.max_length = q.max_length;
        base.correct_answers_list = q.correct_answers_list; // Pass raw list for preview logic
      }
      
      if (q.type === 'scale') {
        base.min = q.min;
        base.max = q.max;
        base.labels = {
          min: q.labels.min || String(q.min),
          max: q.labels.max || String(q.max)
        };
        base.answer = q.answer;
      }

      if (q.type === 'date') {
        base.answer = q.answer;
      }

      return base;
    })
  };

  // Save Draft State for restoration
  const draftState = {
    title: quizTitle.value,
    description: quizDescription.value,
    status: quizStatus.value,
    questions: questions.value
  };
  localStorage.setItem('quiz_draft', JSON.stringify(draftState));

  localStorage.setItem('preview_quiz_data', JSON.stringify(payload));
  router.push('/preview/quiz');
};

const showSuccessModal = (code) => {
  createdCode.value = code;
  if (!modalInstance && successModalRef.value) {
    modalInstance = new Modal(successModalRef.value);
  }
  modalInstance?.show();
};

const copyCode = () => {
  navigator.clipboard.writeText(createdCode.value);
  copied.value = true;
  setTimeout(() => copied.value = false, 2000);
};

const goToHome = () => {
  modalInstance?.hide();
  router.push('/');
};
</script>

<template>
  <div class="create-quiz-container">
    <AppNavbar />

    <main class="container-fluid px-4 py-3 h-100 d-flex flex-column">
      <!-- Header Settings -->
      <div class="row justify-content-center mb-4">
        <div class="col-lg-8">
          <div class="quiz-header-card p-4">
            <div class="row g-3">
              <div class="col-md-8">
                <label class="text-white-50 small fw-bold text-uppercase">Título del Quiz</label>
                <input v-model="quizTitle" type="text" class="form-control form-control-lg quiz-input title-input" placeholder="Ingresa un título llamativo...">
              </div>
              <div class="col-md-4">
                <label class="text-white-50 small fw-bold text-uppercase">Visibilidad</label>
                <select v-model="quizStatus" class="form-select form-select-lg quiz-input">
                  <option value="publico">Público</option>
                  <option value="privado">Privado</option>
                  <option value="borrador">Borrador</option>
                </select>
              </div>
              <div class="col-12">
                <input v-model="quizDescription" type="text" class="form-control quiz-input" placeholder="Añade una descripción breve (Obligatorio)...">
              </div>
            </div>
          </div>
        </div>
      </div>
      <!-- Questions List -->
      <div class="row justify-content-center flex-grow-1">
        <div class="col-lg-8">
          <TransitionGroup name="question-list">
            <div v-for="(question, index) in questions" :key="question.id" class="question-block mb-5">
              
              <!-- Question Header -->
              <div class="d-flex justify-content-between align-items-center mb-3">
                <div class="d-flex align-items-center gap-3">
                  <div class="d-flex align-items-center gap-2">
                    <div class="question-number">{{ index + 1 }}</div>
                    <!-- Reorder Buttons -->
                    <div class="d-flex flex-column gap-1">
                      <button 
                        @click="moveQuestion(index, index - 1)" 
                        :disabled="index === 0"
                        class="btn btn-sm btn-icon p-0" 
                        style="width: 20px; height: 20px; font-size: 10px;"
                        title="Mover arriba"
                      >
                        <font-awesome-icon icon="chevron-up" />
                      </button>
                      <button 
                        @click="moveQuestion(index, index + 1)" 
                        :disabled="index === questions.length - 1"
                        class="btn btn-sm btn-icon p-0" 
                        style="width: 20px; height: 20px; font-size: 10px;"
                        title="Mover abajo"
                      >
                        <font-awesome-icon icon="chevron-down" />
                      </button>
                    </div>
                  </div>
                  <div class="question-type-badge" :style="{ backgroundColor: getQuestionColor(question.type) }">
                    <font-awesome-icon :icon="QUESTION_TYPES.find(t => t.value === question.type)?.icon" class="me-2" />
                    {{ QUESTION_TYPES.find(t => t.value === question.type)?.label }}
                  </div>
                </div>
                <button @click="removeQuestion(index)" class="btn btn-icon-danger rounded-circle">
                  <font-awesome-icon icon="trash" />
                </button>
              </div>

              <!-- Question Content Card -->
              <div class="question-card shadow-lg">
                <div class="p-4 bg-white rounded-top-4">
                  <input v-model="question.text" type="text" class="form-control form-control-lg border-0 text-center fw-bold fs-4 mb-3" placeholder="Escribe tu pregunta aquí..." style="background: #f2f2f2;">
                  
                  <div class="d-flex flex-column flex-md-row justify-content-center gap-3">
                    <select v-model="question.type" @change="handleTypeChange(question)" class="form-select w-auto fw-bold bg-light border-0">
                      <option v-for="type in QUESTION_TYPES" :key="type.value" :value="type.value">{{ type.label }}</option>
                    </select>
                    
                    <!-- Score Input for Non-Choice Types (Desktop: inline, Mobile: below) -->
                    <div v-if="!isChoiceType(question.type)" class="d-flex align-items-center justify-content-center bg-light px-3 rounded">
                      <span class="small fw-bold text-muted me-2">Puntos:</span>
                      <input v-model.number="question.total_score" type="number" class="form-control form-control-sm border-0 bg-transparent fw-bold" style="width: 60px;">
                    </div>
                  </div>
                </div>

                <!-- Dynamic Body -->
                <div class="p-4 rounded-bottom-4" :style="{ backgroundColor: '#f2f2f2' }">
                  
                  <!-- CHOICE TYPES (Grid Layout) -->
                  <div v-if="isChoiceType(question.type)" class="row g-3">
                    <div v-for="(option, optIndex) in question.options" :key="optIndex" class="col-md-6">
                      <div class="option-card h-100 d-flex flex-column">
                        <div class="d-flex align-items-center gap-2 mb-2">
                          <div class="shape-icon" :class="'shape-' + optIndex"></div>
                          <input v-model="option.text" type="text" class="form-control fw-bold border-0" :placeholder="'Opción ' + (optIndex + 1)">
                          <button v-if="question.type !== 'radio-button'" @click="removeOption(question, optIndex)" class="btn btn-sm text-muted"><font-awesome-icon icon="times" /></button>
                        </div>
                        
                        <div class="d-flex justify-content-between align-items-center mt-auto pt-2 border-top">
                          <div class="form-check form-switch">
                            <input 
                              v-model="option.is_correct" 
                              class="form-check-input" 
                              type="checkbox" 
                              :id="'correct-'+question.id+'-'+optIndex"
                              @change="handleRadioChange(question, optIndex)"
                            >
                            <label class="form-check-label small fw-bold" :class="option.is_correct ? 'text-success' : 'text-muted'" :for="'correct-'+question.id+'-'+optIndex">
                              {{ option.is_correct ? 'Correcta' : 'Incorrecta' }}
                            </label>
                          </div>
                          <div class="d-flex align-items-center bg-white px-2 py-1 rounded-pill border">
                            <span class="small text-muted me-1">Pts:</span>
                            <input v-model.number="option.score" type="number" class="form-control form-control-sm border-0 p-0 text-end fw-bold" style="width: 40px;">
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div class="col-12 text-center mt-3" v-if="question.type !== 'radio-button'">
                      <button @click="addOption(question)" class="btn btn-outline-secondary rounded-pill fw-bold">
                        <font-awesome-icon icon="plus" class="me-2" /> Añadir Opción
                      </button>
                    </div>
                  </div>

                  <!-- TEXT INPUT (Short Answer) -->
                  <div v-if="question.type === 'text-input'" class="text-center py-4">
                    <font-awesome-icon icon="font" class="fs-1 text-muted opacity-25 mb-3" />
                    
                    <div class="bg-white p-3 rounded-3 shadow-sm mb-3">
                      <label class="small fw-bold text-muted mb-2 d-block">Respuestas Correctas (Sinónimos)</label>
                      <div v-for="(answer, aIndex) in question.correct_answers_list" :key="aIndex" class="d-flex gap-2 mb-2">
                        <input v-model="question.correct_answers_list[aIndex].text" type="text" class="form-control" placeholder="Respuesta correcta">
                        <button @click="removeCorrectAnswer(question, aIndex)" class="btn btn-outline-danger" v-if="question.correct_answers_list.length > 1">
                          <font-awesome-icon icon="times" />
                        </button>
                      </div>
                      <button @click="addCorrectAnswer(question)" class="btn btn-sm btn-outline-primary mt-2">
                        <font-awesome-icon icon="plus" /> Añadir otra respuesta
                      </button>
                    </div>
                  </div>

                  <!-- SCALE -->
                  <div v-if="question.type === 'scale'" class="py-4">
                    <div class="bg-white p-4 rounded-3 shadow-sm">
                      <div class="row g-3 animate__animated animate__fadeIn">
                        <div class="col-md-6">
                          <label class="form-label text-muted small fw-bold">Mínimo</label>
                          <input v-model.number="question.min" type="number" class="form-control" placeholder="1">
                        </div>
                        <div class="col-md-6">
                          <label class="form-label text-muted small fw-bold">Máximo</label>
                          <input v-model.number="question.max" type="number" class="form-control" placeholder="5">
                        </div>
                        <div class="col-md-6">
                          <label class="form-label text-muted small fw-bold">Etiqueta Mínimo</label>
                          <input v-model="question.labels.min" type="text" class="form-control" placeholder="Bajo">
                        </div>
                        <div class="col-md-6">
                          <label class="form-label text-muted small fw-bold">Etiqueta Máximo</label>
                          <input v-model="question.labels.max" type="text" class="form-control" placeholder="Alto">
                        </div>
                        <div class="col-12">
                          <label class="form-label text-muted small fw-bold text-success">Respuesta Correcta</label>
                          <input v-model.number="question.answer" type="number" class="form-control border-success" placeholder="Valor correcto (ej: 5)">
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- DATE -->
                  <div v-if="question.type === 'date'" class="text-center py-4">
                    <div class="bg-white p-4 rounded-3 shadow-sm d-inline-block">
                      <font-awesome-icon icon="calendar" class="fs-1 text-primary mb-3" />
                      <label class="d-block fw-bold text-muted mb-2">Selecciona la fecha correcta</label>
                      <input v-model="question.answer" type="date" class="form-control form-control-lg text-center fw-bold border-2 border-primary">
                    </div>
                  </div>

                </div>
              </div>

            </div>
          </TransitionGroup>

          <!-- Add Question Button -->
          <div class="d-flex justify-content-center pb-5">
            <button @click="addQuestion" class="btn btn-add-question shadow-lg">
              <font-awesome-icon icon="plus" class="me-2" /> Añadir Pregunta
            </button>
          </div>
        </div>
      </div>
    </main>

    <!-- Bottom Action Bar -->
    <div class="action-bar fixed-bottom bg-white shadow-lg z-3" :class="{ 'expanded': isActionBarExpanded }">
      <!-- Action Bar Content -->
      <div class="action-bar-content p-3">
        <!-- Desktop: Single Row -->
        <div class="d-none d-md-flex justify-content-between align-items-center">
          <div class="d-flex align-items-center gap-3">
            <div class="fw-bold text-secondary">
              <font-awesome-icon icon="list" class="me-2" />
              {{ questions.length }} Preguntas
            </div>
            <div class="fw-bold text-warning">
              <font-awesome-icon icon="star" class="me-2" />
              Total: {{ totalMaxScore }} pts
            </div>
          </div>
          <div class="d-flex gap-2">
            <button @click="handlePreview" class="btn btn-outline-primary rounded-pill px-4 fw-bold">
              <font-awesome-icon icon="eye" class="me-2" />Vista Previa
            </button>
<button @click="$router.push('/')" class="btn btn-outline-secondary rounded-pill px-4 fw-bold d-flex align-items-center">
  <font-awesome-icon icon="times" class="me-2" />Salir
</button>

            <button @click="saveQuiz" :disabled="isSubmitting" class="btn btn-primary btn-lg rounded-pill px-5 fw-bold shadow">
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </div>

        <!-- Mobile: Compact + Expandable -->
        <div class="d-md-none">
          <!-- Always Visible (Clickeable Area) -->
          <div 
            @click="isActionBarExpanded = !isActionBarExpanded" 
            class="mobile-action-header d-flex justify-content-between align-items-center py-2 px-1 cursor-pointer"
          >
            <div class="d-flex align-items-center gap-3">
              <div class="fw-bold text-warning">
                <font-awesome-icon icon="star" class="me-1" />
                {{ totalMaxScore }} pts
              </div>
            </div>
            <button 
              @click.stop="saveQuiz" 
              :disabled="isSubmitting" 
              class="btn btn-primary rounded-pill px-4 fw-bold"
            >
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>

          <!-- Expandable Section -->
          <div v-show="isActionBarExpanded" class="expanded-content pt-3 border-top mt-2">
            <div class="d-flex flex-column gap-3 px-1">
              <!-- Quiz Title and Status -->
              <div class="quiz-info-mobile">
                <div class="fw-bold text-dark mb-1" style="font-size: 0.95rem;">
                  {{ quizTitle || 'Sin título' }}
                </div>
                <div class="d-flex align-items-center gap-2">
                  <span class="badge" :class="{
                    'bg-success': quizStatus === 'publico',
                    'bg-warning': quizStatus === 'privado',
                    'bg-secondary': quizStatus === 'borrador'
                  }">
                    {{ quizStatus.charAt(0).toUpperCase() + quizStatus.slice(1) }}
                  </span>
                  <span class="text-muted small">
                    <font-awesome-icon icon="list" class="me-1" />
                    {{ questions.length }} Preguntas
                  </span>
                </div>
              </div>
              
              <!-- Action Buttons -->
              <div class="d-flex gap-2">
                <button 
                  @click.stop="handlePreview" 
                  class="btn btn-outline-primary rounded-pill flex-grow-1 fw-bold"
                >
                  <font-awesome-icon icon="eye" class="me-2" />Vista Previa
                </button>
                <router-link 
                  to="/" 
                  class="btn btn-outline-secondary rounded-pill flex-grow-1 fw-bold"
                  @click.stop
                >
                  <font-awesome-icon icon="times" class="me-2" />Salir
                </router-link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Success Modal -->
    <div class="modal fade" id="successModal" tabindex="-1" aria-hidden="true" ref="successModalRef">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-0 shadow-lg" style="border-radius: 1.5rem; overflow: hidden;">
          <div class="modal-header border-0 pb-0 d-flex justify-content-center position-relative pt-4">
            <div class="icon-circle rounded-circle d-flex align-items-center justify-content-center mb-2 animate-bounce-slow" style="width: 80px; height: 80px; background-color: rgba(70, 23, 143, 0.1); color: #46178f;">
              <font-awesome-icon icon="trophy" class="fs-1" />
            </div>
          </div>

          <div class="modal-body text-center px-4 px-md-5 pb-4">
            <h4 class="fw-bold text-dark mb-2">¡Quiz Creado!</h4>
            <p class="text-muted mb-4 small">Tu quiz está listo para jugar. Comparte este código.</p>
            
            <div class="bg-light rounded-3 p-3 mb-3 border border-opacity-25" style="border-color: #46178f;">
              <div class="small text-uppercase text-muted fw-bold mb-1 letter-spacing-2">CÓDIGO DE JUEGO</div>
              <div class="d-flex align-items-center justify-content-center gap-3">
                <div class="display-4 fw-bold font-monospace mb-0" style="color: #46178f;">{{ createdCode }}</div>
                <button @click="copyCode" class="btn rounded-circle d-flex align-items-center justify-content-center shadow-sm" style="width: 45px; height: 45px; transition: all 0.2s;" :style="copied ? 'background-color: #46178f; color: white;' : 'border: 1px solid #46178f; color: #46178f;'" :title="copied ? 'Copiado' : 'Copiar'">
                  <font-awesome-icon :icon="copied ? 'check' : 'copy'" class="fs-5" />
                </button>
              </div>
            </div>
          </div>

          <div class="modal-footer border-0 pt-0 pb-4 px-4 px-md-5 d-flex flex-column gap-2">
            <button type="button" class="btn btn-lg w-100 rounded-pill fw-bold shadow-sm btn-animated text-white" style="background-color: #46178f; border-color: #46178f;" @click="goToHome">
              <font-awesome-icon icon="home" class="me-2" /> Volver al Inicio
            </button>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.create-quiz-container {
  font-family: 'Montserrat', sans-serif; /* Kahoot uses a similar bold font */
  background: linear-gradient(135deg, #46178f 0%, #864cbf 100%); /* Kahoot Purple */
  min-height: 100vh;
  color: #333;
  padding-bottom: 80px;
}

.backdrop-blur {
  backdrop-filter: blur(10px);
}

.quiz-header-card {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 1rem;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.quiz-input {
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: white;
  font-weight: 600;
}
.quiz-input::placeholder { color: rgba(255, 255, 255, 0.5); }
.quiz-input:focus {
  background: rgba(0, 0, 0, 0.3);
  color: white;
  box-shadow: none;
  border-color: rgba(255, 255, 255, 0.5);
}
.title-input { font-size: 1.5rem; }

/* Question Styles */
.question-number {
  width: 50px;
  height: 50px;
  background: white;
  border-radius: 50%;
  display: flex;
  align-items:center;
  justify-content:center;
  font-weight: bold;
  font-size: 1.2rem;
  color: #46178f;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.question-type-badge {
  color: white;
  padding: 0.5rem 1rem;
  border-radius: 2rem;
  font-weight: 700;
  font-size: 0.9rem;
  text-transform: uppercase;
  box-shadow: 0 4px 10px rgba(0,0,0,0.2);
}

/* Action Bar Styles */
.action-bar {
  transition: all 0.3s ease;
}

.action-bar.expanded {
  padding-bottom: 0;
}

.cursor-pointer {
  cursor: pointer;
}

.mobile-action-header {
  user-select: none;
  transition: background-color 0.2s ease;
}

.mobile-action-header:active {
  background-color: #f8f9fa;
}

.quiz-info-mobile {
  background: #f8f9fa;
  padding: 0.75rem;
  border-radius: 0.5rem;
}

.action-bar-toggle {
  padding: 8px;
  text-decoration: none;
}

.action-bar-toggle:hover {
  background-color: #f8f9fa;
}

.expanded-content {
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Reorder Button Styles */
.btn-icon {
  background: white;
  border: 1px solid #dee2e6;
  color: #6c757d;
  transition: all 0.2s ease;
}

.btn-icon:hover:not(:disabled) {
  background: #f8f9fa;
  border-color: #46178f;
  color: #46178f;
  transform: scale(1.1);
}

.btn-icon:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.question-card {
  border-radius: 1.5rem;
  overflow: hidden;
  transition: transform 0.3s ease;
}
.question-card:hover { transform: translateY(-5px); }

.btn-icon-danger {
  width: 40px;
  height: 40px;
  background: rgba(255, 0, 0, 0.2);
  color: #ffcccc;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}
.btn-icon-danger:hover {
  background: #ff4d4d;
  color: white;
}

/* Option Cards (Kahoot Style) */
.option-card {
  background: white;
  border-radius: 0.5rem;
  padding: 1rem;
  box-shadow: 0 4px 0 rgba(0,0,0,0.1); /* 3D effect */
  border: 2px solid transparent;
  transition: all 0.2s;
}
.option-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 0 rgba(0,0,0,0.1);
}

/* Shapes for options */
.shape-icon { width: 20px; height: 20px; display: inline-block; }
.shape-0 { background-color: #e21b3c; clip-path: polygon(50% 0%, 0% 100%, 100% 100%); } /* Triangle */
.shape-1 { background-color: #1368ce; clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%); } /* Diamond */
.shape-2 { background-color: #d89e00; clip-path: circle(50% at 50% 50%); } /* Circle */
.shape-3 { background-color: #26890c; clip-path: inset(0 0 0 0); } /* Square */

.btn-add-question {
  background: white;
  color: #46178f;
  border: none;
  padding: 1rem 3rem;
  border-radius: 2rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 1px;
  transition: all 0.3s;
}
.btn-add-question:hover {
  transform: scale(1.05);
  box-shadow: 0 0 20px rgba(255, 255, 255, 0.4);
}

/* Animations */
.question-list-enter-active,
.question-list-leave-active {
  transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275); /* Bouncy */
}
.question-list-enter-from,
.question-list-leave-to {
  opacity: 0;
  transform: scale(0.8) translateY(50px);
}
</style>
