const list = document.getElementById('list');
const ver = document.getElementById('ver');
const page = document.getElementById('page');
const keepAc = document.getElementById('keep-ac');
const keepBattery = document.getElementById('keep-battery');
keepAc.addEventListener('change', () => window.simpleWork.setKeepAwake({ ac: keepAc.checked }));
keepBattery.addEventListener('change', () => window.simpleWork.setKeepAwake({ battery: keepBattery.checked }));
const reloadWake = document.getElementById('reload-wake');
reloadWake.addEventListener('change', () => window.simpleWork.setReloadOnWake(reloadWake.checked));
const updStatus = document.getElementById('upd-status');
const updSub = document.getElementById('upd-sub');
const updBtn = document.getElementById('upd-btn');
const updAuto = document.getElementById('upd-auto');
updAuto.addEventListener('change', () => window.simpleWork.setAutoUpdate(updAuto.checked));
updBtn.addEventListener('click', () => {
  if (updBtn.dataset.act === 'download') window.simpleWork.updateDownload();
  else if (updBtn.dataset.act === 'install') window.simpleWork.updateInstall();
  else window.simpleWork.updateCheck();
});
const notifSound = document.getElementById('notif-sound');
notifSound.addEventListener('change', () => window.simpleWork.setNotifySound(notifSound.checked));
const level = document.getElementById('level');
const lv = document.getElementById('lv');
const langs = document.getElementById('langs');
const themes = document.getElementById('themes');
const errEl = document.getElementById('err');
const nameEl = document.getElementById('app-name');
const urlEl = document.getElementById('app-url');
const authEl = document.getElementById('app-auth');
const swatchesEl = document.getElementById('swatches');
const COLORS = ['#3B82F6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#8b5cf6', '#64748b'];
let color = COLORS[0];
let lang = 'vi';
let editingId = null; // id app đang sửa trong form (null = đang thêm mới)
let lastApps = [];
const formHeading = document.getElementById('formHeading');
const addBtn = document.getElementById('add');
const cancelBtn = document.getElementById('cancelEdit');

document.getElementById('close').addEventListener('click', () => window.simpleWork.closeSettings());
const modal = document.getElementById('modal');
let modalDone = null;
// Hộp xác nhận xoá: trả về true nếu người dùng bấm Xoá. Esc hoặc bấm ra ngoài là huỷ (và Esc lúc này không đóng cả trang Cài đặt).
function confirmRemove(a) {
  document.getElementById('mTitle').textContent = i18n.t(lang, 'delTitle', { name: a.name });
  document.getElementById('mBody').textContent = i18n.t(lang, a.custom ? 'delBodyCustom' : a.local ? 'delBodyLocal' : 'delBodyDefault');
  document.getElementById('mNo').textContent = i18n.t(lang, 'cancelBtn');
  document.getElementById('mYes').textContent = i18n.t(lang, 'remove');
  modal.hidden = false;
  document.getElementById('mNo').focus();
  return new Promise((resolve) => {
    modalDone = (ok) => {
      modal.hidden = true;
      modalDone = null;
      resolve(ok);
    };
  });
}
document.getElementById('mNo').addEventListener('click', () => modalDone && modalDone(false));
document.getElementById('mYes').addEventListener('click', () => modalDone && modalDone(true));
modal.addEventListener('mousedown', (e) => {
  if (e.target === modal && modalDone) modalDone(false);
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (modalDone) modalDone(false);
  else window.simpleWork.closeSettings();
});

// Hiệu ứng xuất hiện mỗi lần mở trang
window.simpleWork.onShown(() => {
  const on = document.querySelector('.pane.on');
  if (on) {
    on.style.animation = 'none';
    void on.offsetWidth;
    on.style.animation = '';
  }
});

const errText = (code) => i18n.t(lang, { name: 'errName', url: 'errUrl', last: 'errLast' }[code] || 'errGeneric');
const gradientFor = (c) => c; // phẳng: một màu

function paintLevel() {
  lv.textContent = level.value;
  level.style.setProperty('--pct', ((level.value - 1) / 5) * 100 + '%');
}
// Kéo thanh trượt là thanh bên đổi cỡ ngay (như thanh phóng to Dock)
level.addEventListener('input', () => {
  paintLevel();
  window.simpleWork.setIconSize(Number(level.value));
});
langs.addEventListener('click', (e) => {
  const l = e.target.dataset && e.target.dataset.lang;
  if (l) window.simpleWork.setLang(l);
});
themes.addEventListener('click', (e) => {
  const th = e.target.dataset && e.target.dataset.theme;
  if (th) window.simpleWork.setTheme(th);
});

