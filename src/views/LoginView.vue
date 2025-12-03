<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import flashy from '@pablotheblink/flashyjs';
import { useApi } from '../composables/useApi';

const router = useRouter();
const api = useApi();

// State
const name = ref('');
const email = ref('');
const isLoading = ref(false);

// Methods
const handleSocialLogin = (provider) => {
  const width = 500;
  const height = 600;
  const left = (window.screen.width / 2) - (width / 2);
  const top = (window.screen.height / 2) - (height / 2);

  // Open popup
  const popup = window.open(
    `${api.auth[provider]}/redirect`,
    `Login con ${provider}`,
    `width=${width},height=${height},top=${top},left=${left}`
  );
  
  const timer = setInterval(() => {
      if (popup.closed) {
          clearInterval(timer);
      }
  }, 1000);
};

// Listen for messages from popup
window.addEventListener('message', (event) => {

  const data = event.data;
  if (data && data.status === 'success' && data.authorisation) {
      const token = data.authorisation.token;
      const user = data.user;

      if (token) {
          localStorage.setItem('jwtToken', token);
          localStorage.setItem('userName', user.name);
          
          flashy(`¡Bienvenido, ${user.name}!`, { type: 'success', position: 'top-right' });
          
          setTimeout(() => {
            router.push('/');
          }, 1000);
      }
  }
});

const handleLocalLogin = async () => {
  if (isLoading.value) return;

  if (!name.value || !email.value) {
    flashy('Por favor, completa todos los campos.', { type: 'warning', position: 'top-right' });
    return;
  }

  isLoading.value = true;

  try {
    const response = await fetch(api.auth.login, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name: name.value, email: email.value })
    });

    const data = await response.json();

    if (response.ok) {
      const token = data?.authorisation?.token;

      if (!token) {
        flashy('Error: el servidor no devolvió un token válido.', { type: 'error', position: 'top-right' });
        isLoading.value = false;
        return;
      }

      localStorage.setItem('jwtToken', token);
      localStorage.setItem('userName', data.user?.name || name.value);

      flashy(`¡Bienvenido, ${data.user?.name || name.value}!`, { type: 'success', position: 'top-right' });

      setTimeout(() => {
        router.push('/');
      }, 1000);
      // Keep loading true during redirect delay

    } else {
      flashy('Credenciales incorrectas', { type: 'error', position: 'top-right' });
      isLoading.value = false;
    }

  } catch (error) {
    console.error('Error en el login:', error);
    flashy('Error de conexión con el servidor.', { type: 'error', position: 'top-right' });
    isLoading.value = false;
  }
};

onMounted(() => {
  // Check for token in URL (OAuth callback)
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('token');
  const userName = urlParams.get('name');

  if (token) {
    localStorage.setItem('jwtToken', token);
    if (userName) localStorage.setItem('userName', userName);
    
    // Clean URL
    window.history.replaceState({}, document.title, window.location.pathname);
    
    router.push('/');
  }
});
</script>

