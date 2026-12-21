const { app, BrowserWindow, WebContentsView, desktopCapturer, Notification, Tray, Menu, nativeImage, nativeTheme, powerMonitor, powerSaveBlocker, dialog, session, shell, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
// Không để Chromium làm chậm/đóng băng các tab chạy nền khi cửa sổ bị che hoặc ẩn,
// nếu không tin nhắn và thông báo sẽ đến chậm hoặc chập chờn.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

const builtinTabs = require('./tabs.config');
const authHosts = require('./auth-hosts');
const popupRules = require('./popup-rules');
const popupTransfer = require('./popup-transfer');
const layouts = require('./layouts');
const mediaPerms = require('./media-permissions');
const appIcons = require('./app-icons');
const wakeCore = require('./wake-core');
const settingsStore = require('./settings');
const dayStore = require('./daytask-store');
const dayAgent = require('./daytask-agent');
const swTheme = require('./theme');
const updater = require('./updater');
const i18n = require('./i18n');

// Kích thước thanh chọn app theo bố cục, mật độ, cỡ icon: xem src/layouts.js
const ICON_LEVELS = layouts.ICON_LEVELS;
const LOAD_TIMEOUT_MS = 10000; // quá thời gian này vẫn hiện trang dù chưa báo tải xong
const SPLASH_MIN_MS = 1600;
const SPLASH_MAX_MS = 10000;
// Bảng màu người dùng chọn (null = theo sáng/tối của hệ thống)
const lookInfo = () => swTheme.resolveTheme(settings.look, settings.lookCustom, { bg: settings.lookCustomBg, density: settings.lookCustomDensity }); // { palette, frame } hoặc null
const bgColor = () => (lookInfo() ? lookInfo().palette.bg : nativeTheme.shouldUseDarkColors ? '#252526' : '#e9e7e3');
// Vật liệu kính mờ (vibrancy) của macOS chỉ dùng cho chủ đề "Theo hệ thống": thanh bên và khung lộ chất liệu hệ thống. Chủ đề có màu khung riêng dùng nền đặc.
const VIBRANCY = false; // Soft Atelier dùng bề mặt nhám ấm đặc: màu không đổi theo hình nền. Bật lại bằng cách đặt true.
const vibrancyOn = () => VIBRANCY && process.platform === 'darwin' && !lookInfo();
const windowBg = () => (lookInfo() ? lookInfo().frame.base : vibrancyOn() ? '#00000000' : bgColor());
const syncVibrancy = () => {
  if (win && !win.isDestroyed() && win.setVibrancy) win.setVibrancy(vibrancyOn() ? 'sidebar' : null);
};
// Chủ đề cố định sáng hoặc tối thì cả trang web cũng theo; chủ đề 'system' thì theo lựa chọn Tự động/Sáng/Tối
const applyThemeSource = () => (nativeTheme.themeSource = lookInfo() ? (lookInfo().palette.dark ? 'dark' : 'light') : settings.theme);
const cardColor = () => (lookInfo() ? lookInfo().palette.card : nativeTheme.shouldUseDarkColors ? '#292929' : '#ffffff');
const USER_AGENT =
  `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

let win;
let activeId = null;
let quitting = false;
let settingsView = null;
let handoffView = null;
let aboutWin = null;
let updatePopup = null;
let settingsOpen = false;
let dayView = null;
let dayOpen = false;
let dayTray = null;
let dayTraySig = '';
let dayBeatTimer = null;
let splashView = null;
let settings = { keepAwakeAc: true, keepAwakeBattery: true, reloadOnWake: true, autoCheckUpdates: true, updateNotified: '', notifySound: true, disabled: [], removed: [], layout: 'rail', skin: 'standard', density: 'normal', side: 'left', iconShape: 'squircle', listCollapsed: false, iconLevel: 4, customApps: [], lang: 'vi', theme: 'system', look: 'system', lookCustom: '#2b5cff', lookCustomBg: 'none', lookCustomDensity: 3, order: [] };
let tray = null;
let traySig = '';
const views = new Map(); // id -> WebContentsView
const pendingGoogleLogin = new Map(); // id app tự thêm -> hàm mở popup đăng nhập Google, chạy khi người dùng bấm vào app
const unread = new Map(); // id -> số hiển thị trên badge
const titleUnread = new Map(); // id -> số lớn nhất đọc từ title "(3) ..." kể từ lần xem gần nhất
const loadState = new Map(); // id -> 'loading' | 'ready' | 'failed'
const loadError = new Map();
const loadKind = new Map(); // id -> 'network' khi lỗi do mất kết nối (máy ngủ, đổi mạng...) chứ không phải lỗi của trang
const loadRetry = new Map(); // id -> số lần tự kết nối lại đã thử
const NET_CODES = new Set([-7, -21, -100, -101, -102, -104, -105, -106, -109, -118, -130, -324]); // mã lỗi mạng của Chromium: hết giờ, đổi mạng, đứt, không phân giải được tên miền, mất mạng...
const retryTimers = new Map(); // id -> hẹn giờ tự kết nối lại đang chờ
const NET_RETRY_MS = [3000, 10000, 25000]; // tự thử lại 3 lần trước khi hiện màn hình "đang nghỉ"
const loadTimers = new Map();
const handoff = new Set(); // app đang được mở ở trình duyệt ngoài: làm mờ, khoá, tắt thông báo
const handoffCss = new Map(); // id -> key CSS đã chèn
// Giao diện web của Zalo... khai báo vùng "kéo cửa sổ" cho app desktop của họ (gồm cả ô Search), trong simpleWork
// nó làm cả cửa sổ bị kéo đi khi bấm vào. Tắt hết vùng kéo do trang web tự khai báo (chỉ kéo cửa sổ bằng thanh bên).
// :not(#x) chỉ để tăng độ ưu tiên của selector, thắng CSS của trang.
const NO_DRAG_CSS = '*:not(#sw-a):not(#sw-b),*:not(#sw-a):not(#sw-b)::before,*:not(#sw-a):not(#sw-b)::after{-webkit-app-region:no-drag!important}';
const HANDOFF_CSS = 'html{filter:blur(14px) saturate(.75)!important;pointer-events:none!important;user-select:none!important;transition:filter .3s}';
const notifUnread = new Map(); // id -> số thông báo nhận kể từ lần xem gần nhất (dự phòng cho app title không có số)

const T = (key, vars) => i18n.t(settings.lang, key, vars);
const ui = () => layouts.shell({ layout: settings.layout, density: settings.density, collapsed: settings.listCollapsed, iconLevel: settings.iconLevel, side: settings.side, skin: settings.skin, hideNav: settingsOpen });
// App tuỳ ý (người dùng thêm trong Cài đặt) được chuyển thành entry giống tabs.config
// Host đăng nhập phổ biến: app tuỳ ý (Outlook...) bị chuyển hướng sang đây khi đăng nhập, phải mở trong app
// thay vì đẩy ra trình duyệt ngoài (khiến phiên đăng nhập không về lại app).
const LOGIN_HOSTS = [
  'login.microsoftonline.com', 'login.microsoft.com', 'login.live.com', 'account.live.com', 'account.microsoft.com',
  'microsoftonline.com', 'msauth.net', 'msftauth.net', 'microsoft.com', 'office.com', 'cloud.microsoft',
  'accounts.google.com', 'appleid.apple.com'
];
// Icon của app tự thêm: ảnh favicon lấy từ chính trang đó, lưu ở userData/app-icons và đưa vào giao diện dưới dạng data URL
// (trang giao diện chỉ cho phép ảnh 'self' và data:). Chưa có ảnh thì giao diện hiện chữ cái đầu như trước.
const appIconCache = new Map(); // id -> data URL | null
const appIconDir = () => path.join(app.getPath('userData'), 'app-icons');
function appIconFields(id) {
  if (!appIconCache.has(id)) {
    let art = null;
    try {
      art = 'data:image/png;base64,' + fs.readFileSync(path.join(appIconDir(), appIcons.fileName(id))).toString('base64');
    } catch {}
    appIconCache.set(id, art);
  }
  const art = appIconCache.get(id);
  return art ? { art, tile: 'white' } : {};
}
const iconTried = new Map(); // id -> các địa chỉ favicon đã xử lý (tránh tải lại khi trang báo lặp)
// Giải mã ảnh favicon bằng trình duyệt (đọc được .ico, svg, webp; nativeImage của Electron không đọc được .ico trên macOS).
// Dùng cửa sổ ẩn, đóng ngay sau khi tải xong. Trả về { width, height, png } (cạnh dài tối đa 128 px) hoặc null.
async function decodeImage(holder, buf, type) {
  if (!holder.win || holder.win.isDestroyed()) {
    holder.win = new BrowserWindow({ show: false, width: 64, height: 64, webPreferences: { sandbox: true, contextIsolation: true, javascript: true } });
    await holder.win.loadURL('data:text/html;charset=utf-8,<meta charset=utf-8>');
  }
  const mime = /^image\//i.test(type) ? type.split(';')[0] : 'image/x-icon';
  const url = `data:${mime};base64,${buf.toString('base64')}`;
  const r = await holder.win.webContents.executeJavaScript(`new Promise((done) => {
    const i = new Image();
    i.onload = () => {
      const w = i.naturalWidth, h = i.naturalHeight;
      if (!w || !h) return done(null);
      const k = Math.min(1, 128 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      done({ width: c.width, height: c.height, png: c.toDataURL('image/png') });
    };
    i.onerror = () => done(null);
    setTimeout(() => done(null), 6000);
    i.src = ${JSON.stringify(url)};
  })`);
  if (!r || !r.png) return null;
  return { width: r.width, height: r.height, png: Buffer.from(r.png.split(',')[1], 'base64') };
}
async function fetchAppIcon(tab, wc, favicons) {
  const urls = appIcons.candidates(favicons);
  const sig = urls.join('|');
  if (!urls.length || iconTried.get(tab.id) === sig) return;
  iconTried.set(tab.id, sig);
  const images = [];
  const decoder = { win: null };
  for (const url of urls) {
    try {
      const res = await wc.session.fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || buf.length > appIcons.MAX_BYTES) continue;
      const decoded = await decodeImage(decoder, buf, res.headers.get('content-type') || 'image/x-icon');
      if (decoded) images.push(decoded);
    } catch {}
  }
  if (decoder.win && !decoder.win.isDestroyed()) decoder.win.destroy();
  const pick = appIcons.best(images);
  if (!pick || !settings.customApps.some((a) => a.id === tab.id)) return;
  try {
    fs.mkdirSync(appIconDir(), { recursive: true });
    fs.writeFileSync(path.join(appIconDir(), appIcons.fileName(tab.id)), pick.png);
  } catch {
    return;
  }
  appIconCache.delete(tab.id);
  logNotify(`icon ${tab.id}: ${pick.width}x${pick.height}`);
  sendState();
  pushSettings();
}
function removeAppIcon(id) {
  appIconCache.delete(id);
  iconTried.delete(id);
  fs.rm(path.join(appIconDir(), appIcons.fileName(id)), { force: true }, () => {});
}

function customToTab(c) {
  let host = '';
  try {
    host = new URL(c.url).hostname.replace(/^www\./, '');
  } catch {}
  const extra = Array.isArray(c.authExtra) ? c.authExtra : [];
  return {
    id: c.id,
    name: c.name,
    url: c.url,
    partition: 'persist:Custom_' + c.id.replace(/\W/g, ''),
    letter: c.name.trim().charAt(0).toUpperCase(),
    color: c.color,
    custom: true,
    ...appIconFields(c.id),
    disableWebAuthn: true,
    googlePopup: true, // bước sang accounts.google.com mở bằng popup (xem createView)
    // Tên miền đăng nhập: danh sách chung (Microsoft, Google, Apple) + dịch vụ phổ biến biết trước + tên miền người dùng khai thêm.
    // loginLike: trang có tên dạng auth./login./accounts./sso. cũng được mở trong chính tab thay vì đẩy ra trình duyệt ngoài.
    authHosts: [...new Set([...LOGIN_HOSTS, ...authHosts.presetHosts(host), ...extra])],
    loginLike: true,
    authExtra: extra,
    keepAlive: authHosts.needsKeepAlive(host) && !(process.env.SW_OUTLOOK_DIAGNOSTICS === '1' && process.env.SW_OUTLOOK_KEEPALIVE === '0' && authHosts.isOutlook(host)), // Outlook, Microsoft 365, Teams web: tự chạy nền, không có công tắc
    internalHosts: host ? [host] : []
  };
}
// Mục "Việc cần làm" nằm trên thanh bên như một app nhưng không có trang web: bấm vào thì mở trang phủ của riêng nó (local: true)
const dayTab = () => ({ id: 'daytask', name: T('dayTask'), icon: 'icons/daytask.svg', color: '#5f7391', local: true });
const allTabsRaw = () => [...builtinTabs, dayTab(), ...settings.customApps.map(customToTab)];
const allTabs = () => {
  const base = allTabsRaw().filter((t) => !settings.removed.includes(t.id)); // app mặc định đã xoá thì không hiện
  const rank = (t) => {
    const i = settings.order.indexOf(t.id);
    return i < 0 ? 1e6 + base.indexOf(t) : i;
  };
  return base.slice().sort((a, b) => rank(a) - rank(b));
};
const tabById = (id) => allTabs().find((t) => t.id === id);
const isEnabled = (id) => !settings.disabled.includes(id) && !settings.removed.includes(id);
const enabledTabs = () => allTabs().filter((t) => isEnabled(t.id));
const webTabs = () => enabledTabs().filter((t) => !t.local);

function hostMatches(url, hosts) {
  try {
    const h = new URL(url).hostname;
    return hosts.some((d) => h === d || h.endsWith('.' + d));
  } catch {
    return false;
  }
}

let buttonsY = -1;
function layout() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  const content = layouts.contentRect(w, h, ui());
  // ba nút cửa sổ cùng trục dọc với thanh tiêu đề (cao 48/58/66 theo mật độ)
  const y = Math.round((ui().tb - 12) / 2);
  if (y !== buttonsY && win.setWindowButtonPosition) {
    buttonsY = y;
    win.setWindowButtonPosition({ x: 16, y });
  }
  for (const v of views.values()) v.setBounds(content);
  if (settingsView) settingsView.setBounds(content);
  if (dayView) dayView.setBounds(content);
  if (handoffView) handoffView.setBounds(content);
  if (splashView) splashView.setBounds({ x: 0, y: 0, width: w, height: h });
}

function sendState() {
  refreshTray();
  refreshDayTray();
  if (!win) return;
  win.webContents.send('tabs:state', {
    tabs: enabledTabs().map((t) => ({
      id: t.id, name: t.name, icon: t.icon, art: t.art, tile: t.tile, gradient: t.gradient, letter: t.letter, color: t.color, local: !!t.local, unread: unread.get(t.id) || 0
    })),
    activeId,
    settingsOpen,
    dayOpen,
    handoff: [...handoff],
    fullscreen: !!(win.isFullScreen && win.isFullScreen()),
    vibrancy: vibrancyOn(),
    version: app.getVersion(),
    canOpenExternal: !!activeId,
    load: { state: (activeId && loadState.get(activeId)) || 'ready', error: (activeId && loadError.get(activeId)) || '', kind: (activeId && loadKind.get(activeId)) || '', retry: (activeId && loadRetry.get(activeId)) || 0 },
    lang: settings.lang,
    look: lookInfo(),
    skin: settings.skin,
    density: settings.density,
    iconShape: settings.iconShape,
    ui: ui()
  });
}

function settingsState() {
  return {
    version: app.getVersion(),
    iconLevel: settings.iconLevel,
    lang: settings.lang,
    theme: settings.theme,
    look: settings.look,
    lookCustom: settings.lookCustom,
    layout: settings.layout,
    skin: settings.skin,
    density: settings.density,
    side: settings.side,
    iconShape: settings.iconShape,
    listCollapsed: settings.listCollapsed,
    lookCustomBg: settings.lookCustomBg,
    lookCustomDensity: settings.lookCustomDensity,
    notifySound: settings.notifySound,
    keepAwakeAc: settings.keepAwakeAc,
    keepAwakeBattery: settings.keepAwakeBattery,
    reloadOnWake: settings.reloadOnWake,
    autoCheckUpdates: settings.autoCheckUpdates,
    update: updater.getState(),
    removed: allTabsRaw()
      .filter((t) => settings.removed.includes(t.id))
      .map((t) => ({ id: t.id, name: t.name, icon: t.icon, art: t.art, tile: t.tile, gradient: t.gradient, letter: t.letter, color: t.color, local: !!t.local })),
    apps: allTabs().map((t) => ({
      id: t.id, name: t.name, icon: t.icon, art: t.art, tile: t.tile, gradient: t.gradient, letter: t.letter, color: t.color, custom: !!t.custom, url: t.custom ? t.url : undefined, authExtra: t.custom ? t.authExtra : undefined, local: !!t.local, enabled: isEnabled(t.id)
    }))
  };
}

// Badge "dính": đã hiện thì giữ nguyên cho tới khi người dùng xem app đó (bấm vào hoặc đang xem lúc cửa sổ được focus).
// Title nhấp nháy ("(1) ..." rồi về tên thường) không làm badge tắt đi bật lại.
function refreshUnread(id) {
  const v = Math.max(titleUnread.get(id) || 0, notifUnread.get(id) || 0);
  if ((unread.get(id) || 0) === v) return;
  unread.set(id, v);
  updateBadge();
  sendState();
}

const isViewing = (id) => id === activeId && !settingsOpen && !dayOpen && !!win && win.isVisible() && win.isFocused();

function clearUnread(id) {
  titleUnread.delete(id);
  notifUnread.delete(id);
  refreshUnread(id);
}

function updateBadge() {
  const total = enabledTabs().reduce((sum, t) => sum + (unread.get(t.id) || 0), 0);
  if (app.dock) app.dock.setBadge(total > 0 ? String(total) : '');
}

// Hộp chọn màn hình/cửa sổ để chia sẻ (dự phòng khi hệ thống không có hộp chọn riêng). Trả về nguồn đã chọn hoặc null nếu huỷ.
async function pickDisplaySource() {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } });
  const { screens, windows } = mediaPerms.pickerEntries(sources, [app.getName(), 'simpleWork']);
  return new Promise((resolve) => {
    let done = false;
    const pick = (src) => {
      if (done) return;
      done = true;
      resolve(src);
    };
    const item = (src) => ({ label: src.name, click: () => pick(src) });
    const template = [{ label: T('shareScreens'), enabled: false }, ...screens.map(item)];
    if (windows.length) template.push({ type: 'separator' }, { label: T('shareWindows'), enabled: false }, ...windows.map(item));
    if (!screens.length && !windows.length) template.push({ label: T('shareNone'), enabled: false });
    Menu.buildFromTemplate(template).popup({ window: win, callback: () => setTimeout(() => pick(null), 0) });
  });
}

function setupSession(tab) {
  const ses = session.fromPartition(tab.partition);
  ses.setUserAgent(USER_AGENT);
  if (tab.disableWebAuthn) {
    ses.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'no-webauthn.js') });
  }
  ses.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'notify-bridge.js') });
  // Quyền thiết bị gọi (camera, micro, chia sẻ màn hình, chọn loa): chỉ cho tên miền của chính app đó (xem media-permissions.js).
  // Teams hỏi trước bằng permissions.query; trả về denied thì nó không cho gọi và không chia sẻ màn hình.
  const callAllowed = (permission, url) => mediaPerms.callPermissionAllowed(permission, url, tab.internalHosts);
  ses.setPermissionCheckHandler((_wc, permission, origin, details) => {
    if (permission === 'notifications' || permission === 'clipboard-sanitized-write') return true;
    return callAllowed(permission, (details && details.requestingUrl) || origin);
  });
  ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
    if (['display-capture', 'speaker-selection'].includes(permission)) return cb(callAllowed(permission, details && details.requestingUrl));
    cb(['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen', 'mediaKeySystem'].includes(permission));
  });
  // Chia sẻ màn hình (getDisplayMedia): macOS 15 trở lên dùng hộp chọn của hệ thống (không cần cấp quyền Ghi màn hình cho app);
  // bản cũ hơn dùng danh sách tự dựng. Chỉ trang của chính app mới được hỏi.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    if (!callAllowed('display-capture', request.frame && request.frame.url)) return callback({});
    pickDisplaySource().then((source) => callback(source ? { video: source } : {}), () => callback({}));
  }, { useSystemPicker: true });
  return ses;
}

const sessionsReady = new Set();

function createView(tab) {
  if (!sessionsReady.has(tab.id)) {
    setupSession(tab);
    sessionsReady.add(tab.id);
  }
  const view = new WebContentsView({
    webPreferences: {
      additionalArguments: process.env.SW_OUTLOOK_DIAGNOSTICS === '1' ? ['--sw-notify-diagnostics'] : [],
      partition: tab.partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false // tab nền vẫn nhận tin
    }
  });
  view.setBorderRadius(ui().radius);
  view.setBackgroundColor(cardColor());
  view.setVisible(false);
  const wc = view.webContents;
  wc.setUserAgent(USER_AGENT);

  const isAuth = (url) => hostMatches(url, tab.authHosts || []) || (!!tab.loginLike && authHosts.looksLikeLogin(url));
  const isInternal = (url) => isAuth(url) || hostMatches(url, tab.internalHosts);

  // Link trong chat mở bằng trình duyệt mặc định ngay khi biết địa chỉ. Chỉ popup đăng nhập mới mở trong app.
  // about:blank: trang mở cửa sổ trống rồi mới điều hướng nó (MSAL đăng nhập, hoặc Zalo mở link sau khi kiểm tra an toàn). Cửa sổ đó hiện
  // ngay dưới dạng hộp nhỏ có vòng tròn xoay "Đang kiểm tra độ bảo mật của liên kết" (không để trống đứng yên); khi biết đích thì
  // mở trình duyệt và đóng hộp, hoặc phóng to nếu là trang đăng nhập hay nội dung thật.
  const transferOptions = () => ({
    openExternal: (url) => shell.openExternal(url),
    log: (message) => logNotify(`popup ${tab.id}: ${message}`),
    onError: () => dialog.showErrorBox('Không mở được liên kết', 'Không thể mở liên kết bằng ứng dụng mặc định. Bạn có thể sao chép liên kết và mở trong trình duyệt.')
  });
  const SMALL = { width: 420, height: 280 };
  wc.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank') {
      const pb = win && !win.isDestroyed() ? win.getBounds() : { x: 200, y: 200, width: 900, height: 700 };
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: win, ...SMALL, x: Math.round(pb.x + (pb.width - SMALL.width) / 2), y: Math.round(pb.y + (pb.height - SMALL.height) / 2),
          autoHideMenuBar: true, backgroundColor: bgColor(), minimizable: false, maximizable: false, fullscreenable: false
        }
      };
    }
    if (isAuth(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { parent: win, width: 520, height: 720, autoHideMenuBar: true } };
    }
    popupTransfer.transfer(transferOptions())(url);
    return { action: 'deny' };
  });

  function watchBlankPopup(child) {
    const cwc = child.webContents;
    const transfer = popupTransfer.transfer(transferOptions());
    let settled = false;
    let blankTimer = null;
    const log = (m) => logNotify(`popup ${tab.id}: ${m}`);
    // Màn hình chờ: vòng tròn xoay + thông báo, chèn vào cửa sổ trống
    const info = lookInfo();
    const screen = popupRules.checkingScreen({
      title: T('popupChecking'), sub: T('popupCheckingSub'),
      bg: bgColor(), ink: info ? info.palette.ink : nativeTheme.shouldUseDarkColors ? '#f2f2f7' : '#1c1c1e',
      soft: info ? info.palette.soft : '#8e8e93', accent: info ? info.accent : '#0a84ff'
    });
    const paint = () => {
      if (settled || cwc.isDestroyed() || cwc.getURL() !== 'about:blank') return;
      cwc.insertCSS(screen.css).catch(() => {});
      cwc.executeJavaScript(screen.script).catch(() => {});
    };
    cwc.on('dom-ready', paint);
    child.once('ready-to-show', paint);
    paint();
    // Phóng to về cỡ cửa sổ đăng nhập khi đã biết đó là trang thật cần xem
    const grow = () => {
      if (child.isDestroyed()) return;
      const pb = win && !win.isDestroyed() ? win.getBounds() : child.getBounds();
      child.setBounds({ x: Math.round(pb.x + (pb.width - 520) / 2), y: Math.round(pb.y + Math.max(20, (pb.height - 720) / 2)), width: 520, height: 720 }, true);
    };
    const reveal = (why) => {
      if (settled || child.isDestroyed()) return;
      settled = true;
      clearTimeout(blankTimer);
      log(`phóng to (${why})`);
      grow();
    };
    const toBrowser = (target, why) => {
      if (settled) return;
      settled = true;
      clearTimeout(blankTimer);
      log(`mở ở trình duyệt (${why}) ${popupRules.redact(target)}`);
      transfer(target, child);
    };
    const decide = (url) => {
      if (settled || !url || url === 'about:blank') return;
      if (!isInternal(url)) return toBrowser(url, 'đích ngoài app');
      if (isAuth(url)) return reveal('trang đăng nhập');
      const own = (h) => isInternal(`https://${h}/`);
      const target = popupRules.targetFromRedirector(url, own);
      if (target) return toBrowser(target, 'lấy đích từ link trung gian');
      if (popupRules.looksLikeRedirector(url)) return toBrowser(url, 'link trung gian');
      log(`trang nội bộ ${popupRules.redact(url)}, chờ tải xong`);
    };
    const onNav = (e, url, _inPlace, isMainFrame) => {
      const u = typeof url === 'string' ? url : e && e.url;
      const main = isMainFrame !== undefined ? isMainFrame : e ? e.isMainFrame : true;
      if (main !== false) decide(u);
    };
    cwc.on('did-start-navigation', onNav);
    cwc.on('did-redirect-navigation', onNav);
    // Trang nội bộ tải xong mà không chuyển đi đâu thì đó là nội dung thật cần xem: phóng to
    cwc.on('did-finish-load', () => {
      const u = cwc.getURL();
      if (!settled && u && u !== 'about:blank' && isInternal(u)) setTimeout(() => !settled && reveal('trang nội bộ đã tải xong'), 600);
    });
    // Trang ghi nội dung thẳng vào cửa sổ trống (document.write: cửa sổ in, xuất file...) làm mất màn hình chờ: phóng to để xem
    const poll = setInterval(() => {
      if (settled || cwc.isDestroyed() || cwc.getURL() !== 'about:blank') return clearInterval(poll);
      cwc.executeJavaScript("!document.getElementById('sw-check') && document.body && document.body.innerText.trim().length > 0").then((has) => has && reveal('nội dung ghi trực tiếp')).catch(() => {});
    }, 800);
    child.on('closed', () => { settled = true; clearInterval(poll); clearTimeout(blankTimer); });
    // Quá lâu không có đích thì đóng (Zalo kiểm tra link thường chỉ vài giây)
    blankTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      log('không có đích sau 30 giây, đóng');
      if (!child.isDestroyed()) child.close();
    }, 30000);
  }

  wc.on('did-create-window', (child, details) => {
    if (details && details.url === 'about:blank') {
      watchBlankPopup(child); // quyết định bằng mọi lần điều hướng, nên không cần bộ chặn bên dưới
    } else {
      const transfer = popupTransfer.transfer(transferOptions());
      const guard = (e, url) => {
        if (url === 'about:blank' || isInternal(url)) return;
        e.preventDefault();
        transfer(url, child);
      };
      child.webContents.on('will-navigate', guard);
      child.webContents.on('will-redirect', guard);
    }
    if (expectGoogleChild) {
      expectGoogleChild = false;
      watchGoogleLogin(child);
    }
  });

  // Đăng nhập bằng Google của app tự thêm: một số dịch vụ (ví dụ ChatGPT) chuyển hẳn cả trang sang accounts.google.com.
  // Cách đó Google từ chối với trình duyệt nhúng ("This browser or app may not be secure"), còn popup do chính trang mở (như Claude)
  // thì được xử lý bình thường. Nên với app tự thêm, bước sang Google được mở trong một cửa sổ popup (window.open từ trang, có opener),
  // đăng nhập xong khi popup quay về tên miền của app thì đóng popup và tải lại tab chính. Không giả danh trình duyệt nào.
  let googleChild = null;
  let expectGoogleChild = false;
  const isGoogleSignIn = (url) => {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && u.hostname === 'accounts.google.com';
    } catch {
      return false;
    }
  };
  function watchGoogleLogin(child) {
    googleChild = child;
    let done = 0;
    child.on('closed', () => {
      clearTimeout(done);
      if (googleChild === child) googleChild = null;
      // Đóng form mà chưa đăng nhập: trang vẫn trống, lần bấm vào app sau sẽ mở lại form
      const blank = !wc.isDestroyed() && (!wc.getURL() || wc.getURL() === 'about:blank');
      if (blank && lastGoogleUrl) pendingGoogleLogin.set(tab.id, () => openGooglePopup(lastGoogleUrl));
    });
    child.webContents.on('did-navigate', (_e, u) => {
      clearTimeout(done);
      if (!hostMatches(u, tab.internalHosts)) return; // còn đang ở Google hoặc trang đăng nhập của dịch vụ
      done = setTimeout(() => {
        // Về tới tên miền của app và đứng yên: đã đăng nhập xong (phiên cookie dùng chung với tab chính)
        if (!child.isDestroyed()) child.close();
        if (!wc.isDestroyed()) wc.loadURL(tab.url);
      }, 1500);
    });
  }
  let lastGoogleUrl = '';
  function openGooglePopup(url) {
    lastGoogleUrl = url;
    if (googleChild && !googleChild.isDestroyed()) {
      googleChild.focus();
      return;
    }
    expectGoogleChild = true;
    // App mở ra là chuyển hướng sang đăng nhập Google ngay (Gmail...): trang chính chưa có tài liệu nào để gọi window.open,
    // nên nạp trang trống trước. Thiếu bước này popup không bao giờ mở và tab trống.
    const noPage = !wc.getURL() || wc.getURL() === 'about:blank';
    const ready = noPage ? wc.loadURL('about:blank').catch(() => {}) : Promise.resolve();
    ready
      .then(() => wc.executeJavaScript(`void window.open(${JSON.stringify(url)}, '_blank', 'popup,width=520,height=720')`, true))
      .catch(() => {
        expectGoogleChild = false;
      });
    setTimeout(() => (expectGoogleChild = false), 3000);
  }
  const interceptGoogle = (e, url, _inPlace, isMainFrame) => {
    if (!tab.googlePopup || isMainFrame === false || !isGoogleSignIn(url)) return false;
    if (hostMatches(tab.url, ['accounts.google.com'])) return false; // app chính là trang tài khoản Google: để nguyên
    e.preventDefault();
    // Chỉ hiện form đăng nhập khi người dùng đang xem app này; app nền (mở app lên là nạp hết) chờ tới lúc được bấm vào
    if (activeId === tab.id) openGooglePopup(url);
    else pendingGoogleLogin.set(tab.id, () => openGooglePopup(url));
    return true;
  };
  wc.on('will-redirect', (e, url, inPlace, isMainFrame) => {
    interceptGoogle(e, url, inPlace, isMainFrame);
  });
  wc.on('will-navigate', (e, url, inPlace, isMainFrame) => {
    if (interceptGoogle(e, url, inPlace, isMainFrame)) return;
    if (!isInternal(url)) {
      e.preventDefault();
      popupTransfer.transfer(transferOptions())(url);
    }
  });

  if (tab.custom) wc.on('page-favicon-updated', (_e, favicons) => fetchAppIcon(tab, wc, favicons));
  // Trang chưa kịp báo favicon (Gmail chưa đăng nhập chỉ có trang trống): thử /favicon.ico của tên miền sau ít giây
  if (tab.custom) {
    setTimeout(() => {
      if (!wc.isDestroyed() && !appIconFields(tab.id).art) fetchAppIcon(tab, wc, [new URL('/favicon.ico', tab.url).href]);
    }, 8000);
  }

  // Badge: tiêu đề trang dạng "(3) WhatsApp"
  wc.on('page-title-updated', (_e, title) => {
    const m = title.match(/^\((\d+)\)/);
    const n = m ? parseInt(m[1], 10) : 0;
    if (handoff.has(tab.id)) return;
    if (isViewing(tab.id)) clearUnread(tab.id); // đang xem thì không có gì "chưa đọc"
    else if (n > 0) {
      titleUnread.set(tab.id, Math.max(titleUnread.get(tab.id) || 0, n));
      refreshUnread(tab.id);
    }
  });

  wc.on('dom-ready', () => wc.insertCSS(NO_DRAG_CSS).catch(() => {}));
  wc.on('did-finish-load', () => {
    if (handoff.has(tab.id)) applyHandoffCss(tab.id);
  });
  // Trạng thái tải: ẩn trang web cho tới khi tải xong, trong lúc đó thanh bên hiện màn hình chờ
  let failedThisLoad = false; // lần tải này đã báo lỗi: did-stop-loading đến sau không được coi là tải xong
  wc.on('did-start-loading', () => (failedThisLoad = false));
  wc.on('did-stop-loading', () => {
    if (failedThisLoad) return;
    loadRetry.delete(tab.id); // tải được rồi thì lần sau mất mạng lại được tự thử lại từ đầu
    if (loadState.get(tab.id) === 'loading') setLoad(tab.id, 'ready');
  });
  wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3 = bị huỷ (điều hướng tiếp)
    console.error(`[${tab.id}] load fail ${code} ${desc} ${url}`);
    failedThisLoad = true;
    if (NET_CODES.has(code)) {
      // Mất kết nối (máy vừa ngủ dậy, đổi mạng...): tự thử lại vài lần, chưa hiện lỗi
      const n = loadRetry.get(tab.id) || 0;
      if (n < NET_RETRY_MS.length) {
        loadRetry.set(tab.id, n + 1);
        setLoad(tab.id, 'loading');
        clearTimeout(retryTimers.get(tab.id));
        retryTimers.set(
          tab.id,
          setTimeout(() => {
            retryTimers.delete(tab.id);
            const v = views.get(tab.id);
            if (v && !v.webContents.isDestroyed()) v.webContents.loadURL(tab.url);
          }, NET_RETRY_MS[n])
        );
        return;
      }
      loadKind.set(tab.id, 'network');
    } else loadKind.delete(tab.id);
    setLoad(tab.id, 'failed', `${desc} (${code})`);
  });
  views.set(tab.id, view);
  win.contentView.addChildView(view);
  layout();
  setLoad(tab.id, 'loading');
  wc.loadURL(tab.url);
  return view;
}

