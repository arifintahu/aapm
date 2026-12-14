/**
 * Runs tasks one at a time. The relayer wallet sends every transaction, so two concurrent sends would race for
 * the same account nonce; serializing them keeps nonces in order without tracking them by hand.
 */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
