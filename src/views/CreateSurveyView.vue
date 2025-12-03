<script setup>
import { ref, getCurrentInstance, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import flashy from '@pablotheblink/flashyjs';
import { Modal } from 'bootstrap';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();
const api = useApi();
const { proxy } = getCurrentInstance();
// State
const surveyTitle = ref('');
const surveyDescription = ref('');
const surveyStatus = ref('publico');
const questions = ref([]);
const isSubmitting = ref(false);
const userName = ref('Usuario');
const isActionBarExpanded = ref(false);

// Modal State
const createdCode = ref('');
const copied = ref(false);
const successModalRef = ref(null);
let modalInstance = null;

// Constants
const QUESTION_TYPES = [
  { value: "multiple-choice", label: "Opción Única" },
  { value: "checkbox", label: "Opción Múltiple" },
  { value: "text-input", label: "Respuesta de texto" },
  { value: "scale", label: "Escala" },
  { value: "dropdown", label: "Lista desplegable" },
  { value: "date", label: "Fecha" },
  { value: "file-upload", label: "Subida de archivo" },
];

const FILE_FORMATS = ["pdf", "docx", "xlsx", "jpg", "png", "zip", "mp4"];

// Methods
onMounted(() => {
  const token = localStorage.getItem('jwtToken')
  const storedName = localStorage.getItem('userName');
  if (storedName) userName.value = storedName;
});

const handleLogout = () => {
  localStorage.removeItem('jwtToken');
  localStorage.removeItem('userName');
  router.push('/login');
};

onMounted(() => {
  const token = localStorage.getItem('jwtToken');
  const storedName = localStorage.getItem('userName');
  if (storedName) userName.value = storedName;

  // Restore Draft if exists
  const draft = localStorage.getItem('survey_draft');
  if (draft) {
    try {
      const parsed = JSON.parse(draft);
      surveyTitle.value = parsed.title || '';
      surveyDescription.value = parsed.description || '';
      if (parsed.questions && parsed.questions.length > 0) {
          questions.value = parsed.questions;
      }
    } catch (e) {
      console.error("Error restoring draft", e);
    }
  }
});

const addQuestion = () => {
  questions.value.push({
    id: Date.now(),
    type: 'multiple-choice', // Default to explicit type
    text: '',
    required: true,
    options: [{ text: '', is_correct: false }], // For choice types
    min_length: 1, // For text
    max_length: 100, // For text
    min: 1, // For scale
    max: 5, // For scale
    labels: { min: '', max: '' }, // For scale
    allowed_file_types: ['pdf'] // For file upload
  });
  
  // Scroll to bottom after adding
  setTimeout(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }, 100);
};

const removeQuestion = (index) => {
  questions.value.splice(index, 1);
};

const addOption = (question) => {
  question.options.push({ text: '', is_correct: false });
};

const removeOption = (question, optionIndex) => {
  question.options.splice(optionIndex, 1);
};

const handleOptionCheck = (question, optionIndex) => {
  // If dropdown, only allow one checked
  if (question.type === 'dropdown') {
    question.options.forEach((opt, idx) => {
      if (idx !== optionIndex) opt.is_correct = false;
    });
  }
  // For 'options' type, we allow multiple checks, logic is handled in saveSurvey
};

const addFileFormat = (question) => {
  question.allowed_file_types.push('pdf');
};

const removeFileFormat = (question, formatIndex) => {
  question.allowed_file_types.splice(formatIndex, 1);
};

const isChoiceType = (type) => {
  return ["multiple-choice", "checkbox", "dropdown"].includes(type);
};

const moveQuestion = (fromIndex, toIndex) => {
  if (toIndex < 0 || toIndex >= questions.value.length) return;
  const item = questions.value.splice(fromIndex, 1)[0];
  questions.value.splice(toIndex, 0, item);
};

