import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from '@/App.vue'
import localeDate from '@/assets/locale/dateformat.json'
import localeEN from '@/assets/locale/en.json'
import localeFR from '@/assets/locale/fr.json'
import HttpService from "@/services/api/httpservice"
import KeyCloakService from "@/services/security/KeycloakService"
import { createI18n, type IntlDateTimeFormats } from 'vue-i18n'
import Properties from '../properties'
import router from './router'

const messages = {
  fr: localeFR,
  en: localeEN
}

const i18n = createI18n({
  legacy: true,
  locale: 'fr',
  fallbackLocale: 'en',
  messages,
  datetimeFormats: localeDate as IntlDateTimeFormats,
})

console.log('version : ' + Properties.commitHash)

const renderApp = () => {
  // Configure axios interceptors BEFORE mounting the app
  // This ensures all API calls made during component created/mounted hooks have the interceptors
  HttpService.configureInterceptors();
  
  const app = createApp(App)
  
  // Global error handler
  app.config.errorHandler = (err, instance, info) => {
    console.error('Global error handler:', err, info)
    // You can show a user-friendly error message here
  }
  
  app.use(createPinia())
    .use(router)
    .use(i18n)
    .mount("#app");
};

KeyCloakService.CallLogin(renderApp);