function setLoad(id, state, err) {
  loadState.set(id, state);
  if (state !== 'failed') loadKind.delete(id);
  if (err) loadError.set(id, err);
  else loadError.delete(id);
  clearTimeout(loadTimers.get(id));
  if (state === 'loading') {
    loadTimers.set(
      id,
      setTimeout(() => {
        if (loadState.get(id) === 'loading' && !retryTimers.has(id)) setLoad(id, 'ready'); // đang chờ tự kết nối lại thì chưa lộ trang trắng
      }, LOAD_TIMEOUT_MS)
    );
  }
  applyVisibility();
  sendState();
}

// Chỉ hiện trang của tab đang chọn và đã tải xong
// ---- Mở ở trình duyệt ngoài: làm mờ app trong simpleWork cho tới khi người dùng bấm "Dùng lại ở đây" ----
async function applyHandoffCss(id) {
  const v = views.get(id);
  if (!v || v.webContents.isDestroyed()) return;
  try {
    handoffCss.set(id, await v.webContents.insertCSS(HANDOFF_CSS));
  } catch {}
}

async function removeHandoffCss(id) {
  const v = views.get(id);
  const key = handoffCss.get(id);
  handoffCss.delete(id);
  if (!v || !key || v.webContents.isDestroyed()) return;
  try {
    await v.webContents.removeInsertedCSS(key);
  } catch {}
}

