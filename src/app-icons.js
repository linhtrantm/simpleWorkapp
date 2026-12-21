// Icon cho app tự thêm: lấy favicon của chính trang đó (logic thuần, có test: scripts/test-app-icons.js).
const MAX_CANDIDATES = 4;
const MAX_BYTES = 2 * 1024 * 1024;

// Chỉ http(s), bỏ trùng, giữ thứ tự (trang thường liệt kê ảnh tốt nhất ở cuối), tối đa MAX_CANDIDATES ảnh
function candidates(favicons) {
  const seen = new Set();
  const out = [];
  for (const u of (Array.isArray(favicons) ? favicons : []).slice().reverse()) {
    if (typeof u !== 'string' || !/^https:\/\//i.test(u) || seen.has(u)) continue;
    seen.add(u);
    out.push(u);
    if (out.length >= MAX_CANDIDATES) break;
  }
  return out;
}

// Chọn ảnh lớn nhất trong các ảnh đã giải mã được: [{ width, height, png }]; bỏ ảnh quá nhỏ (dưới 16 px) hoặc không vuông (lệch hơn 2 lần)
function best(images) {
  const ok = (images || []).filter((i) => i && i.width >= 16 && i.height >= 16 && Math.max(i.width, i.height) / Math.min(i.width, i.height) <= 2);
  return ok.sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
}

// Tên file an toàn theo id app
const fileName = (id) => String(id).replace(/[^\w-]/g, '') + '.png';

module.exports = { candidates, best, fileName, MAX_BYTES };
