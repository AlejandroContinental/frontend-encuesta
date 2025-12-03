<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Swal from 'sweetalert2';
import { useApi } from '../composables/useApi';

const route = useRoute();
const router = useRouter();
const api = useApi();
const code = route.params.code;

// State
const survey = ref(null);
const loading = ref(true);
const answers = ref({});
const files = ref({}); // Store file objects: { questionId: File }
const isSubmitting = ref(false);
const alreadyResponded = ref(false);
const formDetails = ref(null);
const isActionBarExpanded = ref(false);

const answeredCount = computed(() => {
  if (!survey.value || !survey.value.questions) return 0;
  return survey.value.questions.reduce((count, q) => {
    let isAnswered = false;
    if (q.type === 'file-upload') {
      isAnswered = !!files.value[q.id];
    } else if (q.type === 'checkbox') {
      isAnswered = answers.value[q.id] && answers.value[q.id].length > 0;
    } else {
      const val = answers.value[q.id];
      isAnswered = val !== '' && val !== null && val !== undefined;
    }
    return count + (isAnswered ? 1 : 0);
  }, 0);
});

// Methods
const fetchSurvey = async () => {
  try {
    const token = localStorage.getItem('jwtToken');
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    // First check permissions
    const permResponse = await fetch(api.forms.permissionResolve(code), {
        headers: headers
    });
    
    const permData = await permResponse.json();

    if (!permResponse.ok) {
        throw new Error(permData.error || 'Error al verificar permisos');
    }

    if (permData.status === 'ya respondido') {
        alreadyResponded.value = true;
        formDetails.value = permData;
        loading.value = false;
        return;
    }

    // If permitted, fetch the full survey questions
    const response = await fetch(api.forms.getQuestions(code), {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    if (!response.ok) throw new Error('Encuesta no encontrada');
    
    const data = await response.json();
    
    // Initialize answers BEFORE setting survey.value to avoid render race condition
    const initialAnswers = {};
    const initialFiles = {};

    data.questions.forEach(q => {
      if (q.type === 'checkbox') {
        initialAnswers[q.id] = [];
      } else if (q.type === 'scale') {
        initialAnswers[q.id] = q.scale_min;
      } else {
        initialAnswers[q.id] = '';
      }
    });

    answers.value = initialAnswers;
    files.value = initialFiles;
    
    // Now set survey to trigger render
    survey.value = data;

  } catch (error) {
    console.error(error);
    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: error.message || 'No se pudo cargar la encuesta. Verifica el código.',
      confirmButtonText: 'Ir al Inicio'
    }).then(() => {
      router.push('/');
    });
  } finally {
    loading.value = false;
  }
};

const handleFileDrop = (event, questionId) => {
  const droppedFiles = event.dataTransfer.files;
  if (droppedFiles.length > 0) {
    validateAndSetFile(droppedFiles[0], questionId);
  }
};

const handleFileSelect = (event, questionId) => {
  const selectedFiles = event.target.files;
  if (selectedFiles.length > 0) {
    validateAndSetFile(selectedFiles[0], questionId);
  }
};

const validateAndSetFile = (file, questionId) => {
  const question = survey.value.questions.find(q => q.id === questionId);
  if (!question) return;

  // Check file type if allowed_file_types is set
  if (question.allowed_file_types) {
    const allowed = question.allowed_file_types.split(',').map(t => t.trim().toLowerCase());
    const ext = file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      Swal.fire('Formato no válido', `Formatos permitidos: ${allowed.join(', ')}`, 'warning');
      return;
    }
  }

  files.value[questionId] = file;
};

const removeFile = (questionId) => {
  delete files.value[questionId];
  // Trigger reactivity
  files.value = { ...files.value };
};