const saveSurvey = async () => {
  // Validation
  if (!surveyTitle.value.trim()) {
    flashy('El título es obligatorio', { type: 'error', position: 'top-right' });
    return;
  }
  if (!surveyDescription.value.trim()) {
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
        flashy('Hay opciones vacías en las preguntas', { type: 'error', position: 'top-right' });
        return;
      }
      if (q.options.length === 0) {
        flashy('Las preguntas de opción deben tener al menos una opción', { type: 'error', position: 'top-right' });
        return;
      }
    }
    
    if (q.type === 'text-input') {
      if (q.min_length < 1 || q.max_length < q.min_length) {
        flashy('Rangos de texto inválidos', { type: 'error', position: 'top-right' });
        return;
      }
    }
    
    if (q.type === 'scale') {
      if (q.min >= q.max) {
        flashy('Escala inválida (min debe ser menor que max)', { type: 'error', position: 'top-right' });
        return;
      }
    }
    
    if (q.type === 'file-upload' && q.allowed_file_types.length === 0) {
      flashy('Debe seleccionar al menos un formato de archivo', { type: 'error', position: 'top-right' });
      return;
    }
  }

  // Build Payload
  const payload = {
    title: surveyTitle.value,
    description: surveyDescription.value,
    status: surveyStatus.value,
    type: 'survey',
    questions: questions.value.map(q => {
      let finalType = q.type;
      
      // Logic for unified 'options' type
      if (q.type === 'options') {
        const markedCount = q.options.filter(o => o.is_correct).length;
        if (markedCount > 1) {
          finalType = 'checkbox'; // Multiple correct -> Allow multiple selection
        } else {
          finalType = 'multiple-choice'; // Single correct -> Single selection
        }
      }

      const base = {
        type: finalType,
        text: q.text,
        required: q.required
      };

      if (isChoiceType(q.type)) {
        base.options = q.options.map(o => ({ text: o.text, is_correct: o.is_correct }));
      }
      
      if (q.type === 'text-input') {
        base.min_length = q.min_length;
        base.max_length = q.max_length;
      }
      
      if (q.type === 'scale') {
        base.min = q.min;
        base.max = q.max;
        base.labels = {
          min: q.labels.min || String(q.min),
          max: q.labels.max || String(q.max)
        };
      }
      
      if (q.type === 'file-upload') {
        base.allowed_file_types = [...q.allowed_file_types];
      }
      
      // Checkbox specific logic
      if (q.type === 'checkbox') {
        base.min_selection = 1;
        base.max_selection = q.options.length;
      }

      return base;
    })
  };

  isSubmitting.value = true;
  const token = localStorage.getItem('jwtToken');

  try {
    const response = await fetch(`${api.apiUrl}/createSurvey`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (response.ok && data.form_code) {
      flashy('✅ Encuesta creada correctamente', { type: 'success', position: 'top-right' });
      showSuccessModal(data.form_code);
    } else {
      throw new Error(data.message || 'Error al crear la encuesta');
    }
  } catch (error) {
    console.error(error);
    flashy('❌ Error al crear la encuesta', { type: 'error', position: 'top-right' });
  } finally {
    isSubmitting.value = false;
  }
};

