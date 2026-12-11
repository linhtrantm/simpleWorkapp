const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transfer } = require('../src/popup-transfer');
for (const fail of [false, true]) test(`chuyển popup: lỗi=${fail}, không đóng trong callback và không mở trùng`, async () => {
  const queue = []; let opens = 0, closes = 0, errors = 0;
  const run = transfer({ defer: (fn) => queue.push(fn), openExternal: async () => { opens++; if (fail) throw Error('private URL'); }, onError: () => errors++ });
  const child = { isDestroyed: () => false, close: () => closes++ };
  assert.equal(run('https://example.com', child), true);
  assert.equal(run('https://example.com/redirect', child), false);
  assert.equal(opens, 0); assert.equal(closes, 0);
  await queue.shift()();
  assert.equal(opens, 1); assert.equal(closes, 0); assert.equal(errors, Number(fail));
  queue.shift()(); assert.equal(closes, 1);
});
test('popup đã đóng trong lúc chờ mở link không bị đóng lần nữa', async () => {
  const queue = []; let closed = false;
  const run = transfer({ defer: (fn) => queue.push(fn), openExternal: async () => { closed = true; } });
  run('https://example.com', { isDestroyed: () => closed, close() { throw Error('đóng trùng'); } });
  await queue.shift()(); queue.shift()();
});
