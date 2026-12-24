/** Long enough for a slow audio device to wake up. */
const PROBE_MS = 1000

/**
 * Whether the page may make sound without a click. Browsers keep a page silent until the player has clicked
 * or typed in it, unless they already trust the site. A pinch does not count as a click.
 */
export async function soundAllowed(): Promise<boolean> {
  if (navigator.userActivation?.hasBeenActive) return true
  const context = new AudioContext()
  const allowed = await Promise.race([
    // While sound is blocked, this neither succeeds nor fails.
    context.resume().then(() => true, () => false),
    new Promise<boolean>((resolve) => setTimeout(resolve, PROBE_MS, false)),
  ])
  void context.close()
  return allowed
}
