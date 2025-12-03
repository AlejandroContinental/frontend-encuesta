<script setup>
import { ref, onMounted, watch, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Swal from 'sweetalert2';
import flashy from '@pablotheblink/flashyjs';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const route = useRoute();
const router = useRouter();
const api = useApi();
const formId = route.params.id;

// State
const survey = ref(null);
const submissions = ref([]);
const loading = ref(true);
const searchQuery = ref('');
const currentPage = ref(1);
const totalPages = ref(1);
const sortField = ref('created_at');
const sortDirection = ref('desc');
const expandedRows = ref([]); // Array of submission IDs

// Computed Stats
const averageScore = computed(() => {
  if (submissions.value.length === 0) return 0;
  const total = submissions.value.reduce((sum, sub) => sum + (sub.score || 0), 0);
  return Math.round(total / submissions.value.length);
});

const maxPossibleScore = computed(() => {
  if (submissions.value.length === 0) return 0;
  return submissions.value[0].max_score || 0;
});

const highestScore = computed(() => {
  if (submissions.value.length === 0) return 0;
  return Math.max(...submissions.value.map(s => s.score || 0));
});

// Methods
const fetchSurvey = async () => {
  try {
    const token = localStorage.getItem('jwtToken');
    const response = await fetch(api.forms.showForm(formId), {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!response.ok) throw new Error('Error al cargar el quiz');
    survey.value = await response.json();
  } catch (error) {
    console.error(error);
    flashy('Error al cargar detalles del quiz', { type: 'error' });
  }
};

const fetchResults = async (page = 1) => {
  // Only show full loading spinner if we don't have data yet
  if (submissions.value.length === 0) {
    loading.value = true;
  }
  
  try {
    const token = localStorage.getItem('jwtToken');
    const params = new URLSearchParams({
      page: page,
      sort: sortField.value,
      direction: sortDirection.value,
    });
    if (searchQuery.value) params.append('search', searchQuery.value);

    // Updated endpoint to QuizController
    const response = await fetch(`${api.quiz.results(formId)}?${params}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!response.ok) throw new Error('Error al cargar resultados');
    
    const data = await response.json();
    submissions.value = data.data;
    currentPage.value = data.current_page;
    totalPages.value = data.last_page;
  } catch (error) {
    console.error(error);
    flashy('Error al cargar resultados', { type: 'error' });
  } finally {
    loading.value = false;
  }
};

const toggleRow = (id) => {
  if (expandedRows.value.includes(id)) {
    expandedRows.value = expandedRows.value.filter(rowId => rowId !== id);
  } else {
    expandedRows.value.push(id);
  }
};

const getAnswerDisplay = (response) => {
  if (!response.answer_text) return 'Sin respuesta';
  
  if (response.answer_text.includes('http') && response.answer_text.includes('storage')) {
      const fileName = response.answer_text.split('/').pop();
      return {
          type: 'file',
          url: response.answer_text,
          name: fileName
      };
  }

  try {
      const parsed = JSON.parse(response.answer_text);
      if (Array.isArray(parsed)) return parsed.join(', ');
      return response.answer_text;
  } catch (e) {
      return response.answer_text;
  }
};

const formatDate = (dateString) => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleString();
};

const deleteSubmission = async (id) => {
  const result = await Swal.fire({
    title: '¿Estás seguro?',
    text: "Esta acción no se puede deshacer",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#d33',
    cancelButtonColor: '#3085d6',
    confirmButtonText: 'Sí, eliminar',
    cancelButtonText: 'Cancelar'
  });

  if (result.isConfirmed) {
    try {
      const token = localStorage.getItem('jwtToken');
      const response = await fetch(`${api.apiUrl}/submission/${id}`, {
        method: 'DELETE',
        headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Error al eliminar');
      }

      flashy('Respuesta eliminada', { type: 'success' });
      fetchResults(currentPage.value);
    } catch (error) {
      console.error(error);
      flashy('Error al eliminar la respuesta', { type: 'error' });
    }
  }
};

// Watchers
watch([searchQuery, sortField, sortDirection], () => {
  fetchResults(1);
});

onMounted(() => {
  fetchSurvey();
  fetchResults();
});
</script>

<template>
  <div class="results-container">
    <AppNavbar />

    <main class="container py-4">
      
      <!-- Stats Cards -->
      <div class="row g-4 mb-4 animate__animated animate__fadeInUp" v-if="!loading && submissions.length > 0">
        <div class="col-md-4">
          <div class="card border-0 shadow-sm rounded-4 bg-white text-center p-3 h-100 hover-card">
            <div class="text-muted small fw-bold text-uppercase mb-1">Promedio</div>
            <div class="display-6 fw-bold text-primary">{{ averageScore }} <span class="fs-6 text-muted">/ {{ maxPossibleScore }}</span></div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card border-0 shadow-sm rounded-4 bg-white text-center p-3 h-100 hover-card">
            <div class="text-muted small fw-bold text-uppercase mb-1">Puntaje Más Alto</div>
            <div class="display-6 fw-bold text-success">{{ highestScore }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card border-0 shadow-sm rounded-4 bg-white text-center p-3 h-100 hover-card">
            <div class="text-muted small fw-bold text-uppercase mb-1">Participantes</div>
            <div class="display-6 fw-bold text-dark">{{ submissions.length }}</div>
          </div>
        </div>
      </div>

      <div class="card shadow-lg border-0 glass-card animate__animated animate__fadeInUp" style="animation-delay: 0.2s;">
        <div class="card-body p-4">
          
          <div class="d-flex flex-column flex-md-row justify-content-between align-items-center mb-4 gap-3">
            <div>
              <h2 class="fw-bold text-white mb-1">Resultados del Quiz</h2>
              <p class="text-white-50 mb-0" v-if="survey">{{ survey.title }}</p>
            </div>
            <div class="d-flex gap-2 flex-wrap justify-content-end">
              <input v-model="searchQuery" type="text" class="form-control rounded-pill border-0" placeholder="Buscar jugador..." style="max-width: 200px;">
              
              <select v-model="sortField" class="form-select rounded-pill border-0" style="width: auto;">
                <option value="created_at">Fecha</option>
                <option value="user">Jugador</option>
                <option value="score">Puntaje</option>
              </select>
              
              <button @click="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'" class="btn btn-light rounded-circle shadow-sm" type="button">
                <font-awesome-icon :icon="sortDirection === 'asc' ? 'chevron-up' : 'chevron-down'" />
              </button>
              
              <button @click="router.push('/my-quizzes')" class="btn btn-outline-light rounded-pill px-4 fw-bold" type="button">
                <font-awesome-icon icon="arrow-left" class="me-2" />Volver
              </button>
            </div>
          </div>

          <div v-if="loading" class="text-center py-5">
            <div class="spinner-border text-white" role="status">
              <span class="visually-hidden">Cargando...</span>
            </div>
          </div>

          <div v-else-if="submissions.length === 0" class="text-center py-5">
            <p class="text-white-50">No hay jugadores aún.</p>
          </div>

          <div v-else class="table-responsive rounded-3 overflow-hidden">
            <table class="table table-hover align-middle mb-0 bg-white">
              <thead class="bg-light">
                <tr>
                  <th scope="col" class="ps-4 py-3">Jugador</th>
                  <th scope="col" class="py-3 text-center">Puntaje</th>
                  <th scope="col" class="py-3">Fecha</th>
                  <th scope="col" class="text-end pe-4 py-3 d-none d-md-table-cell">Acciones</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="(sub, index) in submissions" :key="sub.id">
                  <tr class="cursor-pointer animate__animated animate__fadeIn" :style="{ animationDelay: `${index * 0.05}s` }" @click="toggleRow(sub.id)">
                    <td class="ps-4 fw-bold text-primary">
                      {{ sub.user ? sub.user.name : 'Invitado' }}
                    </td>
                    <td class="text-center">
                      <span class="badge rounded-pill fs-6" :class="sub.score >= (sub.max_score * 0.6) ? 'bg-success' : 'bg-warning text-dark'">
                        {{ sub.score }} / {{ sub.max_score }}
                      </span>
                    </td>
                    <td class="text-muted small">
                      {{ formatDate(sub.created_at) }}
                    </td>
                    <td class="text-end pe-4 d-none d-md-table-cell">
                      <button @click.stop="toggleRow(sub.id)" class="btn btn-sm btn-light text-primary me-2 rounded-circle">
                        <font-awesome-icon :icon="expandedRows.includes(sub.id) ? 'chevron-up' : 'chevron-down'" />
                      </button>
                      <button @click.stop="deleteSubmission(sub.id)" class="btn btn-sm btn-light text-danger rounded-circle">
                        <font-awesome-icon icon="trash" />
                      </button>
                    </td>
                  </tr>
                  
                  <!-- Expanded Details -->
                  <tr v-if="expandedRows.includes(sub.id)" class="bg-light animate__animated animate__fadeIn">
                    <td colspan="4" class="p-2">
                      <div class="card border-0 shadow-sm">
                        <div class="card-body">
                          <div class="d-flex justify-content-between align-items-center mb-3">
                            <h6 class="fw-bold text-primary mb-0">Detalle de Respuestas</h6>
                            <!-- Mobile Delete Button -->
                            <button @click.stop="deleteSubmission(sub.id)" class="btn btn-sm btn-danger d-md-none rounded-pill">
                              <font-awesome-icon icon="trash" class="me-1" /> Eliminar
                            </button>
                          </div>
                          
                          <div v-for="resp in sub.responses" :key="resp.id" class="mb-3 border-bottom pb-2">
                            <div class="d-flex flex-column flex-md-row justify-content-between align-items-start">
                                <div class="small text-muted fw-bold mb-2 mb-md-0 text-break pe-2">
                                {{ resp.question ? resp.question.text : 'Pregunta eliminada' }}
                                </div>
                                <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                                  <span class="badge" :class="resp.is_correct ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'">
                                    <font-awesome-icon :icon="resp.is_correct ? 'check' : 'times'" class="me-1" />
                                    {{ resp.is_correct ? 'Correcto' : 'Incorrecto' }}
                                  </span>
                                  <span class="fw-bold text-dark small text-nowrap">+{{ resp.score }} pts</span>
                                </div>
                            </div>
                            <div class="text-dark mt-1 text-break">
                              <template v-if="getAnswerDisplay(resp).type === 'file'">
                                <a :href="getAnswerDisplay(resp).url" target="_blank" class="btn btn-sm btn-outline-primary">
                                  <font-awesome-icon icon="cloud-download-alt" class="me-1" />
                                  {{ getAnswerDisplay(resp).name }}
                                </a>
                              </template>
                              <template v-else>
                                {{ getAnswerDisplay(resp) }}
                              </template>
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

          <!-- Pagination -->
          <div v-if="totalPages > 1" class="d-flex justify-content-center mt-4">
            <nav>
              <ul class="pagination">
                <li class="page-item" :class="{ disabled: currentPage === 1 }">
                  <button class="page-link rounded-start-pill" @click="fetchResults(currentPage - 1)">Anterior</button>
                </li>
                <li class="page-item disabled">
                  <span class="page-link">{{ currentPage }} de {{ totalPages }}</span>
                </li>
                <li class="page-item" :class="{ disabled: currentPage === totalPages }">
                  <button class="page-link rounded-end-pill" @click="fetchResults(currentPage + 1)">Siguiente</button>
                </li>
              </ul>
            </nav>
          </div>

        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.results-container {
  font-family: 'Montserrat', sans-serif;
  background: linear-gradient(135deg, #46178f 0%, #864cbf 100%);
  min-height: 100vh;
}

.glass-card {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 1rem;
}

.cursor-pointer {
  cursor: pointer;
}

.hover-card {
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}
.hover-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 10px 20px rgba(0,0,0,0.1) !important;
}
</style>
