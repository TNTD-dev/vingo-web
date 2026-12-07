# Web API Consumption

Tra cứu các API Web thực sự gọi và quy tắc đọc response trong browser. Request, response, HTTP status và lỗi nghiệp vụ của từng endpoint nằm trong [Backend API Reference](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md). Web dùng base path `/api/v1` cùng origin với SPA. API Agent nội bộ do Backend proxy gọi.

## REST Client

| Concern | Behavior                                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request | Orval tạo client và hooks từ snapshot Web. Shared `http` nối base path, đặt `credentials: same-origin` và `mode: same-origin`.                                            |
| Body    | Tự đặt `application/json` khi có body và chưa có Content-Type. Với `FormData`, browser đặt multipart boundary.                                                            |
| Success | Content-Type `image/*` hoặc `application/pdf` trả `Blob`. Body text có JSON hợp lệ được parse. Body rỗng trả `undefined`.                                                 |
| Error   | `ApiError` chứa `status`, `problem` và getter `code`. Message ưu tiên `detail` rồi `title`. `Retry-After` được nhận khi là số giây dương và làm tròn lên.                 |
| Session | Lỗi `401` tại protected path có thể expire phiên theo revision. Kết quả protected hoặc login/OTP cũ bị loại khi revision đã đổi. Các flow `/auth` tự xử lý lỗi của chúng. |
| Config  | `CONTRACT_VERSION=local` lấy snapshot từ Backend repo khi chủ động sync. Build hiện dùng snapshot đã commit và handwritten Chat transport.                                |

## Chat HTTP and SSE