<template>
  <div class="login-container d-flex align-items-center justify-content-center vh-100">
    <div class="card login-card shadow-lg">
      <div class="card-body p-5">

        <div class="text-center mb-4">
            <a class="navbar-brand d-inline-flex align-items-center gap-2 mb-2" href="#">
                <div class="brand-logo rounded-circle d-flex align-items-center justify-content-center">
                  <font-awesome-icon icon="pen-nib" class="fs-5" />
                </div>
                <div>
                  <div class="fw-bold text-dark">Quiz Game</div>
                </div>
            </a>
            <p class="text-muted">Elige cómo quieres iniciar sesión</p>
        </div>

        <div class="d-grid gap-2 mb-3">
          <button @click="handleSocialLogin('google')" class="btn btn-light border animation-button">
            <font-awesome-icon :icon="['fab', 'google']" class="text-danger me-2" /> Continuar con Google
          </button>
          <button @click="handleSocialLogin('facebook')" class="btn btn-facebook animation-button">
            <font-awesome-icon :icon="['fab', 'facebook-f']" class="me-2" /> Continuar con Facebook
          </button>
          <button @click="handleSocialLogin('github')" class="btn btn-dark animation-button">
            <font-awesome-icon :icon="['fab', 'github']" class="me-2" /> Continuar con GitHub
          </button>
        </div>

        <div class="separator ">O inicia sesión con tu correo</div>

        <form @submit.prevent="handleLocalLogin">
          <div class="mb-3">
            <label for="name" class="form-label small">Tu Nombre</label>
            <input v-model="name" id="name" type="text" class="form-control" placeholder="Nombre Apellido" required :disabled="isLoading">
          </div>
          <div class="mb-3">
            <label for="email" class="form-label small">Correo Electrónico</label>
            <input v-model="email" id="email" type="email" class="form-control" placeholder="tu@correo.com" required :disabled="isLoading">
          </div>
          <div class="d-grid mt-4">
            <button type="submit" class="btn btn-primary btn-lg animation-button" :disabled="isLoading">
              <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              <span v-if="isLoading">Ingresando...</span>
              <span v-else>Ingresar</span>
            </button>
          </div>
        </form>

        <div class="mt-4 text-center">
          <small class="text-muted">¿Solo quieres unirte a un quiz? <router-link to="/">Continuar como invitado</router-link></small>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * DOCUMENTACIÓN DE ESTILOS (CSS) - Migrado de stylelogin.css
 * TEMA: Azul Cristalino
*/

.login-container {
  padding: 1rem;
  background: linear-gradient(135deg, #00b4db 0%, #0083b0 100%);
  min-height: 100vh;
  min-width: 100%; /* Ensure it covers width */
}

.login-card {
  
  border-radius: 1.2rem;
  border: 1px solid rgba(255, 255, 255, 0.2); /* Subtle border */
  width: 100%;
  max-width: 450px;
  max-height: 650px;
  background-color: rgba(255, 255, 255, 0.95); /* Slightly transparent */
  backdrop-filter: blur(10px); /* Glass effect */
  box-shadow: 0 15px 35px rgba(0, 0, 0, 0.2); /* Softer, deeper shadow */
  animation: fadeInUp 0.8s cubic-bezier(0.2, 0.8, 0.2, 1); /* Smooth entry */
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.brand-logo {
  width: 50px; /* Slightly larger */
  height: 50px;
  background: linear-gradient(135deg, #00b4db, #0083b0); /* Gradient logo bg */
  color: white;
  box-shadow: 0 4px 10px rgba(0, 180, 219, 0.3);
}

/* Botón "Ingresar" (Tema Azul) */
.btn-primary {
  background: linear-gradient(135deg, #0083b0, #00b4db); /* Gradient button */
  border: none;
  padding-top: 0.8rem;
  padding-bottom: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.5px;
  box-shadow: 0 4px 15px rgba(0, 131, 176, 0.3);
}
.btn-primary:hover {
  background: linear-gradient(135deg, #006a91, #009bc2);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(0, 131, 176, 0.4);
}
.btn-primary:disabled {
  background: #ccc;
  box-shadow: none;
  transform: none;
}

/* ESTILO AÑADIDO: Botón de Facebook */
.btn-facebook {
  background-color: #1877F2; /* Color oficial de Facebook */
  border-color: #1877F2;
  color: white;
  font-weight: 500;
}
.btn-facebook:hover {
  background-color: #166eeb;
  border-color: #166eeb;
  color: white;
}

.separator {
  display: flex;
  align-items: center;
  text-align: center;
  color: #999;
  font-size: 0.85rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.separator::before,
.separator::after {
  content: '';
  flex: 1;
  border-bottom: 1px solid #eee;
}
.separator:not(:empty)::before {
  margin-right: 1em;
}
.separator:not(:empty)::after {
  margin-left: 1em;
}

.form-control {
  padding: 0.75rem 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid #e0e0e0;
  background-color: #f8f9fa;
  transition: all 0.3s ease;
}
.form-control:focus {
  border-color: #00b4db;
  background-color: #fff;
  box-shadow: 0 0 0 4px rgba(0, 180, 219, 0.1);
}

/* Clase común para animación para los botones */
.animation-button {
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.animation-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 5px 15px rgba(0,0,0,0.05);
}
</style>
