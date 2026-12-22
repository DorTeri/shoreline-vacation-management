import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Role } from '@/types/api'
import { RouteName } from './names'

declare module 'vue-router' {
  interface RouteMeta {
    /** Reachable without logging in (only the login page). */
    public?: boolean
    /** Restrict to these roles; omitted = any signed-in user. */
    roles?: Role[]
    title?: string
    /**
     * Desktop and laptop: the page fills the content area exactly and scrolls inside its own regions
     * (a table, the calendar grid) instead of growing past the screen.
     */
    fill?: boolean
  }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: RouteName.LOGIN,
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true, title: 'Sign in' },
  },
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      { path: '', name: RouteName.HOME, redirect: () => ({ name: useAuthStore().homeRoute }) },
      {
        path: 'my-requests',
        name: RouteName.MY_REQUESTS,
        component: () => import('@/views/MyRequestsView.vue'),
        meta: { roles: [Role.REQUESTER], title: 'My requests', fill: true },
      },
      {
        path: 'overview',
        name: RouteName.OVERVIEW,
        component: () => import('@/views/OverviewView.vue'),
        meta: { roles: [Role.VALIDATOR], title: 'Overview' },
      },
      {
        path: 'review',
        name: RouteName.REVIEW,
        component: () => import('@/views/ReviewView.vue'),
        meta: { roles: [Role.VALIDATOR], title: 'Review requests', fill: true },
      },
      {
        path: 'employees',
        name: RouteName.EMPLOYEES,
        component: () => import('@/views/EmployeesView.vue'),
        meta: { roles: [Role.VALIDATOR], title: 'Employees', fill: true },
      },
      {
        path: 'calendar',
        name: RouteName.CALENDAR,
        component: () => import('@/views/CalendarView.vue'),
        meta: { title: 'Team calendar', fill: true },
      },
      {
        path: ':pathMatch(.*)*',
        name: RouteName.NOT_FOUND,
        component: () => import('@/views/NotFoundView.vue'),
        meta: { title: 'Not found' },
      },
    ],
  },
]

export const router = createRouter({ history: createWebHistory(), routes })

// Nothing but /login is reachable without a session; role-restricted pages send others home.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.restore()

  if (to.meta.public) {
    return auth.isAuthenticated && to.name === RouteName.LOGIN ? { name: auth.homeRoute } : true
  }
  if (!auth.isAuthenticated) {
    return { name: RouteName.LOGIN, query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }
  }
  const role = auth.user?.role
  if (to.meta.roles && (!role || !to.meta.roles.includes(role))) {
    return { name: auth.homeRoute }
  }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Shoreline` : 'Shoreline'
})
