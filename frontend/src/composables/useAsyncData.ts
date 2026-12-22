import { ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '@/api/http'

/**
 * Loads data with loading and error state, for views that fetch on mount or when a filter changes.
 * Only the most recent call may write its result: when the user switches month or filter quickly,
 * an older response that arrives late is ignored instead of replacing the newer one.
 */
export function useAsyncData<T>(fetcher: () => Promise<T>) {
  const data = shallowRef<T | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  let latestCall = 0

  async function reload(): Promise<void> {
    const call = ++latestCall
    loading.value = true
    error.value = null
    try {
      const result = await fetcher()
      if (call === latestCall) data.value = result
    } catch (e) {
      if (call === latestCall) error.value = toApiError(e)
    } finally {
      if (call === latestCall) loading.value = false
    }
  }

  return { data, loading, error, reload }
}
