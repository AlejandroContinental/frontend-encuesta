import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'bootstrap/dist/css/bootstrap.css'
import 'bootstrap'

// --- Configuración de Font Awesome ---
import { library } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
// Importa los iconos específicos que usas en tu HTML
import {
  faTable,
  faChartPie,
  faMinusCircle,
  faFile,
  faCheckCircle,
  faArrowRight,
  faArrowUp,
  faArrowDown,
  faSquare,
  faCircle,
  faCopy,
  faFont,
  faTrophy,
  faCloudDownloadAlt, 
  faPenNib, 
  faUser, 
  faRightFromBracket, 
  faChartLine, 
  faList, 
  faPlus, 
  faChartBar,
  faLayerGroup, 
  faSearch, 
  faFolderOpen, 
  faListOl, 
  faChartSimple, 
  faTrash, 
  faHome,
  faPlay,
  faPen,
  faKey,
  faPoll,
  faClipboardList,
  faSave,
  faTimes,
  faCheckSquare,
  faCheck,
  faCircleDot,
  faStar,
  faSliders,
  faCalendar,
  faRightToBracket,
  faSyncAlt,
  faCloudUploadAlt,
  faFileAlt,
  faEye,
  faChevronLeft,
  faChevronDown,
  faChevronUp,
  faGamepad,
  faHistory,
  faArrowLeft,
  faCalendarAlt,
  faPenToSquare,
} from '@fortawesome/free-solid-svg-icons'
import { faGoogle, faFacebookF, faGithub } from '@fortawesome/free-brands-svg-icons'

// Añadir los iconos a la librería global
library.add(
  faTable,
  faChartPie,
  faMinusCircle,
  faFile,
  faCheckCircle,
  faArrowRight,
  faArrowUp,
  faArrowDown,
  faCopy,
  faCloudDownloadAlt,
  faPenNib, 
  faUser, 
  faRightFromBracket, 
  faChartLine, 
  faChartBar,
  faList, 
  faPlus, 
  faGoogle, 
  faFacebookF, 
  faGithub,
  faLayerGroup,
  faSearch,
  faFolderOpen,
  faListOl,
  faChartSimple,
  faTrash,
  faHome,
  faPlay,
  faPen,
  faKey,
  faPoll,
  faClipboardList,
  faSave,
  faTimes,
  faCheckSquare,
  faCheck,
  faCircleDot,
  faStar,
  faSliders,
  faCalendar,
  faRightToBracket,
  faEye,
  faGamepad,
  faSyncAlt, 
  faCloudUploadAlt, 
  faFileAlt,
  faChevronLeft, 
  faChevronDown, 
  faChevronUp,
  faFont,
  faTrophy,
  faHistory,
  faArrowLeft,
  faSquare,
  faCircle,
  faCalendarAlt,
  faPenToSquare,
);
// ------------------------------------

import * as flashy from '@pablotheblink/flashyjs';

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.config.globalProperties.$flashy = flashy;

app.use(createPinia())
app.use(router)

// 5. Registrar el componente de Font Awesome para usarlo en toda la app
app.component('font-awesome-icon', FontAwesomeIcon);

app.mount('#app')