const handlePreview = () => {
  // Basic Validation
  if (!surveyTitle.value.trim()) {
    flashy('El título es obligatorio para la vista previa', { type: 'warning', position: 'top-right' });
    return;
  }
  if (questions.value.length === 0) {
    flashy('Agrega al menos una pregunta para la vista previa', { type: 'warning', position: 'top-right' });
    return;
  }

  // Build Preview Payload (similar to saveSurvey but without strict validation)
  const payload = {
    title: surveyTitle.value,
    description: surveyDescription.value || 'Sin descripción',
    questions: questions.value.map(q => {
      const base = {
        id: q.id, // Keep ID for preview reactivity
        type: q.type,
        text: q.text || 'Pregunta sin texto',
        required: q.required
      };

      if (["multiple-choice", "checkbox", "dropdown"].includes(q.type)) {
        base.options = q.options.map(o => ({ text: o.text || 'Opción', is_correct: o.is_correct }));
      }
      
      if (q.type === 'text-input') {
        base.min_length = q.min_length;
        base.max_length = q.max_length;
      }
      
      if (q.type === 'scale') {
        base.min = q.min;
        base.max = q.max;
        base.labels = {
          min: q.labels.min || String(q.min),
          max: q.labels.max || String(q.max)
        };
      }
      
      if (q.type === 'file-upload') {
        base.allowed_file_types = [...q.allowed_file_types];
      }
      
      // Checkbox specific logic
      if (q.type === 'checkbox') {
        base.min_selection = 1;
        base.max_selection = q.options.length;
      }

      return base;
    })
  };

  // Save Draft State for restoration
  const draftState = {
    title: surveyTitle.value,
    description: surveyDescription.value,
    questions: questions.value
  };
  localStorage.setItem('survey_draft', JSON.stringify(draftState));

  localStorage.setItem('preview_survey_data', JSON.stringify(payload));
  router.push('/preview/survey');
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
  <div class="create-survey-container">
    <AppNavbar />

    <main class="container py-4">
      <div class="row justify-content-center">
        <div class="col-lg-10">
          
          <div class="d-flex justify-content-between align-items-center mb-4">
            <div>
              <h2 class="text-white fw-bold mb-0 text-shadow">Crear Encuesta</h2>
              <p class="text-white-50 mb-0">Diseña tu formulario de preguntas</p>
            </div>
            <div class="badge bg-white bg-opacity-25 text-white px-3 py-2 rounded-pill border border-white border-opacity-25 backdrop-blur">
              <font-awesome-icon icon="poll" class="me-2" />Modo Encuesta
            </div>
          </div>

          <!-- General Info Card -->
          <div class="card shadow-lg border-0 glass-card mb-4">
            <div class="card-body p-4 p-md-5">
              <div class="row g-4">
                <div class="col-md-8">
                  <label class="form-label fw-semibold text-secondary">Título de la Encuesta</label>
                  <input v-model="surveyTitle" type="text" class="form-control form-control-lg bg-light-subtle border-0 shadow-sm" placeholder="Ej: Satisfacción del Cliente">
                </div>
                <div class="col-md-4">
                  <label class="form-label fw-semibold text-secondary">Visibilidad</label>
                  <select v-model="surveyStatus" class="form-select form-select-lg bg-light-subtle border-0 shadow-sm cursor-pointer">
                    <option value="publico">Público</option>
                    <option value="privado">Privado (con código)</option>
                    <option value="borrador">Borrador</option>
                  </select>
                </div>
                <div class="col-12">
                  <label class="form-label fw-semibold text-secondary">Descripción <span class="text-danger">*</span></label>
                  <textarea v-model="surveyDescription" class="form-control bg-light-subtle border-0 shadow-sm" rows="3" placeholder="Describe el propósito de esta encuesta..."></textarea>
                </div>
              </div>
            </div>
          </div>

          <!-- Questions List -->
          <div class="questions-area">
            <TransitionGroup name="list">
              <div v-for="(question, index) in questions" :key="question.id" class="card border-0 shadow-sm mb-4 question-card">
                <div class="card-body p-4">
                  <div class="d-flex justify-content-between align-items-start mb-3">
                    <div class="d-flex align-items-center gap-3">
                      <div class="d-flex align-items-center gap-2">
                        <span class="badge bg-primary rounded-pill">P{{ index + 1 }}</span>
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
                      <span class="fw-bold text-dark">Pregunta</span>
                    </div>
                    <button @click="removeQuestion(index)" class="btn btn-outline-danger btn-sm rounded-circle" title="Eliminar pregunta">
                      <font-awesome-icon icon="trash" />
                    </button>
                  </div>

                  <input v-model="question.text" type="text" class="form-control form-control-lg border-0 bg-light mb-3 fw-semibold" placeholder="Escribe tu pregunta aquí..." required>

                  <div class="row align-items-center mb-4 g-3">
                    <div class="col-auto">
                      <label class="form-label small text-muted mb-0 text-uppercase fw-bold">Tipo de Respuesta</label>
                    </div>
                    <div class="col-auto">
                      <select v-model="question.type" class="form-select form-select-sm border-0 bg-light shadow-sm fw-semibold text-primary cursor-pointer">
                        <option v-for="type in QUESTION_TYPES" :key="type.value" :value="type.value">{{ type.label }}</option>
                      </select>
                    </div>
                    <div class="col-auto ms-auto form-check form-switch">
                      <input v-model="question.required" class="form-check-input cursor-pointer" type="checkbox" :id="'req-'+question.id">
                      <label class="form-check-label small text-muted cursor-pointer" :for="'req-'+question.id">Obligatoria</label>
                    </div>
                  </div>

                  <!-- Dynamic Fields based on Type -->
                  <div class="question-extra bg-light rounded-3 p-3">
                    
                    <!-- Unified Options Type & Dropdown -->
                    <div v-if="isChoiceType(question.type)">
                      <div v-for="(option, optIndex) in question.options" :key="optIndex" class="d-flex gap-2 mb-2 align-items-center animate__animated animate__fadeIn">
                        <!-- Checkbox for marking correctness/type -->
                         <div class="form-check">
                            <input 
                              type="checkbox" 
                              class="form-check-input" 
                              v-model="option.is_correct"
                              @change="handleOptionCheck(question, optIndex)"
                              title="Marcar como correcta (opcional)"
                            >
                         </div>
                        <input v-model="option.text" type="text" class="form-control form-control-sm border-0 shadow-sm" placeholder="Opción de respuesta">
                        <button @click="removeOption(question, optIndex)" class="btn btn-link text-danger p-0">
                          <font-awesome-icon icon="times" />
                        </button>
                      </div>
                      <button @click="addOption(question)" class="btn btn-sm btn-outline-primary rounded-pill mt-2">
                        <font-awesome-icon icon="plus" class="me-1" /> Agregar Opción
                      </button>
                    </div>

                    <!-- Text Input -->
                    <div v-if="question.type === 'text-input'" class="row g-3">
                      <div class="col-md-6">
                        <label class="small text-muted">Mínimo de caracteres</label>
                        <input v-model.number="question.min_length" type="number" class="form-control form-control-sm border-0 shadow-sm">
                      </div>
                      <div class="col-md-6">
                        <label class="small text-muted">Máximo de caracteres</label>
                        <input v-model.number="question.max_length" type="number" class="form-control form-control-sm border-0 shadow-sm">
                      </div>
                    </div>

                    <!-- Scale -->
                    <div v-if="question.type === 'scale'" class="row g-3">
                      <div class="col-md-6">
                        <label class="small text-muted">Valor mínimo</label>
                        <div class="input-group input-group-sm">
                          <input v-model.number="question.min" type="number" class="form-control border-0 shadow-sm">
                          <input v-model="question.labels.min" type="text" class="form-control border-0 shadow-sm" placeholder="Etiqueta (ej. Malo)">
                        </div>
                      </div>
                      <div class="col-md-6">
                        <label class="small text-muted">Valor máximo</label>
                        <div class="input-group input-group-sm">
                          <input v-model.number="question.max" type="number" class="form-control border-0 shadow-sm">
                          <input v-model="question.labels.max" type="text" class="form-control border-0 shadow-sm" placeholder="Etiqueta (ej. Excelente)">
                        </div>
                      </div>
                    </div>

                    <!-- File Upload -->
                    <div v-if="question.type === 'file-upload'">
                      <label class="small text-muted mb-2">Formatos permitidos</label>
                      <div class="d-flex flex-wrap gap-2 mb-2">
                        <div v-for="(format, fIndex) in question.allowed_file_types" :key="fIndex" class="d-flex gap-1 align-items-center bg-white rounded-pill px-2 py-1 shadow-sm">
                          <select v-model="question.allowed_file_types[fIndex]" class="form-select form-select-sm border-0 w-auto py-0 ps-2 pe-4 bg-transparent">
                            <option v-for="fmt in FILE_FORMATS" :key="fmt" :value="fmt">{{ fmt.toUpperCase() }}</option>
                          </select>
                          <button @click="removeFileFormat(question, fIndex)" class="btn btn-sm text-danger p-0 rounded-circle"><font-awesome-icon icon="times" /></button>
                        </div>
                      </div>
                      <button @click="addFileFormat(question)" class="btn btn-sm btn-outline-secondary rounded-pill">
                        <font-awesome-icon icon="plus" /> Agregar formato
                      </button>
                    </div>

                  </div>
                </div>
              </div>
            </TransitionGroup>
          </div>

          <!-- Empty State -->
          <div v-if="questions.length === 0" class="text-center py-5 glass-panel rounded-3 mb-4">
            <div class="text-white-50 mb-3">
              <font-awesome-icon icon="clipboard-list" class="fs-1 opacity-50" />
            </div>
            <h5 class="text-white">Aún no hay preguntas</h5>
            <p class="text-white-50">Comienza añadiendo tu primera pregunta.</p>
          </div>

          <!-- Actions -->
          <div class="d-flex justify-content-center mb-5">
            <button @click="addQuestion" class="btn btn-light btn-lg rounded-pill shadow-lg fw-bold text-primary hover-scale">
              <font-awesome-icon icon="plus" class="me-2" /> Agregar Pregunta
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
          </div>
          <div class="d-flex gap-2">
            <button @click="handlePreview" class="btn btn-outline-primary rounded-pill px-4 fw-bold">
              <font-awesome-icon icon="eye" class="me-2" />Vista Previa
            </button>
            <button @click="$router.push('/')" class="btn btn-outline-secondary rounded-pill px-4 fw-bold d-flex align-items-center">
              <font-awesome-icon icon="times" class="me-2" />Salir
            </button>
            <button @click="saveSurvey" :disabled="isSubmitting" class="btn btn-primary btn-lg rounded-pill px-5 fw-bold shadow">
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
              <div class="fw-bold text-secondary">
                <font-awesome-icon icon="list" class="me-1" />
                {{ questions.length }}
              </div>
            </div>
            <button 
              @click.stop="saveSurvey" 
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
              <!-- Survey Title and Status -->
              <div class="quiz-info-mobile">
                <div class="fw-bold text-dark mb-1" style="font-size: 0.95rem;">
                  {{ surveyTitle || 'Sin título' }}
                </div>
                <div class="d-flex align-items-center gap-2">
                  <span class="badge" :class="{
                    'bg-success': surveyStatus === 'publico',
                    'bg-warning': surveyStatus === 'privado',
                    'bg-secondary': surveyStatus === 'borrador'
                  }">
                    {{ surveyStatus.charAt(0).toUpperCase() + surveyStatus.slice(1) }}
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
                <button 
                  @click.stop="$router.push('/')" 
                  class="btn btn-outline-secondary rounded-pill flex-grow-1 fw-bold"
                >
                  <font-awesome-icon icon="times" class="me-2" />Salir
                </button>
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
            <div class="icon-circle bg-primary bg-opacity-10 text-primary rounded-circle d-flex align-items-center justify-content-center mb-2 animate-bounce-slow" style="width: 80px; height: 80px;">
              <font-awesome-icon icon="check" class="fs-1" />
            </div>
          </div>

          <div class="modal-body text-center px-4 px-md-5 pb-4">
            <h4 class="fw-bold text-dark mb-2">¡Encuesta Creada!</h4>
            <p class="text-muted mb-4 small">Tu encuesta está lista. Comparte este código con los participantes.</p>
            
            <div class="bg-light rounded-3 p-3 mb-3 border border-primary border-opacity-25">
              <div class="small text-uppercase text-muted fw-bold mb-1 letter-spacing-2">CÓDIGO DE ACCESO</div>
              <div class="d-flex align-items-center justify-content-center gap-3">
                <div class="display-4 fw-bold text-primary font-monospace mb-0">{{ createdCode }}</div>
                <button @click="copyCode" class="btn btn-outline-primary rounded-circle d-flex align-items-center justify-content-center shadow-sm" style="width: 45px; height: 45px; transition: all 0.2s;" :class="{'btn-primary text-white': copied, 'btn-outline-primary': !copied}" :title="copied ? 'Copiado' : 'Copiar'">
                  <font-awesome-icon :icon="copied ? 'check' : 'copy'" class="fs-5" />
                </button>
              </div>
            </div>
          </div>

          <div class="modal-footer border-0 pt-0 pb-4 px-4 px-md-5 d-flex flex-column gap-2">
            <button type="button" class="btn btn-primary btn-lg w-100 rounded-pill fw-bold shadow-sm btn-animated" @click="goToHome">
              <font-awesome-icon icon="home" class="me-2" /> Volver al Inicio
            </button>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.create-survey-container {
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
  color: #333;
  min-height: 100vh;
  min-width: 100%;
  padding-bottom: 100px; /* Space for bottom bar */
}

