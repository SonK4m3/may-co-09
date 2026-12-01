# MÁY CỜ 09

Tic tac toe trên một cái máy: mỗi lần bấm một ô, máy có thể gieo ra một **quyền năng ẩn**, in nó ra cuộn giấy, rồi mới đổi bàn cờ.

![MÁY CỜ 09 đang in một quyền năng BOM](docs/shot.png)


## V2: cái máy đã thành một chỗ chơi lâu hơn

- **Tám quyền năng** thay vì sáu: thêm NHÌN (chỉ ra ô trống tốt nhất cho bạn) và NỔ KÉP (xoá hai quân đối thủ).
- **Chế độ CỔ ĐIỂN**: tắt hết quyền năng, in giấy ra một câu giải thích, chơi như tic tac toe cũ. Mở `LUẬT` → CÀI MÁY.
- **Thử thách ngày**: vé trên dải giấy in mã của hôm nay, cùng một mã cho mọi người; chuỗi ngày nằm trong máy; hết ván thì biên lai có dòng thử thách và nút `CHÉP KẾT QUẢ` để dán đi đâu cũng được.
- **Máy ban ngày**: cùng cái máy, theme sáng, đổi ngay trong `LUẬT` → ÁNH SÁNG; theme tối vẫn là mặc định.
- **Âm thanh, mặc định tắt**: bật trong `LUẬT` → ÂM THANH; hai tiếng ngắn sinh bằng code, không có file âm thanh nào, không tự phát.


## V3: chơi với bạn qua một mã phòng

Cái máy vẫn chạy offline như trước, và có thêm một đường online:

1. Chạy `node server.mjs` — nó phục vụ luôn cả app và cửa phòng trên cùng một cổng, in ra hai địa chỉ.
2. Mở link, bấm nút **BẠN** ở chân máy, bấm **TẠO PHÒNG**: máy trả về mã 4 ký tự và một lời mời để chép.
3. Bạn kia mở lời mời (hoặc dán mã), vào phòng là ván tự bắt đầu: hai bàn cờ, hai cuộn giấy, cùng một dãy quyền năng vì cùng một mã ván.
4. Không cần tài khoản. Phòng sống trong bộ nhớ máy chủ; cả hai rời đi thì phòng biến mất.

**Vì sao Vercel không tự chơi online được:** Vercel chỉ chạy file tĩnh, không giữ được kết nối lâu. Bản trên Vercel vẫn là bản offline đầy đủ (máy, hai người, thử thách ngày, cổ điển, hai theme). Muốn có link công khai cho bạn bè thì deploy `server.mjs` lên một máy giữ được socket — repo có `render.yaml` cho một web service Node miễn phí của Render, hoặc bất kỳ host nào chạy `node server.mjs` với biến `PORT`.

**Nút "MÁY CHỦ" trong bảng phòng** nhận địa chỉ socket, ví dụ `wss://mayco09.onrender.com/ws`. Để trống thì app dùng chính cổng đang phục vụ trang.

### Base đã tách thành module

`src/ui.js` không còn giữ storage, âm thanh, chuỗi ngày hay cài đặt:

- `src/store.js` — đọc/ghi localStorage, một chỗ duy nhất cho các key `mayco09.*`.
- `src/settings.js` — mặc định, kiểm tra, áp theme, địa chỉ server.
- `src/daily.js` — thử thách ngày và chuỗi, hàm thuần.
- `src/audio.js` — hai tiếng ngắn, không tự phát.
- `src/net/protocol.js` — khung tin và seed dùng chung cho hai bên.
- `src/net/client.js` — kết nối, vào phòng, nhận snapshot.
- `server/room.mjs`, `server/static.mjs`, `server.mjs` — trọng tài phòng và máy chủ.

Tính năng sau đó thêm vào bằng một module mới, không phải sửa file nghìn dòng.

## Chạy

- Online cho bạn bè: làm theo [DEPLOY-RENDER.md](DEPLOY-RENDER.md) (Render free, ~3 phút).


- Bản chạy: https://tic-tac-toe-powers.vercel.app
- Mã nguồn: https://github.com/SonK4m3/may-co-09 - push lên nhánh `main` là Vercel tự build và deploy

```sh
node serve.mjs
```

Mở địa chỉ máy in ra (mặc định `http://127.0.0.1:4173`, hoặc `PORT=4310 node serve.mjs`). Không cần cài gì: HTML, CSS và ES module thuần, Node 24 là đủ.

## Chơi

