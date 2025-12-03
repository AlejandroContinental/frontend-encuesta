<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import AppNavbar from '../components/AppNavbar.vue';
import { useApi } from '../composables/useApi';

const router = useRouter();
const api = useApi();
const user = ref(null);
const isLoading = ref(true);

const formatDate = (dateString) => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

const fetchUserProfile = async () => {
  const token = localStorage.getItem('jwtToken');
  if (!token) {
    router.push('/login');
    return;
  }

  try {
    const response = await fetch(`${api.baseUrl}/api/auth/me`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json'
      }
    });

    if (!response.ok) throw new Error('Error al cargar perfil');

    user.value = await response.json();
  } catch (error) {
    console.error(error);
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  fetchUserProfile();
});
</script>

<template>
  <div class="profile-container min-vh-100 bg-light">
    <AppNavbar />

    <main class="container py-5">
      <div v-if="isLoading" class="text-center py-5">
        <div class="spinner-border text-primary" role="status">
          <span class="visually-hidden">Cargando...</span>
        </div>
      </div>

      <div v-else-if="user" class="row justify-content-center">
        <div class="col-lg-8">
          <!-- Back Button -->
          <div class="mb-4 text-end">
            <button @click="router.back()" class="btn btn-secondary rounded-pill px-4">
              <font-awesome-icon icon="arrow-left" class="me-2" />Volver
            </button>
          </div>

          <!-- Profile Card -->
          <div class="card border-0 shadow-sm rounded-4 overflow-hidden mb-4">
            <div class="card-header bg-success bg-opacity-10 p-4 text-center text-success position-relative">
              <div class="avatar-circle bg-white text-primary fw-bold fs-1 rounded-circle d-flex align-items-center justify-content-center mx-auto mb-3 shadow">
                {{ user.avatar ? '' : user.name.charAt(0).toUpperCase() }}
                <img v-if="user.avatar" :src="user.avatar" alt="Avatar" class="w-100 h-100 rounded-circle object-fit-cover">
              </div>
              <h2 class="fw-bold mb-1 text-dark">{{ user.name }}</h2>
              <p class="opacity-75 mb-0 text-dark">{{ user.email }}</p>
            </div>
            <div class="card-body p-4 text-center">
              <p class="text-muted mb-0">
                <font-awesome-icon icon="calendar-alt" class="me-2" />
                Miembro desde el {{ formatDate(user.created_at) }}
              </p>
            </div>
          </div>

          <!-- Stats Row -->
          <div class="row g-4">
            <!-- Created Stats -->
            <div class="col-md-6">
              <div class="card border-0 shadow-sm rounded-4 h-100">
                <div class="card-body p-4 d-flex align-items-center">
                  <div class="icon-box bg-primary bg-opacity-10 text-primary rounded-4 p-3 me-3">
                    <font-awesome-icon icon="clipboard-list" class="fs-2" />
                  </div>
                  <div>
                    <h3 class="fw-bold mb-0">{{ user.quizzes_count }}</h3>
                    <p class="text-muted mb-0">Quizzes Creados</p>
                  </div>
                </div>
              </div>
            </div>
            <div class="col-md-6">
              <div class="card border-0 shadow-sm rounded-4 h-100">
                <div class="card-body p-4 d-flex align-items-center">
                  <div class="icon-box bg-success bg-opacity-10 text-success rounded-4 p-3 me-3">
                    <font-awesome-icon icon="poll" class="fs-2" />
                  </div>
                  <div>
                    <h3 class="fw-bold mb-0">{{ user.surveys_count }}</h3>
                    <p class="text-muted mb-0">Encuestas Creadas</p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Taken Stats -->
            <div class="col-md-6">
              <div class="card border-0 shadow-sm rounded-4 h-100">
                <div class="card-body p-4 d-flex align-items-center">
                  <div class="icon-box bg-warning bg-opacity-10 text-warning rounded-4 p-3 me-3">
                    <font-awesome-icon icon="check-circle" class="fs-2" />
                  </div>
                  <div>
                    <h3 class="fw-bold mb-0">{{ user.quizzes_taken }}</h3>
                    <p class="text-muted mb-0">Quizzes Realizados</p>
                  </div>
                </div>
              </div>
            </div>
            <div class="col-md-6">
              <div class="card border-0 shadow-sm rounded-4 h-100">
                <div class="card-body p-4 d-flex align-items-center">
                  <div class="icon-box bg-info bg-opacity-10 text-info rounded-4 p-3 me-3">
                    <font-awesome-icon icon="pen-to-square" class="fs-2" />
                  </div>
                  <div>
                    <h3 class="fw-bold mb-0">{{ user.surveys_taken }}</h3>
                    <p class="text-muted mb-0">Encuestas Respondidas</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.avatar-circle {
  width: 100px;
  height: 100px;
  border: 4px solid rgba(255, 255, 255, 0.3);
}
.profile-container{
  font-family: 'Poppins', sans-serif;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
}
.icon-box {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
