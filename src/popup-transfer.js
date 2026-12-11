// Rời callback điều hướng trước khi gọi hệ thống hoặc đóng cửa sổ native.
// Mỗi popup chỉ chuyển link một lần; lỗi mở trình duyệt không bị nuốt.
function transfer({ openExternal, defer = setImmediate, onError = () => {}, log = () => {} }) {
  let started = false;
  return (url, child) => {
    if (started) return false;
    started = true;
    defer(async () => {
      try {
        await openExternal(url);
        log('đã chuyển yêu cầu mở link tới hệ thống');
      } catch {
        log('không mở được link bằng ứng dụng mặc định');
        onError();
      } finally {
        // Không huỷ popup trong stack điều hướng hoặc callback hoàn tất mở link.
        defer(() => { if (child && !child.isDestroyed()) child.close(); });
      }
    });
    return true;
  };
}
module.exports = { transfer };
