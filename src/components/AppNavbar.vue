<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();

// State
const isLoggedIn = ref(false);
const userName = ref('Invitado');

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

const handleCreateQuiz = () => {
  router.push('/create-quiz');
};
const handleCreateSurvey = () => {
  router.push('/create-survey');
};

const handleMyQuizzes = () => {
  router.push('/my-submissions');
};

const handleResults = () => {
  router.push('/my-quizzes');
};

onMounted(() => {
  checkAuth();
  
  // Listen for auth changes
  window.addEventListener('storage', checkAuth);
});
</script>

<template>
  <nav class="navbar navbar-expand-lg navbar-dark bg-transparent py-3 px-4">
    <div class="container">
      <router-link class="navbar-brand d-flex align-items-center gap-2" to="/">
        <div class="brand-logo rounded-circle d-flex align-items-center justify-content-center">
          <font-awesome-icon icon="pen-nib" class="fs-5" />
        </div>
        <div class="fw-bold">Quiz Game</div>
      </router-link>
      
      <div class="d-flex align-items-center gap-3">
        <div id="welcomeText" class="text-white d-none d-md-block">Hola, {{ userName }}</div>
        <div class="dropdown">
          <a href="#" id="avatarBtn" 
   class="avatar white-avatar rounded-circle dropdown-toggle d-flex align-items-center justify-content-center"
   data-bs-toggle="dropdown">
    {{ userName.charAt(0).toUpperCase() }}
</a>
          <ul class="dropdown-menu dropdown-menu-end">
            <li v-if="isLoggedIn"><router-link class="dropdown-item" to="/profile"><font-awesome-icon icon="user" class="fa-fw me-2" />Mi Perfil</router-link></li>
            <li v-if="isLoggedIn"><a class="dropdown-item" href="#" @click.prevent="handleCreateQuiz"><font-awesome-icon icon="gamepad" class="fa-fw me-2" />Crear Quiz</a></li>
            <li v-if="isLoggedIn"><a class="dropdown-item" href="#" @click.prevent="handleCreateSurvey"><font-awesome-icon icon="poll" class="fa-fw me-2" />Crear Encuesta</a></li> 
            <li v-if="isLoggedIn"><a class="dropdown-item" href="#" @click.prevent="handleMyQuizzes"><font-awesome-icon icon="eye" class="fa-fw me-2" />Mis Envíos</a></li>
            <li v-if="isLoggedIn"><a class="dropdown-item" href="#" @click.prevent="handleResults"><font-awesome-icon icon="chart-simple" class="fa-fw me-2" />Resultados</a></li>
            <li v-if="isLoggedIn"><hr class="dropdown-divider"></li>
            
            <li v-if="isLoggedIn"><a class="dropdown-item text-danger" href="#" @click.prevent="handleLogout"><font-awesome-icon icon="right-from-bracket" class="fa-fw me-2" />Cerrar sesión</a></li>
            <li v-else><router-link class="dropdown-item" to="/login"><font-awesome-icon icon="right-to-bracket" class="fa-fw me-2" />Iniciar Sesión</router-link></li>
          </ul>
        </div>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.navbar-brand .brand-logo {
  width: 40px;
  height: 40px;
  background-color: rgba(255, 255, 255, 0.2);
  color: white;
  transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.navbar-brand:hover .brand-logo {
  transform: rotate(15deg) scale(1.1);
  background-color: white;
  color: #00b4db;
  box-shadow: 0 0 15px rgba(255, 255, 255, 0.5);
}

.navbar-brand:active .brand-logo {
  transform: scale(0.95);
}

.navbar-brand .fw-bold {
  color: white;
  transition: all 0.4s ease;
}

.navbar-brand:hover .fw-bold {
  text-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
  letter-spacing: 0.5px;
}

.avatar {
  width: 40px;
  height: 40px;
  background: linear-gradient(135deg, #00b4db, #0083b0);
  font-weight: bold;
  text-decoration: none;
  transition: all 0.3s ease;
}

.avatar:hover {
  transform: scale(1.15);
  box-shadow: 0 4px 12px rgba(0, 180, 219, 0.4);
}

.dropdown-menu {
  border-radius: 0.5rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  border: none;
}

.dropdown-item {
  padding: 0.6rem 1rem;
  transition: all 0.2s ease;
}

.dropdown-item:hover {
  background-color: rgba(0, 180, 219, 0.1);
  padding-left: 1.2rem;
}
.white-avatar {
  background: white !important;     /* El círculo es blanco */
  color: inherit !important;        /* El texto hereda el color del nav */
  border: 2px solid rgba(0, 0, 0, 0.1); 
}

.white-avatar:hover {
  transform: scale(1.02);
  box-shadow: 0 2px 8px rgba(255, 255, 255, 0.6);
}

</style>
