# TREXHUB Vercel Boss API

API serverless chạy trên Vercel, nhận payload cùng định dạng mà Lua sender hiện tại đang POST đến `/boss/{type}`. Dữ liệu được lưu bền vững bằng Upstash Redis.

## Endpoint

- `GET /api/health` — kiểm tra trạng thái.
- `GET /api/boss/{type}` — lấy bản ghi mới nhất và lịch sử gần đây.
- `POST /api/boss/{type}` — nhận dữ liệu sự kiện.

Ví dụ type: `RipIndra`, `DoughKing`, `Elite`, `CastleRaid`, `Fullmoon`, `NearMoon`, `Mirage`, `KitsuneIsland`, `PrehistoricIsland`, `Berry`, `Fruits`, `HakiLegendary`.

Payload tương thích:
```json
{
  "data": [{
    "Players": 3,
    "Name": "DoughKing",
    "JobId": "encoded-job-id",
    "Original JobId": "original-job-id",
    "PlaceId": 4442272183,
    "Sea": "Sea3",
    "Type": "DoughKing"
  }]
}
```

## Triển khai bằng Android + GitHub + Vercel

1. Tải ZIP, giải nén rồi tải toàn bộ nội dung thư mục lên một GitHub repository mới.
2. Trên Vercel chọn **Add New → Project**, import repository đó và deploy.
3. Tạo Upstash Redis database. Lấy `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` từ mục REST credentials.
4. Trong Vercel → Project → Settings → Environment Variables, thêm:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
   - `API_KEY` (chuỗi bí mật ngẫu nhiên dài, không dùng mật khẩu tài khoản)
   - `DISCORD_WEBHOOKS_JSON` nếu cần gửi Discord
5. Redeploy sau khi thêm biến môi trường.
6. Kiểm tra `https://TEN-DOMAIN.vercel.app/api/health`.

## Kết nối Lua sender

Đổi base URL trong script:
```lua
local str2 = "https://TEN-DOMAIN.vercel.app/api"
```

Các URL cũ dạng:
```lua
str2 .. "/boss/DoughKing"
```
sẽ trở thành `/api/boss/DoughKing`.

Trong hàm `fn2`, thêm header API key vào request:
```lua
Headers = {
    ["Content-Type"] = "application/json",
    ["x-api-key"] = "THAY_BANG_API_KEY_TREN_VERCEL"
},
```

Không dán API_KEY hoặc Discord webhook thật vào GitHub công khai. Đặt chúng trong Vercel Environment Variables. Nếu từng công khai webhook token, hãy thu hồi/tạo webhook mới.

## Cấu hình Discord

`DISCORD_WEBHOOKS_JSON` là JSON map theo đúng event type. Ví dụ cấu trúc (thay URL mẫu bằng webhook của bạn):
```json
{
  "RipIndra": "https://discord.com/api/webhooks/ID/TOKEN",
  "DoughKing": "https://discord.com/api/webhooks/ID/TOKEN",
  "default": "https://discord.com/api/webhooks/ID/TOKEN"
}
```
Nếu không cấu hình webhook, API vẫn lưu dữ liệu bình thường.

## Ghi chú

- `API_KEY` nên được cấu hình trước khi public. Khi đã đặt, mọi GET/POST ở `/api/boss/{type}` cần header `x-api-key` hoặc `Authorization: Bearer ...`.
- Nếu chưa đặt `API_KEY`, API chấp nhận request để tiện thử nghiệm; không nên để trạng thái này khi public.
- Upstash Redis là nơi lưu dữ liệu; Vercel Function không dựa vào bộ nhớ tạm của instance.
- Dữ liệu được giữ mặc định 30 ngày; chỉnh `DATA_TTL_SECONDS` nếu muốn.
- Lịch sử mặc định tối đa 100 bản ghi cho mỗi event type.
