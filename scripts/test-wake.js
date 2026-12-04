const assert = require('node:assert/strict');
const { decide, MAX_CHECKS, DRAFT_CHECK } = require('../src/wake-core');
const base = { enabled: true, slept: 60000, viewing: true, draft: false };
const at = (patch) => decide({ ...base, ...patch });
assert.equal(at({ slept: 59999 }), 'none');
assert.equal(at({ enabled: false }), 'none');
assert.equal(at({}), 'reload');
assert.equal(at({ draft: true }), 'defer');
assert.equal(at({ draft: true, viewing: false }), 'reload');
assert.equal(at({ draft: false, checks: 2 }), 'reload');
assert.equal(at({ handoff: true }), 'handoff');
assert.equal(at({ destroyed: true }), 'destroyed');
assert.equal(at({ done: true }), 'none');
assert.equal(at({ draft: true, checks: MAX_CHECKS }), 'limit');
const vm = require('node:vm');
const inspect = (el) => vm.runInNewContext(DRAFT_CHECK, { document: { activeElement: el } });
assert.equal(inspect({ tagName: 'TEXTAREA', value: 'draft' }), true);
assert.equal(inspect({ tagName: 'INPUT', value: '' }), false);
assert.equal(inspect({ tagName: 'IFRAME' }), true);
assert.equal(inspect({ isContentEditable: true, closest() { return this; }, textContent: 'draft' }), true);
console.log('wake: decisions and read-only draft inspection passed');
// Exercise actual main orchestration with Electron replaced by a tiny fake.
(async () => {
  const fs = require('node:fs');
  const { EventEmitter } = require('node:events');
  const source = fs.readFileSync(require.resolve('../src/main'), 'utf8');
  const block = source.slice(source.indexOf('let sleepStartedAt = 0;'), source.indexOf('\nfunction pmsetOnBattery()'));
  async function scenario({ draft = false, viewing = true, handoff = false, destroyed = false, enabled = true, slept = 60000 } = {}) {
    const timers = new Map(); let serial = 0, reloads = 0;
    const window = new EventEmitter(); window.isDestroyed = () => false;
    let hasDraft = draft, focused = viewing;
    const wc = { isDestroyed: () => destroyed, executeJavaScript: async () => hasDraft, isLoading: () => false, reload: () => reloads++ };
    const context = { wakeCore: require('../src/wake-core'), Date: { now: () => 1000000 },
      setTimeout: (fn) => { timers.set(++serial, fn); return serial; }, clearTimeout: (id) => timers.delete(id),
      win: window, settings: { reloadOnWake: enabled }, views: new Map([['zalo', { webContents: wc }]]),
      handoff: new Set(handoff ? ['zalo'] : []), isViewing: () => focused,
      loadState: new Map(), loadKind: new Map(), reloadTab() {}, logNotify() {} };
    vm.runInNewContext(block + `\nsleepStartedAt = Date.now() - ${slept}; refreshAfterWake();`, context);
    const flush = async () => { const batch = [...timers.values()]; timers.clear(); for (const fn of batch) await fn(); await new Promise(setImmediate); };
    await flush();
    const initial = reloads;
    hasDraft = false;
    await flush();
    window.emit('blur'); await flush();
    return [initial, reloads];
  }
  assert.deepEqual(await scenario(), [1, 1]);
  assert.deepEqual(await scenario({ draft: true }), [0, 1]);
  for (const options of [{ slept: 59999 }, { enabled: false }, { handoff: true }, { destroyed: true }]) assert.deepEqual(await scenario(options), [0, 0]);
  console.log('wake: actual main recovery, deferral and duplicate prevention passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
