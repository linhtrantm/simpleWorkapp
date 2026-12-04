// Logic thuần quyết định phục hồi sau khi ngủ. Không đưa nội dung bản nháp về main.
const MAX_CHECKS = 30; // Kiểm tra 30 lần, cách nhau hai giây; hết lượt thì giữ nguyên trang.
function decide({ enabled, slept, done, destroyed, handoff, viewing, draft, checks = 0 }) {
  if (!enabled || slept < 60000 || done) return 'none';
  if (destroyed) return 'destroyed';
  if (handoff) return 'handoff';
  if (!viewing || draft === false) return 'reload';
  return checks >= MAX_CHECKS ? 'limit' : 'defer';
}
// Chỉ đọc: không thêm listener, sửa DOM hay biến toàn cục của trang. Không rõ thì hoãn.
const DRAFT_CHECK = `(() => {
  let el = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
  if (!el) return false;
  if (el.tagName === 'IFRAME') return true;
  if (el.isContentEditable) {
    const host = el.closest('[contenteditable]') || el;
    return !!host.textContent.trim() || !!host.querySelector('img,video,audio');
  }
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return el.value.length > 0;
  return false;
})()`;
module.exports = { decide, MAX_CHECKS, DRAFT_CHECK };