function startHandoff(id, { open = true } = {}) {
  const v = views.get(id);
  if (!v) return;
  const url = v.webContents.getURL();
  if (open && /^https?:/.test(url)) shell.openExternal(url);
  handoff.add(id);
  titleUnread.delete(id);
  notifUnread.delete(id);
  applyHandoffCss(id);
  refreshUnread(id);
  refreshHandoffOverlay();
  sendState();
}

function endHandoff(id) {
  if (!handoff.delete(id)) return;
  removeHandoffCss(id);
  refreshHandoffOverlay();
  sendState();
}

// Lớp phủ trong suốt có thẻ thông báo + nút "Dùng lại ở đây", nằm trên app đang bị làm mờ
function refreshHandoffOverlay() {
  if (!win) return;
  const show = !!activeId && handoff.has(activeId) && !settingsOpen && loadState.get(activeId) === 'ready';
  if (!show) {
    if (handoffView) handoffView.setVisible(false);
    return;
  }
  if (!handoffView) {
    handoffView = new WebContentsView({
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
    });
    handoffView.setBorderRadius(ui().radius);
    handoffView.setBackgroundColor('#00000000');
    handoffView.webContents.loadFile(path.join(__dirname, 'handoff.html'));
    win.contentView.addChildView(handoffView);
  }
  layout();
  const tab = tabById(activeId);
  const send = () =>
    handoffView.webContents.send('handoff:show', {
      name: tab.name, icon: tab.icon, art: tab.art, tile: tab.tile, gradient: tab.gradient, letter: tab.letter, color: tab.color, lang: settings.lang, look: lookInfo()
    });
  win.contentView.addChildView(handoffView); // đưa lên trên các app
  if (dayView && dayOpen) win.contentView.addChildView(dayView);
  if (settingsView && settingsOpen) win.contentView.addChildView(settingsView);
  if (splashView) win.contentView.addChildView(splashView);
  handoffView.setVisible(true);
  if (handoffView.webContents.isLoading()) handoffView.webContents.once('did-finish-load', send);
  else send();
  handoffView.webContents.focus();
}

