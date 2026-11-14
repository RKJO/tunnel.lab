import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from './queue.mjs';

const tick = () => new Promise((resolve) => setImmediate(resolve));

/** A fake `work`: each call waits until the test finishes or fails it; abort rejects. */
function fakeWork() {
  const log = [];
  let running = 0;
  const calls = new Map();
  const work = (job, signal) =>
    new Promise((resolve, reject) => {
      running++;
      assert.equal(running, 1, 'never two at once');
      log.push(job.id);
      const end = (fn) => (arg) => {
        running--;
        fn(arg);
      };
      calls.set(job.id, { done: end(resolve), fail: end(reject), signal });
      signal.addEventListener('abort', () => calls.get(job.id).fail(new Error('aborted')));
    });
  return { work, log, calls };
}

test('two jobs run one after another; adding the second does not stop the first', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  await tick();
  assert.deepEqual(log, ['a']);
  assert.equal(calls.get('a').signal.aborted, false);
  assert.equal(queue.current().id, 'a');
  calls.get('a').done();
  await tick();
  assert.deepEqual(log, ['a', 'b']);
  calls.get('b').done();
  await tick();
  assert.equal(queue.current(), null);
  assert.deepEqual(queue.list(), []);
});

test('cancel of the running job aborts it and starts the next', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  await tick();
  assert.equal(queue.cancel('a'), true);
  assert.equal(calls.get('a').signal.aborted, true);
  await tick();
  assert.deepEqual(log, ['a', 'b']);
  assert.equal(queue.cancel('nope'), false);
});

test('cancel of a waiting job removes it', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  await tick();
  queue.cancel('b');
  calls.get('a').done();
  await tick();
  assert.deepEqual(log, ['a']);
});

test('an error in one job does not stop the next', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  await tick();
  calls.get('a').fail(new Error('boom'));
  await tick();
  assert.deepEqual(log, ['a', 'b']);
});

test('move reorders the waiting jobs only', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  for (const id of ['a', 'b', 'c', 'd']) queue.add({ id });
  await tick();
  queue.move('d', 0);
  assert.deepEqual(queue.list().map((j) => j.id), ['a', 'd', 'b', 'c']);
  queue.move('c', 99);
  queue.move('a', 0); // the running one stays first
  assert.deepEqual(queue.list().map((j) => j.id), ['a', 'd', 'b', 'c']);
  calls.get('a').done();
  await tick();
  assert.deepEqual(log, ['a', 'd']);
});

test('a job asked again while it runs waits once; cancel then takes both', async () => {
  const { work, log, calls } = fakeWork();
  const queue = createQueue({ work });
  const a = { id: 'a' };
  queue.add(a);
  await tick();
  queue.cancel('a');
  queue.add(a);
  queue.add(a);
  assert.deepEqual(queue.list(), [a]);
  await tick();
  assert.deepEqual(log, ['a', 'a']);
  assert.equal(calls.get('a').signal.aborted, false);

  queue.add(a);
  assert.equal(queue.cancel('a'), true);
  await tick();
  assert.deepEqual(log, ['a', 'a']);
  assert.deepEqual(queue.list(), []);
  assert.equal(queue.cancel('a'), false);
});
