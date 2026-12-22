import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { Role } from '@/types/api'

declare module 'vue-router' {
  interface RouteMeta {
    /** Reachable without logging in (only the login page). */
    public?: boolean
    /** Restrict to these roles; omitted = any signed-in user. */
    roles?: Role[]
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true, title: 'Sign in' } },
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      { path: '', name: 'home', redirect: () => useAuthStore().homeRoute },
      {
        path: 'my-requests',
        name: 'my-requests',
        component: () => import('@/views/MyRequestsView.vue'),
        meta: { roles: ['REQUESTER'], title: 'My requests' },
      },
      {
        path: 'review',
        name: 'review',
        component: () => import('@/views/ReviewView.vue'),
        meta: { roles: ['VALIDATOR'], title: 'Review requests' },
      },
      { path: 'calendar', name: 'calendar', component: () => import('@/views/CalendarView.vue'), meta: { title: 'Team calendar' } },
      { path: ':pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'Not found' } },
    ],
  },
]

export const router = createRouter({ history: createWebHistory(), routes })

// Nothing but /login is reachable without a session; role-restricted pages send others home.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.restore()

  if (to.meta.public) {
    return auth.isAuthenticated && to.name === 'login' ? auth.homeRoute : true
  }
  if (!auth.isAuthenticated) {
    return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }
  }
  if (to.meta.roles && !to.meta.roles.includes(auth.user!.role)) {
    return auth.homeRoute
  }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Vacations` : 'Vacations'
})
