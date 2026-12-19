const { test } = require('node:test');
const assert = require('node:assert/strict');
const { callPermissionAllowed, hostAllowed, pickerEntries } = require('../src/media-permissions');
const teams = ['microsoft.com', 'teams.cloud.microsoft', 'skype.com'];

test('check handler: camera/micro/chia sẻ màn hình cho đúng tên miền của app', () => {
  for (const p of ['media', 'display-capture', 'speaker-selection']) {
    assert.equal(callPermissionAllowed(p, 'https://teams.microsoft.com/v2/', teams), true, p);
    assert.equal(callPermissionAllowed(p, 'https://x.teams.cloud.microsoft/', teams), true, p);
  }
});
test('từ chối: tên miền lạ, giống tên, http, URL hỏng, quyền khác', () => {
  assert.equal(callPermissionAllowed('media', 'https://evil.com/', teams), false);
  assert.equal(callPermissionAllowed('media', 'https://notmicrosoft.com/', teams), false);
  assert.equal(callPermissionAllowed('media', 'https://microsoft.com.evil.com/', teams), false);
  assert.equal(callPermissionAllowed('media', 'http://teams.microsoft.com/', teams), false);
  assert.equal(callPermissionAllowed('media', 'not a url', teams), false);
  assert.equal(callPermissionAllowed('media', '', teams), false);
  assert.equal(callPermissionAllowed('geolocation', 'https://teams.microsoft.com/', teams), false);
  assert.equal(callPermissionAllowed('notifications', 'https://teams.microsoft.com/', teams), false);
  assert.equal(hostAllowed('https://teams.microsoft.com', undefined), false);
  assert.equal(hostAllowed('https://teams.microsoft.com', []), false);
});
test('hộp chọn dự phòng: màn hình trước, bỏ cửa sổ không tên và cửa sổ của app, giới hạn số cửa sổ', () => {
  const src = [{ id: 'screen:1:0', name: 'Màn hình 1' }, { id: 'window:5:0', name: 'simpleWork' }, { id: 'window:6:0', name: ' ' }, { id: 'window:7:0', name: 'Excel' }];
  const r = pickerEntries(src, ['simpleWork']);
  assert.deepEqual(r.screens.map((s) => s.id), ['screen:1:0']);
  assert.deepEqual(r.windows.map((s) => s.name), ['Excel']);
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `window:${i}:0`, name: 'W' + i }));
  assert.equal(pickerEntries(many).windows.length, 25);
  assert.deepEqual(pickerEntries(null), { screens: [], windows: [] });
});
