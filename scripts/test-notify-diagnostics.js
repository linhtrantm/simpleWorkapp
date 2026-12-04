const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { isOutlook, needsKeepAlive } = require('../src/auth-hosts');
for (const host of ['outlook.cloud.microsoft', 'outlook.office.com', 'outlook.live.com']) assert.equal(isOutlook(host), true);
for (const host of ['teams.microsoft.com', 'outlook.cloud.microsoft.evil.test', 'example.com']) assert.equal(isOutlook(host), false);
assert.equal(needsKeepAlive('teams.microsoft.com'), true);
async function run(enabled) {
  let api; const sent = [];
  await new Promise((resolve, reject) => {
    vm.runInNewContext(fs.readFileSync(require.resolve('../src/notify-bridge'), 'utf8'), {
      process: { argv: enabled ? ['--sw-notify-diagnostics'] : [] },
      require: () => ({
        contextBridge: { exposeInMainWorld: (_name, value) => { api = value; } },
        ipcRenderer: { on() {}, send: (...args) => sent.push(args) },
        webFrame: { executeJavaScript: async (source) => {
          try {
            const window = { __swNotify: api, addEventListener() {} };
            vm.runInNewContext(source, { window, EventTarget, navigator: {}, document: { visibilityState: 'visible', hasFocus: () => false, addEventListener() {} }, setTimeout });
            resolve();
          } catch (err) { reject(err); throw err; }
        } }
      })
    });
  });
  return sent;
}
(async () => {
  assert.deepEqual(await run(false), []);
  assert.deepEqual(await run(true), [['notify:diagnostic', 'ready', true, false, false]]);
  console.log('notify diagnostics: host isolation, opt-in and metadata-only readiness passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