// App có keepAlive (Teams) vẫn được "hiện" nằm dưới app đang xem để trình duyệt tiếp tục vẽ khung hình,
// nếu ẩn hẳn thì trang nặng đứng yên tới khi được bấm vào.
let raisedId = null;
function applyVisibility() {
  const activeReady = !!activeId && loadState.get(activeId) === 'ready';
  const activeUrl = views.has(activeId) && !views.get(activeId).webContents.isDestroyed() ? views.get(activeId).webContents.getURL() : '';
  const activePainted = !!activeUrl && activeUrl !== 'about:blank';
  for (const [vid, v] of views) {
    const tab = tabById(vid);
    // App keepAlive chỉ nằm dưới khi app đang xem đã có trang; trang trống (chờ đăng nhập Google...) trong suốt, để lộ app bên dưới
    v.setVisible(activeReady && (vid === activeId || !!(tab && tab.keepAlive && activePainted)));
  }
  // Đưa app đang xem lên trên cùng, rồi đưa các lớp phủ (Cài đặt, loader) lên trên nữa
  if (activeReady && raisedId !== activeId && views.has(activeId) && win) {
    win.contentView.addChildView(views.get(activeId));
    if (dayView && dayOpen) win.contentView.addChildView(dayView);
    if (settingsView && settingsOpen) win.contentView.addChildView(settingsView);
    if (splashView) win.contentView.addChildView(splashView);
    raisedId = activeId;
  }
  refreshHandoffOverlay();
}

function destroyView(id) {
  const view = views.get(id);
  if (!view) return;
  win.contentView.removeChildView(view);
  view.webContents.close();
  views.delete(id);
  pendingGoogleLogin.delete(id);
  handoff.delete(id);
  handoffCss.delete(id);
  if (raisedId === id) raisedId = null;
  clearTimeout(loadTimers.get(id));
  loadState.delete(id);
  loadError.delete(id);
  loadKind.delete(id);
  loadRetry.delete(id);
  clearTimeout(retryTimers.get(id));
  retryTimers.delete(id);
  unread.delete(id);
  titleUnread.delete(id);
  notifUnread.delete(id);
}

function selectTab(id) {
  if (!isEnabled(id)) return;
  const tab = tabById(id);
  if (!tab) return;
  if (tab.local) {
    setDayOpen(true);
    return;
  }
  let view = views.get(id);
  if (!view) view = createView(tab);
  activeId = id;
  applyVisibility();
  const startLogin = pendingGoogleLogin.get(id);
  if (startLogin) {
    pendingGoogleLogin.delete(id);
    startLogin();
  }
  clearUnread(id); // bấm vào xem là hết badge
  setSettingsOpen(false);
  setDayOpen(false);
  view.webContents.focus();
  sendState();
}

function ensureSettingsView() {
  if (settingsView) return;
  settingsView = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  settingsView.setBorderRadius(ui().radius);
  settingsView.setBackgroundColor(bgColor()); // Cài đặt vẽ thanh điều hướng và khung nội dung riêng trên nền shell
  settingsView.setVisible(false);
  settingsView.webContents.loadFile(path.join(__dirname, 'settings.html'));
  win.contentView.addChildView(settingsView);
  layout();
}

