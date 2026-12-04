# Chẩn đoán thông báo Outlook

Chưa xác nhận nguyên nhân trên tài khoản thật. Không phát hành bản sửa theo giả thuyết.

## Phiên thử độc lập

Chạy từ repo; mỗi phiên tạo profile tạm, không dùng dữ liệu simpleWork đã cài:

```sh
OUTLOOK_PROFILE=$(mktemp -d /tmp/simplework-outlook.XXXXXX)
env -u ELECTRON_RUN_AS_NODE SW_OUTLOOK_DIAGNOSTICS=1 ./node_modules/.bin/electron . --user-data-dir="$OUTLOOK_PROFILE" &
OUTLOOK_PID=$!
```

Thêm https://outlook.cloud.microsoft/, đăng nhập, bật Mail Browser/Desktop notifications.
Gửi mail thử không chứa dữ liệu riêng tư từ tài khoản khác. Thử khi chuyển sang tab khác,
khi cửa sổ mất focus, khi đang xem Outlook. Ghi nhận mail có tới và banner macOS có hiện.
Đối chứng cùng tài khoản trong trình duyệt thường với thiết lập tương đương.
Thoát phiên bằng Quit hoặc `kill "$OUTLOOK_PID"` (chỉ PID vừa tạo).

Để đối chứng keepAlive, mở lại chính profile tạm đó sau khi phiên trước đã thoát:

```sh
env -u ELECTRON_RUN_AS_NODE SW_OUTLOOK_DIAGNOSTICS=1 SW_OUTLOOK_KEEPALIVE=0 ./node_modules/.bin/electron . --user-data-dir="$OUTLOOK_PROFILE" &
OUTLOOK_PID=$!
```

Chỉ đọc các dòng `outlook-diag` trong notify.log của profile tạm.
Không chia sẻ phần log khác vì có thể chứa thông tin mail/thông báo.
Chế độ chẩn đoán ẩn tiêu đề trong log show/skip, nhưng banner vẫn chứa nội dung bình thường.

## Đọc kết quả

- `ready`: cầu nối đã cài vào frame; không chứng minh trang gọi API.
- `window-api`: trang gọi constructor Notification.
- `registration-api`: trang gọi showNotification qua ServiceWorkerRegistration;
  sự kiện window-api ngay sau đó là cùng một lần phát, không phải banner trùng.
- `workerControlled`: chỉ cho biết trang có worker điều khiển; không chứng minh worker phát thông báo.
- `selected/viewing/pageVisible/pageFocused/keepAlive`: đối chiếu trạng thái lúc phát.
- `install-failed`: không cài được cầu nối.

Nếu chỉ chế độ keepAlive=0 có thông báo, điều tra visibility trước khi thay đổi sản phẩm.
Nếu không có sự kiện API dù browser báo bình thường, cần kiểm tra worker bằng DevTools;
chẩn đoán này không theo dõi được lời gọi bên trong worker. Không kết luận lỗi worker chỉ vì thiếu log.
Nếu có window-api mà không có banner, kiểm tra main và quyền thông báo macOS/Focus.
Giữ chính sách không báo khi đang xem Outlook. Xác nhận click banner mở đúng tab và không báo trùng.

## Người dùng bản đã cài (1.13.3)

Quit simpleWork trước khi chạy; nếu app cũ vẫn chạy, cờ chẩn đoán không áp dụng.
Trong Terminal, chạy phiên độc lập (đăng nhập lại Outlook trong profile thử):

```sh
OUTLOOK_PROFILE=$(mktemp -d /tmp/simplework-outlook.XXXXXX)
env -u ELECTRON_RUN_AS_NODE SW_OUTLOOK_DIAGNOSTICS=1 /Applications/simpleWork.app/Contents/MacOS/simpleWork --user-data-dir="$OUTLOOK_PROFILE" &
OUTLOOK_PID=$!
```

Sau khi thử, dùng lệnh này để lấy riêng metadata (không gửi toàn bộ log):

```sh
grep 'outlook-diag' "$OUTLOOK_PROFILE/notify.log"
```

Quit phiên thử, mở lại với đối chứng:

```sh
env -u ELECTRON_RUN_AS_NODE SW_OUTLOOK_DIAGNOSTICS=1 SW_OUTLOOK_KEEPALIVE=0 /Applications/simpleWork.app/Contents/MacOS/simpleWork --user-data-dir="$OUTLOOK_PROFILE" &
OUTLOOK_PID=$!
```

Lặp lại gửi mail và lấy metadata. Không đóng Terminal giữa hai lượt.
