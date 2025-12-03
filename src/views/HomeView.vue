<script setup>
import { ref, onMounted, getCurrentInstance, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import Chart from 'chart.js/auto';
import { Modal } from 'bootstrap';
import flashy from '@pablotheblink/flashyjs';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { useApi } from '../composables/useApi';
import AppNavbar from '../components/AppNavbar.vue';

const router = useRouter();
const { proxy } = getCurrentInstance();
const api = useApi();

// State
const isLoggedIn = ref(false);
const userName = ref('Invitado');
const gameCode = ref('');
let joinGameModalInstance = null;
const recentActivity = ref([]);
const loadingActivity = ref(true);
const showActivity = ref(true);
const statistics = ref({
  totalForms: 0,
  totalResponses: 0,
  quizCount: 0,
  surveyCount: 0,
  averageScore: 0
});
const loadingStats = ref(true);
let chartInstance = null;

// Methods
const checkAuth = () => {
  const token = localStorage.getItem('jwtToken');
  const storedName = localStorage.getItem('userName');

  if (token && storedName) {
    isLoggedIn.value = true;
    userName.value = storedName;
  } else {
    isLoggedIn.value = false;
    userName.value = 'Invitado';
  }
};

const handleLogout = () => {
  localStorage.removeItem('jwtToken');
  localStorage.removeItem('userName');
  isLoggedIn.value = false;
  userName.value = 'Invitado';
  router.push('/login');
};

const requireAuth = (actionName) => {
  if (!isLoggedIn.value) {
    flashy(`Debes iniciar sesión para ${actionName}`, { type: 'warning', position: 'top-right' });
    return false;
  }
  return true;
};

const handleCreateQuiz = () => {
  if (requireAuth('crear un quiz')) {
    router.push('/create-quiz');
  }
};

const handleCreateSurvey = () => {
  if (requireAuth('crear una encuesta')) {
    router.push('/create-survey');
  }
};

const handleMyQuizzes = () => {
  if (requireAuth('ver tus quizzes')) {
    router.push('/my-submissions');
  }
};

const handleResults = () => {
  if (requireAuth('ver resultados')) {
    router.push('/my-quizzes');
  }
};

const openJoinModal = () => {
  const modalEl = document.getElementById('joinGameModal');
  if (modalEl) {
    joinGameModalInstance = new Modal(modalEl);
    joinGameModalInstance.show();
  }
};

const handleJoinGame = async () => {
  if (!gameCode.value.trim()) {
    flashy('Por favor, ingresa un código.', { type: 'warning', position: 'top-right' });
    return;
  }

  const code = gameCode.value.trim();
  const token = localStorage.getItem('jwtToken');

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const response = await fetch(api.forms.permissionResolve(code), {
      headers: headers
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Error al verificar el código');
    }

    if (data.status === 'permitted') {
        if (joinGameModalInstance) {
            joinGameModalInstance.hide();
        }
        if (data.type === 'quiz') {
            router.push(`/take-quiz/${code}`);
        } else {
            router.push(`/take/${code}`);
        }
    } else if (data.status === 'ya respondido') {
        flashy(`Ya respondiste este ${data.type === 'quiz' ? 'quiz' : 'formulario'}`, { type: 'info' });
    } else {
        flashy('Estado desconocido del formulario', { type: 'warning' });
    }

  } catch (error) {
    console.error(error);
    flashy(error.message, { type: 'error', position: 'top-right' });
  }
};

const fetchRecentActivity = async () => {
  if (!isLoggedIn.value) {
      loadingActivity.value = false;
      return;
  }
  
  try {
      const token = localStorage.getItem('jwtToken');
      const response = await fetch(api.forms.recentActivity, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
          recentActivity.value = await response.json();
      }
  } catch (error) {
      console.error('Error fetching recent activity:', error);
  } finally {
      loadingActivity.value = false;
  }
};

const timeAgo = (date) => {
    return formatDistanceToNow(new Date(date), { addSuffix: true, locale: es });
};

const toggleActivity = () => {
  showActivity.value = !showActivity.value;
};

const fetchStatistics = async () => {
  if (!isLoggedIn.value) {
    loadingStats.value = false;
    return;
  }
  
  try {
    const token = localStorage.getItem('jwtToken');
    const response = await fetch(api.forms.myFormsResume, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const data = await response.json();
      const forms = data.data || [];
      
      statistics.value.totalForms = forms.length;
      statistics.value.quizCount = forms.filter(f => f.type === 'quiz').length;
      statistics.value.surveyCount = forms.filter(f => f.type === 'survey').length;
      statistics.value.totalResponses = forms.reduce((sum, f) => sum + (f.answered || 0), 0);
      
      // Calculate average score from recent activity
      if (recentActivity.value.length > 0) {
        const quizActivities = recentActivity.value.filter(a => a.form_type === 'quiz' && a.max_score > 0);
        if (quizActivities.length > 0) {
          const totalPercentage = quizActivities.reduce((sum, a) => {
            return sum + ((a.score / a.max_score) * 100);
          }, 0);
          statistics.value.averageScore = Math.round(totalPercentage / quizActivities.length);
        }
      }
      
      updateChart();
    }
  } catch (error) {
    console.error('Error fetching statistics:', error);
  } finally {
    loadingStats.value = false;
  }
};

const initChart = () => {
  const ctx = document.getElementById('dashboardChart');
  if (ctx) {
    chartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Quizzes', 'Encuestas'],
        datasets: [{
          label: 'Mis Creaciones',
          data: [1, 1], // datos iniciales
          backgroundColor: ['#00b4db', '#0083b0'],
          borderWidth: 0,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { padding: 15, font: { size: 12 } }
          }
        }
      }
    });
  } else {
    console.warn('No se encontró canvas con id "dashboardChart"');
  }
};


