import { el } from './dom'
import type { HandInputStatus } from './hand-input'

const TEXT: Record<Exclude<HandInputStatus['state'], 'error' | 'ready'>, string> = {
  'starting-camera': 'Starting the camera. Allow access if the browser asks.',
  'loading-model': 'Loading the hand model.',
}

/** Shows what the hand input is doing or what went wrong. Leaves the box empty when it is ready. */
export function showInputStatus(box: HTMLElement, status: HandInputStatus): void {
  if (status.state === 'ready') {
    box.replaceChildren()
    return
  }
  box.replaceChildren(el('p', {}, status.state === 'error' ? status.message : TEXT[status.state]))
  if (status.state === 'error' && status.retry) {
    box.append(el('button', { type: 'button', onclick: status.retry }, 'Try again'))
  }
}