// Bộ pha màu: ba thanh Sắc / Đậm / Sáng cộng ô nhập mã màu. Giữ HSL riêng để kéo thanh không bị làm tròn theo mã hex.
function makeMixer(host, onPick) {
  const hsl = [30, 90, 54];
  host.innerHTML =
    '<div class="top"><div class="sw"></div><input type="text" maxlength="7" spellcheck="false" autocomplete="off"></div>' +
    ['mixHue', 'mixSat', 'mixLight'].map((k, i) => `<label><span data-i18n="${k}"></span><input type="range" min="0" max="${i ? 100 : 360}" step="1"><output></output></label>`).join('');
  const sw = host.querySelector('.sw');
  const hex = host.querySelector('input[type=text]');
  const ranges = [...host.querySelectorAll('input[type=range]')];
  const outs = [...host.querySelectorAll('output')];
  const color = () => swTheme.hslToHex(hsl[0], hsl[1], hsl[2]);
  function paint() {
    const c = color();
    sw.style.background = c;
    if (document.activeElement !== hex) hex.value = c;
    ranges.forEach((r, i) => {
      if (document.activeElement !== r) r.value = hsl[i];
      outs[i].textContent = hsl[i];
    });
    const [h, s, l] = hsl;
    ranges[0].style.background = 'linear-gradient(90deg,' + [0, 60, 120, 180, 240, 300, 360].map((x) => swTheme.hslToHex(x, 100, 50)).join(',') + ')';
    ranges[1].style.background = `linear-gradient(90deg, ${swTheme.hslToHex(h, 0, l)}, ${swTheme.hslToHex(h, 100, l)})`;
    ranges[2].style.background = `linear-gradient(90deg, #000, ${swTheme.hslToHex(h, s, 50)}, #fff)`;
  }
  let raf = 0;
  const emit = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => onPick(color()));
  };
  ranges.forEach((r, i) =>
    r.addEventListener('input', () => {
      hsl[i] = Number(r.value);
      paint();
      emit();
    })
  );
  hex.addEventListener('input', () => {
    let v = hex.value.trim();
    if (v && v[0] !== '#') v = '#' + v;
    if (!swTheme.isHex(v)) return;
    hsl.splice(0, 3, ...swTheme.hexToHsl(v));
    paint();
    onPick(v.toLowerCase());
  });
  hex.addEventListener('blur', paint);
  return {
    set(c) {
      if (!swTheme.isHex(c) || c.toLowerCase() === color().toLowerCase()) return;
      hsl.splice(0, 3, ...swTheme.hexToHsl(c));
      paint();
    },
    paint
  };
}
// Hình nền và mật độ của chủ đề tự pha
const PAT_GLYPH = { none: '∅', hearts: '♥', flowers: '❀', tulips: '🌷', dots: '⁘', grid: '▦' };
const patsEl = document.getElementById('pats');
const patDens = document.getElementById('patDens');
let patBuiltLang = '';
function buildPats() {
  patsEl.replaceChildren();
  swTheme.PATTERN_IDS.forEach((id) => {
    const b = document.createElement('button');
    b.dataset.pat = id;
    const g = document.createElement('span');
    g.className = 'g';
    g.textContent = PAT_GLYPH[id];
    const t = document.createElement('span');
    t.textContent = i18n.t(lang, 'pat_' + id);
    b.append(g, t);
    b.addEventListener('click', () => window.simpleWork.setLookDeco({ bg: id }));
    patsEl.appendChild(b);
  });
}
patDens.addEventListener('input', () => {
  document.getElementById('patDensOut').textContent = i18n.t(lang, 'dens_' + patDens.value);
  window.simpleWork.setLookDeco({ density: Number(patDens.value) });
});
const lookMix = makeMixer(document.getElementById('lookMix'), (c) => window.simpleWork.setLookCustom(c));
const looksEl = document.getElementById('looks');
const lastCustom = { look: '#2b5cff' };
const LOOK_ORDER = ['system', ...Object.keys(swTheme.THEMES), 'custom'];

