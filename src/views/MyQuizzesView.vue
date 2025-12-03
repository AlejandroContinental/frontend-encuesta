<script setup>
import { ref, onMounted, computed, getCurrentInstance } from 'vue';
import { useRouter } from 'vue-router';
import flashy from '@pablotheblink/flashyjs';
import Swal from 'sweetalert2';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();
const { proxy } = getCurrentInstance();
const api = useApi();

// State
const quizzes = ref([]);
const isLoading = ref(true);
const filterStatus = ref('all');
const filterType = ref('all');
const filterAnswered = ref(false);
const searchQuery = ref('');
const userName = ref('Usuario');
const viewMode = ref('grid');
const currentPage = ref(1);
const itemsPerPage = 8;
const expandedRows = ref(new Set());

// Persistence Key
const STORAGE_KEY = 'my_quizzes_filters';

// Load filters from storage
const loadFilters = () => {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      const filters = JSON.parse(stored);
      filterStatus.value = filters.status || 'all';
      filterType.value = filters.type || 'all';
      filterAnswered.value = filters.answered || false;
      searchQuery.value = filters.search || '';
      viewMode.value = filters.viewMode || 'grid';
    } catch (e) {
      console.error('Error loading filters', e);
    }
  }
};

// Save filters to storage
const saveFilters = () => {
  const filters = {
    status: filterStatus.value,
    type: filterType.value,
    answered: filterAnswered.value,
    search: searchQuery.value,
    viewMode: viewMode.value
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
};

// Watchers for persistence
import { watch } from 'vue';
watch([filterStatus, filterType, filterAnswered, searchQuery, viewMode], () => {
  saveFilters();
  currentPage.value = 1; // Reset to first page on filter change
});

// Status mapping
const statusInfo = {
  publico: { text: 'Público', class: 'success' },
  privado: { text: 'Privado', class: 'warning' },
  borrador: { text: 'Borrador', class: 'secondary' },
  eliminado: { text: 'Eliminado', class: 'danger' },
  desabilitado: { text: 'Deshabilitado', class: 'dark' }
};

// Type mapping
const typeInfo = {
  quiz: { text: 'Quiz', icon: 'gamepad', class: 'primary' },
  survey: { text: 'Encuesta', icon: 'poll', class: 'info' }
};

// Methods
const fetchQuizzes = async () => {
  const token = localStorage.getItem('jwtToken');
  if (!token) {
    flashy('Debes iniciar sesión para acceder', { type: 'warning', position: 'top-right' });
    router.push('/login');
    return;
  }

  isLoading.value = true;
  try {
    const response = await fetch(api.forms.myFormsResume, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!response.ok) throw new Error('No se pudo cargar los quizzes');
    
    const data = await response.json();
    quizzes.value = data.data || [];
    
    // Update user name if available in local storage
    const storedName = localStorage.getItem('userName');
    if (storedName) userName.value = storedName;
    
    // Load filters AFTER fetching (though fetching doesn't depend on filters here, filtering is client-side)
    // Actually better to load before to set initial state correctly if we were doing server-side filtering.
    // Since it's client side, it doesn't matter much, but let's ensure UI reflects storage.

  } catch (error) {
    console.error('Error al cargar quizzes:', error);
    flashy('Error al cargar quizzes', { type: 'error', position: 'top-right' });
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  loadFilters(); // Restore state
  fetchQuizzes();
});

const resetFilters = () => {
  filterStatus.value = 'all';
  filterType.value = 'all';
  filterAnswered.value = false;
  searchQuery.value = '';
  viewMode.value = 'grid';
  localStorage.removeItem(STORAGE_KEY);
};

const editQuiz = (id, type) => {
  if (type === 'survey') {
    router.push(`/edit-survey/${id}`);
  } else if (type === 'quiz') {
    router.push(`/edit-quiz/${id}`);
  } else {
    flashy('Tipo de formulario desconocido', { type: 'warning', position: 'top-right' });
  }
};

const handleStartQuiz = (quiz) => {
  if (quiz.type === 'quiz') {
    router.push(`/take-quiz/${quiz.code}`);
  } else {
    router.push(`/take/${quiz.code}`);
  }
};

const toggleRow = (quizId) => {
  if (expandedRows.value.has(quizId)) {
    expandedRows.value.delete(quizId);
  } else {
    expandedRows.value.add(quizId);
  }
};

const isRowExpanded = (quizId) => {
  return expandedRows.value.has(quizId);
};

const deleteQuiz = async (id) => {
  const result = await Swal.fire({
    title: '¿Estás seguro?',
    text: "¡No podrás revertir esto!",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#3085d6',
    cancelButtonColor: '#d33',
    confirmButtonText: 'Sí, eliminarlo',
    cancelButtonText: 'Cancelar'
  });

  if (result.isConfirmed) {
    const token = localStorage.getItem('jwtToken');
    try {
      const response = await fetch(api.forms.deleteForm(id), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Error al eliminar');

      // Eliminar localmente
      quizzes.value = quizzes.value.filter(q => q.id !== id);
      
      Swal.fire(
        '¡Eliminado!',
        'El formulario ha sido eliminado.',
        'success'
      );
    } catch (error) {
      console.error('Error al eliminar:', error);
      Swal.fire(
        'Error',
        'Hubo un problema al eliminar el formulario.',
        'error'
      );
    }
  }
};

const filteredQuizzes = computed(() => {
  return quizzes.value.filter(quiz => {
    const matchesStatus = filterStatus.value === 'all' || quiz.status === filterStatus.value;
    const matchesType = filterType.value === 'all' || quiz.type === filterType.value;
    const matchesSearch = quiz.title.toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesAnswered = !filterAnswered.value || (quiz.answered && quiz.answered > 0);
    return matchesStatus && matchesType && matchesSearch && matchesAnswered;
  });
});

const paginatedQuizzes = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage;
  const end = start + itemsPerPage;
  return filteredQuizzes.value.slice(start, end);
});

