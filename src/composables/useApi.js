/**
 * Composable para centralizar el acceso a la API
 * Usa variables de entorno de Vite para la URL base
 */
export function useApi() {
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  return {
    // URL base completa
    baseUrl: API_BASE_URL,
    
    // URL de la API
    apiUrl: `${API_BASE_URL}/api`,
    
    // Endpoints específicos
    auth: {
      login: `${API_BASE_URL}/api/auth/login`,
      google: `${API_BASE_URL}/api/auth/google`,
      facebook: `${API_BASE_URL}/api/auth/facebook`,
      github: `${API_BASE_URL}/api/auth/github`,
    },
    
    forms: {
      myFormsResume: `${API_BASE_URL}/api/myFormsResume`,
      myForms: `${API_BASE_URL}/api/myForms`,
      mySubmissions: `${API_BASE_URL}/api/mySubmissions`,
      recentActivity: `${API_BASE_URL}/api/recentActivity`,
      permissionResolve: (code) => `${API_BASE_URL}/api/permissionResolve/${code}`,
      getQuestions: (code) => `${API_BASE_URL}/api/getQuestions/${code}`,
      deleteForm: (id) => `${API_BASE_URL}/api/deleteForm/${id}`,
      showForm: (id) => `${API_BASE_URL}/api/showForm/${id}`,
      showForm: (id) => `${API_BASE_URL}/api/showForm/${id}`,
      updateSurvey: (id) => `${API_BASE_URL}/api/updateSurvey/${id}`,
      updateQuiz: (id) => `${API_BASE_URL}/api/updateQuiz/${id}`,
    },
    
    quiz: {
      submit: (code) => `${API_BASE_URL}/api/submitQuiz/${code}`,
      results: (id) => `${API_BASE_URL}/api/quiz/${id}/results`,
    },
    
    survey: {
      submit: (code) => `${API_BASE_URL}/api/submit/${code}`,
      results: (id) => `${API_BASE_URL}/api/survey/${id}/results`,
    },
  };
}
