<script setup lang="ts">
import { ArrowRight, CircleAlert, Eye, EyeOff, Sunrise } from '@lucide/vue'
import { nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import BrandMark from '@/components/brand/BrandMark.vue'
import ShorelineScene from '@/components/brand/ShorelineScene.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { initials } from '@/lib/people'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({ email: '', password: '' })
const error = ref<string | null>(null)
const loading = ref(false)
const showPassword = ref(false)
/** The sea rising over the screen after a successful sign-in. */
const tide = ref(false)
const shaking = ref(false)

// The message (and the red fields) go away as soon as the user corrects what they typed.
watch(
  () => [form.email, form.password],
  () => (error.value = null),
)

// Seeded by `npm run db:seed` in the backend. Dev server only: in a production build import.meta.env.DEV
// is the constant false, so the list and the password are removed from the bundle.
const demoAccounts = !import.meta.env.DEV
  ? []
  : [
      { email: 'claire@example.com', name: 'Claire Dubois', label: 'Claire · Validator', validator: true },
      { email: 'alice@example.com', name: 'Alice Martin', label: 'Alice', validator: false },
      { email: 'bob@example.com', name: 'Bob Cohen', label: 'Bob', validator: false },
      { email: 'carla@example.com', name: 'Carla Rossi', label: 'Carla', validator: false },
      { email: 'david@example.com', name: 'David Levi', label: 'David', validator: false },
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

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function fail(message: string) {
  error.value = message
  // Restart the shake even when the previous one has not finished.
  shaking.value = false
  await nextTick()
  shaking.value = !reducedMotion()
}

async function submit() {
  error.value = null
  if (!form.email || !form.password) {
    await fail('Please enter your email and password.')
    return
  }
  loading.value = true
  try {
    await auth.login(form.email.trim(), form.password)
    // The tide rises and washes into the app (skipped when the system asks for less motion).
    tide.value = true
    if (!reducedMotion()) await wait(900)
    await router.replace(safeRedirect(route.query.redirect) ?? { name: auth.homeRoute })
  } catch (e) {
    tide.value = false
    await fail(toApiError(e).message)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <!-- overflow-x-clip, not hidden: the shake never adds a sideways scrollbar, and the page does not become its own
       scroll container (phones still scroll the document, for example above the on-screen keyboard). -->
  <div class="relative min-h-dvh overflow-x-clip">
    <ShorelineScene :tide="tide" />

    <div
      class="relative z-10 mx-auto flex min-h-dvh max-w-7xl flex-col gap-6 px-5 py-6 sm:gap-8 sm:px-8 sm:py-8 lg:grid lg:grid-cols-[1fr_420px] lg:items-center lg:gap-16 lg:px-12 lg:py-10 lg:short:py-6"
    >
      <div class="text-white lg:self-stretch lg:pt-4">
        <BrandMark inverted class="intro intro-1 [&>span:last-child]:text-2xl" />
        <div class="intro intro-2 mt-6 max-w-xl sm:mt-10 lg:mt-24 lg:short:mt-14">
          <p class="mb-3 text-xs font-semibold tracking-[0.14em] text-amber-200 uppercase">Vacation management</p>
          <h1 class="text-4xl leading-[1.04] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Time off,<br />planned together.
          </h1>
          <p class="mt-4 max-w-md text-base leading-relaxed text-violet-100 max-sm:short:hidden sm:text-lg">
            Ask for days off, see who is already away, and get a yes before the tide turns.
          </p>
        </div>
      </div>

      <div
        :class="[
          'intro intro-3 w-full rounded-3xl border border-white/70 bg-white/92 p-5 shadow-[0_30px_80px_rgb(12_10_62/0.35)] backdrop-blur-xl sm:p-8 lg:short:p-7',
          shaking && 'animate-shake',
        ]"
        @animationend="shaking = false"
      >
        <h2 class="text-2xl font-bold tracking-tight">Welcome back</h2>
        <p class="mt-1 text-sm text-muted-foreground">Sign in to plan your next escape.</p>

        <!--
          The message has its own slot, kept whether or not there is a message: a failed sign-in must not make the
          card taller (that pushed the page into scrolling on laptop screens). A longer message (no network) may take
          a second line on a phone.
        -->
        <div class="mt-4 min-h-10" data-testid="login-error-slot">
          <Transition
            enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
            enter-from-class="opacity-0 -translate-y-1"
          >
            <!-- A tinted, borderless note above the fields, so it reads as a message and not as a third input. -->
            <div
              v-if="error"
              id="login-error"
              role="alert"
              class="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-700"
            >
              <CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{{ error }}</span>
            </div>
          </Transition>
        </div>

        <form class="mt-3 grid gap-4" novalidate @submit.prevent="submit">
          <div class="grid gap-1.5">
            <Label for="email">Email</Label>
            <Input
              id="email"
              v-model="form.email"
              type="email"
              autocomplete="username"
              placeholder="you@example.com"
              class="h-11 bg-white"
              :disabled="loading"
              :aria-invalid="!!error || undefined"
              :aria-describedby="error ? 'login-error' : undefined"
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="password">Password</Label>
            <div class="relative">
              <Input
                id="password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                class="h-11 bg-white pr-11"
                :disabled="loading"
                :aria-invalid="!!error || undefined"
                :aria-describedby="error ? 'login-error' : undefined"
              />
              <button
                type="button"
                class="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="size-4.5" /><Eye v-else class="size-4.5" />
              </button>
            </div>
          </div>
          <Button type="submit" size="lg" class="sheen mt-1 h-12 rounded-xl text-[15px] font-bold" :disabled="loading">
            <template v-if="loading"><Sunrise class="sunrise-loader" /> Signing in…</template>
            <template v-else>Sign in <ArrowRight /></template>
          </Button>
        </form>

        <template v-if="demoAccounts.length">
          <div class="mt-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span class="h-px flex-1 bg-border" />Demo accounts · development only<span class="h-px flex-1 bg-border" />
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5">
            <button
              v-for="a in demoAccounts"
              :key="a.email"
              type="button"
              class="flex h-8 items-center gap-1.5 rounded-full border bg-white pr-3 pl-1 text-xs font-medium transition-colors hover:border-teal-300 hover:bg-teal-50"
              @click="useDemo(a.email)"
            >
              <span
                :class="[
                  'flex size-6 items-center justify-center rounded-full text-[10px] font-bold',
                  a.validator ? 'bg-violet-100 text-violet-800' : 'bg-teal-100 text-teal-800',
                ]"
                >{{ initials(a.name) }}</span>{{ a.label }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The intro: brand, then headline, then the card, while the sun rises behind them. */
.intro {
  animation: intro 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.intro-1 {
  animation-delay: 0.15s;
}
.intro-2 {
  animation-delay: 0.45s;
}
/* The form is what people came for: fully in by 1.5s. */
.intro-3 {
  animation-delay: 0.7s;
}
.sheen {
  background-image: linear-gradient(110deg, #0f766e 0%, #0f766e 40%, #14b8a6 50%, #0f766e 60%, #0f766e 100%);
  background-size: 200% 100%;
  animation: sheen 3.5s linear infinite;
}
.sunrise-loader {
  animation: sunrise 1.2s ease-in-out infinite;
}
@keyframes intro {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes sheen {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}
@keyframes sunrise {
  0%,
  100% {
    transform: translateY(2px);
    opacity: 0.6;
  }
  50% {
    transform: translateY(-2px);
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .intro,
  .sheen,
  .sunrise-loader {
    animation: none;
  }
}
</style>
