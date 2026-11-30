// Chủ đề của app (dùng chung cho tiến trình chính và các trang giao diện).
// Một chủ đề gồm hai phần áp cùng lúc: bảng màu của nền app (nền, thẻ, chữ, viền) và màu thanh bên (khung, kiểu Outlook).
(function (root) {
  // Màu nhấn mặc định (đồng ấm, bản dùng trên nền sáng). Bản dùng trên nền tối do theme.css quyết định (#dbad83). Đã bỏ tuỳ chọn đổi màu nhấn.
  const ACCENT = '#a97145';

  // style: kiểu thẻ (clean gọn, soft viền mảnh bóng nhẹ, sticker viền dày có bóng lệch, notebook vở kẻ dòng, sketch viền phác thảo); bg: hoạ tiết nền (none, grid, dots, hearts, flowers, tulips, noel); font: baloo, quicksand, patrick, mali, pangolin hoặc default (font hệ thống). Theo bộ giao diện của Brezel.
  // accent: màu nhấn riêng của chủ đề (nút chính, vạch chọn, tag đang làm).
  // palette: bg = nền trang, card = nền thẻ, rule = viền, ink = chữ chính, soft = chữ phụ (đặt token theo vai trò, theo theme.md).
  // frame.css: nền thanh bên (đặc hoặc dải màu); frame.base: màu đại diện để chọn chữ sáng/tối và tô nền cửa sổ.
  // Chọn một chủ đề thì ghi đè cả sáng/tối của hệ thống. Nội dung các trang web (Zalo, Teams...) không đổi.
  const THEMES = {
    paper: { // ngà ấm, nhám, tương phản dịu, tinh thần biên tập
      accent: '#3a4462',
      style: 'clean', bg: 'none',
      palette: { dark: false, bg: '#f3efe6', card: '#fffdf8', rule: '#e4ddcc', ink: '#25262b', soft: '#5f6270' },
      frame: { css: 'linear-gradient(180deg, #efe6d2, #e2d3b4)', base: '#e8dcc2' }
    },
    pink: { // pastel mềm, viền mảnh, họa tiết nhẹ
      accent: '#c8497b',
      style: 'soft', bg: 'hearts', font: 'baloo',
      palette: { dark: false, bg: '#f9eef3', card: '#fffbfd', rule: '#efd9e3', ink: '#43233a', soft: '#82566f' },
      frame: { css: 'linear-gradient(180deg, #f9dde8, #f2c4d6)', base: '#f5d0df' }
    },
    mint: { // tươi, êm, sạch; ít họa tiết
      accent: '#2b8a5e',
      style: 'clean', bg: 'flowers', font: 'quicksand',
      palette: { dark: false, bg: '#e9f5ee', card: '#f8fcfa', rule: '#cfe6da', ink: '#14352a', soft: '#4a6f60' },
      frame: { css: 'linear-gradient(180deg, #d9f1e5, #b9e4cf)', base: '#c8ebd9' }
    },
    sky: { // thoáng, nhẹ
      accent: '#2f73d0',
      style: 'soft', bg: 'grid', font: 'patrick',
      palette: { dark: false, bg: '#eaf2fb', card: '#fafcff', rule: '#d2e2f4', ink: '#17304e', soft: '#4a6788' },
      frame: { css: 'linear-gradient(180deg, #d8e8fa, #b9d4f2)', base: '#c9def6' }
    },
    sunset: { // ấm, bão hòa vừa phải
      accent: '#c4622b',
      style: 'clean', bg: 'tulips', font: 'mali',
      palette: { dark: false, bg: '#f8eee5', card: '#fffaf6', rule: '#efdac8', ink: '#47281a', soft: '#86604a' },
      frame: { css: 'linear-gradient(180deg, #f8e0cd, #efc3a2)', base: '#f3d1b5' }
    },
    grape: { // tím trầm, phân cấp màu tinh tế
      accent: '#6f4bb8',
      style: 'clean', bg: 'dots',
      palette: { dark: false, bg: '#f0ecf8', card: '#fcfbff', rule: '#dcd3ee', ink: '#2a1d4a', soft: '#65588a' },
      frame: { css: 'linear-gradient(180deg, #e5dcf5, #cfc0ea)', base: '#d9cdf0' }
    },
    noel: { // không khí lễ hội, điểm nhấn có chủ đích
      accent: '#b3261e',
      style: 'soft', bg: 'noel', font: 'baloo',
      palette: { dark: false, bg: '#eddcc3', card: '#fff8ec', rule: '#d4b78a', ink: '#3a2314', soft: '#6f4a2c' },
      frame: { css: 'linear-gradient(180deg, #f3e6d3, #e6d3b6)', base: '#ecdcc3' }
    },
    night: { // tối sâu, viền dịu, có chiều sâu
      accent: '#8e9bff',
      style: 'clean', bg: 'dots', font: 'pangolin',
      palette: { dark: true, bg: '#12141c', card: '#1b1e2b', rule: '#2a2e42', ink: '#e8eaf3', soft: '#9ea4bc' },
      frame: { css: 'linear-gradient(180deg, #0a0c12, #151824)', base: '#0f1119' }
    },
    aurora: { // khí quyển, bề mặt phân lớp, accent tiết chế
      accent: '#3fc1c9',
      style: 'clean', bg: 'none',
      palette: { dark: true, bg: '#0e1920', card: '#16262f', rule: '#25404d', ink: '#e6f3f6', soft: '#93b3bf' },
      frame: { css: 'linear-gradient(165deg, #0d1c24, #1c6070 55%, #5a3fae)', base: '#1d4d60' }
    },
    graphite: { // than đậm, tương phản tinh
      accent: '#e3a469',
      style: 'clean', bg: 'none',
      palette: { dark: true, bg: '#18191c', card: '#222428', rule: '#34373d', ink: '#eceff3', soft: '#9ba2ac' },
      frame: { css: 'linear-gradient(180deg, #1d1f23, #3a3e44)', base: '#2a2d32' }
    }
  };
  const THEME_IDS = ['system', 'custom', ...Object.keys(THEMES)];

  // Hoạ tiết nền chọn được cho chủ đề tự pha (các chủ đề có sẵn mỗi cái một hoạ tiết riêng, xem THEMES)
  const PATTERN_IDS = ['none', 'hearts', 'flowers', 'tulips', 'dots', 'grid'];
  // Mật độ hoạ tiết 1 (rất thưa) đến 5 (rất dày) -> hệ số kích thước ô lặp lại (càng lớn càng thưa).
  // Mức 3 là mức mặc định của mọi chủ đề có sẵn: đã thưa hơn bản trước 15% (số hoạ tiết trên một màn hình ít đi 15%, ô lớn hơn ~8,5%).
  const DENSITY_K = [1.9, 1.45, 1.085, 0.85, 0.7];
  const DEFAULT_DENSITY = 3;
  const cleanDensity = (n) => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : DEFAULT_DENSITY);
  const densityK = (n) => DENSITY_K[cleanDensity(n) - 1];

  const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

  // h: 0..360, s, l: 0..100
  function hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return toHex(f(0) * 255, f(8) * 255, f(4) * 255);
  }

  function hexToHsl(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    let h = 0;
    let s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }

  // Độ sáng cảm nhận 0..1 (công thức WCAG), dùng để chọn chữ đen hay trắng cho đọc được
  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // 0.1925 là điểm chữ tối (#1a1004) và chữ trắng có độ tương phản bằng nhau; trên mức này chữ tối dễ đọc hơn.
  // Ở giữa dải (màu trung bình) không chữ nào vượt quá ~4.3:1, đó là giới hạn của phép đo chứ không phải lỗi chọn.
  const isLight = (hex) => luminance(hex) > 0.1925;

  // Chủ đề tự pha từ một màu: sắc (và độ đậm) của màu chọn quyết định bảng màu nền app, còn thanh bên lấy đúng màu đó.
  function deriveCustom(hex) {
    const [h, s0] = hexToHsl(hex);
    const s = Math.max(30, Math.min(s0, 75));
    const card = hslToHex(h, s, 99);
    // Màu nhấn: cùng sắc, tối dần cho tới khi nổi lên được trên nền thẻ (sắc vàng vốn rất sáng nên phải tối hơn)
    let l = 46;
    let accent = hslToHex(h, Math.max(s, 45), l);
    while (l > 20 && (luminance(card) + 0.05) / (luminance(accent) + 0.05) < 3) accent = hslToHex(h, Math.max(s, 45), (l -= 2));
    return {
      accent,
      style: 'clean',
      bg: 'none',
      palette: {
        dark: false,
        bg: hslToHex(h, s, 95),
        card,
        rule: hslToHex(h, Math.round(s * 0.8), 86),
        ink: hslToHex(h, Math.min(s + 10, 80), 15),
        soft: hslToHex(h, Math.round(s * 0.5), 30)
      },
      frame: { css: hex, base: hex }
    };
  }

  // Trả về { palette: {...}, frame: { css, base, light } } hoặc null ('system', id lạ, màu tự pha sai)
  // deco = { bg, density } chỉ có tác dụng với chủ đề tự pha
  function resolveTheme(id, custom, deco) {
    const t = id === 'custom' ? (isHex(custom) ? deriveCustom(custom) : null) : THEMES[id];
    if (!t) return null;
    const mine = id === 'custom';
    return { id, accent: t.accent, style: t.style || 'clean', bg: mine && deco && PATTERN_IDS.includes(deco.bg) ? deco.bg : t.bg || 'none', k: densityK(mine && deco ? deco.density : DEFAULT_DENSITY), font: t.font || 'default', palette: { ...t.palette }, frame: { ...t.frame, light: isLight(t.frame.base) } };
  }

  // Chủ đề = bảng màu + màu thanh bên gộp một. Tên cũ (palette, frame) đổi sang tên mới để người dùng cũ không mất lựa chọn.
  const OLD_FRAME = { ocean: 'sky', forest: 'mint', sunset: 'sunset', grape: 'grape', rose: 'pink', graphite: 'graphite', aurora: 'aurora', sand: 'paper' };
  function migrateLook(data) {
    let look = typeof data.look === 'string' ? data.look : '';
    let custom = data.lookCustom;
    if (!THEME_IDS.includes(look)) {
      look = 'system';
      if (typeof data.palette === 'string' && THEMES[data.palette]) look = data.palette;
      else if (OLD_FRAME[data.frame]) look = OLD_FRAME[data.frame];
      else if (data.frame === 'custom' && isHex(data.frameCustom)) {
        look = 'custom';
        custom = data.frameCustom;
      }
    }
    if (look === 'custom' && !isHex(custom)) look = 'system'; // chọn tự pha mà không có màu thì về theo hệ thống
    return {
      look,
      lookCustom: isHex(custom) ? custom : '#2b5cff',
      lookCustomBg: PATTERN_IDS.includes(data.lookCustomBg) ? data.lookCustomBg : 'none',
      lookCustomDensity: cleanDensity(data.lookCustomDensity)
    };
  }

  const rgba = (hex, a) => {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  };

  const PALETTE_VARS = ['--bg', '--band', '--card', '--text', '--muted', '--faint', '--border', '--border2', '--hover', '--selected', '--sel-std', '--nav', '--content', '--group', '--divider', '--s-hover', '--elevated', '--input', '--pill-bg', '--surface', '--surface2', '--danger', '--danger-bg', '--danger-solid', '--ok', '--scrim', '--shadow', '--shadow-pop', '--shadow-sel'];

  // Áp bảng màu nền app lên trang. palette = null thì trả về mặc định (theo sáng/tối của hệ thống).
  function applyPalette(p, doc) {
    const style = doc.documentElement.style;
    if (!p) {
      PALETTE_VARS.forEach((v) => style.removeProperty(v));
      style.removeProperty('color-scheme');
      return;
    }
    style.setProperty('--bg', p.bg);
    style.setProperty('--band', p.bg);
    style.setProperty('--card', p.card);
    style.setProperty('--text', p.ink);
    style.setProperty('--muted', p.soft);
    style.setProperty('--border2', p.rule);
    style.setProperty('--border', rgba(p.ink, 0.2));
    style.setProperty('--hover', rgba(p.ink, 0.07));
    style.setProperty('--input', p.bg);
    style.setProperty('--pill-bg', rgba(p.ink, 0.1));
    style.setProperty('--surface', rgba(p.ink, 0.035));
    style.setProperty('--surface2', rgba(p.ink, 0.07));
    style.setProperty('--faint', rgba(p.ink, 0.45));
    style.setProperty('--nav', `color-mix(in srgb, ${p.bg} 90%, ${p.ink})`);
    style.setProperty('--content', `color-mix(in srgb, ${p.card} 65%, ${p.bg})`); // khung nội dung của Cài đặt
    style.setProperty('--group', p.card);
    style.setProperty('--divider', p.rule);
    style.setProperty('--s-hover', `color-mix(in srgb, ${p.bg} 70%, ${p.card})`);
    style.setProperty('--sel-std', `color-mix(in srgb, ${p.bg} 82%, ${p.ink})`);
    // Bề mặt nổi và mục đang chọn: chủ đề sáng dùng đúng màu thẻ, chủ đề tối sáng hơn thẻ một chút
    const lift = p.dark ? `color-mix(in srgb, ${p.card}, #fff 7%)` : p.card;
    style.setProperty('--elevated', lift);
    style.setProperty('--selected', p.dark ? `color-mix(in srgb, ${p.card}, #fff 12%)` : p.card);
    style.setProperty('--danger', p.dark ? '#f2736b' : '#c9372f');
    style.setProperty('--danger-bg', p.dark ? 'rgba(242,115,107,.14)' : 'rgba(201,55,47,.09)');
    style.setProperty('--danger-solid', p.dark ? '#d9453d' : '#c9372f');
    style.setProperty('--ok', p.dark ? '#5cc08a' : '#2e8a5a');
    style.setProperty('--scrim', p.dark ? 'rgba(0,0,0,.5)' : 'rgba(20,20,24,.32)');
    style.setProperty('--shadow', p.dark ? '0 1px 2px rgba(0,0,0,.3)' : '0 1px 2px rgba(20,20,30,.06)');
    style.setProperty('--shadow-pop', p.dark ? '0 8px 28px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.06)' : '0 10px 32px rgba(20,20,30,.16), 0 0 0 1px rgba(20,20,30,.05)');
    style.setProperty('--shadow-sel', p.dark ? '0 1px 2px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.05)' : '0 1px 2px rgba(20,20,30,.1), 0 0 0 1px rgba(20,20,30,.04)');
    style.setProperty('color-scheme', p.dark ? 'dark' : 'light');
  }

  function apply(doc, accent = ACCENT) {
    const style = doc.documentElement.style;
    style.setProperty('--accent', accent);
    style.setProperty('--accent2', accent); // phẳng: không dùng dải màu
    style.setProperty('--brand', accent);
    style.setProperty('--on-accent', isLight(accent) ? '#1a1004' : '#ffffff');
    style.setProperty('--accent-soft', accent === ACCENT ? '' : `color-mix(in srgb, ${accent} 11%, var(--card))`);
    style.setProperty('--focus', rgba(accent, 0.5));
    style.setProperty('--accent-text', accent === ACCENT ? '' : `color-mix(in srgb, ${accent} 70%, var(--text))`);
  }

  // Áp cả chủ đề lên trang: màu nhấn, bảng màu nền, thuộc tính data-look (để CSS riêng của chủ đề như Noel bám vào), và hiệu ứng nếu có.
  // look = null là mặc định theo hệ thống.
  function applyLook(look, doc) {
    if (look && look.accent) apply(doc, look.accent);
    else ['--accent', '--accent2', '--on-accent', '--accent-soft', '--accent-text', '--brand', '--focus'].forEach((v) => doc.documentElement.style.removeProperty(v)); // theo hệ thống: theme.css chọn màu nhấn sáng/tối
    applyPalette(look && look.palette, doc);
    doc.documentElement.dataset.look = look ? look.id : 'system';
    doc.documentElement.dataset.dstyle = (look && look.style) || 'clean';
    doc.documentElement.dataset.bg = (look && look.bg) || 'none';
    doc.documentElement.dataset.font = (look && look.font) || 'default';
    doc.documentElement.style.setProperty('--pat-k', String((look && look.k) || densityK(DEFAULT_DENSITY)));
    if (root.swFx) root.swFx.sync(look ? look.id : 'system', doc);
  }

  // Kiểu vẻ ngoài và mật độ: chỉ ghi thuộc tính lên <html>, phần hiển thị do CSS (assets/layouts.css, looks.css) quyết định
  function applySkin(skin, density, doc) {
    doc.documentElement.dataset.skin = ['hairline', 'floating'].includes(skin) ? skin : 'standard';
    doc.documentElement.dataset.density = ['compact', 'cozy'].includes(density) ? density : 'normal';
  }

  // Hình icon app: vuông bo (mặc định), tròn, hoặc chỉ biểu tượng; phần hiển thị do CSS (assets/theme.css)
  function applyIconShape(shape, doc) {
    doc.documentElement.dataset.icon = ['round', 'glyph'].includes(shape) ? shape : 'squircle';
  }

  // Màu khay và mục chọn trên khung màu của chủ đề: một nguồn cho cả app (applyFrame) lẫn xem trước ở Cài đặt (shellColors)
  const FRAME_TONES = {
    light: { nav: 'rgba(255,255,255,.38)', sel: 'rgba(255,255,255,.85)', selStd: 'rgba(0,0,0,.09)', hover: 'rgba(0,0,0,.07)', border: 'rgba(0,0,0,.1)', dot: 'rgba(0,0,0,.28)' },
    dark: { nav: 'rgba(255,255,255,.1)', sel: 'rgba(255,255,255,.2)', selStd: 'rgba(255,255,255,.2)', hover: 'rgba(255,255,255,.14)', border: 'rgba(255,255,255,.14)', dot: 'rgba(255,255,255,.4)' }
  };
  // Giá trị token của chủ đề "Theo hệ thống" (khớp theme.css; dùng cho xem trước ở Cài đặt)
  const SYSTEM_SHELL = {
    light: { bg: '#e9e7e3', nav: '#dfddd9', sel: '#ffffff', card: '#ffffff', bd: '#dcd9d3', ink: '#29292d', dot: '#8f8b84', acc: '#a97145', line: '#8f8b84' },
    dark: { bg: '#252526', nav: '#303030', sel: '#454544', card: '#292929', bd: '#40403f', ink: '#ececec', dot: '#8a8b93', acc: '#dbad83', line: '#8a8b93' }
  };
  // Màu mô hình thu nhỏ của shell cho một chủ đề đã resolve (resolveTheme); null = theo hệ thống (mode 'light' | 'dark')
  function shellColors(t, mode) {
    if (!t) return { ...SYSTEM_SHELL[mode === 'dark' ? 'dark' : 'light'] };
    const tone = FRAME_TONES[t.frame.light ? 'light' : 'dark'];
    return { bg: t.frame.css, nav: tone.nav, sel: tone.sel, card: t.palette.card, bd: t.palette.rule, ink: t.palette.ink, dot: tone.dot, acc: t.accent, line: tone.dot };
  }

  // Áp màu khung (thanh tiêu đề #titlebar và khay chọn app #side) của trang chính khi chủ đề có màu khung riêng
  function applyFrame(frame, doc) {
    const root = doc.documentElement.style;
    const els = ['side', 'titlebar'].map((id) => doc.getElementById(id)).filter(Boolean);
    const vars = ['--text', '--muted', '--hover', '--pill-bg', '--sel-bg', '--sel-std', '--nav', '--accent', '--accent-text', '--brand', '--border2'];
    if (!frame) {
      root.removeProperty('--frame-bg');
      root.removeProperty('--frame-ring');
      els.forEach((el) => vars.forEach((v) => el.style.removeProperty(v)));
      return;
    }
    root.setProperty('--frame-bg', frame.css);
    root.setProperty('--frame-ring', frame.base);
    const ink = frame.light ? '#1c1c1e' : '#ffffff';
    const tone = FRAME_TONES[frame.light ? 'light' : 'dark'];
    for (const el of els) {
      el.style.setProperty('--text', ink);
      el.style.setProperty('--muted', frame.light ? 'rgba(28,28,30,.72)' : 'rgba(255,255,255,.82)');
      el.style.setProperty('--hover', tone.hover);
      el.style.setProperty('--nav', tone.nav); // khay trên nền khung màu
      el.style.setProperty('--pill-bg', frame.light ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.22)');
      el.style.setProperty('--sel-std', tone.selStd);
      el.style.setProperty('--sel-bg', tone.sel); // mục chọn kiểu Thẻ nổi
      el.style.setProperty('--border2', tone.border);
      el.style.setProperty('--accent', ink); // vạch chọn và tên hiệu hợp với khung, tránh trùng màu nền
      el.style.setProperty('--accent-text', ink);
      el.style.setProperty('--brand', ink);
    }
  }

  const api = { THEMES, THEME_IDS, isHex, hslToHex, hexToHsl, luminance, isLight, deriveCustom, resolveTheme, migrateLook, applySkin, applyIconShape, PATTERN_IDS, DENSITY_K, DEFAULT_DENSITY, densityK, applyPalette, apply, applyLook, applyFrame, shellColors };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.swTheme = api;
})(this);