const submitSurvey = async () => {
  // Validate required fields
  for (const q of survey.value.questions) {
    if (q.required) {
      const ans = answers.value[q.id];
      const file = files.value[q.id];
      
      if (q.type === 'file-upload') {
        if (!file) {
          Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
          return;
        }
      } else if (q.type === 'checkbox') {
        if (!ans || ans.length === 0) {
           Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
           return;
        }
        if (q.min_selection && ans.length < q.min_selection) {
            Swal.fire('Selección insuficiente', `Selecciona al menos ${q.min_selection} opciones en "${q.text}".`, 'warning');
            return;
        }
      } else {
        if (!ans) {
          Swal.fire('Faltan respuestas', `La pregunta "${q.text}" es obligatoria.`, 'warning');
          return;
        }
      }
    }
    
    // Max selection check for checkbox
    if (q.type === 'checkbox' && q.max_selection) {
        if (answers.value[q.id] && answers.value[q.id].length > q.max_selection) {
            Swal.fire('Demasiadas opciones', `Selecciona máximo ${q.max_selection} opciones en "${q.text}".`, 'warning');
            return;
        }
    }
  }

  isSubmitting.value = true;
  
  try {
    const token = localStorage.getItem('jwtToken');
    const formData = new FormData();
    
    Object.keys(answers.value).forEach((qId, index) => {
      formData.append(`answers[${index}][question_id]`, qId);
      const fileForQuestion = files.value[qId];
      const val = answers.value[qId];

      // If a file was selected for this question, send it as the value so Laravel's
      // $request->hasFile(`answers.${index}.value`) will detect it.
      if (fileForQuestion instanceof File) {
        formData.append(`answers[${index}][value]`, fileForQuestion, fileForQuestion.name);

      // Fallback: if the answer value itself somehow holds a File
      } else if (val instanceof File) {
        formData.append(`answers[${index}][value]`, val, val.name);

      } else if (Array.isArray(val)) {
         // Checkbox array
         val.forEach((v, i) => {
            formData.append(`answers[${index}][value][${i}]`, v);
         });
      } else {
         // Ensure null values are sent as empty string or handled
         formData.append(`answers[${index}][value]`, val !== null ? val : '');
      }
    });

    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    // Content-Type header is automatically set by fetch when body is FormData

    const response = await fetch(api.survey.submit(code), {
      method: 'POST',
      headers: headers,
      body: formData
    });

    if (!response.ok) throw new Error('Error al enviar respuestas');

    Swal.fire({
      icon: 'success',
      title: '¡Encuesta Terminada!',
      text: 'Sus respuestas fueron guardadas correctamente.',
      confirmButtonText: 'Finalizar'
    }).then(() => {
      router.push('/');
    });

  } catch (error) {
    console.error(error);
    Swal.fire('Error', 'No se pudieron guardar las respuestas', 'error');
  } finally {
    isSubmitting.value = false;
  }
};

onMounted(() => {
  fetchSurvey();
});
</script>

