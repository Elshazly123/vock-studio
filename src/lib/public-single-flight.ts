// Collapse simultaneous anonymous cache lookups within a warm instance.
// No value or exception survives the pending read; writes and private data never use this.
export function publicSingleFlight<T>(read: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    if (pending) return pending;
    const task = Promise.resolve().then(read);
    pending = task;
    const clear = () => { if (pending === task) pending = undefined; };
    void task.then(clear,clear);
    return task;
  };
}
