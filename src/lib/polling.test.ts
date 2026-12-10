import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { startPolling } from './polling'

function fakeDocument() {
  let listener: (() => void) | null = null
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: string, fn: unknown) => {
      listener = fn as () => void
    },
    removeEventListener: () => {
      listener = null
    },
  }
  return {
    doc,
    setVisibility(state: DocumentVisibilityState) {
      doc.visibilityState = state
      listener?.()
    },
  }
}

describe('startPolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('backs off while nothing changes and caps at maxMs', async () => {
    const { doc } = fakeDocument()
    const task = vi.fn().mockResolvedValue(false)
    const stop = startPolling(task, { minMs: 15_000, maxMs: 60_000 }, doc)

    await vi.advanceTimersByTimeAsync(15_000)
    expect(task).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(task).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(task).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(task).toHaveBeenCalledTimes(4)
    stop()
  })

  it('returns to minMs after a change', async () => {
    const { doc } = fakeDocument()
    const task = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
    const stop = startPolling(task, { minMs: 15_000, maxMs: 60_000 }, doc)

    await vi.advanceTimersByTimeAsync(45_000)
    expect(task).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(task).toHaveBeenCalledTimes(3)
    stop()
  })

  it('does not run while hidden and catches up when visible again', async () => {
    const { doc, setVisibility } = fakeDocument()
    const task = vi.fn().mockResolvedValue(false)
    const stop = startPolling(task, { minMs: 15_000, maxMs: 60_000 }, doc)

    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(task).not.toHaveBeenCalled()

    setVisibility('visible')
    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)
    stop()
  })

  it('keeps going after a failed run', async () => {
    const { doc } = fakeDocument()
    const task = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(false)
    const stop = startPolling(task, { minMs: 15_000, maxMs: 60_000 }, doc)

    await vi.advanceTimersByTimeAsync(45_000)
    expect(task).toHaveBeenCalledTimes(2)
    stop()
  })

  it('stops', async () => {
    const { doc } = fakeDocument()
    const task = vi.fn().mockResolvedValue(true)
    const stop = startPolling(task, { minMs: 15_000, maxMs: 60_000 }, doc)

    stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(task).not.toHaveBeenCalled()
  })
})