// Chủ đề = bảng màu nền app + màu thanh bên. Ô xem trước vẽ cả hai: dải bên trái là thanh bên, bên phải là nền app với một thẻ.
// Mô hình chủ đề: swTheme.shellColors là nguồn chung với applyFrame (màu của shell thật)
const sysMode = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
let currentInfo = null; // chủ đề đang dùng (đã resolve), null = theo hệ thống
function lookPreview(id) {
  if (id === 'system') {
    // nửa trên-trái sáng, nửa dưới-phải tối (hai mô hình chồng nhau, cắt chéo)
    const a = miniShell('tabs', swTheme.shellColors(null, 'light'));
    const b = miniShell('tabs', swTheme.shellColors(null, 'dark'));
    b.classList.add('half');
    b.style.clipPath = 'polygon(100% 0, 100% 100%, 0 100%)';
    b.style.boxShadow = 'none';
    a.appendChild(b);
    return a;
  }
  const t = id === 'custom' ? swTheme.resolveTheme('custom', lastCustom.look) : swTheme.THEMES[id] && swTheme.resolveTheme(id);
  return miniShell('tabs', swTheme.shellColors(t));
}
function buildLooks() {
  looksEl.replaceChildren();
  LOOK_ORDER.forEach((id) => {
    looksEl.appendChild(card(lookPreview(id), i18n.t(lang, 'look_' + id), 'look', id, () => (id === 'custom' ? window.simpleWork.setLookCustom(lastCustom.look) : window.simpleWork.setLook(id))));
  });
}
let customBuilt = '';
function paintCustomCard() {
  if (customBuilt === lastCustom.look) return;
  customBuilt = lastCustom.look;
  const c = looksEl.querySelector('[data-look="custom"]');
  if (c) c.firstElementChild.replaceWith(lookPreview('custom'));
}

COLORS.forEach((c) => {
  const b = document.createElement('button');
  b.style.background = gradientFor(c);
  b.title = c;
  b.addEventListener('click', () => {
    color = c;
    paintSwatches();
  });
  swatchesEl.appendChild(b);
});
paintSwatches();

function paintSwatches() {
  let hit = false;
  [...swatchesEl.children].forEach((b, i) => {
    const on = COLORS[i].toLowerCase() === color.toLowerCase();
    b.classList.toggle('on', on);
    hit = hit || on;
  });
  swatchesEl.dataset.custom = hit ? '' : color; // màu app cũ không nằm trong bảng màu thì vẫn được giữ nguyên khi lưu
}

function paintForm() {
  formHeading.textContent = i18n.t(lang, editingId ? 'editHeading' : 'addHeading');
  addBtn.textContent = i18n.t(lang, editingId ? 'saveBtn' : 'addBtn');
  cancelBtn.textContent = i18n.t(lang, 'cancelBtn');
  cancelBtn.hidden = !editingId;
}

function exitEdit() {
  editingId = null;
  nameEl.value = '';
  urlEl.value = '';
  authEl.value = '';
  errEl.textContent = '';
  color = COLORS[0];
  paintSwatches();
  paintForm();
  paintRows();
}

function startEdit(a) {
  editingId = a.id;
  nameEl.value = a.name;
  urlEl.value = a.url || '';
  authEl.value = (a.authExtra || []).join(', ');
  color = a.color || COLORS[0];
  errEl.textContent = '';
  paintSwatches();
  paintForm();
  paintRows();
  formHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
  nameEl.focus();
}

async function submitApp() {
  errEl.textContent = '';
  const data = { name: nameEl.value, url: urlEl.value, color, authExtra: authEl.value };
  const res = await (editingId ? window.simpleWork.editApp({ id: editingId, ...data }) : window.simpleWork.addApp(data));
  if (res && res.ok) {
    if (editingId) exitEdit();
    else {
      nameEl.value = '';
      urlEl.value = '';
      authEl.value = '';
    }
  } else {
    errEl.textContent = errText(res && res.error);
  }
}
addBtn.addEventListener('click', submitApp);
cancelBtn.addEventListener('click', exitEdit);
[nameEl, urlEl, authEl].forEach((el) =>
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitApp();
    if (e.key === 'Escape' && editingId) {
      e.stopPropagation();
      exitEdit();
    }
  })
);