function setSettingsOpen(open) {
  if (open === settingsOpen) return;
  if (open) {
    if (dayOpen) setDayOpen(false);
    ensureSettingsView();
    win.contentView.addChildView(settingsView); // đưa lên trên cùng
    settingsView.setVisible(true);
    settingsView.webContents.send('settings:shown');
    settingsView.webContents.focus();
  } else if (settingsView) {
    settingsView.setVisible(false);
  }
  settingsOpen = open;
  layout(); // Cài đặt ẩn khay chọn app dọc nên vùng nội dung đổi
  sendState();
}

function ensureDayView() {
  if (dayView) return;
  dayView = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'daytask-preload.js'), contextIsolation: true, sandbox: true }
  });
  dayView.setBorderRadius(ui().radius);
  dayView.setBackgroundColor(cardColor());
  dayView.setVisible(false);
  dayView.webContents.loadFile(path.join(__dirname, 'daytask.html'));
  win.contentView.addChildView(dayView);
  layout();
}

function setDayOpen(open) {
  if (open === dayOpen) return;
  if (open) {
    if (settingsOpen) setSettingsOpen(false);
    ensureDayView();
    win.contentView.addChildView(dayView);
    dayView.setVisible(true);
    dayView.webContents.send('daytask:shown');
    dayView.webContents.focus();
  } else if (dayView) {
    dayView.setVisible(false);
  }
  dayOpen = open;
  sendState();
}

function applyEnabledChange(id, enabled) {
  const disabled = new Set(settings.disabled);
  if (enabled) disabled.delete(id);
  else {
    if (!tabById(id).local && webTabs().length <= 1) return; // luôn giữ ít nhất 1 app web
    disabled.add(id);
  }
  settings.disabled = [...disabled];
  settingsStore.save(settings);

  if (tabById(id).local) {
    if (!enabled) {
      setDayOpen(false);
      dayStore.pause(); // tắt mục này thì không để đồng hồ chạy ngầm
    }
    setImmediate(() => dayAgent.sync());
  } else if (enabled) {
    if (!views.has(id)) createView(tabById(id));
  } else {
    destroyView(id);
    if (activeId === id) {
      activeId = webTabs()[0].id;
      applyVisibility();
    }
  }
  updateBadge();
  sendState();
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
}

// ---- Chẩn đoán hiệu năng: đo vài chục giây rồi cho biết tab nào ngốn CPU/GPU (có thể chuyển sang app khác trong lúc đo) ----
let perfRunning = false;
async function runPerfDiagnostics(seconds = 10) {
  if (perfRunning) return;
  perfRunning = true;
  new Notification({ title: 'simpleWork', body: T('perfMeasuring', { s: seconds }), silent: true }).show();
  app.getAppMetrics(); // lần đầu chỉ để đặt mốc, CPU tính từ lần gọi trước
  const stats = new Map(); // tên -> { sum, max, wake, mb, n }
  const states = [];
  const sample = () => {
    const metrics = app.getAppMetrics();
    const byPid = new Map(metrics.map((m) => [m.pid, m]));
    const record = (name, pid) => {
      const m = byPid.get(pid);
      if (!m) return;
      const r = stats.get(name) || { sum: 0, max: 0, wake: 0, mb: 0, n: 0 };
      r.sum += m.cpu.percentCPUUsage;
      r.max = Math.max(r.max, m.cpu.percentCPUUsage);
      r.wake += m.cpu.idleWakeupsPerSecond;
      r.mb = Math.max(r.mb, (m.memory.workingSetSize || 0) / 1024);
      r.n += 1;
      stats.set(name, r);
    };
    for (const [id, v] of views) {
      if (v.webContents.isDestroyed()) continue;
      const t = tabById(id);
      record(`${t ? t.name : id}${t && t.keepAlive ? ' (keepAlive)' : ''}`, v.webContents.getOSProcessId());
    }
    if (win && !win.isDestroyed()) record('Thanh bên (giao diện simpleWork)', win.webContents.getOSProcessId());
    for (const m of metrics) if (m.type === 'GPU') record('GPU (vẽ khung hình)', m.pid);
    record('Tiến trình chính', process.pid);
    states.push(`${win && win.isFocused() ? 'focus' : 'nền'}/${win && win.isVisible() ? 'hiện' : 'ẩn'}`);
  };
  const steps = Math.max(1, Math.round(seconds / 5));
  for (let i = 0; i < steps; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    sample();
  }
  const rows = [...stats].map(([name, r]) => ({ name, avg: r.sum / r.n, max: r.max, wake: r.wake / r.n, mb: r.mb })).sort((a, b) => b.avg - a.avg);
  const total = rows.reduce((s, r) => s + r.avg, 0);
  const lines = rows.map((r) => `${r.avg.toFixed(1).padStart(5)}% TB  (đỉnh ${r.max.toFixed(1).padStart(5)}%)  ${String(Math.round(r.wake)).padStart(5)} wake/s  ${String(Math.round(r.mb)).padStart(4)} MB   ${r.name}`);
  const text =
    `Tổng CPU trung bình: ${total.toFixed(1)}%  (đo ${seconds} giây, ${new Date().toISOString()})\n` +
    `Đang xem: ${activeId}. Trạng thái cửa sổ qua từng nhịp 5s: ${states.join(' ')}\n\n${lines.join('\n')}`;
  logNotify('PERF\n' + text);
  perfRunning = false;
  dialog.showMessageBox({ type: 'info', title: 'simpleWork', message: T('perfTitle'), detail: text, buttons: ['OK'] });
}

// ---- Cửa sổ About + menu của app ----
// Popup "Có bản cập nhật mới" kèm release note; cửa sổ riêng nên hiện được cả khi cửa sổ chính đang ẩn
const updatePopupPayload = () => ({ update: updater.getState(), lang: settings.lang, look: lookInfo() });
function sendUpdatePopup() {
  if (updatePopup && !updatePopup.isDestroyed()) updatePopup.webContents.send('update:popup', updatePopupPayload());
}

function showUpdatePopup() {
  if (updatePopup && !updatePopup.isDestroyed()) {
    updatePopup.show();
    updatePopup.focus();
    sendUpdatePopup();
    return;
  }
  updatePopup = new BrowserWindow({
    width: 480,
    height: 500,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: T('updPopupTitle'),
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    backgroundColor: bgColor(),
    alwaysOnTop: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  updatePopup.setAlwaysOnTop(true, 'floating');
  updatePopup.loadFile(path.join(__dirname, 'update.html'));
  updatePopup.once('ready-to-show', () => {
    updatePopup.show();
    updatePopup.focus();
  });
  updatePopup.webContents.on('did-finish-load', sendUpdatePopup);
  updatePopup.on('close', () => updater.dismiss()); // đóng cửa sổ = "Để sau"
  updatePopup.on('closed', () => {
    updatePopup = null;
  });
}

function showAbout() {
  if (aboutWin && !aboutWin.isDestroyed()) {
    aboutWin.show();
    aboutWin.focus();
    return;
  }
  aboutWin = new BrowserWindow({
    width: 340,
    height: 372,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: T('menuAbout'),
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    backgroundColor: bgColor(),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  aboutWin.loadFile(path.join(__dirname, 'about.html'));
  aboutWin.once('ready-to-show', () => aboutWin.show());
  aboutWin.webContents.on('did-finish-load', sendAboutData);
  aboutWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  aboutWin.on('closed', () => {
    aboutWin = null;
  });
}

// Số build do scripts/build.js ghi vào lúc build (không có khi chạy npm start)
function buildNumber() {
  try {
    return require('./build-info.json').build || null;
  } catch {
    return null;
  }
}

function sendAboutData() {
  if (!aboutWin || aboutWin.isDestroyed()) return;
  aboutWin.setTitle(T('menuAbout'));
  const build = buildNumber();
  aboutWin.webContents.send('about:data', {
    version: app.getVersion() + (build ? ` (${build})` : ''),
    lang: settings.lang,
    look: lookInfo(),
    year: new Date().getFullYear()
  });
}

function buildAppMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'simpleWork',
        submenu: [
          { label: T('menuAbout'), click: showAbout },
          {
            label: T('menuUpdate'),
            click: () => {
              showWindow();
              setSettingsOpen(true);
              updater.check({ manual: true });
            }
          },
          { type: 'separator' },
          {
            label: T('traySettings'),
            accelerator: 'Cmd+,',
            click: () => {
              showWindow();
              setSettingsOpen(true);
            }
          },
          { label: T('menuPerf'), click: () => runPerfDiagnostics(10) },
          { label: T('menuPerfLong'), click: () => runPerfDiagnostics(60) },
          { type: 'separator' },
          { role: 'services' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' }
        ]
      },
      { role: 'editMenu' },
      { role: 'windowMenu' }
    ])
  );
}

// ---- Menu bar (khay hệ thống) ----
function showWindow() {
  if (!win) createWindow();
  win.show();
  win.focus();
}

function openPage() {
  if (!win) createWindow();
  win.show();
  win.focus();
  setDayOpen(true);
}

// ---- Menu bar thứ hai: việc đang làm (chỉ hiện tên việc) ----
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
function refreshDayTray() {
  if (!isEnabled('daytask')) {
    if (dayTray) {
      dayTray.destroy();
      dayTray = null;
    }
    dayTraySig = '';
    return;
  }
  const v = dayStore.view();
  const sig = settings.lang + JSON.stringify([v.active, v.todo.map((t) => [t.id, t.title])]);
  if (dayTray && sig === dayTraySig) return;
  dayTraySig = sig;
  if (!dayTray) {
    const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'dayTaskTemplate.png'));
    img.setTemplateImage(true);
    dayTray = new Tray(img);
  }
  dayTray.setTitle(v.active ? ' ' + clip(v.active.title, 28) : '');
  dayTray.setToolTip(v.active ? T('dayDoing', { name: v.active.title }) : T('dayTask'));
  const items = [];
  if (v.active) {
    items.push({ label: T('dayDoing', { name: clip(v.active.title, 40) }), enabled: false });
    items.push({ label: T('dayPause'), click: () => dayStore.pause() });
    items.push({ label: T('dayDoneBtn', { name: clip(v.active.title, 40) }), click: () => dayAgent.doneWithNotice() });
  } else {
    items.push({ label: T('dayNoActive'), enabled: false });
    for (const t of v.todo.slice(0, 8)) items.push({ label: T('dayStartItem', { name: clip(t.title, 40) }), click: () => dayStore.start(t.id) });
  }
  items.push({ type: 'separator' });
  items.push({
    label: T('dayOpenPage'),
    click: openPage
  });
  dayTray.setContextMenu(Menu.buildFromTemplate(items));
}

