import { createPinia } from 'pinia'
import { createApp, watch } from 'vue'
import { toast } from 'vue-sonner'
import App from './App.vue'
import { router } from './router'
import { RouteName } from './router/names'
import { useAuthStore } from './stores/auth'
import './style.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)

// Session expired or revoked (401 / JWT exp) while using the app: back to login, then back to where the user was.
// "Sign out" does not set sessionExpired, so it just goes to /login. Before the first page is shown
// (matched is empty) the router guard does the redirect itself.
const auth = useAuthStore()
watch(
  () => auth.sessionExpired,
  (expired) => {
    const current = router.currentRoute.value
    if (!expired || current.matched.length === 0 || current.meta.public) return
    toast.info('Your session has expired. Please sign in again.')
    void router.push({ name: RouteName.LOGIN, query: { redirect: current.fullPath } })
  },
)

// Last line of defence: an error nobody handled is logged and the user gets a message instead of a silent failure.
function reportUnexpectedError(error: unknown) {
  console.error(error)
  toast.error('Something went wrong. Please try again.')
}
app.config.errorHandler = reportUnexpectedError
window.addEventListener('unhandledrejection', (event) => reportUnexpectedError(event.reason))

app.mount('#app')