.text-shadow {
  text-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.glass-card {
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(20px);
  border-radius: 1.5rem;
}

.glass-panel {
  background: rgba(255, 255, 255, 0.15);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.glass-bar {
  background: rgba(0, 131, 176, 0.85);
  backdrop-filter: blur(15px);
}

.navbar-brand .brand-logo {
  width: 40px;
  height: 40px;
  background-color: rgba(255, 255, 255, 0.2);
  color: white;
}
.navbar-brand .fw-bold {
  color: white;
}

.avatar {
  width: 40px;
  height: 40px;
  background-color: rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(5px);
  font-weight: 600;
  font-size: 1.1rem;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.2s;
}
.avatar:hover {
  background-color: rgba(0, 0, 0, 0.3);
}

.question-card {
  border-radius: 1rem;
  transition: all 0.3s ease;
}
.question-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 25px rgba(0,0,0,0.05) !important;
}

.hover-scale {
  transition: transform 0.2s;
}
.hover-scale:hover {
  transform: scale(1.05);
}

.cursor-pointer {
  cursor: pointer;
}

.bg-light-subtle {
  background-color: #f8f9fa !important;
}

/* Transitions */
.list-enter-active,
.list-leave-active {
  transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateY(30px);
}

/* Action Bar Styles */
.action-bar {
  transition: all 0.3s ease;
}

.action-bar.expanded {
  padding-bottom: 0;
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
  border-color: #0083b0;
  color: #0083b0;
  transform: scale(1.1);
}

.btn-icon:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

</style>
