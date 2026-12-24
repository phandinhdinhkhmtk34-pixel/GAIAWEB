# Cài Cloudflare Stream (nơi lưu video có bảo vệ)

Khi cài xong, video **tải lên mới** sẽ tự lưu ở Cloudflare Stream:
- Link xem chỉ dùng được 1 giờ, chỉ người được phép mới nhận được link.
- Không có nút tải về, không có link tải file gốc.
- Trên video hiện chữ chìm: email người xem (và tên công ty).
- Tối đa 200 MB/video. Sau khi tải lên cần vài phút để Cloudflare xử lý.

Chi phí: khoảng **5 USD/tháng cho 1.000 phút lưu** (100 tập × 1,5 phút = 150 phút) + **1 USD/1.000 phút xem**.

## Bước 1 — Mua gói Stream
1. Vào https://dash.cloudflare.com (cùng tài khoản đã mua tên miền).
2. Menu trái: **Media → Stream** (hoặc **Stream**). Bấm **Purchase Stream / Get started**, chọn gói **Stream Starter** (5 USD/tháng).
3. Thanh toán bằng thẻ.

## Bước 2 — Lấy Account ID
Ở trang Stream (hoặc trang tổng quan tài khoản), cột phải có **Account ID** (32 ký tự). Bấm **Copy**.

## Bước 3 — Tạo API Token
1. Góc trên phải: biểu tượng người → **My Profile → API Tokens** → **Create Token**.
2. Kéo xuống **Create Custom Token** → **Get started**.
3. Token name: `GAIA LAB Stream`.
4. Permissions: **Account** · **Stream** · **Edit**.
5. Account Resources: **Include** · tài khoản của bạn.
6. **Continue to summary** → **Create Token** → bấm **Copy** (chỉ hiện 1 lần).

> Không gửi token này vào chat. Chỉ dán vào Vercel.

## Bước 4 — Dán vào Vercel
https://vercel.com → project **gaiaweb** → **Settings → Environment Variables**, thêm 2 dòng (Environment: Production, Preview):

| Key | Value |
|---|---|
| `CF_ACCOUNT_ID` | Account ID ở bước 2 |
| `CF_STREAM_TOKEN` | Token ở bước 3 |

Sau đó **Deployments → ⋯ → Redeploy**.

## Kiểm tra
Vào `/ja/admin` → mục video: dòng trên cùng phải hiện 「動画の保存先：Cloudflare Stream（保護あり・200 MB まで）」.

## (Sau này, khi đông người xem) Khoá ký link
Mặc định web hỏi Cloudflare mỗi lần phát (đủ dùng dưới ~1.000 lượt/ngày). Khi đông hơn, nhờ Claude tạo
"signing key" và thêm `CF_STREAM_KEY_ID`, `CF_STREAM_KEY_PEM` vào Vercel.