<template>
  <div class="take-survey-container">
    <div v-if="loading" class="d-flex justify-content-center align-items-center vh-100">
      <div class="spinner-border text-white" role="status">
        <span class="visually-hidden">Cargando...</span>
      </div>
    </div>

    <div v-else-if="alreadyResponded" class="container py-5">
      <div class="row justify-content-center">
        <div class="col-lg-6 text-center">
          <div class="card shadow-lg border-0 rounded-4 p-5">
            <div class="mb-4">
               <font-awesome-icon icon="check-circle" class="text-success display-1" />
            </div>
            <h2 class="fw-bold mb-3">{{ formDetails.title }}</h2>
            <p class="text-muted mb-4">{{ formDetails.description }}</p>
            
            <div class="alert alert-info rounded-pill">
              Ya respondiste {{ formDetails.type === 'quiz' ? 'este quiz' : 'esta encuesta' }}
            </div>

            <button @click="router.push('/')" class="btn btn-primary btn-lg rounded-pill px-5 mt-3">
              Volver al inicio
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="survey" class="container py-5">
      <!-- Header -->
      <div class="row justify-content-center mb-5">
        <div class="col-lg-8 text-center text-white">
          <h1 class="display-5 fw-bold mb-3 text-shadow">{{ survey.title }}</h1>
          <p class="lead opacity-90">{{ survey.description }}</p>
        </div>
      </div>

      <!-- Questions -->
      <div class="row justify-content-center">
        <div class="col-lg-8">
          <form @submit.prevent="submitSurvey">
            
            <div v-for="(question, index) in survey.questions" :key="question.id" class="card border-0 shadow rounded-4 mb-4 question-card animate__animated animate__fadeInUp" :style="{ animationDelay: `${index * 0.1}s` }">
              <div class="card-body p-4 p-md-5">
                
                <div class="d-flex justify-content-between align-items-start mb-4">
                    <div>
                        <span class="badge bg-primary-subtle text-primary rounded-pill mb-2">Pregunta {{ index + 1 }}</span>
                        <h4 class="fw-bold text-dark mb-1">
                            {{ question.text }}
                            <span v-if="question.required" class="text-danger" title="Obligatoria">*</span>
                        </h4>
                    </div>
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

                <!-- Checkbox -->
                <div v-if="question.type === 'checkbox'">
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
                      <font-awesome-icon v-if="answers[question.id] && answers[question.id].includes(option.text)" icon="check-square" class="text-primary fs-4 animate__animated animate__rubberBand" />
                    </label>
                  </div>
                </div>

                <!-- Radio Button & Multiple Choice -->
                <div v-if="question.type === 'radio-button' || question.type === 'multiple-choice'">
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
                      <font-awesome-icon v-if="answers[question.id] === option.text" icon="check-circle" class="text-primary fs-4 animate__animated animate__rubberBand" />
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
                    <div class="bg-white p-4 rounded-3 shadow-sm border">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <span class="fw-bold text-muted">{{ question.scale_label_min || question.scale_min }}</span>
                            <span class="fw-bold text-muted">{{ question.scale_label_max || question.scale_max }}</span>
                        </div>
                        <input type="range" class="form-range" :min="question.scale_min" :max="question.scale_max" step="1" v-model="answers[question.id]">
                        <div class="text-center mt-3">
                            <span class="badge bg-primary fs-5">{{ answers[question.id] !== '' ? answers[question.id] : 'Desliza para seleccionar' }}</span>
                        </div>
                    </div>
                </div>

                <!-- File Upload -->
                <div v-if="question.type === 'file-upload'">
                    <div 
                        class="file-upload-area p-5 rounded-3 text-center border-2 border-dashed"
                        :class="{'border-primary bg-primary-subtle': true}"
                        @dragover.prevent
                        @drop.prevent="handleFileDrop($event, question.id)"
                    >
                        <div v-if="!files[question.id]">
                            <font-awesome-icon icon="cloud-upload-alt" class="display-4 text-primary mb-3" />
                            <h5 class="fw-bold text-dark">Arrastra y suelta tu archivo aquí</h5>
                            <p class="text-muted">o</p>
                            <label class="btn btn-outline-primary rounded-pill px-4">
                                Explorar Archivos
                                <input type="file" class="d-none" @change="handleFileSelect($event, question.id)">
                            </label>
                            <p class="text-muted small mt-3 mb-0" v-if="question.allowed_file_types">
                                Permitidos: {{ question.allowed_file_types }}
                            </p>
                        </div>
                        <div v-else class="file-preview p-3 bg-white rounded shadow-sm d-flex align-items-center justify-content-between">
                            <div class="d-flex align-items-center">
                                <font-awesome-icon icon="file-alt" class="text-primary fs-3 me-3" />
                                <div class="text-start">
                                    <div class="fw-bold text-truncate" style="max-width: 200px;">{{ files[question.id].name }}</div>
                                    <div class="text-muted small">{{ (files[question.id].size / 1024).toFixed(2) }} KB</div>
                                </div>
                            </div>
                            <button type="button" class="btn btn-link text-danger p-0" @click="removeFile(question.id)">
                                <font-awesome-icon icon="times" />
                            </button>
                        </div>
                    </div>
                </div>

              </div>
            </div>

            <!-- Old buttons removed -->
            <div class="mb-5"></div>

          </form>
        </div>
      </div>
    </div>


    <!-- Bottom Action Bar -->
    <div v-if="survey" class="action-bar fixed-bottom bg-white shadow-lg z-3" :class="{ 'expanded': isActionBarExpanded }">
      <!-- Action Bar Content -->
      <div class="action-bar-content p-3">
        <!-- Desktop: Single Row -->
        <div class="d-none d-md-flex justify-content-between align-items-center">
          <div class="d-flex align-items-center gap-3">
            <div class="fw-bold text-secondary">
              <font-awesome-icon icon="list" class="me-2" />
              {{ answeredCount }} / {{ survey.questions.length }} Resueltas
            </div>
            <div class="progress" style="width: 150px; height: 8px;">
              <div 
                class="progress-bar bg-success rounded-pill" 
                role="progressbar" 
                :style="{ width: `${(answeredCount / survey.questions.length) * 100}%` }"
              ></div>
            </div>
          </div>
          <div class="d-flex gap-2">
            <button type="button" @click="router.back()" class="btn btn-outline-secondary rounded-pill px-4 fw-bold d-flex align-items-center">
              <font-awesome-icon icon="times" class="me-2" />Cancelar
            </button>
            <button @click="submitSurvey" :disabled="isSubmitting" class="btn btn-primary btn-lg rounded-pill px-5 fw-bold shadow">
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Enviando...' : 'Enviar' }}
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
              <div class="fw-bold text-secondary">
                <font-awesome-icon icon="list" class="me-1" />
                {{ answeredCount }} / {{ survey.questions.length }}
              </div>
              <div class="progress flex-grow-1" style="width: 80px; height: 6px;">
                <div 
                  class="progress-bar bg-success rounded-pill" 
                  role="progressbar" 
                  :style="{ width: `${(answeredCount / survey.questions.length) * 100}%` }"
                ></div>
              </div>
            </div>
            <button 
              @click.stop="submitSurvey" 
              :disabled="isSubmitting" 
              class="btn btn-primary rounded-pill px-4 fw-bold"
            >
              <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
              {{ isSubmitting ? 'Enviando...' : 'Enviar' }}
            </button>
          </div>

          <!-- Expandable Section -->
          <div v-show="isActionBarExpanded" class="expanded-content pt-3 border-top mt-2">
            <div class="d-flex flex-column gap-3 px-1">
              <!-- Survey Title -->
              <div class="quiz-info-mobile">
                <div class="fw-bold text-dark mb-1" style="font-size: 0.95rem;">
                  {{ survey.title }}
                </div>
                <p class="text-muted small mb-0 text-truncate">{{ survey.description }}</p>
              </div>
              
              <!-- Action Buttons -->
              <div class="d-flex gap-2">
                <button 
                  @click.stop="router.back()" 
                  class="btn btn-outline-secondary rounded-pill flex-grow-1 fw-bold"
                >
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
.take-survey-container {
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
  min-height: 100vh;
  padding-top: 2rem;
  padding-bottom: 120px; /* Space for bottom bar */
}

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
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.question-card {
  border-radius: 1rem;
  transition: transform 0.3s ease;
}

.question-card:hover {
  transform: translateY(-5px);
}

.text-shadow {
  text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
}

.option-label {
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  border: 2px solid transparent;
}

.option-label:hover {
  transform: translateX(10px);
  background-color: rgba(13, 110, 253, 0.05) !important;
  box-shadow: 0 4px 15px rgba(0,0,0,0.05);
}

.option-input:checked + .option-label {
  background-color: #e8f0fe !important;
  border-color: #0d6efd;
  box-shadow: 0 0 0 4px rgba(13, 110, 253, 0.1);
  transform: scale(1.02);
}

.form-check {
  padding: 0;
}

.file-upload-area {
    transition: all 0.3s ease;
    cursor: pointer;
}

.file-upload-area:hover {
    background-color: #e8f0fe !important;
    border-color: #0d6efd !important;
}

.border-dashed {
    border-style: dashed !important;
}
</style>
