// Test bố cục cửa sổ (Soft Atelier): node scripts/test-layouts.js (hoặc npm test)
const assert = require('assert');
const L = require('../src/layouts');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (err) {
    process.exitCode = 1;
    console.log('FAIL  ' + name + '\n      ' + (err.message || err).split('\n').join('\n      '));
  }
}

test('giá trị lạ hoặc thiếu về mặc định (rail, standard, normal)', () => {
  assert.equal(L.cleanLayout('x'), 'rail');
  assert.equal(L.cleanLayout(undefined), 'rail');
  assert.equal(L.cleanSkin(5), 'standard');
  assert.equal(L.cleanDensity(null), 'normal');
  assert.equal(L.cleanIconShape('x'), 'squircle');
  for (const l of L.LAYOUTS) assert.equal(L.cleanLayout(l), l);
  for (const s of L.SKINS) assert.equal(L.cleanSkin(s), s);
  for (const d of L.DENSITIES) assert.equal(L.cleanDensity(d), d);
});

test('thông số tab ngang theo mật độ [gọn, vừa, thoáng]', () => {
  const exp = { compact: [48, 32, 26, 18, 6, 8, 6, 8], normal: [58, 38, 32, 22, 10, 10, 7, 10], cozy: [66, 44, 38, 26, 12, 12, 8, 12] };
  for (const [d, [tb, navH, itemH, icon, inset, radius, gap, padX]] of Object.entries(exp)) {
    const s = L.shell({ layout: 'tabs', density: d });
    assert.deepEqual([s.tb, s.navH, s.itemH, s.icon, s.inset, s.radius, s.gap, s.padX], [tb, navH, itemH, icon, inset, radius, gap, padX], d);
    assert.equal(s.width, 0);
    assert.equal(s.navH, s.itemH + 2 * s.pad, 'khay = mục + 2 lần đệm');
  }
});

test('thanh icon theo mật độ: rộng 52/60/68, icon 24/28/32, mục 40/46/52', () => {
  const exp = { compact: [52, 24, 40, 4], normal: [60, 28, 46, 5], cozy: [68, 32, 52, 6] };
  for (const [d, [w, icon, itemH, pad]] of Object.entries(exp)) {
    const s = L.shell({ layout: 'rail', density: d, iconLevel: 4 });
    assert.deepEqual([s.width, s.icon, s.itemH, s.pad, s.label], [w, icon, itemH, pad, false], d);
  }
});

test('thanh icon: thanh trượt cỡ icon đổi ±2px mỗi mức, mức lạ về 4', () => {
  const at = (lv) => L.shell({ layout: 'rail', density: 'normal', iconLevel: lv });
  assert.equal(at(4).icon, 28);
  assert.equal(at(6).icon, 32);
  assert.equal(at(1).icon, 22);
  assert.equal(at(99).icon, 28);
  assert.ok(at(6).width > at(1).width);
});

test('danh sách theo mật độ: rộng 136/156/176, mục 32/38/44, icon 18/22/26; thu gọn dùng bề rộng thanh icon', () => {
  const exp = { compact: [136, 32, 18, 4], normal: [156, 38, 22, 5], cozy: [176, 44, 26, 6] };
  for (const [d, [w, itemH, icon, pad]] of Object.entries(exp)) {
    const s = L.shell({ layout: 'list', density: d });
    assert.deepEqual([s.width, s.itemH, s.icon, s.pad, s.label, s.collapsed], [w, itemH, icon, pad, true, false], d);
    const c = L.shell({ layout: 'list', density: d, collapsed: true });
    assert.deepEqual([c.width, c.label, c.collapsed], [L.shell({ layout: 'rail', density: d }).width, false, true], d);
  }
});

test('khung nội dung: lề, bo góc theo mật độ, không phụ thuộc kiểu', () => {
  for (const [d, inset, radius] of [['compact', 6, 8], ['normal', 10, 10], ['cozy', 12, 12]]) {
    for (const layout of L.LAYOUTS) {
      const s = L.shell({ layout, density: d });
      assert.equal(s.inset, inset);
      assert.equal(s.radius, radius);
      assert.equal(s.cb, inset);
      assert.equal(s.cy, s.tb, 'mép trên khung nội dung = ngay dưới thanh tiêu đề');
    }
  }
});

