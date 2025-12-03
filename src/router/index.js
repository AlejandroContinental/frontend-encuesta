import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../views/HomeView.vue')
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue')
    },
    {
      path: '/my-quizzes',
      name: 'my-quizzes',
      component: () => import('../views/MyQuizzesView.vue')
    },
    {
      path: '/create-survey',
      name: 'create-survey',
      component: () => import('../views/CreateSurveyView.vue')
    },
    {
      path: '/create-quiz',
      name: 'create-quiz',
      component: () => import('../views/CreateQuizView.vue')
    },
    {
      path: '/edit-survey/:id',
      name: 'edit-survey',
      component: () => import('../views/EditSurveyView.vue')
    },
    {
      path: '/edit-quiz/:id',
      name: 'edit-quiz',
      component: () => import('../views/EditQuizView.vue')
    },
    {
      path: '/take/:code',
      name: 'take-survey',
      component: () => import('../views/TakeSurveyView.vue')
    },
    {
      path: '/take-quiz/:code',
      name: 'take-quiz',
      component: () => import('../views/TakeQuizView.vue')
    },
    {
      path: '/survey/:id/results',
      name: 'survey-results',
      component: () => import('../views/SurveyResultsView.vue')
    },
    {
      path: '/quiz/:id/results',
      name: 'quiz-results',
      component: () => import('../views/QuizResultsView.vue')
    },
    {
      path: '/preview/survey',
      name: 'preview-survey',
      component: () => import('../views/PreviewSurveyView.vue')
    },
    {
      path: '/preview/quiz',
      name: 'preview-quiz',
      component: () => import('../views/PreviewQuizView.vue')
    },
    {
      path: '/my-submissions',
      name: 'my-submissions',
      component: () => import('../views/MySubmissionsView.vue')
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('../views/UserProfileView.vue')
    }
  ],
})

export default router
