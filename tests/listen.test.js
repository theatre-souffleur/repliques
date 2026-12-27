import test from 'node:test';
import assert from 'node:assert/strict';

test('un micro autorisé après avoir quitté la répétition est libéré', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous);
    else delete globalThis.navigator;
  });
  let grant, stopped = false;
  const permission = new Promise(resolve => { grant = resolve; });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, value: { userAgent: 'test', mediaDevices: { getUserMedia: () => permission } }
  });
  const { Listener } = await import('../public/js/listen.js');
  const listener = new Listener({ mode: 'silence', onNotice: () => assert.fail('notification tardive') });
  const opening = listener.prepare();
  listener.close();
  grant({ getTracks: () => [{ stop() { stopped = true; } }] });
  await opening;
  assert.equal(stopped, true);
  assert.equal(listener.stream, null);
});
