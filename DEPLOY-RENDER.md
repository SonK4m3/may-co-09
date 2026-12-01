# Deploy online lên Render (free, ~3 phút)

Bản trên Vercel là file tĩnh, không giữ được WebSocket. Repo này đã có `server.mjs` (không dependency) và `render.yaml`, nên chỉ cần nối repo vào Render một lần.

## Các bước

1. Mở https://render.com → **Sign in with GitHub** → chọn tài khoản **SonK4m3** → cấp quyền cho repo `may-co-09` (chỉ repo này là đủ).
2. Bấm **New +** → **Blueprint** → chọn repo `may-co-09` → **Apply**. Render đọc `render.yaml` và tạo một web service free tên `mayco09`.
3. Đợi khoảng 1 phút. Khi trạng thái sang **Live**, mở URL Render in ra, dạng `https://mayco09.onrender.com`.
4. Tại URL đó: bấm nút **BẠN** ở chân máy → **TẠO PHÒNG** → chép lời mời. Bạn kia mở lời mời là vào cùng phòng; cả hai thấy cùng bàn cờ và cùng cuộn giấy.

## Dùng bản Vercel trỏ sang server Render (tuỳ chọn)

Trang Vercel vẫn là bản offline đầy đủ. Nếu muốn bấm nút **BẠN** ngay trên Vercel mà vẫn vào được phòng:

1. Mở https://tic-tac-toe-powers.vercel.app → bấm **BẠN** → ô **MÁY CHỦ**, dán `wss://mayco09.onrender.com/ws` → đóng bảng.
2. Lần sau mở lại, địa chỉ đã được lưu trong máy; nút **TẠO PHÒNG** sẽ nối tới Render.

## Giới hạn của gói free (nói trước cho khỏi bất ngờ)

- Instance free **ngủ sau ~15 phút** không có ai vào. Lần mở đầu tiên sau đó chậm khoảng 30–60 giây, rồi bình thường.
- Phòng nằm trong RAM: instance restart là phòng đang chơi mất, phải tạo lại mã mới.
- Một instance chạy vừa đủ cho người chơi lẻ; không có hàng đợi hay nhiều phòng đồng thời quy mô lớn.
- Server tự nhịp ping 25 giây/lần để proxy không cắt socket im lặng, và nhận `SIGTERM` để đóng socket gọn khi restart.

## Chạy thử trên máy trước khi deploy

```
$env:PORT=4310
node server.mjs
```

Mở `http://127.0.0.1:4310`, tạo phòng, mở lời mời ở tab thứ hai. Cùng Wi-Fi thì đổi `127.0.0.1` thành IPv4 của máy (`ipconfig`), hoặc nhập `ws://<IP-LAN>:4310/ws` vào ô **MÁY CHỦ**.
