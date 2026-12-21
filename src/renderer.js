const bar = document.getElementById('bar');
const pill = document.getElementById('pill');
const gear = document.getElementById('gear');
const stage = document.getElementById('stage');
const ver = document.getElementById('ver');
const items = new Map(); // id -> { item, icon, badge, count }
let lang = 'vi';
let last = null; // state gần nhất, dùng để vẽ lại khi đổi kích thước
let pillAnimated = false;

gear.addEventListener('mousedown', () => window.simpleWork.toggleSettings());
gear.tabIndex = 0;
gear.setAttribute('role', 'button');
gear.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    window.simpleWork.toggleSettings();
  }
});
document.getElementById('collapse').addEventListener('mousedown', () => last && window.simpleWork.setListCollapsed(!(last.ui && last.ui.collapsed)));

function gradientFor(color) {
  return `linear-gradient(150deg, color-mix(in srgb, ${color} 70%, #fff), ${color})`;
}

function createItem(t) {
  const item = document.createElement('div');
  item.className = 'item';
  item.title = t.name;
  item.tabIndex = 0;
  item.setAttribute('role', 'button');
  item.setAttribute('aria-label', t.name);
  item.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      window.simpleWork.select(t.id);
    }
  });
  // mousedown thay vì click: không bị huỷ nếu DOM đổi giữa lúc nhấn và nhả
  item.addEventListener('mousedown', (e) => {
    if (e.button === 0) window.simpleWork.select(t.id);
  });
  // Chuột phải: menu có "Tải lại" (tránh bấm nhầm nút reload)
  item.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.simpleWork.itemMenu(t.id);
  });

  const icon = swIcon.node(t);
  item.appendChild(icon);

  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.hidden = true;
  icon.appendChild(badge);

  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = t.name;
  item.appendChild(label);

  return { item, icon, badge, count: 0, art: t.art };
}

function movePill(activeEl) {
  if (!activeEl) {
    pill.classList.remove('on');
    return;
  }
  pill.style.width = activeEl.offsetWidth + 'px';
  pill.style.height = activeEl.offsetHeight + 'px';
  pill.style.transform = `translate(${activeEl.offsetLeft}px, ${activeEl.offsetTop}px)`;
  pill.classList.add('on');
  if (!pillAnimated) {
    // lần đầu đặt vị trí ngay, các lần sau mới trượt
    requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.add('anim')));
    pillAnimated = true;
  }
}

function renderStage(state, tab) {
  const load = state.load || { state: 'ready' };
  if (!tab || load.state === 'ready') {
    stage.replaceChildren();
    return;
  }
  const big = document.createElement('div');
  big.className = 'big';
  big.style.setProperty('--glow', tab.color);
  big.appendChild(swIcon.node(tab));

  const msg = document.createElement('div');
  msg.className = 'msg';
  if (load.state === 'loading') {
    msg.textContent = i18n.t(lang, load.retry ? 'netReconnecting' : 'loadingApp', { name: tab.name });
    const dots = document.createElement('div');
    dots.className = 'dots';
    dots.innerHTML = '<i></i><i></i><i></i>';
    stage.replaceChildren(big, msg, dots);
  } else {
    big.style.animation = 'none';
    big.style.opacity = '.6';
    const idle = load.kind === 'network'; // mất kết nối do máy ngủ hoặc đổi mạng: không phải lỗi phần mềm
    msg.textContent = i18n.t(lang, idle ? 'netIdle' : 'loadFailed', { name: tab.name });
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = i18n.t(lang, idle ? 'netIdleHint' : 'loadFailedHint');
    const code = document.createElement('div');
    code.className = 'code';
    code.textContent = load.error ? (idle ? i18n.t(lang, 'netIdleCode') + ' ' : '') + load.error : '';
    if (idle) code.style.opacity = '.5';
    const retry = document.createElement('button');
    retry.className = 'retry';
    retry.textContent = i18n.t(lang, idle ? 'netReconnect' : 'retry');
    retry.addEventListener('click', () => window.simpleWork.reload(tab.id));
    stage.replaceChildren(big, msg, sub, retry, code);
  }
}

