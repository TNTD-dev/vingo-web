# Web Deployment

## Infrastructure Requirements

Node.js 24 và npm để build. Image runtime dùng Caddy trên cổng `80` và phục vụ thư mục `/srv`. Outer Caddy trong stack Backend phục vụ HTTPS và định tuyến Backend cùng origin. [System Deployment](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_DEPLOYMENT.md)

## Environment Configuration

| Configuration                                | Usage                                                                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE`                              | Đường dẫn API cùng origin. Dockerfile đặt `/api/v1`.                                                                  |
| `API_PROXY_TARGET`                           | Chỉ dùng cho Vite development server, mặc định `http://localhost:8080`.                                               |
| `VITE_USE_MOCK`, `VITE_MOCK_ROLE`            | Bật MSW và chọn vai trò khi dev. Image đặt mock là `false`.                                                           |
| `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT` | Cấu hình Sentry client tại build. DSN rỗng thì SDK không khởi tạo.                                                    |
| `SENTRY_RELEASE`, `SENTRY_AUTH_TOKEN`        | Định danh build và upload source map. Workflow đưa auth token qua BuildKit secret `sentry_auth_token`.                |
| `VITE_GEOAPIFY_TILE_KEY`                     | Key public tùy chọn cho map tiles. Vite đọc biến này, nhưng Dockerfile/workflow hiện chưa truyền build arg tương ứng. |

Vite đóng gói giá trị `VITE_*` được dùng vào bundle. Chỉ dùng giá trị public. Đổi cấu hình build cần tạo lại image.

## Build & Deployment

```bash
npm ci
npm run check
docker build -t vingo-web:local .
```

Pipelines build image trên push `main` hoặc manual dispatch, push GHCR bằng SHA 12 ký tự và alias `staging`. Deploy job trên runner self-hosted vào host `~/vingo`, giữ lock chung, kéo và recreate service `web` qua `WEB_TAG`. Workflow kiểm tra HTML qua HTTPS, có thể bỏ qua SSH khi thiếu `DEPLOY_HOST`. Chưa có workflow riêng cho production Web.

## Post-deployment Verification

Tại thư mục Compose của stack, với `DOMAIN` đã đặt trong shell.

```bash
docker compose ps web
curl -fsS "https://$DOMAIN/" | grep -q 'id="root"'
curl -fsS "https://$DOMAIN/events" | grep -q 'id="root"'
curl -fsS "https://$DOMAIN/api/v1/events?limit=1" >/dev/null
```

Mở route sâu trong browser, xem có tải asset và điều hướng SPA được. Kiểm tra cookie login, Buyer chat, Copilot theo quyền và VNPay return theo [System Deployment](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_DEPLOYMENT.md#end-to-end-verification).

## Monitoring & Logging

Kiểm tra console và network của browser, log service `web`/outer Caddy và Sentry nếu đã bật DSN. Caddy cache `/assets/*` theo tên file có hash, còn HTML và route SPA đặt `no-cache`. Khi có token build, Vite upload hidden source maps và xóa file map khỏi output.

## Backup & Rollback

Không có DB hay migration phía Web. Lưu image tag của bản chạy, cấu hình build và Caddy. Có thể chọn lại `WEB_TAG` và chạy lại thao tác Compose của workflow nếu image còn tồn tại và tương thích Backend. Chưa có rollback tự động hoặc restore drill được ghi nhận.

## Troubleshooting

| Symptom                               | Check                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| Deep link trả 404 hoặc API trả HTML   | Kiểm tra outer Caddy phân luồng `/api/*`, static Caddy có SPA fallback.                      |
| Cookie hoặc request ghi lỗi 401/403   | Kiểm tra cùng origin, HTTPS, `AUTH_FRONTEND_RETURN_URL` phía Backend và phiên.               |
| Chat không stream hoặc thiếu block    | Xác nhận build tắt mock, kiểm tra POST chat có `text/event-stream` và xem log Backend/Agent. |
| Bản cũ hoặc lỗi tải chunk sau rollout | Đối chiếu image đang chạy, HTML cache và request file trong `/assets`.                       |
| Client sai request schema             | So sánh snapshot với OpenAPI Backend và kiểm tra cả payload của transport chat.              |