const updateChart = () => {
  if (chartInstance) {
    chartInstance.data.datasets[0].data = [
      statistics.value.quizCount,
      statistics.value.surveyCount
    ];
    chartInstance.update();
  }
};

onMounted(async () => {
  checkAuth();
  await fetchRecentActivity();
  await fetchStatistics();
  // Usar nextTick para asegurar que el DOM esté renderizado
  await nextTick();
  initChart();
});
</script>

<template>
  <div class="home-container">
    <AppNavbar />

    <main class="container py-4">
      <div class="row g-4">
        <div class="col-lg-8">
          <div class="card p-4 mb-4">
            <h4>Panel de control</h4>
            <p class="text-muted">Selecciona una acción</p>

            <div class="d-flex flex-wrap gap-2 mb-3">
<button 
  @click="handleCreateQuiz" 
  class="btn btn-kahoot rounded-pill shadow-sm fw-bold text-white"
>
  <font-awesome-icon icon="gamepad" class="me-2" /> Crear Quiz
</button>

              <button @click="handleCreateSurvey" class="btn btn-primary btn-animated rounded-pill shadow-sm fw-bold text-white">
                <font-awesome-icon icon="poll" class="me-2" /> Crear Encuesta
              </button>
              <button type="button" class="btn btn-info btn-animated rounded-pill shadow-sm fw-bold text-white" @click="openJoinModal">
                <font-awesome-icon icon="right-to-bracket" class="me-2" /> Unirse
              </button>

              <button @click="handleMyQuizzes" class="btn btn-warning btn-animated rounded-pill shadow-sm fw-bold">
                <font-awesome-icon icon="eye" class="me-2" /> Mis Envíos
              </button>
              <button @click="handleResults" class="btn btn-success btn-animated rounded-pill shadow-sm fw-bold">
                <font-awesome-icon icon="chart-simple" class="me-2" /> Resultados
              </button>
            </div>
          </div>
          
          <div class="card p-4">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h5 class="mb-0 fw-bold text-primary">
                <font-awesome-icon icon="history" class="me-2" />Actividad Reciente
              </h5>
              <button @click="toggleActivity" class="btn btn-sm btn-outline-primary rounded-pill">
                <font-awesome-icon :icon="showActivity ? 'chevron-up' : 'chevron-down'" />
                {{ showActivity ? 'Ocultar' : 'Mostrar' }}
              </button>
            </div>
            
            <div v-show="showActivity" class="activity-content">
              <div v-if="loadingActivity" class="text-center py-4">
                  <div class="spinner-border text-primary" role="status">
                      <span class="visually-hidden">Cargando...</span>
                  </div>
              </div>

              <div v-else-if="recentActivity.length === 0" class="text-center py-4 text-muted">
                  No hay actividad reciente.
              </div>

              <div v-else class="row g-3">
                  <div v-for="item in recentActivity" :key="item.id" class="col-md-6 col-lg-3">
                      <div class="card h-100 border-0 shadow-sm activity-card position-relative overflow-hidden">
                          <!-- Gold Medal for Perfect Score -->
                          <div v-if="item.is_perfect" class="position-absolute top-0 end-0 p-2">
                              <font-awesome-icon icon="trophy" class="text-warning fs-4 animate__animated animate__rubberBand" title="¡Puntaje Perfecto!" />
                          </div>

                          <div class="card-body">
                              <div class="d-flex align-items-center mb-2">
                                  <div class="rounded-circle p-2 me-2" :class="item.form_type === 'quiz' ? 'bg-primary-subtle text-primary' : 'bg-info-subtle text-info'">
                                      <font-awesome-icon :icon="item.form_type === 'quiz' ? 'gamepad' : 'poll'" />
                                  </div>
                                  <small class="text-uppercase fw-bold text-muted" style="font-size: 0.7rem;">{{ item.form_type === 'survey' ? 'ENCUESTA' : 'QUIZ' }}</small>
                              </div>
                              
                              <h6 class="card-title fw-bold text-truncate mb-1" :title="item.form_title">{{ item.form_title }}</h6>
                              <p class="card-text small text-muted mb-2">
                                  <font-awesome-icon icon="calendar" class="me-1" /> {{ timeAgo(item.created_at) }}
                              </p>

                              <div v-if="item.form_type === 'quiz'" class="mt-3">
                                  <div class="d-flex justify-content-between align-items-center">
                                      <span class="small fw-bold text-muted">Puntaje</span>
                                      <span class="badge rounded-pill" :class="item.is_perfect ? 'bg-warning text-dark' : (item.score >= item.max_score * 0.6 ? 'bg-success' : 'bg-danger')">
                                          {{ item.score }} / {{ item.max_score }}
                                      </span>
                                  </div>
                                  <div class="progress mt-1" style="height: 4px;">
                                      <div class="progress-bar" :class="item.is_perfect ? 'bg-warning' : (item.score >= item.max_score * 0.6 ? 'bg-success' : 'bg-danger')" role="progressbar" :style="{ width: (item.max_score > 0 ? (item.score / item.max_score) * 100 : 0) + '%' }"></div>
                                  </div>
                              </div>
                              <div v-else class="mt-3">
                                  <span class="badge bg-light text-dark border">Completada</span>
                              </div>
                          </div>
                      </div>
                </div>
            </div>
            </div>
          </div>
        </div>
        <div class="col-lg-4">
          <div class="card p-3">
            <h5 class="fw-bold text-primary mb-3">
              <font-awesome-icon icon="chart-line" class="me-2" />Estadísticas Rápidas
            </h5>
            
            <div v-if="loadingStats" class="text-center py-4">
              <div class="spinner-border spinner-border-sm text-primary" role="status">
                <span class="visually-hidden">Cargando...</span>
              </div>
            </div>
            
            <div v-else>
              <!-- Total Forms -->
              <div class="mb-3 p-2 rounded bg-light">
                <div class="small text-muted mb-1">Total Formularios</div>
                <div class="h4 mb-0 text-primary fw-bold">{{ statistics.totalForms }}</div>
              </div>
              
              <!-- Total Responses -->
              <div class="mb-3 p-2 rounded bg-light">
                <div class="small text-muted mb-1">Total Respuestas</div>
                <div class="h4 mb-0 text-success fw-bold">{{ statistics.totalResponses }}</div>
              </div>
              
              <!-- Average Score -->
              <div v-if="statistics.averageScore > 0" class="mb-3 p-2 rounded bg-light">
                <div class="small text-muted mb-1">Promedio en Quizzes</div>
                <div class="h4 mb-0 fw-bold" :class="statistics.averageScore >= 60 ? 'text-success' : 'text-warning'">
                  {{ statistics.averageScore }}%
                </div>
              </div>
              
              <!-- Chart -->
              <div class="my-3" style="height: 180px;">
                  <canvas id="dashboardChart"></canvas>
              </div>
              
              <!-- Distribution -->
              <div class="mt-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <div class="d-flex align-items-center">
                    <div class="rounded-circle me-2" style="width: 12px; height: 12px; background-color: #00b4db;"></div>
                    <span class="small">Quizzes</span>
                  </div>
                  <span class="badge bg-primary">{{ statistics.quizCount }}</span>
                </div>
                <div class="d-flex justify-content-between align-items-center">
                  <div class="d-flex align-items-center">
                    <div class="rounded-circle me-2" style="width: 12px; height: 12px; background-color: #0083b0;"></div>
                    <span class="small">Encuestas</span>
                  </div>
                  <span class="badge bg-info">{{ statistics.surveyCount }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Modal: Unirse a un juego -->
    <div class="modal fade" id="joinGameModal" tabindex="-1" aria-labelledby="joinGameLabel" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content join-modal border-0 shadow-lg" style="border-radius: 1rem; overflow: hidden;">
          <div class="modal-header border-0 pb-0 d-flex justify-content-center position-relative pt-4">
            <div class="icon-circle bg-primary bg-opacity-10 text-primary rounded-circle d-flex align-items-center justify-content-center mb-2 gap-2 animate-bounce-slow" style="width: 80px; height: 60px; border-radius: 2rem !important;">
              <font-awesome-icon icon="gamepad" class="fs-2" />
              <font-awesome-icon icon="poll" class="fs-2" />
            </div>
            <button type="button" class="btn-close position-absolute top-0 end-0 m-3" data-bs-dismiss="modal" aria-label="Cerrar"></button>
          </div>

          <div class="modal-body text-center px-4 px-md-5 pb-4">
            <h4 class="fw-bold text-dark mb-2">Unirse a un Juego</h4>
            <p class="text-muted mb-4 small">Introduce el código único proporcionado por el organizador.</p>
            
            <div class="form-floating mb-3">
              <input 
                v-model="gameCode" 
                type="text" 
                class="form-control form-control-lg border bg-light fw-bold text-center text-primary text-uppercase letter-spacing-2 shadow-sm" 
                id="gameCodeInput" 
                placeholder="Código del juego"
                style="letter-spacing: 2px;"
              >
              <label for="gameCodeInput" class="text-center w-100">CÓDIGO DE ACCESO</label>
            </div>
          </div>

          <div class="modal-footer border-0 pt-0 pb-4 px-4 px-md-5 d-flex flex-column flex-md-row gap-2">
            <button type="button" class="btn btn-outline-secondary w-100 w-md-auto flex-md-grow-1 rounded-pill fw-bold order-2 order-md-1" data-bs-dismiss="modal">Cancelar</button>
            <button type="button" class="btn btn-primary btn-lg w-100 w-md-auto flex-md-grow-1 rounded-pill fw-bold shadow-sm btn-animated order-1 order-md-2" @click="handleJoinGame">
              Unirse Ahora <font-awesome-icon icon="arrow-right" class="ms-2" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * TEMA: Azul Cristalino
*/

.home-container {
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
  color: #333;
  min-height: 100vh;
  padding-bottom: 2rem;
}

.avatar {
  width: 40px;
  height: 40px;
  background-color: #005f7e; 
  font-weight: 600;
  font-size: 1.1rem;
  text-decoration: none;
  cursor: pointer;
}
.dropdown-menu {
    border-radius: 0.75rem;
    border: none;
    box-shadow: 0 5px 25px rgba(0,0,0,0.1);
}

.card {
  border-radius: 1rem;
  border: none;
  background-color: #fff;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
}

.btn-primary {
    border-color: #00b4db;
}
.btn-primary:hover {
    background-color: #0083b0;
    border-color: #0083b0;
}

.btn-animated {
  transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.btn-animated:hover {
  transform: translateY(-3px) scale(1.02);
  box-shadow: 0 10px 20px rgba(0,0,0,0.15) !important;
}

.btn-animated:active {
  transform: translateY(-1px) scale(0.98);
}

.join-modal .modal-content {
    border-radius: 1.5rem;
    border: none;
    box-shadow: 0 15px 40px rgba(0,0,0,0.2);
}
.join-modal .modal-header {
    border-bottom: none;
}
.join-modal .modal-footer {
    border-top: none;
}

.animate-bounce-slow {
  animation: bounce-slow 2s infinite;
}

@keyframes bounce-slow {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-5px);
  }
}

.activity-card {
    transition: transform 0.3s ease, box-shadow 0.3s ease;
    background: #f8f9fa;
}
.activity-card:hover {
    transform: translateY(-5px);
    box-shadow: 0 10px 20px rgba(0,0,0,0.1) !important;
    background: #fff;
}
.custom-modal-body {
  padding: 1rem !important;        /* reduce padding general */
  padding-top: 0.75rem !important; /* opcional */
  padding-bottom: 0.75rem !important; /* opcional */
}
.btn-kahoot {
  background-color: #7925d3 !important; /* púrpura estilo kahoot */
  border: none !important;
  padding: 0.7rem 1.5rem;
  font-size: 1rem;
  transition: all 0.25s ease-in-out;
}

/* Hover */
.btn-kahoot:hover {
  background-color: #6a20bb !important; /* un poco más oscuro */
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(121, 37, 211, 0.25);
}

/* Active (click) */
.btn-kahoot:active {
  background-color: #5b1ca4 !important;
  transform: translateY(0);
  box-shadow: 0 3px 10px rgba(121, 37, 211, 0.2);
}

</style>