const totalPages = computed(() => {
  return Math.ceil(filteredQuizzes.value.length / itemsPerPage);
});

const nextPage = () => {
  if (currentPage.value < totalPages.value) currentPage.value++;
};

const prevPage = () => {
  if (currentPage.value > 1) currentPage.value--;
};

const setPage = (page) => {
  currentPage.value = page;
};

const getStatusInfo = (status) => {
  return statusInfo[status] || statusInfo.borrador;
};

const getTypeInfo = (type) => {
  return typeInfo[type] || { text: 'Desconocido', icon: 'question', class: 'secondary' };
};

const handleLogout = () => {
  localStorage.removeItem('jwtToken');
  localStorage.removeItem('userName');
  router.push('/login');
};

onMounted(() => {
  fetchQuizzes();
});
</script>

<template>
  <div class="my-quizzes-container">
    <AppNavbar />

    <main class="container py-4">
      <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h2 class="text-white fw-bold mb-0 text-shadow">Mis Formularios</h2>
          <p class="text-white-50 mb-0">Gestiona tus evaluaciones y encuestas</p>
        </div>
        
        <!-- Desktop: Filters and Button side by side -->
        <div class="d-none d-md-flex gap-3 align-items-center">
          <div class="d-flex gap-2 flex-wrap bg-white p-2 rounded-3 shadow-sm justify-content-end">
            <div class="input-group w-auto">
              <span class="input-group-text bg-light border-0 text-secondary"><font-awesome-icon icon="search" /></span>
              <input v-model="searchQuery" type="text" class="form-control bg-light border-0 text-dark" placeholder="Buscar...">
            </div>
            
            <select v-model="filterType" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="all">Tipos</option>
              <option value="quiz">Quizzes</option>
              <option value="survey">Encuestas</option>
            </select>

            <select v-model="filterStatus" class="form-select bg-light border-0 text-dark w-auto cursor-pointer">
              <option value="all">Estados</option>
              <option value="publico">Público</option>
              <option value="privado">Privado</option>
              <option value="borrador">Borrador</option>
            </select>

            <button 
              @click="filterAnswered = !filterAnswered" 
              class="btn d-flex align-items-center gap-2"
              :class="filterAnswered ? 'btn-success text-white' : 'btn-outline-secondary bg-light border-0'"
              title="Mostrar solo con respuestas"
            >
              <font-awesome-icon :icon="filterAnswered ? 'check-circle' : 'circle'" />
              <span class="d-none d-xl-inline">Respondidos</span>
            </button>



            <div class="btn-group" role="group">
              <button @click="viewMode = 'grid'" class="btn btn-sm" :class="viewMode === 'grid' ? 'btn-primary' : 'btn-outline-secondary'">
                <font-awesome-icon icon="layer-group" />
              </button>
              <button @click="viewMode = 'list'" class="btn btn-sm" :class="viewMode === 'list' ? 'btn-primary' : 'btn-outline-secondary'">
                <font-awesome-icon icon="list" />
              </button>
            </div>
          </div>
          
          <button @click="$router.push('/')" class="btn btn-outline-light rounded-pill px-4 fw-bold">
            <font-awesome-icon icon="arrow-left" class="me-2" />Volver
          </button>
        </div>
      </div>

      <div v-if="isLoading" class="text-center py-5">
        <div class="spinner-border text-white" role="status">
          <span class="visually-hidden">Cargando...</span>
        </div>
      </div>

      <div v-else-if="filteredQuizzes.length === 0" class="text-center py-5 glass-panel rounded-3">
        <div class="text-white-50 mb-3">
          <font-awesome-icon icon="folder-open" class="fs-1 opacity-50" />
        </div>
        <h5 class="text-white">No se encontraron resultados</h5>
        <p class="text-white-50">Intenta cambiar los filtros o crea uno nuevo.</p>
        <div class="d-flex justify-content-center gap-2 mt-3">
            <router-link to="/create-quiz" class="btn btn-light fw-bold rounded-pill px-4"><font-awesome-icon icon="plus" class="me-2" />Crear Quiz</router-link>
            <router-link to="/create-survey" class="btn btn-outline-light fw-bold rounded-pill px-4"><font-awesome-icon icon="poll" class="me-2" />Crear Encuesta</router-link>
        </div>
      </div>

      <div v-else>
        <!-- Grid View -->
        <div v-if="viewMode === 'grid'" class="row g-4">
          <TransitionGroup name="list">
            <div v-for="quiz in paginatedQuizzes" :key="quiz.id" class="col-12 col-md-6 col-lg-4 col-xl-3">
              <div class="card card-quiz h-100 border-0 shadow-sm overflow-hidden">
                <div class="card-header bg-white border-0 pt-3 px-3 d-flex justify-content-between align-items-start">
                  <div class="icon-box rounded-circle d-flex align-items-center justify-content-center" :class="`bg-${getTypeInfo(quiz.type).class}-subtle text-${getTypeInfo(quiz.type).class}`">
                    <font-awesome-icon :icon="getTypeInfo(quiz.type).icon" />
                  </div>
                  <span :class="`badge rounded-pill bg-${getStatusInfo(quiz.status).class}-subtle text-${getStatusInfo(quiz.status).class} border border-${getStatusInfo(quiz.status).class}-subtle`">
                    {{ getStatusInfo(quiz.status).text }}
                  </span>
                </div>
                
                <div class="card-body px-3 pt-2 pb-0">
                  <h5 class="card-title fw-bold text-dark mb-1 text-truncate" :title="quiz.title">{{ quiz.title }}</h5>
                  <p class="text-muted small mb-3">{{ getTypeInfo(quiz.type).text }}</p>
                  
                  <div class="d-flex align-items-center justify-content-between bg-light rounded p-2 mb-3">
                    <div class="d-flex align-items-center gap-2" title="Código de acceso">
                      <font-awesome-icon icon="key" class="text-muted small" />
                      <span class="fw-bold text-dark font-monospace">{{ quiz.code }}</span>
                    </div>
                    <div class="vr opacity-25" v-if="quiz.answered >= 1"></div>
                    <div class="d-flex align-items-center gap-2" title="Respondido por" v-if="quiz.answered >= 1">
                      <font-awesome-icon icon="user" class="text-muted small" />
                      <span class="text-dark small">{{ quiz.answered }}</span>
                    </div>
                    <div class="vr opacity-25"></div>
                    <div class="d-flex align-items-center gap-2" title="Preguntas">
                      <font-awesome-icon icon="list-ol" class="text-muted small" />
                      <span class="text-dark small">{{ quiz.questions_count }} pregs.</span>
                    </div>
                  </div>
                </div>

                <div class="card-footer bg-white border-0 px-3 pb-3 pt-0">
                  <div class="d-grid gap-2">
                    <button @click="handleStartQuiz(quiz)" class="btn btn-primary btn-sm rounded-pill fw-semibold shadow-sm-hover transition-all">
                      <font-awesome-icon icon="play" class="me-1" /> Iniciar
                    </button>
                    <div class="row g-2">
                      <div class="col-6">
                        <button v-if="quiz.type === 'survey'" @click="router.push(`/survey/${quiz.id}/results`)" class="btn btn-outline-success btn-sm w-100 rounded-pill border-0 bg-light-hover">
                          <font-awesome-icon icon="chart-bar" class="fs-5" /> Resultados
                        </button>
                        <button v-else @click="router.push(`/quiz/${quiz.id}/results`)" class="btn btn-outline-info btn-sm w-100 rounded-pill border-0 bg-light-hover">
                          <font-awesome-icon icon="chart-simple" class="fs-5" /> Resultados
                        </button>
                      </div>
                      <div class="col-3">
                        <button class="btn btn-outline-warning btn-sm w-100 rounded-pill border-0 bg-light-hover" @click="editQuiz(quiz.id, quiz.type)">
                          <font-awesome-icon icon="pen" class="fs-5" />
                        </button>
                      </div>
                      <div class="col-3">
                        <button class="btn btn-outline-danger btn-sm w-100 rounded-pill border-0 bg-light-hover" @click.stop="deleteQuiz(quiz.id)">
                          <font-awesome-icon icon="trash" class="fs-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </TransitionGroup>
        </div>

        <!-- List View -->
        <div v-else class="glass-panel rounded-3 overflow-hidden">
          <div class="table-responsive">

            <table class="table table-hover text-white mb-0 align-middle">
              <thead class="bg-transparent border-bottom border-white border-opacity-25">
                <tr>
                  <th class="ps-4 py-3">Título</th>
                  <th class="d-none d-md-table-cell">Tipo</th>
                  <th class="d-none d-md-table-cell">Estado</th>
                  <th class="d-none d-md-table-cell">Código</th>
                  <th class="d-none d-md-table-cell text-center">
                    <span class="d-none d-lg-inline">Respondido</span>
                    <span class="d-lg-none" title="Respondido"><font-awesome-icon icon="user" /></span>
                  </th>
                  <th class="d-none d-md-table-cell text-center">
                    <span class="d-none d-lg-inline">Preguntas</span>
                    <span class="d-lg-none" title="Preguntas"><font-awesome-icon icon="list-ol" /></span>
                  </th>
                  <th class="text-end pe-4 d-none d-md-table-cell">Acciones</th>
                  <th class="d-md-none text-end pe-4"></th>
                </tr>
              </thead>
              <tbody>
                <template v-for="quiz in paginatedQuizzes" :key="quiz.id">
                  <tr class="cursor-pointer" @click="toggleRow(quiz.id)">
                    <td class="ps-4 fw-bold">
                      {{ quiz.title }}
                      <div class="d-md-none small text-gray-50 mt-1">
                        {{ getTypeInfo(quiz.type).text }} • {{ getStatusInfo(quiz.status).text }}
                      </div>
                    </td>
                    <td class="d-none d-md-table-cell">
                      <span :class="`badge rounded-pill bg-${getTypeInfo(quiz.type).class} text-white`">
                          <font-awesome-icon :icon="getTypeInfo(quiz.type).icon" class="me-1" />
                          {{ getTypeInfo(quiz.type).text }}
                      </span>
                    </td>
                    <td class="d-none d-md-table-cell">
                      <span :class="`badge rounded-pill bg-${getStatusInfo(quiz.status).class}-subtle text-${getStatusInfo(quiz.status).class} border border-${getStatusInfo(quiz.status).class}-subtle`">
                        {{ getStatusInfo(quiz.status).text }}
                      </span>
                    </td>
                    <td class="d-none d-md-table-cell font-monospace">{{ quiz.code }}</td>
                    <td class="d-none d-md-table-cell text-center">
                      <span>{{ quiz.answered }}</span>
                    </td>
                    <td class="d-none d-md-table-cell text-center">{{ quiz.questions_count }}</td>
                    <td class="text-end pe-4 d-none d-md-table-cell">
                      <div class="btn-group">
                        <button @click.stop="handleStartQuiz(quiz)" class="btn btn-sm btn-primary rounded-pill me-1" title="Iniciar">
                          <font-awesome-icon icon="play" class="fs-5" />
                        </button>
                        <button v-if="quiz.type === 'survey'" @click.stop="router.push(`/survey/${quiz.id}/results`)" class="btn btn-sm btn-success text-white rounded-pill me-1" title="Resultados">
                          <font-awesome-icon icon="chart-bar" class="fs-5" />
                        </button>
                        <button v-else @click.stop="router.push(`/quiz/${quiz.id}/results`)" class="btn btn-sm btn-info text-white rounded-pill me-1" title="Resultados">
                          <font-awesome-icon icon="chart-simple" class="fs-5" />
                        </button>
                        <button class="btn btn-sm btn-warning text-white rounded-pill me-1" title="Editar" @click.stop="editQuiz(quiz.id, quiz.type)">
                          <font-awesome-icon icon="pen" class="fs-5" />
                        </button>
                        <button class="btn btn-sm btn-danger rounded-pill" title="Eliminar" @click.stop="deleteQuiz(quiz.id)">
                          <font-awesome-icon icon="trash" class="fs-5" />
                        </button>
                      </div>
                    </td>
                    <td class="d-md-none text-end pe-4">
                      <font-awesome-icon :icon="isRowExpanded(quiz.id) ? 'chevron-up' : 'chevron-down'" class="text-white" />
                    </td>
                  </tr>
                  <!-- Expanded Row for Mobile -->
                  <tr v-if="isRowExpanded(quiz.id)" class="d-md-none bg-light">
                    <td colspan="8" class="px-4 py-3">
                      <div class="d-flex flex-column gap-3">
                        <div class="d-flex justify-content-between">
                          <div>
                            <small class="text-muted d-block">Código</small>
                            <span class="font-monospace text-dark">{{ quiz.code }}</span>
                          </div>
                          <div>
                            <small class="text-muted d-block">Respondido</small>
                            <span class="text-dark">{{ quiz.answered }} veces</span>
                          </div>
                          <div>
                            <small class="text-muted d-block">Preguntas</small>
                            <span class="text-dark">{{ quiz.questions_count }}</span>
                          </div>
                        </div>
                        <div class="d-grid gap-2">
                          <button @click="handleStartQuiz(quiz)" class="btn btn-primary btn-sm rounded-pill fw-semibold">
                            <font-awesome-icon icon="play" class="me-1" /> Iniciar
                          </button>
                          <div class="row g-2">
                            <div class="col-6">
                              <button v-if="quiz.type === 'survey'" @click="router.push(`/survey/${quiz.id}/results`)" class="btn btn-outline-success btn-sm w-100 rounded-pill border-0 bg-light text-success">
                                <font-awesome-icon icon="chart-bar" /> Resultados
                              </button>
                              <button v-else @click="router.push(`/quiz/${quiz.id}/results`)" class="btn btn-outline-info btn-sm w-100 rounded-pill border-0 bg-light text-info">
                                <font-awesome-icon icon="chart-simple" /> Resultados
                              </button>
                            </div>
                            <div class="col-3">
                              <button class="btn btn-outline-warning btn-sm w-100 rounded-pill border-0 bg-light text-warning" @click="editQuiz(quiz.id, quiz.type)">
                                <font-awesome-icon icon="pen" />
                              </button>
                            </div>
                            <div class="col-3">
                              <button class="btn btn-outline-danger btn-sm w-100 rounded-pill border-0 bg-light text-danger" @click="deleteQuiz(quiz.id)">
                                <font-awesome-icon icon="trash" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="d-flex justify-content-center mt-4">
          <nav aria-label="Page navigation">
            <ul class="pagination pagination-sm glass-pagination">
              <li class="page-item" :class="{ disabled: currentPage === 1 }">
                <button class="page-link" @click="prevPage" aria-label="Previous">
                  <span aria-hidden="true">&laquo;</span>
                </button>
              </li>
              <li v-for="page in totalPages" :key="page" class="page-item" :class="{ active: currentPage === page }">
                <button class="page-link" @click="setPage(page)">{{ page }}</button>
              </li>
              <li class="page-item" :class="{ disabled: currentPage === totalPages }">
                <button class="page-link" @click="nextPage" aria-label="Next">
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
/* ... existing styles ... */
.my-quizzes-container {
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

.card-quiz {
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  border-radius: 1rem;
}
.card-quiz:hover {
  transform: translateY(-8px);
  box-shadow: 0 15px 30px rgba(0,0,0,0.15) !important;
}

.icon-box {
  width: 40px;
  height: 40px;
}

.bg-light-hover:hover {
  background-color: #f8f9fa;
  border-color: #dee2e6;
}

.shadow-sm-hover:hover {
  box-shadow: 0 4px 10px rgba(0, 131, 176, 0.3);
}

.transition-all {
  transition: all 0.2s ease;
}

/* Custom Colors for Badges */
.bg-success-subtle { background-color: #d1e7dd !important; }
.text-success { color: #0f5132 !important; }

.bg-warning-subtle { background-color: #fff3cd !important; }
.text-warning { color: #664d03 !important; }

.bg-secondary-subtle { background-color: #e2e3e5 !important; }
.text-secondary { color: #41464b !important; }

.bg-danger-subtle { background-color: #f8d7da !important; }
.text-danger { color: #842029 !important; }

.bg-dark-subtle { background-color: #ced4da !important; }
.text-dark { color: #212529 !important; }

/* List Animation */
.list-enter-active,
.list-leave-active {
  transition: all 0.5s ease;
}
.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateY(30px);
}

/* Table Styles */
.table-hover tbody tr:hover {
  background-color: rgba(255, 255, 255, 0.1);
  color: white;
}
.text-danger-hover:hover {
  color: #dc3545 !important;
  background-color: white !important;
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
.bg-light-hover:hover {
  background-color: #e6f4ea; /* fondo ligeramente diferente */
  color: #565656; /* mantener el texto verde */
}
.bg-light-hover:hover .fa {
  color: #313131; /* icono también mantiene el color */
}
</style>
