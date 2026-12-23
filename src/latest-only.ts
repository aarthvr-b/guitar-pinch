/**
 * Runs one item at a time and keeps only the newest one waiting, so a slow
 * consumer skips items and never builds a backlog.
 */
export class LatestOnly<T> {
  private running = false
  private waiting: { item: T } | null = null

  constructor(
    private readonly run: (item: T) => Promise<void>,
    /** Called with an item that a newer one replaced before it could run. */
    private readonly skip: (item: T) => void,
  ) {}

  add(item: T): void {
    if (this.waiting) this.skip(this.waiting.item)
    this.waiting = { item }
    if (!this.running) void this.drain()
  }

  private async drain(): Promise<void> {
    this.running = true
    try {
      while (this.waiting) {
        const { item } = this.waiting
        this.waiting = null
        await this.run(item)
      }
    } finally {
      this.running = false
    }
  }
}
