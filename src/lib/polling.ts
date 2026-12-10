export interface PollerOptions {
  /** Delay used right after something changed. */
  minMs: number
  /** Longest delay reached while nothing changes. */
  maxMs: number
}

/**
 * Runs `task` on an adaptive schedule that stops completely while the tab is hidden.
 * The delay doubles (up to `maxMs`) each time `task` resolves to false or fails, and
 * returns to `minMs` when it resolves to true. Becoming visible again runs it
 * immediately if at least `minMs` has passed since the last run.
 *
 * The first run happens after `minMs`; callers do their own initial load.
 * Returns a function that stops the poller.
 */
export function startPolling(
  task: () => Promise<boolean>,
  { minMs, maxMs }: PollerOptions,
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> = document
): () => void {
  let delay = minMs
  let lastRun = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let stopped = false

  const clear = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  const schedule = (ms: number) => {
    clear()
    if (stopped || doc.visibilityState === 'hidden') return
    timer = setTimeout(run, ms)
  }

  const run = async () => {
    clear()
    if (stopped || running) return
    running = true
    let changed = false
    try {
      changed = await task()
    } catch {
    } finally {
      running = false
      lastRun = Date.now()
    }
    delay = changed ? minMs : Math.min(delay * 2, maxMs)
    schedule(delay)
  }

  const onVisibilityChange = () => {
    if (doc.visibilityState === 'hidden') {
      clear()
      return
    }
    delay = minMs
    const wait = minMs - (Date.now() - lastRun)
    if (wait <= 0) void run()
    else if (!running) schedule(wait)
  }

  doc.addEventListener('visibilitychange', onVisibilityChange)
  schedule(delay)

  return () => {
    stopped = true
    clear()
    doc.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

/**
 * Loads notifications now, then every 1 to 5 minutes while the tab is visible.
 */
export function startNotificationPolling(
  load: () => Promise<Array<{ id: string; isRead: boolean }> | null>
): () => void {
  let signature = ''
  const check = async () => {
    const items = await load()
    if (!items) return false
    const next = items.map((n) => `${n.id}:${n.isRead}`).join()
    const changed = next !== signature
    signature = next
    return changed
  }
  void check()
  return startPolling(check, { minMs: 60_000, maxMs: 300_000 })
}