function refreshTray() {
  if (!tray) return;
  const tabs = enabledTabs();
  const sig = settings.lang + JSON.stringify(tabs.map((t) => [t.id, t.name, unread.get(t.id) || 0]));
  if (sig === traySig) return;
  traySig = sig;
  const total = tabs.reduce((sum, t) => sum + (unread.get(t.id) || 0), 0);
  tray.setTitle(total > 0 ? ' ' + total : '');
  tray.setToolTip(total > 0 ? T('trayTooltipUnread', { n: total }) : 'simpleWork');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: T('trayOpen'), click: showWindow },
      { type: 'separator' },
      ...tabs.map((t) => {
        const n = unread.get(t.id) || 0;
        return {
          label: n > 0 ? `${t.name}  (${n})` : t.name,
          click: () => {
            showWindow();
            selectTab(t.id);
          }
        };
      }),
      { type: 'separator' },
      {
        label: T('traySettings'),
        click: () => {
          showWindow();
          setSettingsOpen(true);
        }
      },
      { type: 'separator' },
      { label: T('trayQuit'), click: () => app.quit() }
    ])
  );
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  img.setTemplateImage(true);
  tray = new Tray(img);
  refreshTray();
}

// ---- App tuỳ ý ----
// Chuẩn hoá tên, URL, màu từ form (dùng cho cả thêm và sửa)
function normalizeCustom({ name, url, color, authExtra }) {
  name = String(name || '').trim().slice(0, 24);
  if (!name) return { ok: false, error: 'name' };
  url = String(url || '').trim();
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error('bad');
    url = u.href;
  } catch {
    return { ok: false, error: 'url' };
  }
  if (!/^#[0-9a-f]{6}$/i.test(color || '')) color = '#3B82F6';
  return { ok: true, name, url, color, authExtra: authHosts.cleanExtra(authExtra) };
}

const pushSettings = () => settingsView && settingsView.webContents.send('settings:state', settingsState());

function addCustomApp(data) {
  const n = normalizeCustom(data);
  if (!n.ok) return n;
  const id = 'custom-' + Date.now().toString(36);
  settings.customApps.push({ id, name: n.name, url: n.url, color: n.color, authExtra: n.authExtra });
  settingsStore.save(settings);
  createView(tabById(id));
  sendState();
  pushSettings();
  return { ok: true };
}

// Sửa app đã thêm: đổi tên, URL, màu. Đổi URL thì tải lại trang bằng địa chỉ mới nhưng giữ phiên đăng nhập (phân vùng gắn với id, không đổi).
function editCustomApp(data) {
  const c = settings.customApps.find((a) => a.id === (data && data.id));
  if (!c) return { ok: false };
  const n = normalizeCustom(data);
  if (!n.ok) return n;
  const urlChanged = c.url !== n.url || JSON.stringify(c.authExtra || []) !== JSON.stringify(n.authExtra); // đổi địa chỉ hoặc tên miền đăng nhập thì tạo lại tab để quy tắc mới có hiệu lực
  c.name = n.name;
  c.url = n.url;
  c.color = n.color;
  c.authExtra = n.authExtra;
  settingsStore.save(settings);
  if (urlChanged && views.has(c.id)) {
    destroyView(c.id);
    createView(tabById(c.id));
    applyVisibility();
  }
  updateBadge();
  sendState();
  pushSettings();
  return { ok: true };
}

// Xoá app: app tuỳ ý bị gỡ hẳn; app mặc định (và Việc cần làm) được ghi vào danh sách đã xoá để khôi phục sau. Cả hai đều xoá dữ liệu đăng nhập của app web.
function removeApp(id) {
  const tab = allTabsRaw().find((t) => t.id === id);
  if (!tab || settings.removed.includes(id)) return { ok: false };
  if (!tab.local && webTabs().length <= 1 && isEnabled(id)) return { ok: false, error: 'last' };
  if (tab.local) {
    setDayOpen(false);
    dayStore.pause();
  } else {
    destroyView(id);
    session.fromPartition(tab.partition).clearStorageData().catch(() => {});
  }
  if (tab.custom) {
    settings.customApps = settings.customApps.filter((a) => a.id !== id);
    removeAppIcon(id);
    settings.disabled = settings.disabled.filter((d) => d !== id);
  } else {
    settings.removed = [...settings.removed, id];
  }
  settings.order = settings.order.filter((x) => x !== id);
  settingsStore.save(settings);
  if (tab.local) setImmediate(() => dayAgent.sync());
  if (activeId === id) {
    activeId = null;
    selectTab(webTabs()[0].id);
  }
  updateBadge();
  sendState();
  pushSettings();
  return { ok: true };
}

function restoreApp(id) {
  if (!settings.removed.includes(id)) return { ok: false };
  settings.removed = settings.removed.filter((x) => x !== id);
  settings.disabled = settings.disabled.filter((d) => d !== id);
  settingsStore.save(settings);
  const tab = tabById(id);
  if (tab && !tab.local && !views.has(id)) createView(tab);
  if (tab && tab.local) setImmediate(() => dayAgent.sync());
  sendState();
  pushSettings();
  return { ok: true };
}

