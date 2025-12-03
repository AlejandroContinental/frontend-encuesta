<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import flashy from '@pablotheblink/flashyjs';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();
const api = useApi();

// State
const submissions = ref([]);
const isLoading = ref(true);
const filterType = ref('all');
const searchQuery = ref('');
const sortOrder = ref('date_desc');
const currentPage = ref(1);
const totalItems = ref(0);
const lastPage = ref(1);
const expandedRows = ref(new Set());

// Methods
const fetchSubmissions = async (page = 1) => {
  const token = localStorage.getItem('jwtToken');
  if (!token) {
    flashy('Debes iniciar sesión', { type: 'warning', position: 'top-right' });
    router.push('/login');
    return;
  }

  isLoading.value = true;
  try {
    const params = new URLSearchParams({
      page: page,
      sort: sortOrder.value
    });
    
    if (filterType.value !== 'all') params.append('type', filterType.value);
    if (searchQuery.value) params.append('search', searchQuery.value);

    const response = await fetch(`${api.forms.mySubmissions}?${params.toString()}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!response.ok) throw new Error('Error al cargar envíos');
    
    const data = await response.json();
    submissions.value = data.data;
    currentPage.value = data.current_page;
    lastPage.value = data.last_page;
    totalItems.value = data.total;

  } catch (error) {
    console.error(error);
    flashy('Error al cargar tus envíos', { type: 'error', position: 'top-right' });
  } finally {
    isLoading.value = false;
  }
};

const toggleRow = (submissionId) => {
  if (expandedRows.value.has(submissionId)) {
    expandedRows.value.delete(submissionId);
  } else {
    expandedRows.value.add(submissionId);
  }
};

const isRowExpanded = (submissionId) => {
  return expandedRows.value.has(submissionId);
};

const handlePageChange = (page) => {
  if (page >= 1 && page <= lastPage.value) {
    fetchSubmissions(page);
  }
};

const handleFilterChange = () => {
  currentPage.value = 1;
  fetchSubmissions(1);
};

const timeAgo = (date) => {
    return formatDistanceToNow(new Date(date), { addSuffix: true, locale: es });
};

const getTypeInfo = (type) => {
  return type === 'quiz' 
    ? { text: 'Quiz', icon: 'gamepad', class: 'primary' }
    : { text: 'Encuesta', icon: 'poll', class: 'info' };
};

onMounted(() => {
  fetchSubmissions();
});
</script>

<template>
  <div class="my-submissions-container">
    <AppNavbar />

    <main class="container py-4">
      <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h2 class="text-white fw-bold mb-0 text-shadow">Mis Envíos</h2>
          <p class="text-white-50 mb-0">Historial de quizzes y encuestas respondidas</p>
        </div>
        
        <!-- Desktop: Filters and Button side by side -->
        <div class="d-none d-md-flex gap-3 align-items-center">
          <div class="d-flex gap-2 flex-wrap bg-white p-2 rounded-3 shadow-sm">
            <div class="input-group w-auto">
              <span class="input-group-text bg-light border-0 text-secondary"><font-awesome-icon icon="search" /></span>
              <input v-model="searchQuery" @input="handleFilterChange" type="text" class="form-control bg-light border-0 text-dark" placeholder="Buscar...">
            </div>
            
            <select v-model="filterType" @change="handleFilterChange" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="all">Tipos</option>
              <option value="quiz">Quizzes</option>
              <option value="survey">Encuestas</option>
            </select>

            <select v-model="sortOrder" @change="handleFilterChange" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="date_desc">Más recientes</option>
              <option value="date_asc">Más antiguos</option>
              <option value="alpha_asc">A-Z</option>
              <option value="alpha_desc">Z-A</option>
            </select>
          </div>
          
          <button @click="$router.push('/')" class="btn btn-outline-light rounded-pill px-4 fw-bold">
            <font-awesome-icon icon="arrow-left" class="me-2" />Volver
          </button>
        </div>

        <!-- Mobile: Filters and Button stacked -->
        <div class="d-md-none w-100">
          <div class="d-flex gap-2 flex-wrap bg-white p-2 rounded-3 shadow-sm mb-2">
            <div class="input-group w-auto">
              <span class="input-group-text bg-light border-0 text-secondary"><font-awesome-icon icon="search" /></span>
              <input v-model="searchQuery" @input="handleFilterChange" type="text" class="form-control bg-light border-0 text-dark" placeholder="Buscar...">
            </div>
            
            <select v-model="filterType" @change="handleFilterChange" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="all">Tipos</option>
              <option value="quiz">Quizzes</option>
              <option value="survey">Encuestas</option>
            </select>

            <select v-model="sortOrder" @change="handleFilterChange" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="date_desc">Más recientes</option>
              <option value="date_asc">Más antiguos</option>
              <option value="alpha_asc">A-Z</option>
              <option value="alpha_desc">Z-A</option>
            </select>
          </div>
          
          <div class="text-center">
            <button @click="$router.push('/')" class="btn btn-outline-light rounded-pill px-4 fw-bold">
              <font-awesome-icon icon="arrow-left" class="me-2" />Volver
            </button>
          </div>
        </div>
      </div>

      <div v-if="isLoading" class="text-center py-5">
        <div class="spinner-border text-white" role="status">
          <span class="visually-hidden">Cargando...</span>
        </div>
      </div>

      <div v-else-if="submissions.length === 0" class="text-center py-5 glass-panel rounded-3">
        <div class="text-white-50 mb-3">
          <font-awesome-icon icon="folder-open" class="fs-1 opacity-50" />
        </div>
        <h5 class="text-white">No has respondido ningún formulario aún</h5>
        <p class="text-white-50">¡Únete a un juego para empezar!</p>
      </div>

      <div v-else class="submissions-list">
        <div v-for="sub in submissions" :key="sub.id" class="submission-card bg-white rounded-3 mb-3 overflow-hidden shadow-sm">
          <div class="submission-header p-3 cursor-pointer" @click="toggleRow(sub.id)">
            <div class="row align-items-center">
              <div class="col-md-4">
                <h5 class="text-dark fw-bold mb-1">{{ sub.title }}</h5>
                <div class="d-flex align-items-center gap-2">
                  <span :class="`badge rounded-pill bg-${getTypeInfo(sub.type).class} text-white`">
                    <font-awesome-icon :icon="getTypeInfo(sub.type).icon" class="me-1" />
                    {{ getTypeInfo(sub.type).text }}
                  </span>
                  <span class="text-muted small">por {{ sub.author }}</span>
                </div>
              </div>
              <div class="col-md-3">
                <div class="text-muted small">
                  <font-awesome-icon icon="calendar" class="me-1" />
                  {{ timeAgo(sub.submitted_at) }}
                </div>
              </div>
              <div class="col-md-4">
                <div v-if="sub.type === 'quiz'">
                  <div class="d-flex align-items-center gap-2">
                    <span class="text-dark fw-bold">{{ sub.score }}/{{ sub.max_score }}</span>
                    <span class="badge rounded-pill" :class="sub.percentage >= 60 ? 'bg-success' : 'bg-danger'">
                      {{ sub.percentage }}%
                    </span>
                  </div>
                  <div class="small text-muted">
                    <font-awesome-icon icon="check" class="text-success me-1" />{{ sub.correct_answers }}
                    <font-awesome-icon icon="times" class="text-danger ms-2 me-1" />{{ sub.incorrect_answers }}
                  </div>
                </div>
                <div v-else>
                  <span class="badge bg-light text-dark">Completado</span>
                </div>
              </div>
              <div class="col-md-1 text-end">
                <font-awesome-icon 
                  :icon="isRowExpanded(sub.id) ? 'chevron-up' : 'chevron-down'" 
                  class="text-secondary"
                />
              </div>
            </div>
          </div>

          <!-- Expanded Content -->
          <div v-if="isRowExpanded(sub.id)" class="submission-details bg-light p-4 border-top">
            <h6 class="text-dark fw-bold mb-3">
              <font-awesome-icon icon="list" class="me-2" />
              Preguntas y Respuestas
            </h6>
            
            <div v-if="sub.responses && sub.responses.length > 0" class="questions-list">
              <div v-for="(response, idx) in sub.responses" :key="response.id" class="question-item mb-3 p-3 rounded bg-white border">
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <h6 class="text-dark mb-0">
                    <span class="badge bg-secondary me-2">{{ idx + 1 }}</span>
                    {{ response.question_text }}
                  </h6>
                </div>
                <div class="answer-box mt-2 p-2 rounded bg-light">
                  <div class="text-muted small mb-1">Tu respuesta:</div>
                  <div class="text-dark">{{ response.answer_text || 'Sin respuesta' }}</div>
                </div>
              </div>
            </div>
            <div v-else class="text-muted text-center py-3">
              No hay respuestas registradas
            </div>
          </div>
        </div>

        <!-- Pagination -->
        <div v-if="lastPage > 1" class="d-flex justify-content-center py-3">
          <nav aria-label="Page navigation">
            <ul class="pagination pagination-sm glass-pagination mb-0">
              <li class="page-item" :class="{ disabled: currentPage === 1 }">
                <button class="page-link" @click="handlePageChange(currentPage - 1)" aria-label="Previous">
                  <span aria-hidden="true">&laquo;</span>
                </button>
              </li>
              <li v-for="page in lastPage" :key="page" class="page-item" :class="{ active: currentPage === page }">
                <button class="page-link" @click="handlePageChange(page)">{{ page }}</button>
              </li>
              <li class="page-item" :class="{ disabled: currentPage === lastPage }">
                <button class="page-link" @click="handlePageChange(currentPage + 1)" aria-label="Next">
                  <span aria-hidden="true">&raquo;</span>
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </div>

    </main>
  </div>
</template>

<style scoped>
.my-submissions-container {
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
  color: #333;
  min-height: 100vh;
  min-width: 100%;
  padding-bottom: 2rem;
}

.text-shadow {
  text-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.glass-panel {
  background: rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.3);
}

.placeholder-white::placeholder {
  color: rgba(255, 255, 255, 0.7);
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

.cursor-pointer {
  cursor: pointer;
}

.submission-card {
  transition: all 0.3s ease;
}

.submission-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0,0,0,0.2);
}

.submission-header {
  transition: background-color 0.2s ease;
}

.submission-header:hover {
  background-color: rgba(255, 255, 255, 0.1);
}

.submission-details {
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    max-height: 0;
  }
  to {
    opacity: 1;
    max-height: 1000px;
  }
}

.question-item {
  border-left: 3px solid rgba(255, 255, 255, 0.3);
}

.answer-box {
  border-left: 3px solid #00b4db;
}

/* Pagination Styles */
.glass-pagination .page-link {
  background: rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(5px);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: white;
  margin: 0 2px;
  border-radius: 0.5rem;
}
.glass-pagination .page-item.active .page-link {
  background: white;
  color: #0083b0;
  border-color: white;
}
.glass-pagination .page-item.disabled .page-link {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.5);
}
</style>
