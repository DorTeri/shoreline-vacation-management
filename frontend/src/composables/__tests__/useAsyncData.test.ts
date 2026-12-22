import { AxiosError } from 'axios'
import { describe, expect, it, vi } from 'vitest'
import { ErrorCode } from '@/types/api'
import { useAsyncData } from '../useAsyncData'

/** A promise the test resolves or rejects by hand, to control the order responses arrive in. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useAsyncData', () => {
  it('exposes the error, then recovers on retry', async () => {
    const fetcher = vi.fn<() => Promise<string>>()
    fetcher.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK')).mockResolvedValueOnce('ok')
    const { data, loading, error, reload } = useAsyncData(fetcher)

    await reload()
    expect(error.value?.code).toBe(ErrorCode.NETWORK)
    expect(data.value).toBeNull()
    expect(loading.value).toBe(false)

    await reload()
    expect(error.value).toBeNull()
    expect(data.value).toBe('ok')
  })

  it('ignores a slow older response that arrives after a newer one', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const { data, loading, reload } = useAsyncData(fetcher)

    const call1 = reload() // e.g. January
    const call2 = reload() // the user already moved to February
    second.resolve('february')
    await call2
    expect(data.value).toBe('february')
    expect(loading.value).toBe(false)

    first.resolve('january')
    await call1
    expect(data.value).toBe('february')
  })

  it('ignores a late error from an older call', async () => {
    const first = deferred<string>()
    const fetcher = vi.fn<() => Promise<string>>().mockReturnValueOnce(first.promise).mockResolvedValueOnce('fresh')
    const { data, error, reload } = useAsyncData(fetcher)

    const call1 = reload()
    await reload()
    first.reject(new Error('too late'))
    await call1
    expect(error.value).toBeNull()
    expect(data.value).toBe('fresh')
  })
})
