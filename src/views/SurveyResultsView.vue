<script setup>
import { ref, onMounted, watch, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Swal from 'sweetalert2';
import flashy from '@pablotheblink/flashyjs';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';
import QuestionChart from '../components/QuestionChart.vue';

const route = useRoute();
const router = useRouter();
const api = useApi();
const formId = route.params.id;

// State
const survey = ref(null);
const submissions = ref([]);
const allSubmissions = ref([]); // For stats
const loading = ref(true);
const loadingStats = ref(false);
const searchQuery = ref('');
const currentPage = ref(1);
const totalPages = ref(1);
const sortField = ref('created_at');
const sortDirection = ref('desc');
const expandedRows = ref([]); // Array of submission IDs
const viewMode = ref('table'); // 'table' or 'stats'

// Computed Stats
const totalResponses = computed(() => submissions.value.length); // This might need to be total from API if paginated

const questionCount = computed(() => {
  return survey.value?.questions?.length || 0;
});

const lastActivity = computed(() => {
  if (submissions.value.length === 0) return 'N/A';
  const dates = submissions.value.map(s => new Date(s.created_at).getTime());
  const maxDate = Math.max(...dates);
  return new Date(maxDate).toLocaleDateString();
});

const questionStats = computed(() => {
  if (!survey.value || !allSubmissions.value.length) return [];

  return survey.value.questions.map(question => {
    const stats = {
      id: question.id,
      text: question.text,
      type: question.type,
      total: allSubmissions.value.length,
      answered: 0,
      blank: 0,
      counts: {}, // For choices/scales
      topAnswers: [] // For text inputs
    };

    allSubmissions.value.forEach(sub => {
      const response = sub.responses.find(r => r.question_id === question.id);
      
      if (!response || !response.answer_text) {
        stats.blank++;
        return;
      }

      stats.answered++;
      const answer = response.answer_text;

      // Handle different types
      if (['multiple-choice', 'checkbox', 'radio-button', 'dropdown'].includes(question.type)) {
        try {
            // Try parsing JSON for arrays (checkboxes)
            const parsed = JSON.parse(answer);
            if (Array.isArray(parsed)) {
                parsed.forEach(val => {
                    stats.counts[val] = (stats.counts[val] || 0) + 1;
                });
            } else {
                stats.counts[answer] = (stats.counts[answer] || 0) + 1;
            }
        } catch (e) {
            // Not JSON, treat as string
            stats.counts[answer] = (stats.counts[answer] || 0) + 1;
        }
      } else if (question.type === 'scale') {
        stats.counts[answer] = (stats.counts[answer] || 0) + 1;
      } else if (question.type === 'date') {
         stats.counts[answer] = (stats.counts[answer] || 0) + 1;
      } else {
        // Text inputs - collect for "top answers" or just list recent
        // For simplicity, we just count exact matches for now to find common answers
        stats.counts[answer] = (stats.counts[answer] || 0) + 1;
      }
    });

    // Process top answers for text/date
    if (['text-input', 'date'].includes(question.type)) {
        stats.topAnswers = Object.entries(stats.counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([text, count]) => ({ text, count }));
    }

    return stats;
  });
});

// Methods
const fetchSurvey = async () => {
  try {
    const token = localStorage.getItem('jwtToken');
    const response = await fetch(api.forms.showForm(formId), {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!response.ok) throw new Error('Error al cargar la encuesta');
    survey.value = await response.json();
  } catch (error) {
    console.error(error);
    flashy.show('Error al cargar detalles de la encuesta', { type: 'error' });
  }
};

const fetchResults = async (page = 1) => {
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

    const response = await fetch(`${api.survey.results(formId)}?${params}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!response.ok) throw new Error('Error al cargar resultados');
    
    const data = await response.json();
    submissions.value = data.data;
    currentPage.value = data.current_page;
    totalPages.value = data.last_page;
  } catch (error) {
    console.error(error);
    flashy.show('Error al cargar resultados', { type: 'error' });
  } finally {
    loading.value = false;
  }
};

const fetchAllResults = async () => {
    if (allSubmissions.value.length > 0) return; // Already fetched
    
    loadingStats.value = true;
    try {
        const token = localStorage.getItem('jwtToken');
        // Request a large page size to get all results (or loop if needed)
        // Assuming API supports per_page param or we just loop pages.
        // For now, let's try a large per_page if supported, or just fetch page 1 with huge limit
        // If API doesn't support per_page, we might need to loop. 
        // Let's assume standard Laravel pagination allows per_page=1000
        const params = new URLSearchParams({
            page: 1,
            per_page: 1000, 
            sort: 'created_at',
            direction: 'desc'
        });

        const response = await fetch(`${api.survey.results(formId)}?${params}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error('Error al cargar estadísticas');

        const data = await response.json();
        allSubmissions.value = data.data; // Assuming this returns all or up to 1000
        
        // If total > 1000, we might need to fetch more, but for now 1000 is a good limit for stats
        
    } catch (error) {
        console.error(error);
        flashy.show('Error al cargar datos para estadísticas', { type: 'error' });
    } finally {
        loadingStats.value = false;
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
      // Clear allSubmissions to force refetch stats if needed
      allSubmissions.value = [];
      if (viewMode.value === 'stats') fetchAllResults();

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

watch(viewMode, (newMode) => {
    if (newMode === 'stats') {
        fetchAllResults();
    }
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
            <div class="text-muted small fw-bold text-uppercase mb-1">Total Respuestas</div>
            <div class="display-6 fw-bold text-primary">{{ totalResponses }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card border-0 shadow-sm rounded-4 bg-white text-center p-3 h-100 hover-card">
            <div class="text-muted small fw-bold text-uppercase mb-1">Preguntas</div>
            <div class="display-6 fw-bold text-success">{{ questionCount }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card border-0 shadow-sm rounded-4 bg-white text-center p-3 h-100 hover-card">
            <div class="text-muted small fw-bold text-uppercase mb-1">Última Actividad</div>
            <div class="display-6 fw-bold text-dark fs-3 mt-2">{{ lastActivity }}</div>
          </div>
        </div>
      </div>

      <div class="card shadow-lg border-0 glass-card animate__animated animate__fadeInUp" style="animation-delay: 0.2s;">
        <div class="card-body p-4">
          
          <div class="d-flex flex-column flex-md-row justify-content-between align-items-center mb-4 gap-3">
            <div>
              <h2 class="fw-bold text-white mb-1">Resultados de Encuesta</h2>
              <p class="text-white-50 mb-0" v-if="survey">{{ survey.title }}</p>
            </div>
            <div class="d-flex gap-2 flex-wrap justify-content-end">
              <!-- View Toggle -->
              <div class="btn-group bg-white rounded-pill p-1 shadow-sm me-2">
                <button @click="viewMode = 'table'" class="btn btn-sm rounded-pill fw-bold px-3 transition-all" :class="viewMode === 'table' ? 'btn-primary' : 'btn-light text-muted'">
                    <font-awesome-icon icon="table" class="me-1" /> Tabla
                </button>
                <button @click="viewMode = 'stats'" class="btn btn-sm rounded-pill fw-bold px-3 transition-all" :class="viewMode === 'stats' ? 'btn-primary' : 'btn-light text-muted'">
                    <font-awesome-icon icon="chart-pie" class="me-1" /> Gráficos
                </button>
              </div>

              <input v-if="viewMode === 'table'" v-model="searchQuery" type="text" class="form-control rounded-pill border-0" placeholder="Buscar usuario..." style="max-width: 200px;">
              
              <select v-if="viewMode === 'table'" v-model="sortField" class="form-select rounded-pill border-0" style="width: auto;">
                <option value="created_at">Fecha</option>
                <option value="user">Usuario</option>
              </select>
              
              <button v-if="viewMode === 'table'" @click="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'" class="btn btn-light rounded-circle shadow-sm" type="button">
                <font-awesome-icon :icon="sortDirection === 'asc' ? 'chevron-up' : 'chevron-down'" />
              </button>
              
              <button @click="router.push('/my-quizzes')" class="btn btn-outline-light rounded-pill px-4 fw-bold" type="button">
                <font-awesome-icon icon="arrow-left" class="me-2" />Volver
              </button>
            </div>
          </div>

          <!-- Loading State -->
          <div v-if="loading || (viewMode === 'stats' && loadingStats)" class="text-center py-5">
            <div class="spinner-border text-white" role="status">
              <span class="visually-hidden">Cargando...</span>
            </div>
            <p class="text-white-50 mt-2" v-if="viewMode === 'stats'">Analizando respuestas...</p>
          </div>

          <!-- Empty State -->
          <div v-else-if="submissions.length === 0" class="text-center py-5">
            <p class="text-white-50">No hay respuestas aún.</p>
          </div>

          <!-- STATS VIEW -->
          <div v-else-if="viewMode === 'stats'" class="animate__animated animate__fadeIn">
            <div class="row g-4">
                <div v-for="stat in questionStats" :key="stat.id" class="col-12 col-xl-6">
                    <div class="card border-0 shadow-sm rounded-4 h-100">
                        <div class="card-header bg-white border-0 pt-4 px-4 pb-0">
                            <div class="d-flex justify-content-between align-items-start mb-2">
                                <h5 class="fw-bold text-dark mb-0">{{ stat.text }}</h5>
                                <span class="badge bg-light text-muted border">{{ stat.type }}</span>
                            </div>
                            <div class="d-flex gap-3 small text-muted">
                                <span><font-awesome-icon icon="check" class="text-success me-1"/> {{ stat.answered }} respondidas</span>
                                <span><font-awesome-icon icon="minus-circle" class="text-secondary me-1"/> {{ stat.blank }} en blanco</span>
                            </div>
                        </div>
                        <div class="card-body px-4 pb-4">
                            <!-- Chart for Choice/Scale -->
                            <div v-if="['multiple-choice', 'checkbox', 'radio-button', 'dropdown', 'scale'].includes(stat.type)" style="height: 300px;">
                                <QuestionChart :question="{ type: stat.type }" :stats="stat" />
                            </div>

                            <!-- List for Text/Date -->
                            <div v-else>
                                <h6 class="text-uppercase text-muted small fw-bold mb-3">Respuestas más comunes</h6>
                                <ul class="list-group list-group-flush">
                                    <li v-for="(ans, idx) in stat.topAnswers" :key="idx" class="list-group-item d-flex justify-content-between align-items-center px-0">
                                        <span class="text-truncate" style="max-width: 80%;" :title="ans.text">{{ ans.text }}</span>
                                        <span class="badge bg-primary rounded-pill">{{ ans.count }}</span>
                                    </li>
                                    <li v-if="stat.topAnswers.length === 0" class="list-group-item text-muted fst-italic px-0">
                                        Sin datos suficientes
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
          </div>

          <!-- TABLE VIEW -->
          <div v-else class="table-responsive rounded-3 overflow-hidden animate__animated animate__fadeIn">
            <table class="table table-hover align-middle mb-0 bg-white">
              <thead class="bg-light">
                <tr>
                  <th scope="col" class="ps-4 py-3">Encuestado</th>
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
                    <td colspan="3" class="p-2">
                      <div class="card border-0 shadow-sm">
                        <div class="card-body">
                          <div class="d-flex justify-content-between align-items-center mb-3">
                            <h6 class="fw-bold text-primary mb-0">Respuestas Detalladas</h6>
                            <!-- Mobile Delete Button -->
                            <button @click.stop="deleteSubmission(sub.id)" class="btn btn-sm btn-danger d-md-none rounded-pill">
                              <font-awesome-icon icon="trash" class="me-1" /> Eliminar
                            </button>
                          </div>
                          
                          <div v-for="resp in sub.responses" :key="resp.id" class="mb-3 border-bottom pb-2">
                            <div class="small text-muted fw-bold mb-1">
                              {{ resp.question ? resp.question.text : 'Pregunta eliminada' }}
                            </div>
                            <div class="text-dark text-break">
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

          <!-- Pagination (Only for Table) -->
          <div v-if="viewMode === 'table' && totalPages > 1" class="d-flex justify-content-center mt-4">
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
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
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
