import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { queryString } from '@/lib/query'

/**
 * State of the request detail dialog, which a notification can open with `?open=<requestId>`.
 * The `open` parameter is removed once handled (other parameters, such as filters, stay),
 * so a reload or the back button does not reopen the dialog.
 */
export function useDeepLinkDialog() {
  const route = useRoute()
  const router = useRouter()
  const isOpen = ref(false)
  const id = ref<string | null>(null)

  function show(requestId: string) {
    id.value = requestId
    isOpen.value = true
  }

  watch(
    () => route.query.open,
    (value) => {
      const requestId = queryString(value)
      if (!requestId) return
      show(requestId)
      const { open: _handled, ...rest } = route.query
      void router.replace({ query: rest })
    },
    { immediate: true },
  )

  return { isOpen, id, show }
}