test('khung nội dung tab ngang: lề trái, phải, dưới bằng inset', () => {
  const s = L.shell({ layout: 'tabs', density: 'normal' });
  assert.deepEqual(L.contentRect(1440, 900, s), { x: 10, y: 58, width: 1420, height: 900 - 58 - 10 });
});

test('thanh dọc: khay và khung là hai bề mặt cách nhau đúng inset, căn cùng mép trên', () => {
  const s = L.shell({ layout: 'rail', density: 'normal', side: 'left', iconLevel: 4 });
  // khay: x = inset .. inset+60; khung bắt đầu sau một khe nữa
  assert.deepEqual(L.contentRect(1440, 900, s), { x: 10 + 60 + 10, y: 58, width: 1440 - 80 - 10, height: 900 - 58 - 10 });
  const r = L.shell({ layout: 'rail', density: 'normal', side: 'right', iconLevel: 4 });
  assert.deepEqual(L.contentRect(1440, 900, r), { x: 10, y: 58, width: 1440 - 10 - 80, height: 900 - 58 - 10 });
  const t = L.shell({ layout: 'tabs', density: 'normal', side: 'right' });
  assert.equal(t.side, 'left', 'tab ngang luôn ở trái');
});

test('vùng nội dung không âm và không đè lên khay ở mọi bố cục, kiểu, bên, mật độ, cỡ cửa sổ', () => {
  for (const layout of L.LAYOUTS)
    for (const skin of L.SKINS)
      for (const side of L.SIDES)
        for (const density of L.DENSITIES)
          for (const collapsed of [false, true])
            for (let iconLevel = 1; iconLevel <= 6; iconLevel++) {
              const s = L.shell({ layout, skin, side, density, collapsed, iconLevel });
              for (const [w, h] of [[300, 200], [860, 520], [860, 560], [1440, 900], [2560, 1440]]) {
                const r = L.contentRect(w, h, s);
                const tag = `${layout}/${skin}/${side}/${density}/${collapsed}/${iconLevel} ${w}x${h}`;
                assert.ok(r.width >= 0 && r.height >= 0, tag);
                if (s.side === 'right' || layout === 'tabs') assert.ok(r.x + r.width <= Math.max(w, 0) + 0.5, tag);
                if (s.width && s.side !== 'right') assert.ok(r.x >= s.inset + s.width + s.inset - 0.5, tag + ' đè khay');
                if (s.width && s.side === 'right') assert.ok(r.x + r.width <= Math.max(0, w - s.inset - s.width - s.inset) + 0.5 || w < 100, tag + ' đè khay phải');
                if (w >= 860 && h >= 520) assert.ok(r.width >= 600 && r.height >= 400, `đủ chỗ cho nội dung ${tag}`);
              }
            }
});

test('kiểu không đổi hình học (chỉ khác cách chọn)', () => {
  for (const layout of L.LAYOUTS) {
    const a = L.shell({ layout, skin: 'standard', density: 'cozy' });
    for (const skin of ['hairline', 'floating']) assert.deepEqual(L.shell({ layout, skin, density: 'cozy' }), a);
  }
});

test('Cài đặt mở: khay dọc ẩn, khung nội dung dùng cả bề ngang; tab ngang không đổi hình học', () => {
  for (const side of L.SIDES) {
    const open = L.shell({ layout: 'rail', density: 'normal', side, hideNav: true });
    assert.deepEqual(L.contentRect(1440, 900, open), { x: 10, y: 58, width: 1420, height: 832 });
    assert.equal(open.navHidden, true);
  }
  assert.deepEqual(L.shell({ layout: 'tabs', density: 'normal', hideNav: true }).cx, L.shell({ layout: 'tabs', density: 'normal' }).cx);
});

console.log(`\n${passed} test đạt${process.exitCode ? ', CÓ TEST LỖI' : ''}`);
