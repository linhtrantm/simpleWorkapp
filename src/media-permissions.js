// Quyền camera, micro, chia sẻ màn hình cho các app họp/gọi (Teams, Messenger...): logic thuần, có test (scripts/test-media-permissions.js).
// Trang web hỏi quyền theo hai đường: (1) permissions.query / enumerateDevices đi qua "check handler" (Teams kiểm tra trước khi gọi,
// trả về denied thì từ chối luôn), (2) getUserMedia đi qua "request handler". Chia sẻ màn hình (getDisplayMedia) cần handler riêng.

// Tên quyền Electron dùng cho thiết bị gọi: 'media' (camera, micro), 'display-capture' (chia sẻ màn hình), 'speaker-selection' (chọn loa)
const CALL_PERMISSIONS = ['media', 'display-capture', 'speaker-selection'];

const hostOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
};

// host nằm trong (hoặc là tên miền con của) một trong các tên miền của app
function hostAllowed(url, hosts) {
  const host = hostOf(url);
  if (!host || !Array.isArray(hosts)) return false;
  return hosts.some((h) => host === h || host.endsWith('.' + h));
}

// Quyền thiết bị gọi chỉ cấp cho chính các tên miền của app đó, và chỉ cho trang https
function callPermissionAllowed(permission, url, hosts) {
  if (!CALL_PERMISSIONS.includes(permission)) return false;
  if (!/^https:/i.test(String(url || ''))) return false;
  return hostAllowed(url, hosts);
}

// Danh sách chọn khi hệ thống không có hộp chọn riêng (macOS dưới 15): màn hình trước, rồi cửa sổ.
// Bỏ cửa sổ không có tên và cửa sổ của chính app (ownTitles).
function pickerEntries(sources, ownTitles = [], maxWindows = 25) {
  const list = Array.isArray(sources) ? sources : [];
  const screens = list.filter((s) => String(s.id).startsWith('screen:'));
  const windows = list
    .filter((s) => String(s.id).startsWith('window:') && s.name && s.name.trim() && !ownTitles.includes(s.name))
    .slice(0, maxWindows);
  return { screens, windows };
}

module.exports = { CALL_PERMISSIONS, hostAllowed, callPermissionAllowed, pickerEntries };
