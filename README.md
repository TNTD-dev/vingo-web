![Vingo Web](docs/assets/readme-banner.svg)

# Vingo Web

Giao diện **Vingo** cho người mua vé, Admin và luồng soát vé. Người mua có thể tìm sự kiện, chọn ghế, checkout hoặc đặt vé qua Buyer Chat. Admin có portal và Copilot để chuẩn bị sự kiện và vận hành ngày diễn.

[Quickstart](#getting-started) · [App Routes](#app-routes) · [API Consumption](docs/appendix/API_CONSUMPTION.md) · [Architecture](docs/ARCHITECTURE.md) · [Deployment](docs/DEPLOYMENT.md)

## App Routes

| Audience      | Routes                                                                                                                                                                     | What You Can Do                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Visitor       | `/`, `/events`, `/events/:eventId`                                                                                                                                         | Khám phá sự kiện, xem lịch diễn và sơ đồ.                                                   |
| Buyer         | `/orders`, `/orders/:orderId/checkout`, `/tickets`                                                                                                                         | Theo dõi đơn, thanh toán VNPay và xem vé QR.                                                |
| Buyer Chat    | `/vingo`                                                                                                                                                                   | Tìm sự kiện và chọn vé qua hội thoại. Đăng nhập để gửi tin và xác nhận thao tác.            |
| Admin Portal  | `/admin`, `/admin/venues`, `/admin/events`, `/admin/showtimes/:showtimeId/seats`, `/admin/orders`, `/admin/tickets`, `/admin/users`, `/admin/reports`, `/admin/audit-logs` | Quản lý sân, sơ đồ SVG, event, showtime, giá, đơn, vé, tài khoản, báo cáo và nhật ký audit. |
| Admin Copilot | `/admin/copilot`                                                                                                                                                           | Tra cứu, điền draft và xác nhận đề xuất ngay trong hội thoại.                               |
| Gate staff    | `/checkin`, `/admin/checkin`                                                                                                                                               | Soát mã QR bằng tài khoản có quyền `ADMIN`.                                                 |

## Architecture at a Glance

```mermaid
flowchart LR
    W["React SPA"] <-->|"REST and SSE"| B["Backend API"]
    B <-->|"Internal chat"| A["Vingo Agent"]
```

Web quản lý router, trạng thái hiển thị và React Query cache. Backend xác định session, role, giá, tồn kho và trạng thái đơn. Chat dùng SSE trả trên request gửi tin hoặc xác nhận. Business SSE của `/me/stream` dùng để cập nhật đơn/vé trong browser. [Web Architecture](docs/ARCHITECTURE.md)

| Layer            | Technology                                       |
| ---------------- | ------------------------------------------------ |
| UI               | React 19, TypeScript, React Router, Tailwind CSS |
| Data             | TanStack Query, Orval, Fetch và SSE              |
| Build & runtime  | Vite, static Caddy image                         |
| Test & telemetry | Vitest, Testing Library, MSW, Sentry             |

## Getting Started

Cần **Node.js 24**, npm và cổng `3000` còn trống. Chạy lệnh tại thư mục gốc của `vingo-web`.

### Run Against Backend

```bash
npm ci
cp -n .env.example .env.local
npm run dev
```

Mở [Vingo local](http://localhost:3000). Vite proxy `/api` đến `http://localhost:8080`. Dùng Backend đang chạy để đăng nhập, đặt vé và vào Admin Portal. Khởi động thêm Agent cho Buyer Chat và Admin Copilot. [System Local Integration](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_DEPLOYMENT.md#local-integration)

### Run with Mock Data

Sau khi cài dependency, có thể mở app bằng dữ liệu MSW.

```bash
npm run dev:mock
```

Đặt `VITE_MOCK_ROLE=BUYER` trong `.env.local` để xem luồng Buyer, hoặc dùng `ADMIN` để xem portal.

## Local Configuration

| Setting                                      | Default or Purpose                                          |
| -------------------------------------------- | ----------------------------------------------------------- |
| `VITE_API_BASE`                              | `/api/v1`. Dùng đường dẫn cùng origin để nhận cookie phiên. |
| `API_PROXY_TARGET`                           | `http://localhost:8080` cho development proxy.              |
| `VITE_USE_MOCK`                              | `npm run dev:mock` đặt `true` để bật MSW.                   |
| `VITE_MOCK_ROLE`                             | `ADMIN` mặc định, có thể chọn `BUYER`.                      |
| `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT` | Telemetry browser khi được cấu hình.                        |
| `VITE_GEOAPIFY_TILE_KEY`                     | Key public tùy chọn cho map tiles.                          |

Các biến `VITE_*` có thể xuất hiện trong bundle, chỉ đặt giá trị public. Chi tiết build args và static hosting ở [Web Deployment](docs/DEPLOYMENT.md#environment-configuration).

## Main User Flows

| Flow                              | What to Verify                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Browse → Hold → Checkout          | Chọn suất và ghế hoặc vé đứng. Sau khi hold thành công, checkout hiển thị tổng và hạn giữ từ Backend.   |
| VNPay return → Ticket             | Web đối chiếu lại đơn và payment. Mở vé nhận được khi Backend đã xác nhận trạng thái thanh toán.        |
| Search → Chat proposal → Confirm  | Buyer mở `/vingo`, gửi tin và nhận text/blocks. Khi đồng ý, nút xác nhận gửi đúng action ID và version. |
| Venue → Event → Pricing → Publish | Admin dùng portal hoặc Copilot để bổ sung cấu hình, đọc kết quả và kiểm trạng thái sự kiện.             |
| Ticket QR → Check-in              | Admin chọn suất và scan. Backend xác nhận vé hợp lệ, đã dùng hoặc không thuộc suất.                     |

## Project Structure

| Path                                      | Responsibility                                        |
| ----------------------------------------- | ----------------------------------------------------- |
| `src/app/`, `src/auth/`                   | Router, app shell, providers, route guards và phiên.  |
| `src/features/`                           | Màn hình Buyer, Admin, Copilot và check-in.           |
| `src/blocks/`, `src/seatmap/`             | UI block chat và sơ đồ tương tác.                     |
| `src/design/`                             | Design tokens, brand assets và component dùng chung.  |
| `src/lib/`                                | Tiện ích định dạng tiền, ngày giờ, SĐT và validation. |
| `src/api/`, `src/realtime/`, `src/mocks/` | REST client, business SSE và MSW.                     |
| `contracts/`, `orval.config.ts`           | OpenAPI snapshot và cấu hình sinh client.             |

## Running Tests

```bash
npm run check
```

Lệnh chạy lint, format check, typecheck, Vitest và production build.

| Task                          | Command                 |
| ----------------------------- | ----------------------- |
| Run tests                     | `npm test`              |
| Watch tests                   | `npm run test:watch`    |
| Build static assets           | `npm run build`         |
| Sync API contract             | `npm run contract:sync` |
| Generate client from snapshot | `npm run generate`      |

`npm ci` sinh Orval client từ snapshot đã commit. Sync hợp đồng khi chủ động nâng phiên bản API. [API Consumption](docs/appendix/API_CONSUMPTION.md)

## Troubleshooting

| Symptom                                     | First Check                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------- |
| Web mở được, request API lỗi                | Kiểm `API_PROXY_TARGET`, Backend cổng `8080` và path `/api/v1`.                        |
| Đăng nhập được nhưng thao tác ghi trả `403` | Dùng đúng origin local, kiểm `AUTH_FRONTEND_RETURN_URL` ở Backend và role của account. |
| Chat không nhận frame                       | Kiểm POST chat có `text/event-stream` và Agent truy cập được từ Backend.               |
| Refresh route sâu trả `404` sau deploy      | Kiểm Caddy SPA fallback và routing cho `/api/*`.                                       |

## Documentation

| Need                                      | Start Here                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Router, state, checkout và Chat rendering | [Web Architecture](docs/ARCHITECTURE.md)                                                                                                          |
| Endpoint đang dùng và payload thực tế     | [API Consumption](docs/appendix/API_CONSUMPTION.md)                                                                                               |
| Image, config và vận hành                 | [Web Deployment](docs/DEPLOYMENT.md)                                                                                                              |
| Quy tắc sửa repo hoặc ranh giới hệ thống  | [Contributor Rules](AGENTS.md) · [System Architecture](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_ARCHITECTURE.md) |
