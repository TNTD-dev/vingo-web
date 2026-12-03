# AGENTS.md · vingo-web

## Repository Scope

Web là React SPA cho Buyer, Admin và luồng soát vé. Backend quản lý phiên, giá, tồn kho, order và payment. Web quản lý trạng thái hiển thị, tương tác và cache đọc trong browser.

Bắt đầu từ [Web Architecture](docs/ARCHITECTURE.md). Tra [API Consumption](docs/appendix/API_CONSUMPTION.md) khi đổi request, auth, SSE hay Chat block. Xem ranh giới service ở [System Architecture](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_ARCHITECTURE.md). Kế hoạch sản phẩm nằm trong Confluence “Vingo – Kế hoạch dự án”. Khi code và tài liệu mâu thuẫn, nêu chỗ lệch và hỏi trước khi thay đổi hành vi.

## Development Commands

| Task                                      | Command                 |
| ----------------------------------------- | ----------------------- |
| Install dependencies and generate client  | `npm ci`                |
| Run against Backend                       | `npm run dev`           |
| Run with MSW                              | `npm run dev:mock`      |
| Sync OpenAPI snapshot                     | `npm run contract:sync` |
| Generate client from the current snapshot | `npm run generate`      |
| Run Vitest                                | `npm test`              |
| Run the full check                        | `npm run check`         |

Dùng Node.js 24 như CI. Xem [Getting Started](README.md#getting-started) cho proxy và cấu hình local. Chỉ chạy sync khi chủ động cập nhật snapshot.

## API and Session

- `contracts/vingo-openapi.yaml` là snapshot từ Backend. Thay đổi API bắt đầu bên Backend. Sync theo `CONTRACT_VERSION` rồi sinh client bằng Orval. File trong `src/api/generated/` do generator quản lý.
- Dùng generated client với `http` cho REST đã có contract. Các transport hiện có cho Chat, `/me/stream` và điều hướng Google OAuth được mô tả trong [API Consumption](docs/appendix/API_CONSUMPTION.md). Kiểm body thực gửi qua Chat khi đổi draft, selection hoặc action.
- Dùng cookie HttpOnly cùng origin và khôi phục phiên qua `GET /me`. Giữ session revision, quy tắc hết phiên khi protected request trả `401` và dọn cache khi đổi user.
- Route guard dùng để điều hướng UX. Giữ `RequireAuth` cho trang yêu cầu phiên và role `ADMIN` cho Admin/check-in. Backend kiểm quyền và ownership.
- Xử lý lỗi bằng `ApiError.code` và trạng thái HTTP phù hợp. Giữ abort khi rời màn hình hoặc đổi phiên. `VITE_*` đi vào bundle công khai. Để secret và dữ liệu nhạy cảm ngoài log, URL và bundle.

## Business and Realtime

- Hiển thị giá/tổng tiền từ Backend. Giữ điều kiện checkout theo order state và hạn giữ chỗ. Tồn kho hiển thị có thể thay đổi trước lúc giữ vé.
- Hold, create payment và resolve review gửi `Idempotency-Key`. Dùng lại key cho retry cùng payload theo vòng đời thao tác. Tạo key mới khi payload thay đổi.
- Trang VNPay return đọc lại order/payment để xác định kết quả và đối chiếu giao dịch. Chỉ hiện thanh toán thành công khi Backend xác nhận.
- Chat mutation đi qua `ConfirmAction`. Giữ `action_id`, `version`, buyer form và confirm phrase theo wire contract. `ActionResult` biểu diễn kết quả nghiệp vụ.
- Giữ riêng POST Chat SSE và `GET /me/stream`. Chat xử lý terminal event của turn. Business stream chống trùng theo ID, nối lại bằng `Last-Event-ID` và invalidate query đơn/vé phù hợp.
- Refund và đổi ghế nằm ngoài phạm vi UI hiện tại.

## Components and Ownership

- Giữ route lazy-load và page default export theo `src/app/router.tsx`. Đặt nghiệp vụ trong feature tương ứng. `features/chat` phục vụ cả Buyer và Copilot. Đặt API, auth và SSE dùng chung tại module hạ tầng tương ứng.
- Đặt component dùng chung ở `src/design/`. Dùng `@/` cho import theo alias đang có. Chat block đi qua registry. Sơ đồ ghế tái sử dụng `src/seatmap/`.
- Dùng design tokens trong `src/index.css` và logo/mascot từ `@/design/brand`. Dùng `formatVnd()` và `formatDateTime()` cho hiển thị. Giữ layout hoạt động ở 360 px và desktop.

| Areas                                                  | Owner |
| ------------------------------------------------------ | ----- |
| Landing, Buyer Chat, Copilot, blocks                   | Đức   |
| App, auth infrastructure, API, realtime, design system | Đức   |
| Buyer auth pages, booking, account, check-in, seat map | Danh  |
| Admin dashboard, catalog, operations                   | Danh  |

Báo chủ module trước khi sửa phạm vi của họ. Dùng kiểu TypeScript cụ thể hoặc narrow từ `unknown`. Dùng tên tiếng Anh và hỏi trước khi thêm dependency.

## Verification and Git

- Đặt test Vitest cạnh code thay đổi. Dùng các test hiện có để kiểm auth, reducer, lỗi nghiệp vụ và parsing. Giữ mọi test đang có.
- Chạy `npm run check` trước khi báo hoàn tất. Khi thay đổi giao diện, kiểm tra màn hình liên quan ở mobile và desktop. Với Chat SSE hoặc payment, xác minh qua stack thật phù hợp vì mock chat dùng transport cũ.
- PR mặc định hướng về `develop`. Giữ PR nhỏ và nhánh theo quy ước repo. Để `.env`, `src/api/generated/` và `dist/` ngoài Git. Bỏ các dòng attribution `Co-Authored-By` và `Generated with Codex` khỏi commit và PR description.
