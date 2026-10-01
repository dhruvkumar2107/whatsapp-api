import { enqueueMessage } from '@/lib/workers/message-worker'
import { processOutgoingMessage } from '@/lib/workers/message-worker'

/**
 * Sends a message by either:
 * 1. Pushing to BullMQ queue (when Redis is available and worker is running, e.g. self-hosted)
 * 2. Directly executing inline (Vercel serverless — no persistent worker, so we call Meta API immediately)
 *
 * On Vercel, BullMQ jobs are enqueued in Redis but no Worker process picks them up because
 * Lambda functions freeze after the response is sent. The inline path guarantees delivery.
 */
export function enqueueMessageSend(messageId: string, conversationId: string): void {
  // On Vercel (serverless), process the message inline immediately.
  // We still try to enqueue (for self-hosted with a worker), but always also run inline
  // so the message is sent even if no worker is consuming the queue.
  const isVercel = process.env.VERCEL === '1'

  if (isVercel) {
    // Direct inline execution — fire and forget, doesn't block response
    void processOutgoingMessage({ messageId, conversationId }).catch((err) => {
      console.error('[MessageSend] Inline send failed:', messageId, err)
    })
    return
  }

  // Non-Vercel (self-hosted with a persistent BullMQ worker)
  void enqueueMessage(messageId, conversationId).catch((err) => {
    console.error('[MessageQueue] Failed to enqueue send, falling back to inline:', messageId, err)
    // Fallback: run inline if queue fails
    void processOutgoingMessage({ messageId, conversationId }).catch((e) => {
      console.error('[MessageSend] Inline fallback also failed:', messageId, e)
    })
  })
}