# Web Architecture

## Contents

- [Browser architecture and build configuration](#architecture-overview)
- [Routes and business flows](#core-business-flows)
- [Realtime and chat recovery](#chat-transport-and-recovery)
- [Data, API and sessions](#data-architecture--api-integration)
- [Security and telemetry](#browser-security-and-telemetry)

## Architecture Overview

React SPA chạy trong browser. React Router nạp route theo nhu cầu. TanStack Query quản lý dữ liệu server ở client. Backend cùng origin xử lý nghiệp vụ và làm cổng vào Agent.

### Browser Components

```mermaid
---
config:
  flowchart:
    rankSpacing: 27
    nodeSpacing: 24
    padding: 10
    wrappingWidth: 200
---
flowchart TB
    Edge["Same-origin Caddy or Vite proxy"]
    B["Backend API"]
    VNPay["VNPay hosted checkout"]

    subgraph App["React SPA"]
        Router["React Router and route guards"]
        Auth["AuthProvider and in-memory session state"]
        Features["Buyer, account, catalog and Admin screens"]
        Chat["Buyer Chat and Admin Copilot"]
        Blocks["Block registry and interactive seat map"]
        Query["TanStack Query"]
        Rest["Orval REST client and shared fetch"]
        Stream["Business SSE transport"]
        ChatSse["Chat SSE transport and reducer"]
    end

    Router --> Auth
    Router --> Features & Chat
    Auth --> Rest
    Features --> Query --> Rest
    Features -->|"Checkout redirect"| VNPay
    Chat --> ChatSse --> Blocks
    ChatSse --> Edge
    Rest --> Edge
    Stream --> Edge
    Stream -->|"Update or invalidate"| Query
    Edge --> B
```

### Build and Runtime Configuration

Node.js 24 và npm trong CI/Docker; Vite build một React SPA vào `dist/`. Runtime image chỉ có Caddy và static assets ở `/srv`. App khởi tạo Sentry nếu bật, đợi MSW startup nếu mock, rồi mount React `StrictMode` với `QueryClientProvider → AuthProvider → RouterProvider`.

| Setting                                         | Effective behavior                                                                                                                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE`                                 | Mặc định `/api/v1`. Mutator gọi same-origin; production build trong Docker lấy cùng giá trị.                                                                                            |
| `API_PROXY_TARGET`                              | Dùng bởi Vite dev server, mặc định `http://localhost:8080`. Vite nghe cổng `3000` với `strictPort=true`; `/api` giữ nguyên path.                                                        |
| `VITE_USE_MOCK` and `VITE_MOCK_ROLE`            | Mock chỉ bật khi flag là chuỗi `true`. Vai trò mock mặc định ADMIN, dùng `BUYER` để đổi. Image đặt mock là `false`.                                                                     |
| `VITE_GEOAPIFY_TILE_KEY`                        | Browser dùng key public cho Geoapify tiles nếu có; thiếu key thì dùng OpenStreetMap tiles. Dockerfile/workflow hiện chưa truyền build arg này. Backend geocoding dùng key server riêng. |
| `VITE_SENTRY_DSN` and `VITE_SENTRY_ENVIRONMENT` | DSN rỗng thì SDK không khởi tạo; environment fallback sang Vite mode. SDK cấu hình trace sample 1.0, replay session 0, replay on error 1.0.                                             |
| `SENTRY_RELEASE` and `SENTRY_AUTH_TOKEN`        | Dùng khi build để quản lý release/source maps. Token qua BuildKit secret. Vite bật hidden source maps và xóa khỏi output sau upload khi plugin được bật.                                |

Giá trị `VITE_*` nằm trong bundle nếu code dùng chúng. Caddy runtime đặt cache dài `31536000` giây và `immutable` cho `/assets/*`; HTML và các route SPA dùng `no-cache`. Caddy trả `index.html` cho URL không trỏ tới file. [Web Deployment](DEPLOYMENT.md)

## Components & Responsibilities

| Component           | Responsibility                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App and Auth        | Route, layout, React Query provider, bootstrap phiên, guard Buyer/Admin.                                                                                   |
| Booking and Account | Event discovery, chọn chỗ, checkout, điều hướng VNPay, đọc đơn/vé và chỉnh hồ sơ.                                                                          |
| Admin               | Dashboard, venue layout, event setup, đơn, vé, audit, check-in và Copilot.                                                                                 |
| Chat and Blocks     | Transport chat, reducer, conversation history (`HistorySidebar` và `?c=` query sync), block registry (gồm 3 `payload.view` override), form và UI xác nhận. |
| API and Realtime    | Orval REST client với mutator dùng chung, SSE nghiệp vụ và cập nhật cache.                                                                                 |
| Seat Map and Design | SVG tương tác dùng lại cho Buyer, chat và Admin, cùng UI primitives.                                                                                       |

### Route and Ownership Map

| Surface                    | Route and behavior                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Entry and identity         | `/` và `/login` (qua `EntryRedirect` tự chuyển `ADMIN` vào portal), `/register`, `/verify-otp`, `/forgot-password`, `/reset-password` (redirect sang `/forgot-password`) và `/auth/google`. `/admin/login` redirect tới login chung. |
| Discovery and seats        | `/events`, chi tiết event và `/events/:eventId/showtimes/:showtimeId/seats` có thể đọc trước login. Tạo hold cần phiên hợp lệ.                                                                                                       |
| Buyer account and checkout | Routes đơn, payment return, vé, `/me` và `/me/security` qua auth guard. Backend kiểm ownership cho mỗi lần đọc/ghi.                                                                                                                  |
| Buyer chat                 | `/vingo` có public welcome; gửi tin và thao tác hội thoại thật cần phiên.                                                                                                                                                            |
| Admin tools                | `/admin` và `/admin/copilot` kiểm role ADMIN; catalog, venue, giá, audit, report, order và ticket ops nằm trong admin shell.                                                                                                         |
| Gate operations            | `/checkin` và `/admin/checkin` dùng UI soát vé cho ADMIN. API kiểm quyền trước khi đổi trạng thái vé.                                                                                                                                |

Route components lazy load qua React Router. App shell giữ layout và providers; điều hướng nội bộ thay màn hình. Static Caddy fallback giúp refresh deep link chạy qua cùng router.

## Core Business Flows

### Booking & Payment

UI đọc seat map và availability, gửi lựa chọn tới Backend, giữ `Idempotency-Key` cho thao tác theo luồng. Checkout lấy số tiền từ đơn trên Backend và dùng payment URL do API trả. Khi VNPay chuyển hướng về, trang return đối chiếu lại order/payment. UI dùng sự kiện hoặc đọc lại REST để hiển thị trạng thái mới.

### Inventory Rendering and Checkout State

- **Seat map.** Web tải SVG và dữ liệu availability/seatmap JSON. Browser sanitize SVG bằng allowlist phần tử, thuộc tính và hình học cần để vẽ. ID trình bày kết nối zone/seat với dữ liệu API; mutation gửi UUID và số lượng. Buyer chọn ghế hoặc vé đứng theo record Backend. Màn Admin và block chat dùng lại các primitive tương tác.
- **Hold request.** `SeatSelectionPage` giữ `Idempotency-Key` theo chữ ký lựa chọn để retry payload không đổi, đổi key khi lựa chọn đổi. UI giữ countdown theo `expires_at` và xử lý mã lỗi như `SEAT_TAKEN`, `NOT_ENOUGH_STOCK`. Backend quyết định tổng tiền và thời hạn.
- **Checkout.** Form người mua dùng dữ liệu người tham dự theo luồng profile, order và input người dùng. Request payment có key theo nội dung submit. Trước khi mở checkout VNPay, UI có thể nhớ ID và code order trong `sessionStorage` để tra lại sau redirect.
- **Return.** `txn_ref` có thể dẫn đến đơn qua order ID, session storage hoặc tìm trong danh sách đơn Buyer. UI kiểm mã order và payment mới nhất. Link cũ hoặc giao dịch không khớp hiển thị trạng thái superseded. `PAID` chuyển trang thành công, `NEEDS_REVIEW` về chi tiết đơn, terminal failure hiển thị khả năng thử lại nếu còn hold.
- **Polling.** `useOrderPolling` có lượt đọc đầu ngay khi mount, jitter vòng đầu trong 1–20.000 ms và chu kỳ thường 20 giây. Lỗi mạng/429/5xx dùng `Retry-After` nếu có, nếu không tăng 40 → 80 → 120 giây. Dừng khi rời màn, đơn rời `PENDING`, giao dịch thất bại, txn_ref khác hoặc lỗi 4xx cố định. Khi return cần payment state, hook đọc thêm payment. Mỗi polling session giữ tối đa một vòng đọc đang chạy.

### Admin Workspace and Copilot

Màn Admin gọi REST trực tiếp cho venue import, event setup, showtime, pricing, publish, audit và order review. Copilot dùng chat gateway với tool theo role, còn side panels đọc lại dữ liệu chuẩn từ REST. Khi user điền form venue, event, showtime hoặc pricing, Web gửi một object draft cùng turn; Backend chuyển sang Agent để validate và dựng proposal. Hành động form có thể tạo block preview và cần xác nhận riêng để thực hiện mutation.

| UI concern              | Data path                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Venue map and location  | Tìm địa chỉ qua API Backend; Leaflet lấy tile theo cấu hình Browser. SVG import có khu/cổng và bước preview trước publish. |
| Events and pricing      | Workspace chuẩn bị event, suất và hạng/giá theo khu. UI hiển thị lỗi và điều kiện khóa theo API.                           |
| Order, ticket and audit | Dữ liệu trạng thái và audit do Backend trả. Có panel/list riêng cho review, soát vé và báo cáo.                            |

### Chat & Realtime

| Channel                                                                                            | Behavior                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/chat/conversations/{id}/messages` và `POST /api/v1/chat/actions/{action_id}/confirm` | SSE theo request cho Buyer và Admin Copilot. Có type như `text.delta`, `text.reset`, `block` và `turn.completed`. UI render block qua registry theo payload của Backend/Agent.     |
| `GET /api/v1/me/stream`                                                                            | SSE nghiệp vụ dùng cookie. Client gửi `Last-Event-ID` khi nối lại, khử trùng theo ID và cập nhật hoặc invalidate query liên quan. Chat có polling lại đơn khi còn link thanh toán. |
| Mock chat                                                                                          | MSW mô phỏng POST cũ cùng các event `chat.*` qua `/me/stream`. Dùng để phát triển giao diện.                                                                                       |

```mermaid
---
config:
  sequence:
    actorMargin: 38
    width: 130
    messageMargin: 30
    wrap: true
---
sequenceDiagram
    participant W as Web
    participant B as Backend API
    participant A as Agent
    participant Q as React Query

    W->>B: Open GET /me/stream with session cookie
    W->>B: POST chat message or confirmation
    B->>A: Proxy request with agent token
    A-->>B: Chat response stream
    B-->>W: text.delta, block and turn.completed
    Note over W,B: Chat POST stream and business stream are independent
    B-->>W: order.paid or ticket.issued on /me/stream
    W->>Q: Invalidate affected order and ticket data
    opt Business SSE reconnects
        W->>B: Send Last-Event-ID
        B-->>W: Replay available events
        W->>W: Deduplicate by event ID
    end
    opt Checkout is still pending after redirect
        W->>B: Refetch order and payment over REST
        B-->>W: Current order and payment state
    end
```

### Chat Transport and Recovery

Xem cách xác định state khi UI bị cũ sau reconnect, mất confirm response hoặc VNPay return ở [Event Delivery and UI Recovery](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/appendix/CRITICAL_FLOWS.md#event-delivery-and-ui-recovery).

| Boundary           | Current behavior                                                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chat request       | `useChat` tạo/lấy một conversation, gửi `command_id`, text, tùy trường hợp `selection`, `selection_lines`, `visible_action`, `upload_ids` và draft. Chặn mở mutation stream thứ hai khi stream hiện tại còn hoạt động. |
| Chat response      | `fetch-event-source` mở POST với `Accept: text/event-stream`. Parser kiểm `turn_id`, `seq`, `type`, `payload`. Reducer nhận text, reset, progress, block và terminal state.                                            |
| Confirmation       | UI gửi `version`, command ID mới và tùy yêu cầu thông tin buyer hoặc cụm xác nhận. Reject dùng JSON. Attachments Admin dùng multipart cho tối đa 4 SVG mỗi message (giới hạn 10 MiB mỗi file, upload tuần tự).         |
| Disconnect         | POST chat coi đóng trước `turn.completed` là lỗi và không auto-repeat mutation. Browser tải lại history qua conversation API. Agent/Backend có API đọc turn đã lưu.                                                    |
| Real vs mock       | Mock dùng nhánh chat cũ `202` và `chat.*` trên `/me/stream`. Image thật dùng chat SSE trong response của POST.                                                                                                         |
| Business reconnect | `Last-Event-ID`, dedupe, backoff từ 1 đến 30 giây cho lỗi tạm thời, invalidate query khi reconnect. Giữ stream khi tab ẩn. `401` làm hết phiên hiện tại; 4xx cố định trừ 429 dừng kết nối.                             |

`useMeStream` invalidate đơn khi có `order.*`/`payment.failed` và vé khi có `ticket.issued`/`order.paid`. Hook còn chuyển event cho component. Chat có fallback polling REST 5 giây khi còn payment block cần theo dõi, theo điều kiện trong `useChat`; đây là nhánh khác với `useOrderPolling` 20 giây của màn order/payment return.

## Data Architecture & API Integration

[Web API Consumption](appendix/API_CONSUMPTION.md) ghi từng operation có consumer, payload Chat, cách xử lý SSE và quy tắc tạo request cho booking/payment.

- `npm ci` chạy Orval từ snapshot `contracts/vingo-openapi.yaml`. REST typed client dùng fetch cùng origin và map lỗi theo `ApiError`. Chat SSE, một số REST chat và SSE nghiệp vụ dùng transport riêng.
- `CONTRACT_VERSION=local`. `npm run contract:sync` chép từ Backend repo liền kề hoặc `BACKEND_DIR`. Nếu ghim `contract-v*`, script dùng GitHub CLI tải asset. Chạy đồng bộ chỉ khi chủ động cập nhật snapshot.
- React Query giữ cache đọc. Chỉ mục hội thoại gần đây lưu theo user trong `localStorage`, gồm ID, tiêu đề, đoạn trích và trạng thái. Chat tải nội dung hội thoại từ Backend, dữ liệu nghiệp vụ dựa trên API.

### Data Storage and Request Semantics

| Store/transport  | Content and lifecycle                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React Query      | Cache trong tab. Default tắt refetch theo focus; retry giới hạn hai lần cho lỗi mạng/5xx. Các màn polling hoặc return có override riêng.                                                                                        |
| Auth store       | `user` và session revision trong bộ nhớ. Đổi user ID dọn query cache. Response cũ ở tuyến protected có thể bị loại nếu revision đổi.                                                                                            |
| `localStorage`   | Tín hiệu đổi phiên giữa tab, chỉ mục chat (tối đa 100 mục theo key, lưu 90 ngày), trạng thái đã đọc thông báo/admin notifications, cấu hình check-in console, trạng thái sidebar/Copilot launcher và draft giá theo khu layout. |
| `sessionStorage` | ID/code đơn dùng ở VNPay return (fallback tra danh sách đơn nếu storage bị tắt), `vingo.otp_session`, `vingo.google_next`, gán hạng vé tạm theo khu và cờ launcher.                                                             |
| HttpOnly cookie  | Backend cấp và thu hồi. Web dùng `credentials: same-origin` cho REST/SSE và đọc trạng thái bằng `/me`.                                                                                                                          |

Orval tạo hooks theo tags và MSW mocks từ snapshot OpenAPI đã commit. `http` nối base path, bổ sung content type cho body JSON, giữ multipart headers để browser tự chọn boundary, trả Blob cho image/PDF và ánh xạ `ProblemDetail` thành `ApiError` kèm `Retry-After` theo giây. Chat SSE dùng transport thủ công để stream frame. Các callback được kiểm thử bằng Vitest/Testing Library; kiểm end-to-end môi trường thật theo [System Deployment](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/system/SYSTEM_DEPLOYMENT.md#end-to-end-verification).

## Authentication & Authorization

Backend cấp cookie phiên HttpOnly. Web giữ user trong bộ nhớ, bootstrap qua `GET /api/v1/me` và đồng bộ đổi phiên giữa tab bằng tín hiệu `localStorage`. Đổi người dùng làm sạch cache query. Route `/admin`, `/admin/copilot` và `/checkin` có Admin guard. Buyer cần đăng nhập khi gửi chat hoặc vào các màn cá nhân. Backend kiểm quyền và ownership.

```mermaid
---
config:
  sequence:
    actorMargin: 38
    width: 130
    messageMargin: 30
    wrap: true
---
sequenceDiagram
    participant W as Web
    participant B as Backend API
    participant T as Other browser tab

    W->>B: GET /me to restore browser session
    alt A valid session already exists
        B-->>W: Current user and role
        W->>W: Render routes allowed by role
    else User signs in
        W->>B: POST /auth/login with identifier and password
        B-->>W: User and HttpOnly session cookie
        W->>T: Publish session-changed signal
        T->>B: Reload /me with current cookie
    end
    opt Protected request returns 401 for current session revision
        W->>W: Expire user state and clear query cache
    end
```

Guard phía Web quyết định màn hình nào được render. Backend quyết định quyền của request. Khi có thay đổi phiên, revision giúp client bỏ qua kết quả đã bắt đầu bằng phiên trước.

### Browser Security and Telemetry

SPA lấy phiên qua `GET /api/v1/me`, không đọc token từ JavaScript. Cross-tab session signal mang giá trị ngẫu nhiên và tab nhận tự kiểm cookie. Auth guard giúp điều hướng theo trạng thái/role; security filter Backend vẫn quyết định request. Giá và cho phép mua phải đến từ Backend. Mã nhúng phía browser từ `VITE_*` chỉ phù hợp cấu hình công khai.

Sentry browser chỉ gắn propagation headers cho đường dẫn `/api/*` theo cấu hình. Account context gửi UUID và role. Replay mặc định dùng masking của SDK. Route tải SVG từ catalog và block render không tin định danh hoặc HTML tùy ý từ model; block registry kiểm kiểu/payload, nội dung tham chiếu Backend được render bởi component.

## Design Decisions & Technical Limitations

| Decision                      | Trade-off                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| Static SPA và API cùng origin | Dùng được cookie phiên, một public origin, cần Caddy hoặc dev proxy chia route và fallback SPA.      |
| Client sinh từ snapshot       | Build có đầu vào kiểm soát được, release cần đối chiếu snapshot và transport chat với Backend/Agent. |
| Cache và SSE bổ sung REST     | Cập nhật nhanh, cần refetch khi mất sự kiện.                                                         |
| Vitest và MSW                 | Kiểm tra UI và hành vi component độc lập. CI chưa có browser E2E chạy toàn stack.                    |

Sentry có thể bật browser tracing và replay. Tiến trình Web không có DB, queue hoặc API server riêng.