// Kéo thả đổi thứ tự: đổi chỗ ngay trên DOM, thả chuột thì gửi thứ tự mới
let dragRow = null;
list.addEventListener('dragover', (e) => {
  if (!dragRow) return;
  e.preventDefault();
  const over = [...list.children].find((r) => r !== dragRow && e.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
  if (over) list.insertBefore(dragRow, over);
  else list.appendChild(dragRow);
});
list.addEventListener('drop', (e) => e.preventDefault());

function renderUpdate(u, auto) {
  const cur = u.current.version + (u.current.build ? ` (${u.current.build})` : '');
  const v = u.latest ? u.latest.version : '';
  let text = i18n.t(lang, 'updUpToDate', { v: cur });
  let sub = '';
  let btn = i18n.t(lang, 'updCheck');
  let act = 'check';
  let disabled = false;
  if (u.status === 'checking') {
    text = i18n.t(lang, 'updChecking');
    disabled = true;
  } else if (u.status === 'downloading') {
    text = i18n.t(lang, 'updDownloading', { v, pct: u.progress });
    btn = i18n.t(lang, 'updLoading');
    disabled = true;
  } else if (u.status === 'ready') {
    text = i18n.t(lang, 'updReady', { v });
    btn = i18n.t(lang, 'updInstall');
    act = 'install';
  } else if (u.status === 'available') {
    if (u.canInstall) {
      text = i18n.t(lang, 'updAvailable', { v });
      btn = i18n.t(lang, 'updDownload');
      act = 'download';
    } else {
      text = i18n.t(lang, 'updAvailableManual', { v });
    }
  } else if (u.status === 'error') {
    text = i18n.t(lang, 'updError');
    sub = u.error;
    if (u.latest && u.canInstall) {
      btn = i18n.t(lang, 'updRetry');
      act = 'download';
    }
  } else if (u.status === 'idle') {
    text = i18n.t(lang, 'updIdle', { v: cur });
  }
  updStatus.textContent = text;
  updSub.textContent = sub; // chỉ hiện chi tiết khi lỗi; ghi chú phát hành xem trong popup cập nhật
  updBtn.textContent = btn;
  updBtn.dataset.act = act;
  updBtn.disabled = disabled;
  updBtn.style.opacity = disabled ? 0.5 : 1;
  updAuto.checked = auto !== false;
}

function paintRows() {
  const apps = lastApps;
  const enabledCount = apps.filter((a) => a.enabled && !a.local).length; // luôn giữ ít nhất 1 app web
  list.replaceChildren(
    ...apps.map((a) => {
      const row = document.createElement('div');
      row.className = 'row' + (a.enabled ? '' : ' off') + (a.id === editingId ? ' editing' : '');
      row.dataset.id = a.id;

      const grip = document.createElement('div');
      grip.className = 'grip';
      grip.innerHTML = swUi.svg('grip');
      grip.title = i18n.t(lang, 'dragTitle');
      grip.addEventListener('mousedown', () => (row.draggable = true));
      row.addEventListener('mouseup', () => (row.draggable = false));
      row.addEventListener('dragstart', (e) => {
        dragRow = row;
        row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', a.id);
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        row.draggable = false;
        dragRow = null;
        window.simpleWork.setOrder([...list.children].map((r) => r.dataset.id));
      });
      row.appendChild(grip);

      const ico = document.createElement('div');
      ico.className = 'ico';
      ico.appendChild(swIcon.node(a));
      row.appendChild(ico);

      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = a.name;
      row.appendChild(name);

      const state = document.createElement('div');
      state.className = 'state';
      state.textContent = i18n.t(lang, a.enabled ? 'on' : 'off');
      row.appendChild(state);

      if (a.custom) {
        const ed = document.createElement('button');
        ed.className = 'edit';
        ed.textContent = i18n.t(lang, 'editApp');
        ed.addEventListener('click', () => startEdit(a));
        row.appendChild(ed);
      }

      {
        const del = document.createElement('button');
        del.className = 'del';
        del.textContent = i18n.t(lang, 'remove');
        del.addEventListener('click', async () => {
          if (!(await confirmRemove(a))) return;
          const res = await window.simpleWork.removeApp(a.id);
          if (res && res.error) errEl.textContent = errText(res.error);
        });
        row.appendChild(del);
      }

      const label = document.createElement('label');
      label.className = 'switch';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = a.enabled;
      input.disabled = a.enabled && !a.local && enabledCount <= 1;
      input.addEventListener('change', () => window.simpleWork.setEnabled(a.id, input.checked));
      label.append(input, document.createElement('span'));
      row.appendChild(label);
      return row;
    })
  );
}

function paintRemoved(removed) {
  const box = document.getElementById('removedBox');
  const lst = document.getElementById('removedList');
  box.hidden = !removed.length;
  lst.replaceChildren(
    ...removed.map((a) => {
      const chip = document.createElement('div');
      chip.className = 'chip';
      const ico = document.createElement('div');
      ico.className = 'ico';
      ico.appendChild(swIcon.node(a));
      const nm = document.createElement('span');
      nm.textContent = a.name;
      const btn = document.createElement('button');
      btn.textContent = i18n.t(lang, 'restore');
      btn.addEventListener('click', () => window.simpleWork.restoreApp(a.id));
      chip.append(ico, nm, btn);
      return chip;
    })
  );
}

// Bố cục, kiểu và mật độ: ô xem trước vẽ bằng CSS, chọn là áp ngay
const layoutsEl = document.getElementById('layouts');
const skinsEl = document.getElementById('skins');
const densEl = document.getElementById('densities');
const sidesEl = document.getElementById('sides');
const shapesEl = document.getElementById('shapes');
let apLang = '';
let layoutSig = '';
// Mô hình thu nhỏ của App Shell (DOM/CSS nhẹ, không ảnh chụp). v = { bg, nav, sel, card, bd, ink, dot, acc, line }
const APP_COLORS = ['#0068ff', '#25a244', '#5b5fc7', '#d97757'];
let curDensity = 'normal';
// Hình học lấy từ swLayouts.shell (cùng nguồn với shell thật): cửa sổ chuẩn 1440x900, mọi vị trí tính theo phần trăm
function miniShell(kind, v) {
  const W = 1440;
  const H = 900;
  const g = swLayouts.shell({ layout: kind, density: curDensity, side: 'left', iconLevel: 4 });
  const r = swLayouts.contentRect(W, H, g);
  const pc = (n, t) => (n / t * 100).toFixed(3) + '%';
  const w = document.createElement('div');
  w.className = 'ms ' + (kind === 'list' ? 'lst' : kind); // không dùng tên lớp 'list' để tránh quy tắc thẻ của chủ đề (looks.css, noel.css)
  const set = { 'ms-bg': v.bg, 'ms-nav': v.nav, 'ms-sel': v.sel, 'ms-card': v.card, 'ms-bd': v.bd, 'ms-ink': v.ink, 'ms-dot': v.dot, 'ms-acc': v.acc, 'ms-line': v.line };
  for (const [k, val] of Object.entries(set)) w.style.setProperty('--' + k, val);
  const nvBox = kind === 'tabs'
    ? { left: pc(84, W), top: pc((g.tb - g.navH) / 2, H), width: '38%', height: pc(g.navH, H) }
    : { left: pc(g.inset, W), top: pc(g.tb, H), width: pc(g.width, W), height: pc(H - g.tb - g.inset, H) };
  const cell = (i) => `<b class="${i === 0 ? 'sel' : ''}" style="${kind === 'tabs' ? 'height:' + (g.itemH / g.navH * 100).toFixed(1) + '%' : 'height:' + pc(g.itemH, H - g.tb - g.inset)}"><i style="--c:${APP_COLORS[i]}"></i>${kind === 'list' ? '<u></u>' : ''}</b>`;
  w.innerHTML = `<div class="dots" style="top:${pc(g.tb / 2, H)}"><i></i><i></i><i></i></div><div class="nv" style="left:${nvBox.left};top:${nvBox.top};width:${nvBox.width};height:${nvBox.height}">${[0, 1, 2, 3].map(cell).join('')}</div><div class="fr" style="left:${pc(r.x, W)};top:${pc(r.y, H)};width:${pc(r.width, W)};height:${pc(r.height, H)};border-radius:${(g.radius / W * 100).toFixed(2)}cqw"><s></s></div>`;
  return w;
}
// Màu mô hình của bố cục lấy trực tiếp từ token đang dùng của trang (đổi theo sáng/tối và chủ đề)
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
// Mô hình bố cục dùng màu của shell thật theo chủ đề và chế độ sáng/tối đang dùng
const layoutPreview = (id) => miniShell(id, swTheme.shellColors(currentInfo, sysMode()));
const CHECK = '<span class="chk"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
function card(preview, label, dataKey, dataVal, onClick) {
  const b = document.createElement('button');
  b.className = 'pcard';
  b.dataset[dataKey] = dataVal;
  const nm = document.createElement('span');
  nm.textContent = label;
  b.append(preview, nm);
  b.insertAdjacentHTML('beforeend', CHECK);
  b.addEventListener('click', onClick);
  return b;
}
function buildLayouts() {
  layoutsEl.replaceChildren();
  for (const id of ['rail', 'list', 'tabs']) layoutsEl.appendChild(card(layoutPreview(id), i18n.t(lang, 'layout_' + id), 'layout', id, () => window.simpleWork.setLayout(id)));
}
function buildAppearance() {
  const chips = (host, ids, prefix, key, send, glyph) => {
    host.replaceChildren();
    for (const id of ids) {
      const b = document.createElement('button');
      b.dataset[key] = id;
      if (glyph) b.insertAdjacentHTML('afterbegin', glyph(id));
      b.append(i18n.t(lang, prefix + id));
      b.addEventListener('click', () => send(id));
      host.appendChild(b);
    }
  };
  chips(skinsEl, ['standard', 'hairline', 'floating'], 'skin_', 'skin', (v) => window.simpleWork.setSkin(v));
  chips(sidesEl, ['left', 'right'], 'side_', 'side', (v) => window.simpleWork.setSide(v));
  chips(shapesEl, ['squircle', 'round', 'glyph'], 'shape_', 'shape', (v) => window.simpleWork.setIconShape(v));
  chips(densEl, ['compact', 'normal', 'cozy'], 'den_', 'den', (v) => window.simpleWork.setDensity(v));
}
function paintAppearance(layout, skin, density, side, shape) {
  if (apLang !== lang) {
    apLang = lang;
    buildAppearance();
  }
  const lsig = [lang, currentInfo ? currentInfo.id + currentInfo.accent : 'system', sysMode(), curDensity].join('|');
  if (lsig !== layoutSig) {
    layoutSig = lsig;
    buildLayouts(); // mô hình bố cục đổi theo chủ đề và sáng/tối
  }
  for (const b of layoutsEl.children) b.classList.toggle('on', b.dataset.layout === (layout || 'rail'));
  for (const b of skinsEl.children) b.classList.toggle('on', b.dataset.skin === (skin || 'standard'));
  for (const b of densEl.children) b.classList.toggle('on', b.dataset.den === (density || 'normal'));
  for (const b of sidesEl.children) b.classList.toggle('on', b.dataset.side === (side || 'left'));
  for (const b of shapesEl.children) b.classList.toggle('on', b.dataset.shape === (shape || 'squircle'));
  // Chỉ hiện thiết lập có tác dụng với bố cục đang chọn
  const lay = layout || 'rail';
  document.getElementById('sideRow').hidden = lay === 'tabs'; // Tab ngang không có thanh dọc
  // Mật độ áp cho cả ba bố cục (Soft Atelier); thanh trượt cỡ icon chỉ thêm cho thanh icon
  document.getElementById('sizeSection').hidden = lay !== 'rail'; // thanh trượt cỡ icon chỉ có nghĩa với Thanh icon
}

let looksLang = '';
function render({ apps, removed, version, iconLevel, layout, skin, density, side, iconShape, listCollapsed, lang: newLang, theme, look, lookCustom, lookCustomBg, lookCustomDensity, update, autoCheckUpdates, notifySound, keepAwakeAc, keepAwakeBattery, reloadOnWake }) {
  lang = newLang || 'vi';
  i18n.apply(lang, document);
  const info = swTheme.resolveTheme(look, lookCustom, { bg: lookCustomBg, density: lookCustomDensity });
  currentInfo = info;
  const densityChanged = curDensity !== (density || 'normal');
  curDensity = density || 'normal';
  swTheme.applyLook(info, document);
  swTheme.applySkin(skin, density, document);
  swTheme.applyIconShape(iconShape, document);
  paintAppearance(layout, skin, density, side, iconShape);
  lastCustom.look = lookCustom || lastCustom.look;
  if (looksLang !== lang || densityChanged) {
    looksLang = lang;
    buildLooks(); // mô hình chủ đề dùng hình học của mật độ đang chọn
  }
  paintCustomCard();
  for (const b of looksEl.children) b.classList.toggle('on', b.dataset.look === look);
  document.getElementById('lookMix').hidden = look !== 'custom';
  document.getElementById('lookDeco').hidden = look !== 'custom';
  if (patBuiltLang !== lang) {
    patBuiltLang = lang;
    buildPats();
  }
  for (const b of patsEl.children) b.classList.toggle('on', b.dataset.pat === (lookCustomBg || 'none'));
  if (document.activeElement !== patDens) patDens.value = lookCustomDensity || 3;
  document.getElementById('patDensOut').textContent = i18n.t(lang, 'dens_' + patDens.value);
  lookMix.set(lookCustom);
  lookMix.paint();
  document.getElementById('modeGroup').hidden = look !== 'system'; // Tự động/Sáng/Tối chỉ có nghĩa khi theo hệ thống; chủ đề đã quy định sáng hoặc tối
  for (const b of langs.children) b.classList.toggle('on', b.dataset.lang === lang);
  if (document.activeElement !== level) level.value = iconLevel || 4;
  paintLevel();
  if (update) renderUpdate(update, autoCheckUpdates);
  notifSound.checked = notifySound !== false;
  keepAc.checked = keepAwakeAc !== false;
  keepBattery.checked = keepAwakeBattery !== false;
  reloadWake.checked = reloadOnWake !== false;
  for (const b of themes.children) b.classList.toggle('on', b.dataset.theme === theme);
  ver.textContent = 'v' + version;
  document.getElementById('ver2').textContent = 'v' + version;

  syncPressed();
  lastApps = apps;
  if (editingId && !apps.some((x) => x.id === editingId)) editingId = null; // app đang sửa vừa bị xoá
  paintRows();
  paintRemoved(removed || []);
  paintForm();
}

window.simpleWork.onSettings(render);
window.simpleWork.getSettings().then(render);

// Điều hướng nhóm cài đặt (nhớ nhóm cuối cùng trong phiên chạy)
(function () {
  const items = [...document.querySelectorAll('.ni')];
  const panes = [...document.querySelectorAll('.pane')];
  const main = document.getElementById('smain');
  function show(name) {
    items.forEach((b) => b.classList.toggle('on', b.dataset.pane === name));
    panes.forEach((p) => p.classList.toggle('on', p.dataset.pane === name));
    main.scrollTop = 0;
    try {
      sessionStorage.setItem('sw.pane', name);
    } catch {}
  }
  items.forEach((b) => b.addEventListener('click', () => show(b.dataset.pane)));
  try {
    const last = sessionStorage.getItem('sw.pane');
    if (last && items.some((b) => b.dataset.pane === last)) show(last);
  } catch {}
})();

// Trạng thái chọn cho công nghệ hỗ trợ: mọi nút phân đoạn và thẻ có aria-pressed theo lớp .on
function syncPressed() {
  document.querySelectorAll('.seg button, .pcard').forEach((b) => b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false'));
}

// Bàn phím: mũi tên trái/phải di chuyển trong điều khiển phân đoạn, lên/xuống trong thanh điều hướng
document.addEventListener('keydown', (e) => {
  const key = e.key;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;
  const t = e.target;
  let group = null;
  let dir = 0;
  if (t.closest && t.closest('.seg') && (key === 'ArrowLeft' || key === 'ArrowRight')) {
    group = t.closest('.seg');
    dir = key === 'ArrowRight' ? 1 : -1;
  } else if (t.closest && t.closest('.snav') && (key === 'ArrowUp' || key === 'ArrowDown')) {
    group = t.closest('.snav');
    dir = key === 'ArrowDown' ? 1 : -1;
  }
  if (!group) return;
  const items = [...group.querySelectorAll('button')].filter((b) => !b.hidden);
  const i = items.indexOf(t.closest('button'));
  if (i < 0) return;
  e.preventDefault();
  const next = items[(i + dir + items.length) % items.length];
  next.focus();
});