function render(state) {
  last = state;
  const { tabs, activeId, ui, dayOpen } = state;
  const settingsOpen = state.settingsOpen || !!dayOpen; // trang phủ nào đang mở thì không app nào sáng
  const handedOff = new Set(state.handoff || []);
  lang = state.lang || 'vi';
  i18n.apply(lang, document);
  swTheme.applyLook(state.look, document);
  swTheme.applyFrame(state.look && state.look.frame, document);
  try {
    localStorage.setItem('sw.look', JSON.stringify({ look: state.look })); // để lần mở sau áp ngay, khỏi chớp
  } catch {}

  swTheme.applySkin(state.skin, state.density, document);
  swTheme.applyIconShape(state.iconShape, document);
  const de = document.documentElement;
  de.dataset.side = ui.side || 'left';
  de.dataset.layout = ui.layout || 'rail';
  de.dataset.collapsed = ui.collapsed ? 'true' : 'false';
  de.dataset.fs = state.fullscreen ? 'true' : 'false';
  de.dataset.settings = state.settingsOpen ? 'true' : 'false';
  // Kích thước do layouts.js tính (một nguồn duy nhất cho cả view web lẫn màn hình chờ)
  const root = de.style;
  const px = (n) => n + 'px';
  root.setProperty('--tb', px(ui.tb));
  root.setProperty('--inset', px(ui.inset));
  root.setProperty('--card-r', px(ui.radius));
  root.setProperty('--nav-r', px(ui.navRadius));
  root.setProperty('--nav-h', px(ui.navH));
  root.setProperty('--item-r', px(ui.itemRadius));
  root.setProperty('--item-gap', px(ui.itemGap));
  root.setProperty('--label-fs', px(ui.labelSize));
  root.setProperty('--wm-fs', px(ui.wordmark));
  root.setProperty('--gear-ic', px(ui.gearIcon));
  root.setProperty('--item-h', px(ui.itemH));
  root.setProperty('--icon', px(ui.icon));
  root.setProperty('--gap-il', px(ui.gap));
  root.setProperty('--padx', px(ui.padX));
  root.setProperty('--pad', px(ui.pad));
  root.setProperty('--side-w', px(ui.width));
  root.setProperty('--cx', px(ui.cx));
  root.setProperty('--cy', px(ui.cy));
  root.setProperty('--cr', px(ui.cr));
  root.setProperty('--cb', px(ui.cb));
  ver.textContent = state.version ? 'v' + state.version : '';

  const ids = new Set(tabs.map((t) => t.id));
  for (const [id, entry] of items) {
    if (!ids.has(id)) {
      entry.item.remove();
      items.delete(id);
    }
  }
  let activeEl = null;
  tabs.forEach((t, i) => {
    let entry = items.get(t.id);
    if (!entry) {
      entry = createItem(t);
      items.set(t.id, entry);
    }
    // icon app tự thêm có thể đến sau (favicon tải xong): vẽ lại icon, giữ huy hiệu
    if (entry.art !== t.art) {
      const fresh = swIcon.node(t);
      fresh.appendChild(entry.badge);
      entry.icon.replaceWith(fresh);
      entry.icon = fresh;
      entry.art = t.art;
    }
    // giữ đúng thứ tự (app bật lại hoặc đổi thứ tự)
    const anchor = bar.children[i + 1]; // children[0] là #pill
    if (anchor !== entry.item) bar.insertBefore(entry.item, anchor || null);
    const active = t.local ? !!dayOpen : !settingsOpen && t.id === activeId;
    entry.item.classList.toggle('active', active);
    if (active) entry.item.setAttribute('aria-current', 'page');
    else entry.item.removeAttribute('aria-current');
    entry.item.classList.toggle('handoff', handedOff.has(t.id));
    if (active) activeEl = entry.item;
    entry.badge.hidden = !(t.unread > 0);
    entry.badge.textContent = t.unread > 0 ? t.unread : '';
    entry.icon.classList.toggle('has-unread', t.unread > 0 && !active);
    if (t.unread > entry.count) {
      entry.badge.classList.remove('pop');
      void entry.badge.offsetWidth; // chạy lại animation
      entry.badge.classList.add('pop');
    }
    entry.count = t.unread;
  });
  gear.classList.toggle('active', !!state.settingsOpen);

  const current = tabs.find((t) => t.id === activeId);
  document.body.style.setProperty('--tint', settingsOpen || !current ? 'var(--accent)' : current.color);
  renderStage(state, settingsOpen ? null : current);

  // icon đã đổi cỡ nên chờ một nhịp rồi mới đo vị trí ô sáng
  requestAnimationFrame(() => movePill(activeEl));
}

window.simpleWork.onState(render);
new ResizeObserver(() => {
  if (last) render(last);
}).observe(bar);
window.simpleWork.ready();