function showSplash(readyPromise) {
  splashView = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  splashView.setBackgroundColor(bgColor());
  splashView.webContents.loadFile(path.join(__dirname, 'splash.html'));
  win.contentView.addChildView(splashView);
  layout();

  const minDelay = new Promise((r) => setTimeout(r, SPLASH_MIN_MS));
  const maxDelay = new Promise((r) => setTimeout(r, SPLASH_MAX_MS));
  Promise.all([minDelay, Promise.race([readyPromise, maxDelay])]).then(() => {
    if (!splashView) return;
    splashView.webContents.send('splash:hide');
    setTimeout(() => {
      if (!win || !splashView) return;
      win.contentView.removeChildView(splashView);
      splashView.webContents.close();
      splashView = null;
    }, 450);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 860,
    minHeight: 520,
    title: 'simpleWork',
    backgroundColor: windowBg(),
    ...(vibrancyOn() ? { vibrancy: 'sidebar', visualEffectState: 'followWindow' } : {}),
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 23 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.on('resize', layout);
  win.on('enter-full-screen', sendState); // ở toàn màn hình ba nút cửa sổ ẩn, shell bỏ chỗ chừa
  win.on('leave-full-screen', sendState);
  win.on('focus', () => {
    updater.nudge(); // mở lại cửa sổ: hỏi bản mới ngay
    if (activeId && !settingsOpen) clearUnread(activeId);
  });
  win.webContents.once('did-finish-load', () => {
    const first = webTabs()[0];
    // Mở hết các app đang bật ngay khi khởi động để không lỡ tin nhắn
    for (const t of webTabs()) if (!views.has(t.id)) createView(t);
    selectTab(first.id);
    const ready = new Promise((resolve) => views.get(first.id).webContents.once('did-finish-load', resolve));
    showSplash(ready);
  });
  // macOS: đóng cửa sổ chỉ ẩn đi, app + các tab vẫn chạy nền để nhận tin
  win.on('close', (e) => {
    if (process.platform === 'darwin' && !quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
    views.clear();
    settingsView = null;
    dayView = null;
    splashView = null;
    handoffView = null;
    handoff.clear();
    settingsOpen = false;
    dayOpen = false;
  });
}

// ---- Giữ máy thức (chỉ khi cắm sạc và người dùng bật) ----
// 'prevent-app-suspension' giữ cả hệ thống thức (macOS: NoIdleSleepAssertion), nên phải nhả khi chạy pin hoặc khi tắt.
// powerMonitor.isOnBatteryPower() của Electron có thể báo sai (đã gặp: máy chạy pin mà trả về false),
// nên hỏi thẳng macOS bằng `pmset -g batt`. Máy không có pin (Mac để bàn) thì pmset không báo "Battery Power".
let keepAwakeId = null;
let keepAwakeTimer = null;
let keepAwakeSyncing = false;
let keepAwakeAgain = false;

// Phục hồi sau khi ngủ: giữ bản nháp đang focus, không ép tải lại khi hết lượt kiểm tra.
let sleepStartedAt = 0;
let wakeGeneration = 0;
let wakeTimer = null;
let wakeBlur = null;
function cancelWakeRecovery() {
  wakeGeneration++;
  clearTimeout(wakeTimer);
  if (wakeBlur && win && !win.isDestroyed()) win.removeListener('blur', wakeBlur);
  wakeBlur = null;
}
function refreshAfterWake() {
  const slept = sleepStartedAt ? Date.now() - sleepStartedAt : 0;
  sleepStartedAt = 0;
  cancelWakeRecovery();
  const generation = wakeGeneration;
  // Giữ nguyên nhánh tự nối lại độc lập cho app lỗi mạng.
  setTimeout(() => {
    for (const [id, st] of loadState) if (st === 'failed' && loadKind.get(id) === 'network') reloadTab(id);
  }, 6000);
  if (!settings.reloadOnWake || slept < 60000) return;
  const pending = new Map(views);
  const checks = new Map();
  let running = false;
  let again = false;
  const check = async () => {
    if (generation !== wakeGeneration) return;
    if (running) { again = true; return; }
    running = true;
    clearTimeout(wakeTimer);
    try {
      for (const [id, v] of pending) {
        let draft = true; // Không kiểm tra được thì giữ nguyên nội dung người dùng đang nhập.
        const viewing = isViewing(id);
        if (!v.webContents.isDestroyed() && !handoff.has(id) && viewing) {
          try { draft = await v.webContents.executeJavaScript(wakeCore.DRAFT_CHECK) !== false; } catch {}
        }
        if (generation !== wakeGeneration) return;
        const action = wakeCore.decide({ enabled: settings.reloadOnWake, slept,
          destroyed: v.webContents.isDestroyed() || views.get(id) !== v,
          handoff: handoff.has(id), viewing: isViewing(id), draft, checks: checks.get(id) || 0 });
        if (action === 'defer') {
          if (!checks.has(id)) logNotify(`wake ${id}: hoãn (đang soạn hoặc chưa xác định được ô nhập)`);
          checks.set(id, (checks.get(id) || 0) + 1);
          continue;
        }
        pending.delete(id); // Bỏ khỏi hàng đợi trước khi tải lại để tránh trùng giữa mất focus và kiểm tra định kỳ.
        if (action === 'reload') {
          // Nhánh phục hồi mạng độc lập có thể đã tải lại view này.
          if (v.webContents.isLoading()) logNotify(`wake ${id}: bỏ qua (đang tải)`);
          else { v.webContents.reload(); logNotify(`wake ${id}: tải lại sau khi máy ngủ ${Math.round(slept / 60000)} phút`); }
        } else logNotify(`wake ${id}: bỏ qua (${action === 'handoff' ? 'Handoff' : action === 'destroyed' ? 'đã huỷ' : action === 'limit' ? 'hết giới hạn kiểm tra, giữ nguyên bản nháp' : 'đã tắt phục hồi'})`);
      }
    } finally {
      running = false;
      if (generation === wakeGeneration) {
        if (pending.size) wakeTimer = setTimeout(check, again ? 0 : 2000);
        else cancelWakeRecovery();
        again = false;
      }
    }
  };
  wakeTimer = setTimeout(() => {
    if (win && !win.isDestroyed()) { wakeBlur = () => { void check(); }; win.on('blur', wakeBlur); }
    void check();
  }, 6000);
}

function pmsetOnBattery() {
  return new Promise((resolve) => {
    execFile('/usr/bin/pmset', ['-g', 'batt'], { timeout: 4000 }, (err, out) => resolve(!err && /Battery Power/.test(String(out))));
  });
}

async function syncKeepAwake(reason = 'sync') {
  if (keepAwakeSyncing) {
    keepAwakeAgain = true; // đang chạy dở thì chạy lại sau, tránh bật hai lần
    return;
  }
  keepAwakeSyncing = true;
  try {
    const electronSays = powerMonitor.isOnBatteryPower();
    const pmsetSays = await pmsetOnBattery();
    const onBattery = electronSays || pmsetSays;
    // Cắm sạc và chạy pin có công tắc riêng. Gập màn hình thì macOS vẫn ngủ (app không chặn được và không nên chặn).
    const want = onBattery ? settings.keepAwakeBattery : settings.keepAwakeAc;
    const active = keepAwakeId !== null && powerSaveBlocker.isStarted(keepAwakeId);
    if (want && !active) {
      keepAwakeId = powerSaveBlocker.start('prevent-app-suspension');
      logNotify(`keepAwake BẬT (${reason}) pin: electron=${electronSays} pmset=${pmsetSays}`);
    } else if (!want && keepAwakeId !== null) {
      powerSaveBlocker.stop(keepAwakeId);
      keepAwakeId = null;
      // Nếu pmset vẫn thấy simpleWork giữ máy thì thủ phạm là trang web (âm thanh, cuộc gọi...), liệt kê các tab đang phát tiếng
      const audible = [...views].filter(([, v]) => !v.webContents.isDestroyed() && v.webContents.isCurrentlyAudible()).map(([id]) => id);
      logNotify(`keepAwake TẮT (${reason}) pin: electron=${electronSays} pmset=${pmsetSays} cắm-sạc=${settings.keepAwakeAc} chạy-pin=${settings.keepAwakeBattery} tab-đang-phát-tiếng=[${audible}]`);
    }
  } finally {
    keepAwakeSyncing = false;
    if (keepAwakeAgain) {
      keepAwakeAgain = false;
      syncKeepAwake('lặp lại');
    }
  }
}

// Kiểm tra định kỳ vì sự kiện rút/cắm sạc của Electron không đáng tin; mỗi lần chỉ chạy `pmset` vài chục mili giây
function startKeepAwakeWatch() {
  syncKeepAwake('khởi động');
  keepAwakeTimer = setInterval(() => syncKeepAwake('kiểm tra 30s'), 30000);
  powerMonitor.on('on-ac', () => syncKeepAwake('cắm sạc'));
  powerMonitor.on('on-battery', () => syncKeepAwake('rút sạc'));
  powerMonitor.on('suspend', () => {
    cancelWakeRecovery();
    sleepStartedAt = Date.now();
  });
  powerMonitor.on('resume', () => {
    syncKeepAwake('máy thức dậy');
    refreshAfterWake();
  });
}

// Nhật ký thông báo (userData/notify.log) để biết thông báo bị mất ở khâu nào
function logNotify(line) {
  try {
    const file = path.join(app.getPath('userData'), 'notify.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 200 * 1024) fs.renameSync(file, file + '.old');
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  } catch {}
}

// Thông báo từ trang web -> thông báo gốc macOS; bấm vào thì mở app và chuyển đúng tab
const liveNotifications = new Set();
// Trang hỏi quyền thông báo: ghi một lần cho mỗi app để biết app có định gửi thông báo hay không (không ghi nội dung)
const askedNotify = new Set();
// Chẩn đoán chỉ nhận mã sự kiện cố định; không nhận URL hay nội dung mail.
const notifyDiagnosticEvents = new Set(['ready', 'visibility', 'focus', 'blur', 'window-api', 'registration-api', 'install-failed']);
ipcMain.on('notify:diagnostic', (e, code, visible, focused, workerControlled) => {
  if (process.env.SW_OUTLOOK_DIAGNOSTICS !== '1' || !notifyDiagnosticEvents.has(code)) return;
  for (const [vid, v] of views) {
    if (v.webContents !== e.sender) continue;
    const tab = tabById(vid);
    let outlook = false;
    try { outlook = authHosts.isOutlook(new URL(tab.url).hostname); } catch {}
    if (!outlook) return;
    logNotify(`outlook-diag event=${code} pageVisible=${visible === true} pageFocused=${focused === true} workerControlled=${workerControlled === true} selected=${vid === activeId} viewing=${isViewing(vid)} keepAlive=${!!tab.keepAlive}`);
    return;
  }
});
ipcMain.on('notify:asked', (e) => {
  for (const [vid, v] of views) {
    if (v.webContents === e.sender && !askedNotify.has(vid)) {
      askedNotify.add(vid);
      const t = tabById(vid);
      logNotify(`hỏi quyền ${vid}${t && t.keepAlive ? ' (keepAlive)' : ''}`);
    }
  }
});

ipcMain.on('notify:show', (e, { id, title, body }) => {
  if (!Notification.isSupported()) return;
  let tabId = null;
  for (const [vid, v] of views) if (v.webContents === e.sender) tabId = vid;
  // Bỏ qua nếu đang xem đúng tab này và cửa sổ đang được focus
  if (tabId && isViewing(tabId)) {
    logNotify(`skip(đang xem) ${tabId} "${process.env.SW_OUTLOOK_DIAGNOSTICS === '1' ? '[ẩn khi chẩn đoán]' : String(title).slice(0, 40)}"`);
    return;
  }
  if (tabId && handoff.has(tabId)) {
    logNotify(`skip(đang mở ở trình duyệt) ${tabId}`);
    return;
  }
  logNotify(`show ${tabId} "${process.env.SW_OUTLOOK_DIAGNOSTICS === '1' ? '[ẩn khi chẩn đoán]' : String(title).slice(0, 40)}" sound=${settings.notifySound}`);
  if (tabId) {
    notifUnread.set(tabId, (notifUnread.get(tabId) || 0) + 1);
    refreshUnread(tabId);
  }
  const appName = tabId ? tabById(tabId).name : 'simpleWork';
  const n = new Notification({ title: `${appName} · ${String(title)}`.slice(0, 200), body: String(body || '').slice(0, 500), silent: !settings.notifySound });
  liveNotifications.add(n); // giữ tham chiếu để không bị thu gom trước khi bấm
  n.on('click', () => {
    if (!win) createWindow();
    win.show();
    win.focus();
    if (tabId) selectTab(tabId);
    if (!e.sender.isDestroyed()) e.sender.send('notify:click', id);
  });
  n.on('close', () => liveNotifications.delete(n));
  n.on('failed', (_ev, err) => logNotify(`FAILED ${tabId} ${err}`));
  n.show();
});

ipcMain.on('tabs:select', (_e, id) => selectTab(id));
function reloadTab(id) {
  const v = views.get(id);
  const tab = tabById(id);
  if (!v || !tab) {
    selectTab(id);
    return;
  }
  loadRetry.delete(id);
  clearTimeout(retryTimers.get(id));
  retryTimers.delete(id);
  setLoad(id, 'loading');
  if (loadError.has(id) || !v.webContents.getURL()) v.webContents.loadURL(tab.url);
  else v.webContents.reload();
}
ipcMain.on('tabs:reload', (_e, id) => reloadTab(id));
// Chuột phải vào icon app trên thanh bên
ipcMain.on('tabs:menu', (_e, id) => {
  const tab = tabById(id);
  if (!tab || tab.local || !win) return;
  Menu.buildFromTemplate([
    { label: T('reload', { name: tab.name }), click: () => reloadTab(id) },
    handoff.has(id)
      ? { label: T('menuUseHere', { name: tab.name }), click: () => endHandoff(id) }
      : { label: T('openInBrowserMenu'), click: () => startHandoff(id) }
  ]).popup({ window: win });
});
ipcMain.on('tabs:ready', sendState);
ipcMain.on('handoff:release', () => {
  if (activeId) endHandoff(activeId);
});
ipcMain.on('tabs:open-external', () => {
  const v = activeId && views.get(activeId);
  if (!v) return;
  const url = v.webContents.getURL();
  if (/^https?:/.test(url)) shell.openExternal(url);
});
ipcMain.on('daytask:close', () => setDayOpen(false));
// Mỗi thao tác trả về trạng thái mới, kèm ngôn ngữ và bảng màu để trang vẽ đúng
const dayReply = (fn) => (_e, ...args) => ({ ...fn(...args), lang: settings.lang, look: lookInfo(), skin: settings.skin, density: settings.density, iconShape: settings.iconShape });
ipcMain.handle('daytask:view', dayReply((date) => dayStore.view(typeof date === 'string' ? date : undefined)));
ipcMain.handle('daytask:add', dayReply((title, date) => dayStore.add(String(title || ''), '', typeof date === 'string' ? date : undefined)));
ipcMain.handle('daytask:move', dayReply((id, date) => dayStore.move(String(id), typeof date === 'string' ? date : undefined)));
ipcMain.handle('daytask:update', dayReply((id, patch) => dayStore.update(String(id), { title: patch && patch.title, note: patch && typeof patch.note === 'string' ? patch.note : undefined })));
ipcMain.handle('daytask:sub-add', dayReply((id, title) => dayStore.subAdd(String(id), String(title || ''))));
ipcMain.handle('daytask:sub-toggle', dayReply((id, sid) => dayStore.subToggle(String(id), String(sid))));
ipcMain.handle('daytask:sub-rename', dayReply((id, sid, title) => dayStore.subRename(String(id), String(sid), String(title || ''))));
ipcMain.handle('daytask:sub-remove', dayReply((id, sid) => dayStore.subRemove(String(id), String(sid))));
ipcMain.handle('daytask:remove', dayReply((id) => dayStore.remove(String(id))));
ipcMain.handle('daytask:toggle', dayReply((id) => dayStore.toggle(String(id))));
ipcMain.handle('daytask:reorder', dayReply((ids, date) => dayStore.reorder(ids, typeof date === 'string' ? date : undefined)));
ipcMain.handle('daytask:start', dayReply((id, prev) => dayStore.start(String(id), prev === 'pause' || prev === 'done' ? prev : undefined)));
ipcMain.handle('daytask:tpl-add', dayReply((title, days) => dayStore.addTemplate(String(title || ''), days)));
ipcMain.handle('daytask:tpl-remove', dayReply((id) => dayStore.removeTemplate(String(id))));
ipcMain.handle('daytask:prefs', dayReply((patch) => dayStore.setPrefs(patch && typeof patch === 'object' ? patch : {})));
ipcMain.handle('daytask:pause', dayReply(() => dayStore.pause()));
ipcMain.handle('daytask:done', dayReply(dayStore.done));
ipcMain.handle('daytask:carry', dayReply(dayStore.carry));
ipcMain.handle('daytask:skip-carry', dayReply(dayStore.skipCarry));
ipcMain.handle('update:get', updatePopupPayload); // popup tự lấy trạng thái khi vừa mở, khỏi chờ tin đẩy
ipcMain.on('update:check', () => updater.check({ manual: true }));
ipcMain.on('update:later', () => {
  if (updatePopup && !updatePopup.isDestroyed()) updatePopup.close(); // sự kiện close tự ghi "Để sau"
});
ipcMain.on('update:open-page', () => {
  const u = updater.getState().latest;
  if (u && /^https:\/\//.test(u.url || '')) shell.openExternal(u.url);
});
ipcMain.on('update:download', () => updater.download());
ipcMain.on('update:install', () => updater.install());
ipcMain.on('settings:set-auto-update', (_e, on) => {
  settings.autoCheckUpdates = !!on;
  settingsStore.save(settings);
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.on('settings:toggle', () => setSettingsOpen(!settingsOpen));
ipcMain.on('settings:close', () => setSettingsOpen(false));
ipcMain.handle('settings:get', settingsState);
let saveTimer = null;
ipcMain.on('settings:set-icon-size', (_e, level) => {
  level = Math.round(Number(level));
  if (!(level >= 1 && level <= ICON_LEVELS.length)) return;
  settings.iconLevel = level;
  layout();
  sendState(); // thanh bên đổi cỡ ngay khi kéo thanh trượt
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => settingsStore.save(settings), 300);
});
ipcMain.on('settings:set-lang', (_e, lang) => {
  if (lang !== 'vi' && lang !== 'en') return;
  settings.lang = lang;
  settingsStore.save(settings);
  traySig = '';
  buildAppMenu();
  sendAboutData();
  sendState(); // cập nhật cả tray (refreshTray) lẫn thanh bên
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.on('settings:set-notify-sound', (_e, on) => {
  settings.notifySound = !!on;
  settingsStore.save(settings);
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.on('settings:set-keep-awake', (_e, on) => {
  if (typeof on.ac === 'boolean') settings.keepAwakeAc = on.ac;
  if (typeof on.battery === 'boolean') settings.keepAwakeBattery = on.battery;
  settingsStore.save(settings);
  syncKeepAwake('đổi công tắc');
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.on('settings:set-reload-on-wake', (_e, on) => {
  settings.reloadOnWake = !!on;
  settingsStore.save(settings);
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.on('settings:set-theme', (_e, theme) => {
  if (!['system', 'light', 'dark'].includes(theme)) return;
  settings.theme = theme;
  settingsStore.save(settings);
  applyThemeSource();
  sendState();
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
// Đổi chủ đề: cập nhật ngay mọi cửa sổ; kéo thanh pha màu bắn liên tục nên lưu file có trễ
let themeSaveTimer = null;
function themeChanged() {
  applyThemeSource();
  if (win && !win.isDestroyed()) win.setBackgroundColor(windowBg());
  syncVibrancy();
  if (settingsView && !settingsView.webContents.isDestroyed()) settingsView.setBackgroundColor(bgColor());
  for (const v of [dayView, ...views.values()]) if (v && !v.webContents.isDestroyed()) v.setBackgroundColor(cardColor());
  sendState();
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
  if (dayView && !dayView.webContents.isDestroyed()) dayView.webContents.send('daytask:changed');
  dayAgent.sync(); // widget vẽ lại theo màu mới
  sendUpdatePopup();
  clearTimeout(themeSaveTimer);
  themeSaveTimer = setTimeout(() => settingsStore.save(settings), 300);
}
ipcMain.on('settings:set-look', (_e, id) => {
  if (!swTheme.THEME_IDS.includes(id) || id === 'custom') return;
  settings.look = id;
  themeChanged();
});
ipcMain.on('settings:set-look-custom', (_e, hex) => {
  if (!swTheme.isHex(hex)) return;
  settings.look = 'custom';
  settings.lookCustom = hex.toLowerCase();
  themeChanged();
});
// Hoạ tiết và mật độ của chủ đề tự pha; chọn là chuyển luôn sang chủ đề tự pha
ipcMain.on('settings:set-look-deco', (_e, deco) => {
  if (!deco || typeof deco !== 'object') return;
  if (deco.bg !== undefined) {
    if (!swTheme.PATTERN_IDS.includes(deco.bg)) return;
    settings.lookCustomBg = deco.bg;
  }
  if (deco.density !== undefined) {
    if (!Number.isInteger(deco.density) || deco.density < 1 || deco.density > 5) return;
    settings.lookCustomDensity = deco.density;
  }
  settings.look = 'custom';
  themeChanged();
});
// Bố cục, kiểu vẻ ngoài, mật độ: đổi là áp ngay (tính lại vùng nội dung, vẽ lại thanh chọn app và các trang phụ)
function applyCardRadius() {
  const r = ui().radius;
  for (const v of [...views.values(), settingsView, dayView, handoffView]) if (v && !v.webContents.isDestroyed()) v.setBorderRadius(r);
}
function appearanceChanged() {
  applyCardRadius();
  layout();
  sendState();
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
  if (dayView && !dayView.webContents.isDestroyed()) dayView.webContents.send('daytask:changed');
  clearTimeout(themeSaveTimer);
  themeSaveTimer = setTimeout(() => settingsStore.save(settings), 300);
}
ipcMain.on('settings:set-layout', (_e, v) => {
  if (!layouts.LAYOUTS.includes(v)) return;
  settings.layout = v;
  appearanceChanged();
});
ipcMain.on('settings:set-side', (_e, v) => {
  if (!layouts.SIDES.includes(v)) return;
  settings.side = v;
  appearanceChanged();
});
ipcMain.on('settings:set-icon-shape', (_e, v) => {
  if (!layouts.ICON_SHAPES.includes(v)) return;
  settings.iconShape = v;
  appearanceChanged();
});
ipcMain.on('settings:set-skin', (_e, v) => {
  if (!layouts.SKINS.includes(v)) return;
  settings.skin = v;
  appearanceChanged();
});
ipcMain.on('settings:set-density', (_e, v) => {
  if (!layouts.DENSITIES.includes(v)) return;
  settings.density = v;
  appearanceChanged();
});
ipcMain.on('settings:set-list-collapsed', (_e, v) => {
  settings.listCollapsed = !!v;
  appearanceChanged();
});
ipcMain.on('settings:set-order', (_e, ids) => {
  if (!Array.isArray(ids)) return;
  const valid = new Set(allTabs().map((t) => t.id));
  settings.order = ids.filter((id) => valid.has(id));
  settingsStore.save(settings);
  traySig = '';
  sendState();
  if (settingsView) settingsView.webContents.send('settings:state', settingsState());
});
ipcMain.handle('settings:add-app', (_e, data) => addCustomApp(data || {}));
ipcMain.handle('settings:remove-app', (_e, id) => removeApp(id));
ipcMain.handle('settings:edit-app', (_e, data) => editCustomApp(data || {}));
ipcMain.handle('settings:restore-app', (_e, id) => restoreApp(id));
ipcMain.on('settings:set-enabled', (_e, id, enabled) => {
  if (tabById(id)) applyEnabledChange(id, !!enabled);
});

app.whenReady().then(() => {
  settings = settingsStore.load();
  // Phòng trường hợp file settings tắt hết
  if (webTabs().length === 0) settings.disabled = [];
  // Giữ máy thức để nhận thông báo, nhưng CHỈ khi cắm sạc (chạy pin thì để máy ngủ bình thường)
  startKeepAwakeWatch();
  applyThemeSource();
  nativeTheme.on('updated', () => {
    if (win && !win.isDestroyed()) win.setBackgroundColor(windowBg());
    syncVibrancy();
    if (settingsView) settingsView.setBackgroundColor(bgColor());
    if (dayView) dayView.setBackgroundColor(cardColor());
    for (const v of views.values()) v.setBackgroundColor(cardColor());
  });
  updater.init({
    settings: () => settings,
    save: () => settingsStore.save(settings),
    buildNumber,
    T,
    showPopup: showUpdatePopup,
    onState: () => {
      if (settingsView && !settingsView.webContents.isDestroyed()) settingsView.webContents.send('settings:state', settingsState());
      sendUpdatePopup();
    },
    quit: () => {
      quitting = true;
      app.quit();
    }
  });
  dayAgent.init({ store: dayStore, T, enabled: () => isEnabled('daytask'), openPage });
  dayStore.onChange(() => {
    refreshDayTray();
    dayAgent.sync();
    if (dayView && !dayView.webContents.isDestroyed()) dayView.webContents.send('daytask:changed');
  });
  // Mỗi 30 giây ghi nhịp cho việc đang làm (để lần sau biết app còn sống tới đâu) và làm mới menu bar khi sang ngày
  dayBeatTimer = setInterval(() => {
    dayStore.beat();
    dayAgent.tick();
    refreshDayTray();
  }, 30 * 1000);
  createWindow();
  createTray();
  buildAppMenu();
  app.on('activate', () => {
    if (!win) createWindow();
    else win.show();
  });
});

app.on('will-quit', () => {
  clearInterval(dayBeatTimer);
  dayStore.beat(); // chốt thời điểm cuối của việc đang làm
  dayAgent.stop();
  if (keepAwakeId !== null) powerSaveBlocker.stop(keepAwakeId);
  keepAwakeId = null;
  clearInterval(keepAwakeTimer);
});

app.on('before-quit', () => {
  quitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
