import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { toast } from 'vue-sonner'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import './style.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)

// Session expired or revoked (401 / JWT exp): back to login, then back to where the user was.
const auth = useAuthStore()
auth.$subscribe((_mutation, state) => {
  const current = router.currentRoute.value
  if (!state.token && state.sessionExpired && current.meta.public !== true) {
    toast.info('Your session has expired. Please sign in again.')
    void router.push({ name: 'login', query: { redirect: current.fullPath } })
  }
})

app.mount('#app')