Chế độ gọi thật mặc định cho Buyer và Admin khi `VITE_USE_MOCK` khác `true`. Bảng sau mô tả body Web gửi qua Backend. Constraint của từng draft, block và event ở [Agent Wire Schemas](https://github.com/TNTD-dev/vingo-agent/blob/develop/docs/appendix/WIRE_SCHEMAS.md).

| Operation                                                                                                                              | Web Request                                                                                                                                                                                                                        | Web Response Handling                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [createChatConversation](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createchatconversation) | `POST /chat/conversations` không body. Role đến từ session.                                                                                                                                                                        | Dùng `conversation_id` để gửi tin và tải history.                                                                                                          |
| [getChatConversation](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getchatconversation)       | `GET /chat/conversations/{id}`.                                                                                                                                                                                                    | Đọc `messages[].kind/content/seq` và `pending_action.action_id`. Render `USER`, `ASSISTANT`, `SYSTEM_EVENT`. Dùng pending ID để xác định thẻ còn hiệu lực. |
| [sendChatMessage](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#sendchatmessage)               | `POST /chat/conversations/{id}/messages`. JSON `{command_id, text, visible_action?, selection?, selection_lines?, upload_ids?, venue_draft?, event_draft?, showtime_draft?, pricing_draft?}`. Web tạo UUID nếu chưa có command ID. | Nhận `text/event-stream` trong response của request.                                                                                                       |
| [confirmChatAction](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#confirmchataction)           | `POST /chat/actions/{action_id}/confirm`. JSON `{command_id, version, confirm_phrase?, buyer?}`, `buyer` gồm `full_name`, `email`, `phone`.                                                                                        | Xử lý SSE theo cùng frame parser. `ActionResult.status` điều khiển state của thẻ.                                                                          |
| [rejectChatAction](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#rejectchataction)             | `POST /chat/actions/{action_id}/reject`. JSON `{command_id, version}`.                                                                                                                                                             | Nếu HTTP thành công, chuyển thẻ sang rejected và bỏ visible action đang khớp ID.                                                                           |
| [uploadChatFile](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#uploadchatfile)                 | `POST /chat/uploads`. Một part `file`, tên kết thúc bằng `.svg`, MIME `image/svg+xml`, giới hạn 10 MiB mỗi file và tối đa 4 file mỗi message.                                                                                      | Lấy `upload_id` để gửi kèm message Admin. Từng file được upload tuần tự trước message.                                                                     |
| [getChatTurn](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getchatturn)                       | Backend công bố `GET /chat/turns/{turn_id}`.                                                                                                                                                                                       | UI hiện nạp lại conversation history, chưa gọi endpoint turn recovery này.                                                                                 |

### Chat Payload Mapping

- `visible_action` là `{action_id, version}` giữ từ `ConfirmAction` hiển thị. Click confirm/reject sinh `command_id` mới. Text quyết định gửi ID/version trong `visible_action` để Agent biết thẻ đang hiện.
- Buyer chuyển `eventlist.select`, `showtimelist.select`, `zonelist.select` sang `selection.type` tương ứng `EVENT`, `SHOWTIME`, `ZONE` và `ids[]`. `seatmap.select` gửi `SEATS` khi chọn một khu ghế đã có Ref; khi chọn nhiều khu (ghế và/hoặc vé đứng) trên sơ đồ trong chat, client gửi `selection_lines` (`[{ zone_id, seat_ids? | quantity? }]`, 1–10 khu khác nhau, không gửi kèm `selection`). Khu đứng đơn lẻ hoặc lựa chọn ghế chưa có Ref gửi `ZONE` nếu có ID hợp lệ và đưa mô tả thao tác vào `text`. Helper kiểm UUID và loại ID trùng. Copilot Admin không gửi `selection` từ block event.
- Dữ liệu form được gửi qua draft tương ứng (`venue_draft`, `event_draft`, `showtime_draft`, `pricing_draft`). Snapshot OpenAPI Web đã bao gồm `selection_lines` và bốn draft field này; Chat runtime vẫn dùng handwritten transport và kiểu dữ liệu riêng cho streaming. Agent giới hạn mỗi message tối đa một draft.
- SSE mở bằng `POST`, `Accept: text/event-stream`, `Content-Type: application/json` và cookie cùng origin. Parse JSON yêu cầu `turn_id`, `seq`, `type`, object `payload`. Abort hoặc session revision đổi làm client bỏ frame cũ.
- `progress` vào reducer dưới dạng tiến độ. `text.delta` nối chuỗi, `text.reset` giữ prefix theo `keep_chars`. `notice` được chèn vào text hiển thị. `turn.completed` kết thúc lượt, Copilot có thể bổ sung nút bước tiếp theo. `turn.failed` hoặc stream đóng sớm chuyển UI sang nhánh lỗi.
- `block` render theo registry (`src/blocks/registry.tsx` gồm các block theo `type` và 3 override theo `payload.view`: `review_table`, `showtime_form`, `seat_lock`). Client đọc cả `{type,payload}` và block phẳng trong history. `PaymentLink` được chuẩn hóa thành `PaymentQR`. `ActionResult` cập nhật state thẻ và chỉ dựng thành structured block với `SEAT_LAYOUT` hoặc `keepsEventResult`; các operation còn lại được làm phẳng thành text `non_model`. Block type chưa hỗ trợ có fallback hiển thị tên type.
- Khi bật mock, transport cũ dùng POST trả `202` và các event `chat.*` trên `/me/stream`. Chế độ này có history GET `/chat/conversations/{id}/messages` riêng của mock.

## Business Realtime

[streamMyEvents](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#streammyevents) mở `GET /me/stream` với cookie, nhận `id`, `event` và JSON `data`. Client chống trùng theo ID, gửi `Last-Event-ID` khi nối lại và backoff đến 30 giây cho lỗi retry được. Khi nối lại thành công, hook invalidate query đơn/vé để bù sự kiện có thể đã lỡ. SSE này dùng riêng với POST Chat SSE.

| Signal                                    | Query Effect                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `order.*` hoặc `payment.failed`           | Invalidate các query `/orders` và order detail. Option `orderInvalidation: list` chỉ invalidate danh sách. |
| `ticket.issued` hoặc `order.paid`         | Invalidate các query `/tickets`.                                                                           |
| Session đổi, abort hoặc lỗi `4xx` cố định | Dừng stream. `401` có thể expire phiên.                                                                    |

## Booking and Payment Requests

| Step           | Request and UI Behavior                                                                                                                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pick inventory | Dùng `getAvailability` và `getSeatmap` để chọn zone/seat. Request có scope suất và query đã khai báo trong hợp đồng. Hiển thị tồn kho để chọn; kết quả hold mới quyết định ghế có được giữ.                                                                                                                                                 |
| Hold           | `holdSeats` gửi `{seat_ids}` cho ghế ngồi, `{zone_id, quantity}` cho một khu đứng, `{standing: [{zone_id, quantity}]}` cho nhiều khu đứng hoặc `{seat_ids, standing}` khi chọn kết hợp. Header `Idempotency-Key` được giữ khi gửi lại cùng body theo state của form, tạo lại khi lựa chọn thay đổi. Thành công mở checkout bằng `order.id`. |
| Checkout       | `getOrder` và `getPayment` cung cấp trạng thái, hạn giữ và payment gần nhất. `createPayment` gửi `{buyer: {full_name, email, phone}}` và `Idempotency-Key`. Khi nhận URL hợp lệ, Web ghi liên hệ mã đơn/order ID trong storage rồi redirect sang gateway.                                                                                   |
| Return         | Web đọc `txn_ref` hoặc alias `vnp_TxnRef`, `order_id` nếu có, hoặc dò danh sách đơn theo code. Đọc lại đơn và payment, đối chiếu giao dịch mới nhất để xác định paid/review, lỗi tải hoặc link cũ. Redirect đến trang thành công xuất phát từ trạng thái Backend.                                                                           |
| Resolve review | Admin Portal gọi `resolveReview` với body quyết định và `Idempotency-Key` theo payload. Admin tra đơn và payment qua REST.                                                                                                                                                                                                                  |

## Google OAuth

Web điều hướng top-level đến `GET /api/v1/auth/google` và lưu đường dẫn quay lại hợp lệ trong `sessionStorage`. Sau callback, Web route `/auth/google?google_login=...` nhận `success`, `created`, `failed` hoặc `email_taken`. Kết quả đăng nhập được xác nhận bằng phiên từ `/me`. Backend nhận callback trực tiếp từ Google.

## Operations Used by Web

Bảng ghi operation có consumer trong production code qua Orval hoặc transport thủ công. Tên consumer là component/module để maintainer tìm nhanh. Các operation chỉ được sinh từ snapshot, chỉ dùng trong test/mock hoặc chỉ dùng giữa các service nằm ở Backend/Agent reference.

### Chat

| Operation                                                                                                                                | Request                                  | Consumer                              |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------- |
| [`createChatConversation`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createchatconversation) | `POST /chat/conversations`               | `useChat` → `createAdminConversation` |
| [`getChatConversation`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getchatconversation)       | `GET /chat/conversations/{id}`           | `useChat` → `getAdminHistory`         |
| [`sendChatMessage`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#sendchatmessage)               | `POST /chat/conversations/{id}/messages` | `useChat` → `streamAdminChat`         |
| [`confirmChatAction`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#confirmchataction)           | `POST /chat/actions/{action_id}/confirm` | `useChat` → `streamAdminChat`         |
| [`rejectChatAction`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#rejectchataction)             | `POST /chat/actions/{action_id}/reject`  | `useChat` → `rejectAdminAction`       |
| [`uploadChatFile`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#uploadchatfile)                 | `POST /chat/uploads`                     | `useChat` → `uploadAdminSvg`          |

### Auth

| Operation                                                                                                                    | Request                      | Consumer                                |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------- |
| [`register`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#register)                 | `POST /auth/register`        | `RegisterPage`                          |
| [`verifyOtp`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#verifyotp)               | `POST /auth/otp/verify`      | `OtpDialog`                             |
| [`resendOtp`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#resendotp)               | `POST /auth/otp/resend`      | `OtpDialog`                             |
| [`login`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#login)                       | `POST /auth/login`           | `AuthProvider`                          |
| [`startGoogleLogin`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#startgooglelogin) | `GET /auth/google`           | Điều hướng từ liên kết đăng nhập Google |
| [`logout`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#logout)                     | `POST /auth/logout`          | `AuthProvider`                          |
| [`forgotPassword`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#forgotpassword)     | `POST /auth/password/forgot` | `ForgotPasswordPage`                    |
| [`resetPassword`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#resetpassword)       | `POST /auth/password/reset`  | `ForgotPasswordPage`                    |

### Me

| Operation                                                                                                              | Request                            | Consumer                             |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| [`getMe`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getme)                 | `GET /me`                          | `AuthProvider`                       |
| [`updateMe`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updateme)           | `PATCH /me`                        | `AccountSecurityPage`, `ProfilePage` |
| [`deleteMe`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#deleteme)           | `DELETE /me`                       | `AccountSecurityPage`                |
| [`listSessions`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listsessions)   | `GET /me/sessions`                 | `AccountSecurityPage`                |
| [`deleteSession`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#deletesession) | `DELETE /me/sessions/{session_id}` | `AccountSecurityPage`                |

### Attendees

| Operation                                                                                                                  | Request                     | Consumer                           |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---------------------------------- |
| [`listAttendees`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listattendees)     | `GET /me/attendees`         | `AttendeesSection`, `CheckoutPage` |
| [`createAttendee`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createattendee)   | `POST /me/attendees`        | `AttendeesSection`                 |
| [`replaceAttendee`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#replaceattendee) | `PUT /me/attendees/{id}`    | `AttendeesSection`                 |
| [`deleteAttendee`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#deleteattendee)   | `DELETE /me/attendees/{id}` | `AttendeesSection`                 |

### Realtime

| Operation                                                                                                                | Request          | Consumer      |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------- | ------------- |
| [`streamMyEvents`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#streammyevents) | `GET /me/stream` | `useMeStream` |

### Search

| Operation                                                                                                                  | Request                                     | Consumer                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`searchEvents`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#searchevents)       | `GET /events`                               | `EventsPage`, `FeaturedEvents`                                                           |
| [`getEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getevent)               | `GET /events/{event_id}`                    | `SeatMap`, `SeatMapPanel`, `EventDetailPage`, `SeatSelectionPage`                        |
| [`getSeatmap`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getseatmap)           | `GET /showtimes/{showtime_id}/seatmap`      | `SeatMapPanel`, `ShowtimeSeatsPage`, `eventSetup`, `SeatSelectionPage`, `ZoneListPicker` |
| [`getSeatmapSvg`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getseatmapsvg)     | `GET /showtimes/{showtime_id}/seatmap.svg`  | `svgSource`                                                                              |
| [`getAvailability`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getavailability) | `GET /showtimes/{showtime_id}/availability` | `SeatMap`, `SeatMapPanel`, `EventDetailPage`, `SeatSelectionPage`                        |

### Booking

| Operation                                                                                                            | Request                               | Consumer                                               |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------ |
| [`holdSeats`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#holdseats)       | `POST /showtimes/{showtime_id}/holds` | `CheckoutPage`, `SeatSelectionPage`                    |
| [`listMyOrders`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listmyorders) | `GET /orders`                         | `NotificationsMenu`, `OrdersPage`, `PaymentReturnPage` |
| [`getOrder`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getorder)         | `GET /orders/{order_id}`              | `OrderDetailPage`, `useOrderPolling`, `useChat`        |
| [`cancelOrder`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#cancelorder)   | `POST /orders/{order_id}/cancel`      | `OrderDetailPage`, `CheckoutPage`                      |

### Payment

| Operation                                                                                                              | Request                            | Consumer          |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------- |
| [`createPayment`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createpayment) | `POST /orders/{order_id}/payments` | `CheckoutPage`    |
| [`getPayment`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getpayment)       | `GET /orders/{order_id}/payment`   | `useOrderPolling` |

### Tickets

| Operation                                                                                                                | Request                            | Consumer                                                                     |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------- |
| [`listMyTickets`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listmytickets)   | `GET /tickets`                     | `AccountSecurityPage`, `TicketDetailPage`, `TicketsPage`, `OrderSuccessPage` |
| [`getTicket`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getticket)           | `GET /tickets/{ticket_id}`         | `TicketDetailPage`                                                           |
| [`getTicketQr`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getticketqr)       | `GET /tickets/{ticket_id}/qr.png`  | `useTicketQr`                                                                |
| [`resendMyTicket`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#resendmyticket) | `POST /tickets/{ticket_id}/resend` | `useResendTicket`                                                            |

### Check-in

| Operation                                                                                                                            | Request                                       | Consumer         |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ---------------- |
| [`checkIn`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#checkin)                           | `POST /checkins`                              | `scan`           |
| [`listShowtimeCheckins`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listshowtimecheckins) | `GET /admin/showtimes/{showtime_id}/checkins` | `CheckinConsole` |

### Admin Accounts

| Operation                                                                                                                          | Request                        | Consumer         |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------- |
| [`adminUserStatistics`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminuserstatistics) | `GET /admin/users/statistics`  | `AdminUsersPage` |
| [`exportAdminUsers`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#exportadminusers)       | `GET /admin/users/export`      | `AdminUsersPage` |
| [`adminListUsers`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminlistusers)           | `GET /admin/users`             | `AdminUsersPage` |
| [`adminUpdateUser`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminupdateuser)         | `PATCH /admin/users/{user_id}` | `AdminUsersPage` |

### Venue Imports

| Operation                                                                                                                                | Request                                                    | Consumer                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [`listVenueImports`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listvenueimports)             | `GET /admin/venue-imports`                                 | `VenueWizardPage`                                                                                           |
| [`createVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createvenueimport)           | `POST /admin/venue-imports`                                | `VenueWizardPage`                                                                                           |
| [`getVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getvenueimport)                 | `GET /admin/venue-imports/{session_id}`                    | `venuePreviewQuery`, `VenueWizardPage`                                                                      |
| [`updateVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updatevenueimport)           | `PATCH /admin/venue-imports/{session_id}`                  | `VenueWizardPage`                                                                                           |
| [`uploadVenueImportFiles`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#uploadvenueimportfiles) | `POST /admin/venue-imports/{session_id}/files`             | `VenueWizardPage`                                                                                           |
| [`deleteVenueImportFile`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#deletevenueimportfile)   | `DELETE /admin/venue-imports/{session_id}/files/{file_id}` | `VenueWizardPage`                                                                                           |
| [`previewVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#previewvenueimport)         | `POST /admin/venue-imports/{session_id}/preview`           | `venuePreviewQuery`, `VenueWizardPage`                                                                      |
| [`completeVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#completevenueimport)       | `POST /admin/venue-imports/{session_id}/complete`          | `VenueWizardPage`                                                                                           |
| [`cancelVenueImport`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#cancelvenueimport)           | `POST /admin/venue-imports/{session_id}/cancel`            | `VenueWizardPage`                                                                                           |
| [`listVenueOverviews`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listvenueoverviews)         | `GET /admin/venues/{venue_id}/overviews`                   | `useVenueOverviews`                                                                                         |
| [`getVenueOverview`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getvenueoverview)             | `GET /admin/venue-overviews/{overview_id}`                 | `EventLayoutStep`, `EventPricing`, `EventWizardPage`, `VenueOverviewWorkspace`, `catalog`, `venueMapSource` |

### Admin Catalog

| Operation                                                                                                                              | Request                                                      | Consumer                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`listVenues`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listvenues)                       | `GET /admin/venues`                                          | `catalog`                                                                                                                                                                                                     |
| [`getAdminVenue`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getadminvenue)                 | `GET /admin/venues/{venue_id}`                               | `VenueWorkspace`, `VenuePanel`                                                                                                                                                                                |
| [`updateVenue`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updatevenue)                     | `PATCH /admin/venues/{venue_id}`                             | `VenueWorkspace`                                                                                                                                                                                              |
| [`deleteVenue`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#deletevenue)                     | `DELETE /admin/venues/{venue_id}`                            | `VenueActions`                                                                                                                                                                                                |
| [`listSeatLayouts`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listseatlayouts)             | `GET /admin/venues/{venue_id}/seat-layouts`                  | `catalog`                                                                                                                                                                                                     |
| [`getSeatLayout`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getseatlayout)                 | `GET /admin/seat-layouts/{layout_id}`                        | `ShowtimeEditor`, `ShowtimeSeatsPage`, `VenueWorkspace`, `eventSetup`, `EventPanel`, `eventMap`, `dimensionNames`                                                                                             |
| [`getSeatLayoutSvg`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getseatlayoutsvg)           | `GET /admin/seat-layouts/{layout_id}/svg`                    | `catalog`, `venueMapSource`                                                                                                                                                                                   |
| [`getSeatLayoutZone`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getseatlayoutzone)         | `GET /admin/seat-layouts/{layout_id}/zones/{zone_id}`        | `VenueLayoutWorkspace`                                                                                                                                                                                        |
| [`exportSeatLayoutZones`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#exportseatlayoutzones) | `GET /admin/seat-layouts/{layout_id}/zones.csv`              | `VenueWorkspace`                                                                                                                                                                                              |
| [`exportSeatLayoutSeats`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#exportseatlayoutseats) | `GET /admin/seat-layouts/{layout_id}/seats.csv`              | `VenueWorkspace`                                                                                                                                                                                              |
| [`listAdminEvents`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listadminevents)             | `GET /admin/events`                                          | `AdminSearch`, `data`, `AdminEventsPage`                                                                                                                                                                      |
| [`createEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createevent)                     | `POST /admin/events`                                         | `EventLayoutStep`, `EventWizardPage`                                                                                                                                                                          |
| [`getAdminEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getadminevent)                 | `GET /admin/events/{event_id}`                               | `CheckinConsole`, `AdminEventDetailPage`, `AdminEventsPage`, `EventPricing`, `EventWizardPage`, `ShowtimeSeatsPage`, `dimensionNames`, `AdminOrdersPage`, `AdminTicketsPage`, `EventPanel`, `OnSaleShowtimes` |
| [`updateEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updateevent)                     | `PATCH /admin/events/{event_id}`                             | `AdminEventDetailPage`, `EventLayoutStep`, `EventWizardPage`                                                                                                                                                  |
| [`putPriceTiers`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#putpricetiers)                 | `PUT /admin/events/{event_id}/price-tiers`                   | `AdminEventDetailPage`, `EventPricing`                                                                                                                                                                        |
| [`addSkuPrice`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#addskuprice)                     | `POST /admin/events/{event_id}/price-tiers/{tier_id}/prices` | `AdminEventDetailPage`                                                                                                                                                                                        |
| [`putZonePrices`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#putzoneprices)                 | `PUT /admin/events/{event_id}/zone-prices`                   | `EventPricing`                                                                                                                                                                                                |
| [`updateZoneSales`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updatezonesales)             | `PATCH /admin/events/{event_id}/zones/sales`                 | `EventPricing`                                                                                                                                                                                                |
| [`publishEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#publishevent)                   | `POST /admin/events/{event_id}/publish`                      | `AdminEventDetailPage`, `EventWizardPage`                                                                                                                                                                     |
| [`cancelEvent`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#cancelevent)                     | `POST /admin/events/{event_id}/cancel`                       | `AdminEventDetailPage`                                                                                                                                                                                        |
| [`createShowtime`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#createshowtime)               | `POST /admin/events/{event_id}/showtimes`                    | `ShowtimeEditor`                                                                                                                                                                                              |
| [`updateShowtime`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#updateshowtime)               | `PATCH /admin/showtimes/{showtime_id}`                       | `ShowtimeEditor`                                                                                                                                                                                              |
| [`cancelShowtime`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#cancelshowtime)               | `POST /admin/showtimes/{showtime_id}/cancel`                 | `AdminEventDetailPage`, `EventShowtimesStep`                                                                                                                                                                  |
| [`blockSeats`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#blockseats)                       | `POST /admin/showtimes/{showtime_id}/seats/block`            | `ShowtimeSeatsPage`                                                                                                                                                                                           |
| [`unblockSeats`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#unblockseats)                   | `POST /admin/showtimes/{showtime_id}/seats/unblock`          | `ShowtimeSeatsPage`                                                                                                                                                                                           |

### Admin Workspace

| Operation                                                                                                                        | Request                                    | Consumer                           |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------- |
| [`getAdminLayoutTree`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getadminlayouttree) | `GET /admin/venues/{venue_id}/layout-tree` | `VenueWorkspace`, `venueMapSource` |

### Admin Operations

| Operation                                                                                                                      | Request                                        | Consumer                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------ |
| [`adminListOrders`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminlistorders)     | `GET /admin/orders`                            | `AdminNotifications`, `AdminSearch`, `AdminOrdersPage`, `CopilotWelcome` |
| [`adminGetOrder`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#admingetorder)         | `GET /admin/orders/{order_id}`                 | `AdminOrderDetailPage`, `OrderReviewPanel`                               |
| [`resolveReview`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#resolvereview)         | `POST /admin/orders/{order_id}/resolve-review` | `OrderReviewPanel`                                                       |
| [`reconcileOrder`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#reconcileorder)       | `POST /admin/orders/{order_id}/reconcile`      | `OrderReviewPanel`                                                       |
| [`adminListTickets`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminlisttickets)   | `GET /admin/tickets`                           | `AdminSearch`, `AdminTicketsPage`                                        |
| [`voidTicket`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#voidticket)               | `POST /admin/tickets/{ticket_id}/void`         | `AdminTicketsPage`                                                       |
| [`reissueTicketQr`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#reissueticketqr)     | `POST /admin/tickets/{ticket_id}/reissue-qr`   | `AdminTicketsPage`                                                       |
| [`adminResendTicket`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#adminresendticket) | `POST /admin/tickets/{ticket_id}/resend`       | `AdminTicketsPage`                                                       |
| [`listAuditLogs`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#listauditlogs)         | `GET /admin/audit-logs`                        | `ActivityFeed`, `AdminUsersPage`, `AuditLogsPage`                        |

### Admin Reports

| Operation                                                                                                                      | Request                      | Consumer                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | -------------------------------------------------------------------------------- |
| [`getAdminDashboard`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#getadmindashboard) | `GET /admin/dashboard`       | `OverviewPage`                                                                   |
| [`queryMetric`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#querymetric)             | `GET /admin/reports/metrics` | `CheckinConsole`, `AdminEventsPage`, `Metrics`, `ReportsPage`, `OnSaleShowtimes` |

### Venue Setup

| Operation                                                                                                                                          | Request                               | Consumer              |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------- |
| [`suggestVenueLocations`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#suggestvenuelocations)             | `GET /admin/location-suggestions`     | `VenueLocationPicker` |
| [`reverseGeocodeVenueLocation`](https://github.com/TNTD-dev/vingo-backend/blob/develop/docs/appendix/API_REFERENCE.md#reversegeocodevenuelocation) | `GET /admin/location-reverse-geocode` | `VenueLocationPicker` |

95 operation được tham chiếu qua API client hoặc transport thủ công trong bảng. Chi tiết Google OAuth top-level navigation nằm ở phần trên.