- Bấm một ô. Quân của bạn đặt xuống trước; sau đó máy gieo: quét bàn, quay guồng, in giấy, rồi bàn cờ trả lời.
- Mỗi lượt có 60% cơ hội gieo được quyền năng. Máy cũng gieo như bạn, cùng một bảng quyền năng.
- Sáu quyền năng: **BOM** (xoá một quân đối thủ), **CHIẾM** (biến quân đối thủ thành của mình), **NHÂN ĐÔI** (đặt thêm một quân), **ĐÓNG BĂNG** (đối thủ mất lượt), **HOÁN VỊ** (đổi chỗ hai quân), **CÂM LẶNG** (đối thủ không gieo được lượt sau).
- Ván tự dừng ở 12 lượt nếu chưa có ai thắng: gọi là **hết giấy**.
- Máy có ba độ khó. Nút `NGƯỜI` đổi sang hai người chơi trên cùng một máy.
- Bàn phím: `Tab` để chọn ô, `Enter` để đặt quân. `Alt+R` mở ván mới.
- Bảng thành tích nằm trong máy này (localStorage). Nút `XOÁ THÀNH TÍCH` ở bảng luật.
- Mỗi ván có một **mã**: thanh địa chỉ mang `?seed=123456`. Cùng một mã thì hai máy ra đúng cùng một dãy quyền năng. Nút `CHÉP LIÊN KẾT` trong bảng kết quả đưa link đó; `VÁN HÔM NAY` mở đúng ván của ngày hôm nay.
- **Sổ quyền năng** trong bảng luật đếm những quyền năng bạn đã thấy in ra, và nằm trong máy này.

## Kiểm tra

```sh
npm test                 # 25 test: luật chơi, sáu quyền năng, độ khó, mật độ quyền năng
node tests/wiring.mjs    # trình duyệt thật: bấm ô, đọc cuộn giấy, Enter, ván mới, console sạch
```

Luật chơi còn có hai lớp kiểm tra nữa:

```sh
node verify/check.mjs                  # máy kiểm tra property: 20.000 trạng thái, 6 tính chất
node --test verify/                     # các bản kiểm tra lấy mẫu: ván phải kết thúc, cuộn giấy đúng phe, mã ván phát lại được
node verify/redrun.mjs                 # gieo lỗi vào một bản sao và chứng minh mỗi tính chất bắt được lỗi của nó
```

`verify/ledger.tsv` là sổ: mười tính chất đang giữ, sáu tệp keo được miễn trừ có lý do. `100x verify status` phải xanh.

Hai tham số trên thanh địa chỉ là hook phát triển: `?seed=123456` chơi lại đúng một ván, `?debug=0.99` ép mọi lượt gieo trượt (dùng trong test). Người chơi bình thường không cần cả hai.

`tests/wiring.mjs` cần Playwright, thứ dự án này không cài. Nó tìm ở `PLAYWRIGHT_MODULE`, hoặc trong `~/.100x/node_modules/playwright` (chỗ 100x cài sẵn). Không có thì script báo rõ và dừng.

## Cấu trúc

```
index.html     mặt máy
styles.css     toàn bộ look: hardware synth, giấy in, LED
src/score.js   hình học bàn cờ và điểm
src/powers.js  sáu quyền năng, bảng gieo, chọn mục tiêu (thuần)
src/rules.js   máy trạng thái của ván (thuần)
src/ai.js      ba độ khó
src/copy.js    mọi chuỗi tiếng Việt
src/features.js  công tắc của các tính năng ngoài khoảnh khắc chính
src/seeded.js  mã ván, rng có hạt giống, link chia sẻ
src/codex.js   sổ quyền năng đã gặp
src/icons.js   SVG của quân cờ và quyền năng
src/ui.js      nối luật với màn hình, không chứa luật
serve.mjs      server 20 dòng, không dependency
tests/         node:test + wiring
verify/        property checker, các test lấy mẫu, sổ tính chất, các lần chạy đỏ
```

Luật chơi nằm trong `src/rules.js` và `src/powers.js` dưới dạng hàm thuần: cùng một trạng thái và cùng một `rand` luôn cho cùng một kết quả. Màn hình chỉ gọi từng bước để có thời gian chạy hiệu ứng. Vì vậy test, trình kiểm tra property và trình duyệt đều chạy đúng một bộ luật.

## Không có gì

Không âm thanh (máy này không phát tiếng). Không tài khoản, không online, không lưu ván đang chơi: đóng tab là mất ván, chỉ còn thành tích. Không có bảng 4x4 hay lớn hơn, không mở khoá quyền năng.
