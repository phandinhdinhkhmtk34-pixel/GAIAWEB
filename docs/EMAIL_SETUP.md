# Cài email tự động (Resend) — gửi từ @gaialab-jp.com

Vì sao cần: Supabase miễn phí chỉ gửi **vài email mỗi giờ** (xác nhận đăng ký, quên mật khẩu). Đông người đăng ký là
khách không nhận được email. Resend miễn phí **3.000 email/tháng (100/ngày)**.

Email web sẽ gửi: xác nhận đăng ký, đặt lại mật khẩu, mời nhân viên (qua Supabase SMTP); báo bạn khi có người đăng ký /
liên hệ / đặt chuyển khoản; báo khách khi được cấp quyền xem / đã nhận tiền (qua Resend API).

## Bước 1 — Tạo tài khoản Resend và thêm tên miền
1. https://resend.com → **Sign up** (đăng nhập bằng Google được).
2. Menu **Domains → Add Domain** → nhập `gaialab-jp.com`, Region: **Tokyo (ap-northeast-1)** → **Add**.
3. Resend hiện mấy bản ghi DNS (MX, TXT…). Có nút **"Sign in to Cloudflare" / Auto configure** → bấm để tự thêm.
   Nếu không có nút: mở Cloudflare → `gaialab-jp.com` → **DNS → Records → Add record**, chép từng dòng (Type, Name, Content)
   đúng như Resend hiện. Proxy: **DNS only** (mây xám).
4. Quay lại Resend bấm **Verify DNS Records**. Vài phút sau trạng thái thành **Verified**.

## Bước 2 — Tạo API key
Resend → **API Keys → Create API Key** → Name `GAIA LAB`, Permission **Sending access**, Domain `gaialab-jp.com` → **Add** → Copy.

> Không gửi khoá vào chat.

## Bước 3 — Dán vào Vercel
Vercel → gaiaweb → **Settings → Environment Variables**:

| Key | Value |
|---|---|
| `RESEND_API_KEY` | khoá ở bước 2 |
| `EMAIL_FROM` | `GAIA LAB <noreply@gaialab-jp.com>` |
| `ADMIN_NOTIFY_EMAIL` | email của bạn (nhận thông báo có người đăng ký) |

Rồi **Redeploy**.

## Bước 4 — Cho Supabase gửi email qua Resend
https://supabase.com/dashboard/project/hsznlblvqodptyugoaok/auth/smtp → bật **Enable Custom SMTP**:

| Ô | Giá trị |
|---|---|
| Sender email | `noreply@gaialab-jp.com` |
| Sender name | `GAIA LAB` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | khoá Resend ở bước 2 |

**Save**. Sau đó vào **Authentication → Rate Limits**, đổi "Rate limit for sending emails" lên `100` mỗi giờ.

## Bước 5 — Mẫu email tiếng Nhật
Supabase → **Authentication → Emails → Templates** → **Confirm signup**: Subject `【GAIA LAB】メールアドレスの確認`,
nội dung: nhờ Claude dán sẵn (giữ nguyên `{{ .ConfirmationURL }}`).

## Kiểm tra
Đăng ký thử bằng một email khác → phải nhận email xác nhận từ `noreply@gaialab-jp.com`, và bạn nhận email
「新しい会員登録」.
