<script setup lang="ts">
import { Plane } from '@lucide/vue'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({ email: '', password: '' })
const error = ref<string | null>(null)
const loading = ref(false)

// Seeded by `npm run db:seed` in the backend. Dev server only: in a production build import.meta.env.DEV
// is the constant false, so the list and the password are removed from the bundle.
const demoAccounts = !import.meta.env.DEV
  ? []
  : [
      { email: 'claire@example.com', label: 'Claire · Validator' },
      { email: 'alice@example.com', label: 'Alice · Requester' },
      { email: 'bob@example.com', label: 'Bob · Requester' },
      { email: 'carla@example.com', label: 'Carla · Requester' },
      { email: 'david@example.com', label: 'David · Requester' },
    ]
const DEMO_PASSWORD = import.meta.env.DEV ? 'Password123!' : ''

function useDemo(email: string) {
  form.email = email
  form.password = DEMO_PASSWORD
}

/** Only paths inside the app: "//evil.com" (or "/\evil.com") would leave the site. */
function safeRedirect(value: unknown): string | undefined {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
    ? value
    : undefined
}

async function submit() {
  error.value = null
  if (!form.email || !form.password) {
    error.value = 'Please enter your email and password.'
    return
  }
  loading.value = true
  try {
    await auth.login(form.email.trim(), form.password)
    await router.replace(safeRedirect(route.query.redirect) ?? { name: auth.homeRoute })
  } catch (e) {
    error.value = toApiError(e).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-muted/40 p-4">
    <div class="w-full max-w-sm space-y-4">
      <div class="flex items-center justify-center gap-2 text-lg font-semibold">
        <span class="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
          ><Plane class="size-4"
        /></span>
        Vacations
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use your work account to manage vacations.</CardDescription>
        </CardHeader>
        <form novalidate @submit.prevent="submit">
          <CardContent class="grid gap-4">
            <div class="grid gap-1.5">
              <Label for="email">Email</Label>
              <Input
                id="email"
                v-model="form.email"
                type="email"
                autocomplete="username"
                placeholder="you@example.com"
              />
            </div>
            <div class="grid gap-1.5">
              <Label for="password">Password</Label>
              <Input id="password" v-model="form.password" type="password" autocomplete="current-password" />
            </div>
            <Alert v-if="error" variant="destructive"
              ><AlertDescription>{{ error }}</AlertDescription></Alert
            >
          </CardContent>
          <CardFooter class="mt-4">
            <Button type="submit" class="w-full" :disabled="loading">{{ loading ? 'Signing in…' : 'Sign in' }}</Button>
          </CardFooter>
        </form>
      </Card>
      <Card v-if="demoAccounts.length" class="bg-background/60">
        <CardContent class="space-y-2 text-sm">
          <p class="text-muted-foreground">
            Demo accounts (password <code class="rounded bg-muted px-1">{{ DEMO_PASSWORD }}</code>):
          </p>
          <div class="flex flex-wrap gap-1.5">
            <Button v-for="a in demoAccounts" :key="a.email" size="xs" variant="outline" @click="useDemo(a.email)">{{
              a.label
            }}</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
