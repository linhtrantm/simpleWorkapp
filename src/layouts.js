// Bố cục của cửa sổ chính (logic thuần, có test: scripts/test-layouts.js).
// Soft Atelier: thanh tiêu đề (traffic lights, thương hiệu, Cài đặt) ở trên cùng; thanh chọn app là một "khay nổi" riêng
// (hàng tab trong thanh tiêu đề, hoặc khối dọc bên trái/phải); vùng nội dung là khung lùi vào (inset) có bo góc.
// Mọi kích thước là CSS pixel (DIP), theo mật độ [gọn, vừa, thoáng].

const LAYOUTS = ['rail', 'list', 'tabs']; // rail = thanh icon dọc (mặc định), list = danh sách, tabs = tab ngang
const SKINS = ['standard', 'hairline', 'floating']; // standard = nền trung tính, hairline = vạch accent, floating = thẻ nổi
const SIDES = ['left', 'right']; // bên đặt thanh dọc (thanh icon, danh sách); tab ngang không có
const ICON_SHAPES = ['squircle', 'round', 'glyph'];
const DENSITIES = ['compact', 'normal', 'cozy'];
const ICON_LEVELS = [1, 2, 3, 4, 5, 6]; // cỡ icon của thanh icon: mức 4 là tham chiếu, mỗi mức ±2px

const pick = (list, v, d) => (list.includes(v) ? v : d);
const cleanLayout = (v) => pick(LAYOUTS, v, 'rail');
const cleanSkin = (v) => pick(SKINS, v, 'standard');
const cleanDensity = (v) => pick(DENSITIES, v, 'normal');
const cleanSide = (v) => pick(SIDES, v, 'left');
const cleanIconShape = (v) => pick(ICON_SHAPES, v, 'squircle');

const T = { compact: 0, normal: 1, cozy: 2 };
const by = (a) => (d) => a[T[d]];
const TITLE = by([48, 58, 66]); // chiều cao thanh tiêu đề
const INSET = by([6, 10, 12]); // lề khung nội dung
const RADIUS = by([8, 10, 12]); // bo góc khung nội dung
const NAV_H = by([32, 38, 44]); // khay tab ngang
const NAV_RADIUS = by([9, 11, 13]);
const TAB_ITEM = by([26, 32, 38]);
const TAB_ICON = by([18, 22, 26]);
const GAP = by([6, 7, 8]); // khoảng icon-nhãn
const PAD_X = by([8, 10, 12]); // đệm ngang của mục tab/danh sách
const RAIL_W = by([52, 60, 68]);
const RAIL_ICON = by([24, 28, 32]);
const RAIL_ITEM = by([40, 46, 52]);
const RAIL_PAD = by([4, 5, 6]);
const LIST_W = by([136, 156, 176]);
const LIST_ITEM = by([32, 38, 44]);
const LIST_ICON = by([18, 22, 26]);
const LIST_PAD = by([4, 5, 6]);

// Trả về mô tả khay chọn app và khung nội dung:
//  { layout, side, density, navHidden, tb, inset, radius, width, icon, itemH, gap, padX, pad, navH, navRadius, label, collapsed, cx, cy, cr, cb }
//  - tb: chiều cao thanh tiêu đề (cũng là mép trên của khung nội dung)
//  - width: bề rộng khay dọc (0 với tab ngang)
//  - cx, cy, cr, cb: lề trái, trên, phải, dưới của khung nội dung so với cửa sổ (dùng cho cả view web và màn hình chờ)
function shell({ layout, density, collapsed, iconLevel, side, hideNav } = {}) {
  const l = cleanLayout(layout);
  const d = cleanDensity(density);
  const sd = l === 'tabs' ? 'left' : cleanSide(side);
  const inset = INSET(d);
  const base = { layout: l, side: sd, density: d, tb: TITLE(d), inset, radius: RADIUS(d), gap: GAP(d), padX: PAD_X(d), navRadius: NAV_RADIUS(d), collapsed: false };
  if (l === 'tabs') {
    return { ...base, width: 0, icon: TAB_ICON(d), itemH: TAB_ITEM(d), pad: 3, navH: NAV_H(d), label: true, cx: inset, cy: base.tb, cr: inset, cb: inset };
  }
  const lv = Number.isInteger(iconLevel) && iconLevel >= 1 && iconLevel <= 6 ? iconLevel : 4;
  const adj = (lv - 4) * 2;
  let width, icon, itemH, pad, label;
  if (l === 'list' && !collapsed) {
    ({ width, icon, itemH, pad, label } = { width: LIST_W(d), icon: LIST_ICON(d), itemH: LIST_ITEM(d), pad: LIST_PAD(d), label: true });
  } else if (l === 'list') {
    ({ width, icon, itemH, pad, label } = { width: RAIL_W(d), icon: RAIL_ICON(d), itemH: LIST_ITEM(d), pad: RAIL_PAD(d), label: false });
  } else {
    ({ width, icon, itemH, pad, label } = { width: RAIL_W(d) + adj, icon: RAIL_ICON(d) + adj, itemH: RAIL_ITEM(d) + adj, pad: RAIL_PAD(d), label: false });
  }
  // hideNav: Cài đặt đang mở thì khay chọn app dọc được ẩn, khung nội dung dùng cả bề ngang
  const span = hideNav ? inset : inset + width + inset; // khay + hai khe
  return { ...base, width, icon, itemH, pad, navH: 0, label, collapsed: l === 'list' && !!collapsed, navHidden: !!hideNav, cx: sd === 'right' ? inset : span, cy: base.tb, cr: sd === 'right' ? span : inset, cb: inset };
}

// Vùng nội dung (các view web) cho cửa sổ rộng winW cao winH; không bao giờ âm.
function contentRect(winW, winH, s) {
  return {
    x: s.cx,
    y: s.cy,
    width: Math.max(0, winW - s.cx - s.cr),
    height: Math.max(0, winH - s.cy - s.cb)
  };
}

module.exports = { ICON_LEVELS, LAYOUTS, SKINS, SIDES, ICON_SHAPES, DENSITIES, cleanLayout, cleanSkin, cleanDensity, cleanSide, cleanIconShape, shell, contentRect };
