const { test } = require('node:test');
const assert = require('node:assert/strict');
const { candidates, best, fileName } = require('../src/app-icons');
test('ứng viên: chỉ https, bỏ trùng, ảnh cuối danh sách lên trước, tối đa 4', () => {
  assert.deepEqual(candidates(['http://a.com/x.png', 'https://a.com/1.ico', 'https://a.com/2.png', 'https://a.com/2.png', 'javascript:alert(1)', 5, null]), ['https://a.com/2.png', 'https://a.com/1.ico']);
  assert.equal(candidates(Array.from({ length: 9 }, (_, i) => `https://a.com/${i}.png`)).length, 4);
  assert.deepEqual(candidates(undefined), []);
});
test('chọn ảnh: lớn nhất, bỏ ảnh nhỏ hoặc méo', () => {
  const a = { width: 32, height: 32, png: 'a' }, b = { width: 180, height: 180, png: 'b' }, tiny = { width: 8, height: 8 }, wide = { width: 400, height: 100 };
  assert.equal(best([a, b, tiny, wide]).png, 'b');
  assert.equal(best([tiny, wide]), null);
  assert.equal(best([]), null);
  assert.equal(best(null), null);
});
test('tên file an toàn', () => {
  assert.equal(fileName('custom-abc123'), 'custom-abc123.png');
  assert.equal(fileName('../../etc/passwd'), 'etcpasswd.png');
});
