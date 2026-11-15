/**
 * One job at a time. `work(job, signal)` does the job; aborting the signal (`cancel`) is how a running one is
 * stopped. A job is any object with an `id`; a failing job is dropped and the next one starts.
 */
export function createQueue({ work }) {
  const waiting = [];
  let running = null; // { job, controller }

  async function next() {
    if (running || !waiting.length) return;
    const job = waiting.shift();
    running = { job, controller: new AbortController() };
    try {
      await work(job, running.controller.signal);
    } catch {
      // `work` reports its own failures; one job's error must not stop the queue.
    }
    running = null;
    next();
  }

  return {
    /** A job waits at most once: one asked again while it still runs is added, one that waits already is not. */
    add(job) {
      if (!waiting.includes(job)) waiting.push(job);
      next();
    },
    /** True when the job was running or waiting; it is stopped and no longer waits. */
    cancel(id) {
      const at = waiting.findIndex((job) => job.id === id);
      if (at >= 0) waiting.splice(at, 1);
      if (running?.job.id === id) running.controller.abort();
      return at >= 0 || running?.job.id === id;
    },
    /** `index` counts the waiting jobs (0 = next); the running one cannot be moved. */
    move(id, index) {
      const at = waiting.findIndex((job) => job.id === id);
      if (at < 0) return false;
      const [job] = waiting.splice(at, 1);
      waiting.splice(Math.max(0, Math.min(index, waiting.length)), 0, job);
      return true;
    },
    list: () => [...new Set([...(running ? [running.job] : []), ...waiting])],
    current: () => running?.job ?? null,
  };
}
