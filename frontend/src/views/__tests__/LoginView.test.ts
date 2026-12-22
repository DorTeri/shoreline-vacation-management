import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import LoginView from '../LoginView.vue'

vi.mock('@/api', () => ({ authApi: { login: vi.fn().mockRejectedValue(new Error('Invalid email or password.')) } }))

async function mountLogin() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/login', component: LoginView }] })
  await router.push('/login')
  return mount(LoginView, { global: { plugins: [createPinia(), router] } })
}

describe('LoginView error message', () => {
  it('has a reserved slot before any error, so a failed sign-in does not resize the card', async () => {
    const wrapper = await mountLogin()
    const slot = wrapper.get('[data-testid="login-error-slot"]')
    expect(slot.find('[role="alert"]').exists()).toBe(false)

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    // The same element now holds the message, and the fields point at it.
    expect(wrapper.get('[data-testid="login-error-slot"]').element).toBe(slot.element)
    expect(slot.get('[role="alert"]').text()).toBe('Please enter your email and password.')
    expect(wrapper.get('#email').attributes('aria-describedby')).toBe('login-error')
  })

  it('keeps the message slot through repeated failures', async () => {
    const wrapper = await mountLogin()
    await wrapper.get('#email').setValue('alice@example.com')
    await wrapper.get('#password').setValue('wrong')
    for (let i = 0; i < 3; i++) {
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(wrapper.findAll('[data-testid="login-error-slot"] [role="alert"]')).toHaveLength(1)
    }
  })
})
