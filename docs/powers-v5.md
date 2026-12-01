# Hai mươi quyền năng của MÁY CỜ 09

Hai loại, đúng tên chủ máy đã đặt:

- **THI TRIỂN** — hiệu ứng xảy ra ngay trong lượt vừa gieo.
- **TÍCH LUỸ** — lần gieo nạp điện vào đồng hồ của người gieo; đủ **3 điện** thì hiệu ứng nổ một lần, phần dư giữ lại tới hết ván.

Mọi quyền năng đều đọc bàn theo đúng cỡ bàn (3x3 hoặc 10x10), không có cái nào giả định 9 ô. Quyền năng không có mục tiêu thì **không bao giờ được gieo**. Tổng độ nặng của bảng là 100.

## THI TRIỂN (13)

| id | tên | nặng | luật một dòng |
|---|---|---|---|
| bomb | BOM | 10 | Xoá quân đối thủ nguy hiểm nhất. |
| steal | CƯỚP | 8 | Biến quân đối thủ nguy hiểm nhất thành quân của bạn. |
| twin | NHÂN ĐÔI | 8 | Đặt thêm một quân vào ô trống tốt nhất. |
| freeze | ĐÓNG BĂNG | 6 | Đối thủ mất lượt kế tiếp. |
| swap | ĐỔI | 6 | Đổi một quân của bạn lấy một quân của đối thủ. |
| silence | CÂM LẶNG | 5 | Đối thủ không gieo được ở lượt kế tiếp. |
| peek | NHÌN | 5 | Chỉ ra ô trống tốt nhất cho bạn. |
| blast | NỔ KÉP | 5 | Xoá hai quân đối thủ nguy hiểm nhất. |
| shove | GẠT | 4 | Xoá quân đối thủ ít nguy hiểm nhất. |
| insert | CHÈN | 4 | Đặt thêm một quân vào ô trống đầu tiên. |
| switch | TRÁO | 4 | Đổi quân yếu nhất của bạn với quân mạnh nhất của đối thủ. |
| mark | ĐÁNH DẤU | 3 | Chỉ ra một ô trống bất kỳ cho bạn. |
| lean | NGHIÊNG | 3 | Biến quân đối thủ ít nguy hiểm nhất thành quân của bạn. |

## TÍCH LUỸ (7)

| id | tên | nặng | luật một dòng |
|---|---|---|---|
| capacitor | TỤ ĐIỆN | 5 | Nạp 1 điện; đủ 3 thì đặt thêm quân vào ô tốt nhất. |
| coil | CUỘN DÂY | 5 | Nạp 1 điện; đủ 3 thì xoá quân nguy hiểm nhất. |
| battery | ẮC QUY | 4 | Nạp 2 điện; đủ 3 thì xoá hai quân nguy hiểm nhất. |
| flywheel | BÁNH ĐÀ | 4 | Nạp 1 điện; đủ 3 thì đối thủ mất lượt kế tiếp. |
| relay | RƠ LE | 4 | Nạp 2 điện; đủ 3 thì biến quân nguy hiểm nhất thành quân của bạn. |
| dynamo | MÁY PHÁT | 4 | Nạp 1 điện; đủ 3 thì chỉ ra ô trống tốt nhất. |
| fuse | CẦU CHÌ | 3 | Nạp 1 điện; đủ 3 thì đối thủ không gieo được lượt kế tiếp. |

## Vì sao không có cái nào quyết định trận một mình

- Gieo không bao giờ thắng ngay: thắng chỉ được tính từ bàn cờ sau khi hiệu ứng kết thúc (`endTurn` đọc đường thắng thật).
- Một hiệu ứng đổi thế trận nhiều nhất là **2 quân** (blast, battery) và mỗi lượt chỉ gieo **một** quyền năng.
- Nhóm TÍCH LUỸ chậm: phải 2–3 lần gieo mới nổ, và điện dư không được nhân đôi.
- Bảng cân bằng được đo bằng `node tools/balance.mjs`: tỉ lệ thắng của bên gieo từng quyền năng nằm trong dải cho phép; ra ngoài dải thì giảm độ nặng trước, đổi hiệu ứng sau.

## Chỗ mở rộng

Thêm quyền năng = thêm một dòng vào `src/powers/catalog.js` và (nếu là hiệu ứng mới) một nhánh trong `applyEffect` của `src/powers.js`. Test `tests/powers-v5.test.mjs` tự quét cả bảng nên quyền năng mới phải sống trong mọi ràng buộc: tổng nặng 100, có điều kiện rõ, đổi thế trận có giới hạn, chạy được trên bàn 100 ô.
