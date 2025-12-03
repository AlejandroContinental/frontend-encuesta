import { jwtDecode } from "jwt-decode";
import Swal from 'sweetalert2';

let warningTimer = null;
let expirationTimer = null;

export const initAuthMonitoring = () => {
  const token = localStorage.getItem('jwtToken');
  if (!token) return;

  try {
    const decoded = jwtDecode(token);
    const currentTime = Date.now() / 1000;
    const timeLeft = decoded.exp - currentTime;

    if (timeLeft <= 0) {
      handleLogout(true);
    } else {
      setTimers(timeLeft);
    }
  } catch (error) {
    console.error('Invalid token:', error);
    handleLogout(false);
  }
};

const setTimers = (timeLeft) => {
  // Clear existing timers
  if (warningTimer) clearTimeout(warningTimer);
  if (expirationTimer) clearTimeout(expirationTimer);

  // Warning 1 minute before expiration
  const warningTime = timeLeft - 60;
  
  if (warningTime > 0) {
    warningTimer = setTimeout(() => {
      Swal.fire({
        title: '¡Atención!',
        text: 'Tu sesión expirará en 1 minuto.',
        icon: 'warning',
        timer: 60000,
        timerProgressBar: true,
        showConfirmButton: false
      });
    }, warningTime * 1000);
  }

  // Expiration
  expirationTimer = setTimeout(() => {
    handleLogout(true);
  }, timeLeft * 1000);
};

export const handleLogout = (expired = false) => {
  localStorage.removeItem('jwtToken');
  localStorage.removeItem('userName');
  
  if (warningTimer) clearTimeout(warningTimer);
  if (expirationTimer) clearTimeout(expirationTimer);

  if (expired) {
    Swal.fire({
      title: 'Sesión Expirada',
      text: 'Tu sesión ha terminado. Por favor inicia sesión nuevamente.',
      icon: 'info',
      confirmButtonText: 'Ir al Login'
    }).then(() => {
      window.location.href = '/login';
    });
  } else {
    window.location.href = '/login';
  }
};
