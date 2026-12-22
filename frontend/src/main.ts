import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import './style.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)

// A 401 from any API call drops the session; send the user to the login page.
const auth = useAuthStore()
auth.$subscribe((_mutation, state) => {
  if (!state.token && router.currentRoute.value.meta.public !== true) {
    void router.push({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})

app.mount('#app')
