import { defineStore } from 'pinia'
import { ref } from 'vue'
import { requestsApi, usersApi } from '@/api'
import { today } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth'
import { RequestStatus, type Balance } from '@/types/api'

/**
 * The two numbers the navigation shows on every page: the review queue size (validators) and this
 * year's balance (requesters). Pages call refresh() after a change; new notifications refresh it too.
 * A failure keeps the last value: these are hints, every page shows its own errors.
 */
export const useSummaryStore = defineStore('summary', () => {
  const pendingCount = ref<number | null>(null)
  const balance = ref<Balance | null>(null)

  async function refresh() {
    const auth = useAuthStore()
    try {
      if (auth.isValidator) {
        pendingCount.value = (await requestsApi.list({ status: RequestStatus.PENDING, page: 1, pageSize: 1 })).total
      } else if (auth.isRequester) {
        balance.value = await usersApi.myBalance(Number(today().slice(0, 4)))
      }
    } catch {
      // Keep the previous value.
    }
  }

  function reset() {
    pendingCount.value = null
    balance.value = null
  }

  return { pendingCount, balance, refresh, reset }
})
