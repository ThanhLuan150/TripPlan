# Aloca Web

Bản web của app Aloca (chuyển từ React Native) + backend dùng chung + **trang quản trị (Admin)** cho vai trò `admin`.

```
Aloca-Web/
├── backend/   Express + MongoDB (Mongoose)
├── web/       React 18 + TypeScript + Vite + Tailwind CSS v4 + i18next (vi, en)
├── deploy/    deploy.sh chạy trên server (CD)
├── .github/   CI/CD (GitHub Actions), Dependabot
├── docker-compose.yml
└── _backup/   code trước khi tái cấu trúc (không đưa lên git, xoá khi không cần)
```

## Chạy

```bash
cd backend
yarn install          # cài vào node_modules (nodeLinker: node-modules)
cp .env.example .env  # rồi điền giá trị
npm run dev           # http://localhost:8080
```

```bash
cd web
npm install
npm run dev           # http://localhost:5173 (gọi backend theo VITE_API_URL trong web/.env)
```

Dữ liệu mẫu (tuỳ chọn):

```bash
npm run seed          # tài khoản admin từ ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD
npm run seed:sample   # tài khoản demouser / demo123, 1 kế hoạch mẫu, vài người trên bảng xếp hạng + nội dung bên dưới
npm run seed:content  # chỉ nội dung của app: 8 video YouTube thật, ảnh trang chủ (ảnh Wikimedia Commons), thông báo; bộ sưu tập nào đã có dữ liệu thì không đụng tới (thêm `-- --reset` để thay thế)
```

`.env` của cả hai thư mục đã được `.gitignore` bỏ qua; chỉ `.env.example` lên git.

**Gemini (chat AI + tạo kế hoạch):** lấy key miễn phí tại https://aistudio.google.com/apikey, đặt vào `API_KEY_CHAT`.
`MODEL_NAME` là model chính; `MODEL_FALLBACKS` (cách nhau bởi dấu phẩy) được thử lần lượt khi model chính quá tải,
hết quota hoặc bị Google ngừng — chuyện thường gặp ở gói free. Lỗi AI được ghi rõ trong log với tiền tố `[ai]`.

**MongoDB Atlas:** nếu log hiện `[db] MongoDB Atlas refused the connection`, thêm IP hiện tại của máy vào Atlas → Network Access.

**Ảnh (ảnh đại diện, ảnh thử thách):** không dùng Firebase nữa (gói free Spark của Firebase không còn Cloud Storage từ 02/2026).
Web nén ảnh (tối đa 1600px, JPEG) rồi gửi `POST /upload/image`; backend kiểm tra đúng là JPEG/PNG/WEBP/GIF, lưu trong MongoDB
(GridFS, collection `images.files` / `images.chunks`) và trả về link `GET /files/:id`. Khi deploy, đặt `PUBLIC_URL` để link ảnh dùng đúng domain.

## Trang quản trị (Admin)

Tài khoản `admin` (tạo bằng `npm run seed`) đăng nhập ở trang đăng nhập thường và được đưa tới `/admin/dashboard`.
Module admin (`web/src/features/admin`) được tải riêng, sau lớp chặn theo role, nên người dùng thường không tải nó. Mọi trang đều dùng **API thật** của backend
(`/admin/*`, yêu cầu role `admin`); không còn dữ liệu mock trong mã chạy thật (dữ liệu mẫu chỉ nằm trong `web/src/__tests__/fixtures`).

| Trang | Đường dẫn | Làm được gì |
| --- | --- | --- |
| Tổng quan | `/admin/dashboard` | số liệu chính + tăng trưởng 30 ngày, người dùng mới theo tháng, điểm đến phổ biến, hoạt động gần đây |
| Người dùng | `/admin/users`, `/admin/users/:id` | xem phần dưới |
| Chuyến đi | `/admin/trips` | tìm, lọc (cả bài viết cộng đồng), xem chi tiết (lịch trình từng ngày), gỡ bài viết, xóa. Kế hoạch đã xóa (xóa mềm) **không hiện** theo mặc định (bộ lọc trạng thái mặc định là "Đang hoạt động"); chọn "Đã xóa" để xem lại |
| Đánh giá | `/admin/reviews` | xem, tìm, lọc, xóa đánh giá địa điểm |
| Thử thách | `/admin/challenges` | sửa tên / mô tả / điểm, xóa (kèm tiến độ của người dùng) |
| Trợ lý AI | `/admin/ai` | số cuộc trò chuyện, tin nhắn, người dùng đã chat, biểu đồ 14 ngày |
| Trợ lý chuyến đi | `/admin/travel-assistant` | (AI-008) số yêu cầu, lỗi theo nguyên nhân, tỷ lệ lỗi, thời gian trả lời, người dùng nhiều nhất (chỉ số liệu, **không đọc được nội dung**), kỳ 7 / 14 / 30 ngày, xuất PDF; bật / tắt, hạn mức theo giờ / ngày, timeout và mô hình |
| Sự cố chuyến đi | `/admin/disruptions` | (AI-009) số sự cố, yêu cầu AI, lỗi nhà cung cấp, loại và trạng thái (chỉ số tổng), xuất PDF; bật / tắt, hạn mức, timeout |
| Ẩm thực & thực đơn | `/admin/food-intelligence` | (AI-010) lượt phân tích ảnh, lỗi, thời gian xử lý, ảnh đang lưu (chỉ số liệu), xuất PDF; bật / tắt, hạn mức, giới hạn tải lên, ngày giữ ảnh, mô hình |
| Trang chủ app | `/admin/home` | quản lý ảnh trượt đầu trang và các gợi ý điểm đến (tải ảnh lên, thứ tự, đăng / ẩn) |
| Video | `/admin/videos` | thêm / sửa / xóa; chọn video hiện ở trang chủ, đăng hoặc ẩn |
| Thông báo | `/admin/notifications` | viết, sửa, xóa thông báo; nháp, đăng, hoặc hẹn ngày đăng |
| Phân tích | `/admin/analytics` | dashboard thống kê theo khoảng ngày tùy chọn: thẻ tổng quan so với kỳ trước, 4 biểu đồ (người dùng, chuyến đi, bài viết, báo cáo), báo cáo theo trạng thái / lý do / loại, xuất PDF (ADMIN-005) |
| Báo cáo | `/admin/reports` | theo kỳ 7 / 30 / 90 ngày, xuất PDF |
| Cài đặt | `/admin/settings` | tên app, email hỗ trợ, hotline |
| Nhật ký hoạt động | `/admin/activity-logs` | đăng nhập, tạo kế hoạch, dùng AI, thao tác của admin…; xuất PDF |
| Kiểm duyệt | `/admin/moderation` | duyệt / từ chối nội dung bị báo cáo (từ chối báo cáo bài viết sẽ gỡ bài) |
| Lịch sử kiểm duyệt | `/admin/moderation-history` | báo cáo đã xử lý: nội dung, lý do, quyết định, admin xử lý, thời gian; lọc theo quyết định / ngày, mở chi tiết |
| Vai trò & quyền | `/admin/roles` | số thành viên mỗi vai trò, ma trận quyền (chỉ xem); đổi vai trò từng tài khoản ở `/admin/users` |

### Quản trị các tính năng cộng đồng

Admin quản lý được những gì của Follow / Like / Save / Search / Review / Share Post / Report Post (đều chỉ dành cho role `admin`, mọi thao tác ghi nhật ký):

- **Báo cáo bài viết (Moderation, `/admin/moderation`):** báo cáo loại `post` hiện kèm **ghi chú của người báo cáo** (`details`) và **liên kết mở bài** (`targetId`, mở tab mới tới `/trip/:id`). **Không bao giờ có thông tin người báo cáo** (`reporterId` chỉ lưu, không trả ra). **Từ chối** một báo cáo bài viết thật sự **gỡ bài**: kế hoạch về `private` bằng đúng logic gỡ bài (thu hồi link chia sẻ, xóa lời giới thiệu), kế hoạch **không bị xóa**; câu trả lời có `postRemoved`, thông báo nói rõ bài đã được gỡ và ghi nhật ký `removePost`. **Duyệt** giữ bài nguyên vẹn. Bài đã riêng tư / đã xóa / không còn thì việc từ chối chỉ ghi quyết định (`postRemoved: false`). Hộp xác nhận của loại `post` mô tả đúng hậu quả.
- **Báo cáo trùng:** quy tắc giữ nguyên, **mỗi người một báo cáo cho mỗi bài, kể cả sau khi admin đã xử lý** (chỉ mục unique `(type, targetId, reporterId)`). Như vậy một người không thể báo cáo lặp lại để gây áp lực dù báo cáo trước đã được duyệt (bài được giữ); bài bị gỡ thì không còn gì để báo cáo. Người khác vẫn báo cáo được.
- **Bình luận bị báo cáo (`/admin/comment-moderation`, COMMUNITY-009):** xem danh sách bình luận bị báo cáo (lý do, số báo cáo, ghi chú của người báo cáo, không có danh tính), **ẩn / khôi phục** bình luận với ghi chú tùy chọn và hộp xác nhận, xem **lịch sử kiểm duyệt** từng bình luận, xuất PDF; nhật ký `hideComment` / `restoreComment`. Từ chối báo cáo bình luận ở trang Moderation cũng ẩn bình luận. Chi tiết ở mục COMMUNITY-009.
- **Chuyến đi (`/admin/trips`):** thêm cột **Cộng đồng** (bài viết / riêng tư, kèm số lượt thích và lưu của bài), bộ lọc theo chế độ hiển thị, và nút **Gỡ bài viết** (`POST /admin/trips/:id/unpublish`, idempotent, có hộp xác nhận, ghi `removePost`) cho những bài vi phạm mà chưa có báo cáo. Số thích / lưu lấy bằng hai truy vấn gộp cho cả danh sách.
- **Đánh giá địa điểm (`/admin/reviews`, mục mới "Đánh giá"):** bảng mọi review (nội dung, địa điểm, số sao, tác giả có link tới trang người dùng, ngày viết, "đã sửa"), tìm theo nội dung / tác giả / địa điểm, lọc theo địa điểm và số sao, **xóa review vi phạm** có hộp xác nhận (`GET /admin/reviews`, `DELETE /admin/reviews/:id`, ghi `deleteReview`); điểm trung bình của địa điểm tự cập nhật vì tính ở database. Ticket 006 vẫn không có quy trình duyệt review; đây chỉ là công cụ xem và xóa.
- **Tổng quan (`/admin/dashboard`) và Báo cáo (`/admin/reports`):** thêm số **bài viết cộng đồng** và **đánh giá địa điểm** (tổng + so với 30 ngày trước); báo cáo theo kỳ thêm **bài viết đã đăng** (theo `postedAt`) và **đánh giá mới**, có trong file PDF. Chuyển kế hoạch sang công khai bằng `PUT /visibility` cũng ghi `postedAt` (ngày đầu thành bài viết) nên được tính.
- **Người dùng (`/admin/users/:id`):** thêm mục **Cộng đồng** với số bài viết, đánh giá, người theo dõi và đang theo dõi của tài khoản (`community` trong `GET /admin/users/:id`).
- **Nhật ký hoạt động:** thêm hành động `removePost` và `deleteReview` (nhãn tiếng Việt / Anh).
- Like, Save và Follow **không cần trang quản trị riêng** (dữ liệu của chính từng người dùng, không có nội dung để kiểm duyệt); admin chỉ xem số liệu của chúng ở các mục trên.

### Xuất dữ liệu PDF và quản trị các tính năng trước COMMUNITY (Duplicate Trip đến Report Post)

- **Xuất PDF thay cho CSV** ở Người dùng (cả danh sách đã lọc và các dòng đã chọn), Nhật ký hoạt động (danh sách đã lọc) và Báo cáo (kỳ đang xem). Web gửi đúng bảng đang hiển thị (tiêu đề cột đã dịch, giá trị đã định dạng: ngày giờ, tiền, phần trăm, nhãn hành động / vai trò / trạng thái) tới `POST /admin/export/pdf` `{ title, subtitle?, columns[], rows[][], lang? }`; backend dựng PDF A4 ngang bằng `pdfkit` với font DejaVu Sans (có tiếng Việt), **lặp lại dòng tiêu đề ở mỗi trang**, dòng xen kẽ màu, số trang, ngày giờ xuất và số dòng, trả file đính kèm. Giới hạn: tối đa 2000 dòng, 16 cột, mỗi ô 300 ký tự, chỉ nhận chuỗi / số (loại khác hoặc dòng sai độ dài -> 400); chỉ admin (401 / 403 cho người khác). Lỗi tạo PDF hiện thông báo, không tải gì về. Mã CSV cũ đã được bỏ.
- **Link chia sẻ (Trip Sharing):** `GET /admin/trips` có thêm `shared`; trang Chuyến đi hiện "Đang bật link chia sẻ" và nút **Tắt link** (`DELETE /admin/trips/:id/share`, có hộp xác nhận, idempotent, link cũ ngừng hoạt động hẳn, ghi nhật ký `revokeShare`) cho trường hợp link bị chia sẻ lung tung. Kế hoạch được giữ cho chủ sở hữu.
- **Các công cụ AI (AI Recommend, Budget Estimate, Travel Preferences):** trang Trợ lý AI có thêm mục "Các công cụ AI khác" (`features` trong `GET /admin/ai`): số lượt gợi ý điểm đến, số kế hoạch tạo từ gợi ý, số ước tính ngân sách, số khoản chi đã ghi và số người đang theo dõi chi tiêu (chỉ số tổng, không xem nội dung chi tiêu) và số tài khoản đã đặt sở thích du lịch, cùng số danh sách chuẩn bị, số danh sách có gợi ý AI và số món đồ (TRIP-004: chỉ số tổng, danh sách là dữ liệu riêng tư nên admin không xem nội dung). Đề xuất chỉnh sửa / tạo lại ngày / tối ưu tuyến hết hạn sau 1 giờ nên không có số liệu bền để đếm.
- **Không cần trang quản trị riêng:** Duplicate Trip (bản sao là kế hoạch bình thường, đã có ở Chuyến đi và nhật ký `createTrip`), Favorite Trip, Trip Notes, Packing List (TRIP-004) và Travel Preferences (dữ liệu riêng tư của từng người dùng: admin không đọc nội dung, chỉ xem số liệu tổng), Export PDF của một kế hoạch (thao tác đọc của chủ sở hữu), Follow / Unfollow / Like / Save (xem ở mục cộng đồng phía trên).

### Quản lý người dùng

- **Danh sách:** thẻ thống kê (tổng, đang hoạt động, mới 30 ngày, bị khóa); tìm theo tên / tên đăng nhập / email (không phân biệt dấu); lọc theo vai trò, trạng thái, ngày đăng ký, hoạt động gần nhất; sắp xếp; chọn số dòng mỗi trang; chọn nhiều dòng và thao tác hàng loạt (khóa, mở khóa, xuất PDF); thêm người dùng.
- **Chi tiết:** hồ sơ, 5 thống kê (chuyến đi, chuyến đã xong, thử thách, điểm, cuộc chat AI) và 5 tab: Tổng quan, Kế hoạch chuyến đi, Thử thách & thành tích, Lịch sử hoạt động, Kiểm duyệt (lịch sử đình chỉ, ADMIN-006).
- **Thao tác:** sửa hồ sơ (họ tên, email, số điện thoại, ảnh), đổi vai trò, đình chỉ (bắt buộc nhập lý do, chọn thời hạn hoặc vô thời hạn; xem mục ADMIN-006), khôi phục, xóa. Không thể đổi / khóa / xóa chính mình; muốn khóa hoặc xóa một admin khác phải hạ vai trò trước.
- **Trạng thái tài khoản** (`User.isActive`): `active`, `notActive` (chưa xác minh email), `suspended` (admin đình chỉ, có hoặc không có `suspendedUntil`), `delete` (đã xóa). Tài khoản bị đình chỉ hoặc xóa không đăng nhập được (đình chỉ trả 403 `ACCOUNT_SUSPENDED` kèm lý do và ngày kết thúc), các phiên đang dùng bị đăng xuất, và biến mất khỏi bảng xếp hạng.

### Đồng bộ với app người dùng

Những gì admin quản lý được app người dùng đọc trực tiếp:

| Admin | App người dùng |
| --- | --- |
| Ảnh trượt và gợi ý điểm đến (`/admin/home`) | `GET /home` (công khai) → ảnh trượt và hàng "Có thể bạn sẽ thích?" ở Trang chủ; bấm gợi ý mở màn lên kế hoạch cho tỉnh đó; chưa có dữ liệu thì hiện dòng thông báo |
| Video (`/admin/videos`) | `GET /videos` (`?home=1`: chỉ video ở trang chủ) → màn Trang chủ và màn Video; chưa có video thì hiện dòng thông báo |
| Thông báo (`/admin/notifications`) | `GET /announcements` → màn Thông báo; số trên chuông ở Trang chủ là số thông báo chưa mở (trạng thái đã đọc lưu trên thiết bị) |
| Chuyến đi, bài đăng công khai (`/admin/trips`, `/admin/moderation`) | Trang chủ web có thêm 4 khối: "Chuyến đi của bạn" (`GET /trip-plan/get-trip`, tối đa 3 chuyến chưa kết thúc gần nhất, chưa có thì mời tạo kế hoạch), "Dành riêng cho bạn" (`GET /user/preferences`: hiện sở thích đã chọn + nút sang gợi ý AI, chưa chọn thì mời chọn sở thích), "Từ cộng đồng" (`GET /public-trip` trang 1, 3 bài mới nhất — bài admin gỡ / ẩn không còn hiện) và "Aloca giúp gì cho bạn?" (giới thiệu 4 tính năng). Hàng nút nhanh thêm Khám phá, Gợi ý AI, Đã lưu. Ô "Bạn muốn đi đâu?" gợi ý ngay khi gõ: tỉnh khớp (không dấu cũng được) mở trang điểm đến và đánh giá, "Lên kế hoạch đi …" mở form tạo kế hoạch, "Xem bài đăng về …" mở Khám phá (`/explore?q=`); Enter = lên kế hoạch. Thứ tự: chào → tìm kiếm → ảnh trượt → nút nhanh → (người chưa có kế hoạch: giới thiệu Aloca) → chuyến đi → dành cho bạn → gợi ý điểm đến → cộng đồng → video → xếp hạng → (người đã có kế hoạch: giới thiệu Aloca ở cuối). Mobile có cùng bố cục: khi đang gõ ở ô tìm kiếm, màn Trang chủ nhường chỗ cho danh sách gợi ý (tỉnh khớp → màn đánh giá điểm đến; "Xem bài đăng về …" mở tab Khám phá với từ khóa `q`). Không cần màn admin mới vì dữ liệu lấy từ các mục đã có |
| Cài đặt (`/admin/settings`) | `GET /settings` (công khai) |
| Báo cáo nội dung (người dùng gửi `POST /reports`) | hàng chờ ở `/admin/moderation` |
| Khóa / xóa / đổi vai trò | tác dụng ngay khi gọi API tiếp theo; bảng xếp hạng chỉ có người dùng thường đang hoạt động |

## Giao diện bài viết kiểu Facebook

Bài viết cộng đồng (Khám phá, Bài viết đã lưu) hiển thị như một bài đăng Facebook, một cột:

- **Đầu bài:** ảnh đại diện (hoặc chữ cái đầu), tên tác giả (mở trang cá nhân `/user/:id`), thời gian đăng dạng tương đối ("3 giờ trước", quá 1 tháng thì ghi ngày) và biểu tượng công khai. Backend gắn `author: {id, fullname, image}` vào thẻ bài (`postAuthorService`, một truy vấn cho cả trang) và vào `GET /public-trip/:id`; tài khoản không còn thì `author = null` (hiện "Du khách"). Không lộ `userId` nào khác.
- **Thân bài:** lời giới thiệu (dài hơn 180 ký tự thì cắt, có **Xem thêm**), ảnh bìa là kế hoạch (địa điểm, tên, ngày, chi phí) bấm để mở bài, hàng số lượt thích.
- **Thanh hành động:** Thích / Lưu (web thêm **Chia sẻ** = sao chép liên kết bài). Web: `PostCard`; mobile: `components/PostCard`. Văn bản qua i18n (`trips.postCard.*`, 6 ngôn ngữ).
- **Test:** backend `postAuthorService.test.js`, `integration/tripPost.test.js` (author); web `PostCard.test.tsx`, `lib/date.test.ts` (`timeAgo`); mobile `postCard.test.tsx`. Admin không cần quản lý thêm (bài vẫn gỡ/kiểm duyệt như trước).

### Ảnh thật và bình luận của bài viết

- **Ảnh đăng kèm (tối đa 5):** khi đăng bài, chủ bài chọn ảnh từ máy (web `SharePostDialog`, mobile `SharePostModal`); ảnh được tải lên qua `POST /upload/image` rồi gửi `images: [url]` cùng `POST /trip-plan/:id/post`. Backend chỉ nhận ảnh **do chính chủ bài tải lên** (kiểm tra GridFS `metadata.userId`), tự dựng lại URL theo máy chủ, từ chối link ngoài / ảnh người khác / quá 5 ảnh (400). Không gửi `images` thì giữ ảnh cũ, `[]` thì xóa hết; gỡ bài thì xóa ảnh khỏi bài (file vẫn là của chủ). Thẻ bài hiển thị ảnh kiểu Facebook (1 ảnh lớn, 2 ảnh song song, hoặc 1 lớn + hàng nhỏ), kế hoạch chuyến đi là dải thông tin bên dưới; bài không có ảnh vẫn hiện ảnh bìa gradient.
- **Bình luận:** `GET /public-trip/:id/comments` (không cần đăng nhập, `?page&limit`, cũ trước), `POST` `{content}` (đăng nhập, 1-500 ký tự, chỉ bài công khai), `DELETE /public-trip/:id/comments/:commentId` (người viết, **chủ bài** hoặc **admin**; người khác 403). Mỗi bình luận trả `author` (tên + ảnh) và `canDelete`, không lộ user id; thẻ bài có `commentsCount`. Web `CommentSection` (cũng ở trang `/trip/:id`), mobile `components/CommentSection`.
- **Admin:** admin xóa được mọi bình luận qua cùng API; việc admin gỡ bình luận của người khác được ghi vào nhật ký hoạt động (`removeComment`, mức cảnh báo, hiện trong trang Nhật ký).
- **Test:** backend `postCommentService.test.js`, `integration/postComment.test.js`, `tripPostService.test.js` (ảnh); web `CommentSection.test.tsx`, `PostCard.test.tsx`, `SharePostDialog.test.tsx` (ảnh), `PublicTripPagePost.test.tsx`; mobile `postCommentsPhotos.test.tsx`.

### Bình luận và thao tác bài viết kiểu Facebook

- **Đối tượng bài viết (`postAudience`):** `public` (mọi người) / `followers` (chỉ người theo dõi chủ bài) / `only_me` (chỉ mình tôi). Đặt khi đăng (`POST /trip-plan/:id/post` nhận `audience`) hoặc đổi riêng bằng `PUT /trip-plan/:id/post/audience`. Người không có quyền xem nhận 404 như bài không tồn tại; danh sách, tìm kiếm, đã lưu, like, bình luận đều lọc theo đối tượng (`postAccessService`). Bấm **biểu tượng thế giới** cạnh thời gian (chủ bài) hoặc menu **⋯** → *Chỉnh sửa đối tượng* để đổi.
- **Menu ⋯ của bài:** chủ bài: chỉnh sửa, đối tượng, xóa; người khác: lưu/bỏ lưu, sao chép liên kết (web), báo cáo. Chủ bài do server báo qua `mine`.
- **Bình luận:** trả lời (1 cấp), **reaction** (like, love, care, haha, wow, sad, angry; `POST /public-trip/:id/comments/:commentId/like` nhận `{type}`), sửa (chỉ người viết, hiện "Đã chỉnh sửa"), xóa (có hỏi lại), sắp xếp phù hợp nhất / mới nhất / cũ nhất. Web: rê chuột vào *Thích*; mobile: nhấn giữ *Thích*.
- **Admin:** admin vẫn gỡ được bài và bình luận; danh sách admin có cột đối tượng.
- **Test:** backend `postAccessService`, `postCommentService`, `postCommentRepository`, `integration/tripPost` + `postComment`; web `CommentSectionFacebook`, `PostMenu`, `tripsApiPosts`; mobile `postFacebook`; automation `community/postFacebook.cy.ts`.

### Cảm xúc (Like, Yêu thích, Thương thương, Haha, Wow, Buồn, Phẫn nộ)

- Giống Facebook: mỗi người có **một** cảm xúc cho mỗi bài, đổi cảm xúc thì thay thế cái cũ. Backend: `POST /public-trip/:id/like` nhận `{ type? }` (`like|love|care|haha|wow|sad|angry`, mặc định `like`, loại khác 400; gọi lại với loại khác thì đổi, vẫn idempotent), `DELETE` gỡ cảm xúc. Mọi câu trả lời và thẻ bài có thêm `reaction` (cảm xúc của người xem, `null` nếu chưa) và `reactions` (số lượng từng loại); `liked` / `likesCount` (tổng) giữ nguyên nên client cũ vẫn chạy, dòng cũ chưa có `type` tính là `like`.
- Web `LikeButton`: bấm là thích / gỡ, **rê chuột** (hoặc giữ lâu trên cảm ứng, hoặc phím ↑) mở thanh 7 cảm xúc, Esc đóng; nút hiện cảm xúc đã chọn, dòng thống kê hiện tối đa 3 biểu tượng nhiều nhất cạnh tổng. Mobile: chạm là thích / gỡ, **nhấn giữ** mở bảng 7 cảm xúc. Chữ qua i18n (`trips.reactions.*`, 6 ngôn ngữ).
- **Danh sách người đã thả cảm xúc** (như Facebook): `GET /public-trip/:id/reactions?type&page&limit` (không cần đăng nhập, chỉ bài công khai, mới nhất trước, có `reactions` đếm từng loại; người dùng đã xoá hiện `author: null`). Web `ReactionSummary`: **rê chuột** vào số lượt tương tác hiện danh sách tên (tối đa 10, kèm "và N người khác"), bấm mở hộp thoại đầy đủ có tab theo từng cảm xúc, "Xem thêm", thử lại khi lỗi. **Rê chuột vào từng biểu tượng** (vd. Haha) thì chỉ hiện những người đã chọn cảm xúc đó, bấm vào mở hộp thoại ở đúng tab. Mobile `ReactionsModal`: chạm vào từng biểu tượng (hoặc số lượng) mở bảng ở đúng tab.
- Test: backend `postLikeService`, `postReactionRepository`, `postLikeRepository`, `integration/postLike.test.js`; web `LikeButton.test.tsx`, `ReactionSummary.test.tsx`, `PostCard.test.tsx`; mobile `postCommentsPhotos.test.tsx`.

## Đa ngôn ngữ (i18n)

- **Ngôn ngữ giao diện**: vi, en, zh, ja, ko, fr (web `web/src/lib/i18n.ts`, mobile `mobile/src/i18n/index.ts`). Chọn bằng dropdown có cờ quốc gia (web: header; mobile: màn Tài khoản). Lựa chọn được lưu (`aloca.lang` / AsyncStorage). Ngôn ngữ ngoài vi/en được tải lười trên web.
- **Độ phủ bản dịch**: mobile 100% cho zh/ja/ko/fr; web 100% cho zh/ja/ko/fr, kể cả trang admin (`admin.*`, dịch bằng AI từ bản tiếng Anh, nên nên có người rà lại thuật ngữ).
- **Dịch sẵn mọi ngôn ngữ:** `npm run i18n:warm` (trong `backend`) dịch bằng AI toàn bộ văn bản web + mobile cho tất cả ngôn ngữ chưa đóng gói (~90) và lưu vào MongoDB, để người dùng chọn ngôn ngữ là có ngay, không phải chờ. Chạy lại được: bản dịch còn mới thì bỏ qua, lỗi / hết hạn mức thì chạy lại sau để làm nốt phần thiếu. Chỉ một vài ngôn ngữ: `npm run i18n:warm -- th id`; chỉ web: `-- --platform=web`. Test: `i18nService.test.js` (`warmAll`).
- **Key chưa dịch** tự hiện tiếng Anh (không hiện tiếng Việt). File ngôn ngữ mới chỉ cần là tập con của `en.json`; test `locales.test.ts` kiểm tra không có key lạ, không chuỗi rỗng, giữ nguyên `{{placeholder}}`.
- **Mọi ngôn ngữ khác (~90 ngôn ngữ, mỗi nước một cờ)**: dịch bằng AI theo yêu cầu. Lần đầu chọn một ngôn ngữ, client gọi `GET /i18n/:platform/:lang`; backend (`services/i18nService.js`) dịch bản tiếng Anh theo từng cụm 60 chuỗi, kiểm tra giữ nguyên `{{placeholder}}` (sai thì dùng tiếng Anh), lưu vào MongoDB (`Translation`) và dùng lại cho mọi người. Trong lúc chờ app hiện tiếng Anh, client hỏi lại mỗi 5 giây. Mobile lưu thêm một bản trên máy (dùng offline) và tự dịch theo ngôn ngữ của điện thoại. Admin: `GET /admin/translations`, `DELETE /admin/translations/:platform/:lang` (xóa bản dịch xấu, log `removeTranslation`). Danh sách mã ngôn ngữ ở `backend/src/utils/worldLanguages.js`, `web/src/lib/worldLanguages.ts`, `mobile/src/i18n/worldLanguages.ts`; bản sao tiếng Anh ở `backend/src/locales/*.en.json` (test báo lệch nếu quên cập nhật).
- **Thêm một ngôn ngữ đóng gói sẵn**: tạo `locales/<mã>.json`, thêm vào `languages` (+ `lazyLocales` trên web, + `Flag.tsx` cho cờ), mobile thêm vào `LANGUAGES`/`resources`.
- **AI trả lời theo ngôn ngữ người dùng (mọi ngôn ngữ)**: client gửi `Accept-Language` = ngôn ngữ đang dùng; backend (`utils/requestLanguage.js`) đưa vào prompt gợi ý điểm đến, tạo/sửa lịch trình, tạo lại một ngày, ước tính ngân sách; chat AI có system instruction "trả lời đúng ngôn ngữ của tin nhắn người dùng".
- **PDF**: nhãn vi/en/fr; zh/ja/ko dùng nhãn tiếng Anh (font DejaVu không có chữ CJK).
- Ngày/giờ/số dùng `intlLocale()` theo ngôn ngữ.

## Kiểm thử (unit test)

Cả hai thư mục dùng [Vitest](https://vitest.dev). Không cần MongoDB, Gemini, HERE hay Gmail: database và dịch vụ ngoài đều được mock.
**Mọi file nguồn đều có test**, và toàn bộ test nằm trong thư mục `__tests__`.

```bash
cd backend
yarn test              # chạy một lần
yarn test:watch        # chạy lại khi sửa code
yarn test:coverage     # kèm báo cáo coverage (backend/coverage/index.html)
yarn lint
```

```bash
cd web
npm test
npm run test:watch
npm run test:coverage  # web/coverage/index.html
npm run lint
npm run typecheck
```

### Backend — `backend/__tests__/`

```
__tests__/
├── helpers/http.js        req / res giả, chạy middleware & controller
├── helpers/mongoose.js    query Mongoose giả (select / sort / limit / lean)
├── unit/
│   ├── config/            env (giá trị mặc định, MODEL_FALLBACKS...), db (kết nối, thử lại, giải thích lỗi Atlas)
│   ├── controllers/       từng controller (cả admin và content): lấy đúng dữ liệu từ req, gọi service, trả 200 / chuyển lỗi
│   ├── middleware/        auth (token hết hạn → cấp lại, cập nhật lastActiveAt), requireRole, ownership, logActivity, errorHandler
│   ├── models/            schema: trường bắt buộc, giá trị mặc định, enum role, hook pre-save
│   ├── repositories/      câu truy vấn Mongoose (lọc kế hoạch đã xoá, chủ sở hữu, sort, aggregate xếp hạng chỉ gồm người dùng thường), GridFS, truy vấn của admin / nội dung
│   ├── seed/              seedAdmin, seedSampleData, lệnh `npm run seed`
│   ├── services/          toàn bộ nghiệp vụ (đăng ký/đăng nhập, chat AI, sinh/lưu kế hoạch, thử thách, ảnh, quản lý người dùng, số liệu admin, video / thông báo / cài đặt, nhật ký)
│   ├── utils/             JWT, Gemini + model dự phòng, nhận dạng ảnh, geocode, mailer...
│   └── server.test.js
└── integration/           gọi HTTP thật vào Express app bằng supertest (route, token, phân quyền,
                           upload ảnh, CORS, log, định dạng lỗi JSON), chỉ mock tầng repository
```

Biến môi trường dùng khi test nằm trong `vitest.config.js` (không đọc giá trị thật từ `.env`).

### Web — `web/src/__tests__/` (cùng cấu trúc với `src/`)

```
src/__tests__/
├── setup.ts               jest-dom, i18n, dọn DOM / localStorage / toast sau mỗi test; mock sẵn API admin
├── fixtures/admin/        dữ liệu mẫu của API admin (chỉ dùng trong test) + mockAdminApi()
├── utils/render.tsx       renderWithProviders (React Query + router + toast), lỗi axios giả
├── app/                   router: URL → màn hình, chặn khi chưa đăng nhập, chuyển hướng
├── components/            layout (MainLayout, AssistantLayout, BackHeader, LanguageSwitcher), UI
├── features/
│   ├── api/, hooks/       các API và hook React Query của từng tính năng (cả API admin)
│   ├── auth/              trang đăng nhập / đăng ký / quên mật khẩu (quên mật khẩu gửi link đặt lại qua email, không còn mã OTP), session, validation
│   ├── assistant/         trang chat, lịch sử trò chuyện, chatCache
│   ├── trips/             danh sách, tạo, sinh bằng AI, chi tiết + chụp ảnh thử thách, bản đồ, kiểm tra vị trí
│   ├── home/, profile/, ranking/, data/
│   ├── admin/             layout, trang danh sách, người dùng (lọc, chọn nhiều, dialog, xuất PDF), các trang còn lại, dữ liệu mẫu
├── lib/                   apiClient + interceptor, upload (nén ảnh), location, date, text, config, i18n
├── locales/               vi.json / en.json cùng key; mọi key dùng trong code đều có bản dịch
└── main.test.tsx
```

Page được test như người dùng thật (Testing Library): gõ, bấm, xem thông báo, kiểm tra trang chuyển tới đâu; API được mock.

### Ngưỡng coverage

CI fail nếu coverage thấp hơn **95%** (statements, branches, functions, lines), tính trên **toàn bộ** mã nguồn.
Lần chạy gần nhất: backend 537 test, 99,7% statements / 96,7% branches / 100% functions; web 736 test, 99,2% statements / 96,5% branches / 97,7% functions.

## Kiểm thử tự động (automation test) — `automation/`

Khác unit test (nằm trong từng project), automation test chạy sản phẩm hoàn chỉnh từ bên ngoài. Mỗi thư mục con là một project riêng, có `package.json` và công cụ riêng, nên app không phải cài thêm thư viện test.

| Thư mục | Kiểm thử | Công cụ | Trạng thái |
|---|---|---|---|
| [`automation/web`](automation/web/README.md) | web app trong trình duyệt, backend được mock | Cypress | xong: mọi màn hình, mọi feature |
| [`automation/backend`](automation/backend/README.md) | REST API trên MongoDB thật (trong bộ nhớ), AI / email / bản đồ / thời tiết / tỷ giá được giả lập | Cypress (`cy.request`) | xong: gồm `travel-assistant.cy.ts` (AI-008), `disruption.cy.ts` (AI-009), `foodIntelligence.cy.ts` (AI-010) |
| `automation/mobile` | app React Native | chưa chọn (Maestro / Detox) | chưa làm |

```powershell
cd automation\web
npm install        # một lần (và npm install trong web\ — app được test)
npm run cypress:run   # build app, chạy server, chạy toàn bộ spec (không hiện cửa sổ)
```

Chi tiết lệnh, cách tổ chức và cách viết test mới: [`automation/web/README.md`](automation/web/README.md).

## CI/CD (GitHub Actions)

```
PR / push dev ──► CI ─┬─ backend: lint → test + coverage gate
                      ├─ web: lint → typecheck → test + coverage gate → build
                      ├─ docker: build thử 2 image
                      └─ npm audit (chỉ báo cáo)
push main / tag v* ─► CD: CI ─► build & push image lên GHCR ─► deploy server (SSH) ─► health check / rollback
```

| Workflow | Khi nào | Làm gì |
| --- | --- | --- |
| `ci.yml` | PR vào `main`/`dev`, push `dev` | lint, typecheck, test (coverage gate), build web, build thử Docker, audit |
| `cd.yml` | push `main`, tag `v*.*.*`, chạy tay | chạy lại CI → image `ghcr.io/<owner>/tripplan-backend` và `-web` (tag `sha-xxxxxxx`, `latest`, version) kèm SBOM/provenance → deploy |
| `codeql.yml` | PR, push, mỗi thứ Hai | quét bảo mật mã nguồn (Security → Code scanning) |
| `dependency-review.yml` | PR | chặn PR thêm thư viện có lỗ hổng high/critical |

**Nên bật trên GitHub:** Settings → Branches → bảo vệ `main` (và `dev`): bắt buộc PR, bắt buộc các check `Backend · lint & test`, `Web · lint, typecheck, test & build`, `Docker · backend`, `Docker · web`.

### Docker

```bash
docker compose up --build   # backend :8080, web :80 — cần backend/.env
```

- `backend/Dockerfile`: Node 22, chỉ cài dependency runtime (`yarn workspaces focus --production`), chạy bằng user `node`, healthcheck `GET /health`.
- `web/Dockerfile`: build Vite rồi phục vụ bằng nginx (không chạy root, cổng 8080 trong container), SPA fallback, cache `/assets/` 1 năm, header bảo mật. `VITE_API_URL` được gắn lúc build.

### Bật deploy tự động

Job deploy chỉ chạy khi có biến `DEPLOY_HOST`. Trên server (vd. EC2 Ubuntu): cài Docker + compose plugin, tạo `~/tripplan/backend/.env` (từ `backend/.env.example`). Rồi trong GitHub → Settings → Secrets and variables → Actions:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Variable | `DEPLOY_HOST` | IP / domain của server |
| Variable | `DEPLOY_USER` | user SSH (mặc định `ubuntu`) |
| Variable | `DEPLOY_PATH` | thư mục trên server (mặc định `tripplan`, tính từ home) |
| Variable | `VITE_API_URL` | URL backend mà web gọi, vd. `https://api.example.com` |
| Variable | `PUBLIC_API_URL` / `PUBLIC_WEB_URL` | (tuỳ chọn) để smoke test `/health` và hiện link trên GitHub |
| Secret | `DEPLOY_SSH_KEY` | private key SSH dành riêng cho deploy |
| Secret | `DEPLOY_KNOWN_HOSTS` | kết quả `ssh-keyscan <DEPLOY_HOST>` (chống giả mạo server) |
| Secret | `GHCR_READ_TOKEN` | (nếu package GHCR để private) PAT quyền `read:packages` |

Có thể thêm *required reviewers* cho environment `production` để mỗi lần deploy phải duyệt tay.
`deploy/deploy.sh` pull image theo commit, đợi cả 2 container `healthy`, nếu không thì tự quay về bản trước.
Muốn rollback tay: mở lần chạy CD cũ trên tab Actions → *Re-run all jobs*.

## Backend — `backend/src`

```
server.js        khởi động: kết nối DB + listen
app.js           express app: json, cors, morgan, routes, errorHandler
config/          env.js (đọc .env một chỗ), db.js (kết nối MongoDB)
routes/          Express router — mỗi route ghi rõ quyền cần có ngay tại dòng đó
controllers/     lớp HTTP mỏng: lấy req -> gọi service -> trả JSON
services/        logic nghiệp vụ (đăng ký/đăng nhập, gọi Gemini, lưu kế hoạch, cộng điểm thử thách,
                 adminService: người dùng + số liệu, contentService: video / thông báo / cài đặt / báo cáo nội dung, activityLogService)
repositories/    toàn bộ truy vấn Mongoose
models/          schema Mongoose (User, TripPlan, TripDay, Challenge, UserChallengeProgress, ChatAi, Question, Response, Notification,
                 ActivityLog, Announcement, ContentReport, Setting, Showcase, Video, FavoriteTrip, TripNote, TripMember, TripChange, TripExpense, TripBudgetEstimate, TripAiProposal, PackingList, PackingItem, Follow, PostLike, SavedPost, DestinationReview, DestinationView, SearchHistory, RolePermission, TravelConversation, TravelMessage, TravelAssistantUsage, TravelAssistantSettings, TravelDisruption, RecoverySuggestion, RecoveryHistory, DisruptionAssistantSettings, DisruptionAssistantUsage)
middleware/      auth (JWT + tự cấp lại access token), requireRole, requirePermission (quyền admin có thể tắt cho user), ownership (chủ sở hữu trip/chat/challenge), logActivity (ghi nhật ký), errorHandler
seed/            seedAdmin, seedSampleData, index.js (chạy bằng npm run seed / seed:sample)
utils/           jwt, mailer, gemini, geocode (HERE), HttpError, asyncHandler, ...
```

Đường dẫn API giữ nguyên như cũ. Tên model Mongoose (`Tripplan`, `UserChallengProgress`) cũng giữ nguyên để dùng đúng collection có sẵn.

### Phân quyền

Role là chuỗi trên User: `user` (mặc định) hoặc `admin`.


| Route | Quyền |
| --- | --- |
| `/auth/*` | public |
| `GET /rankings/*` | public (chỉ người dùng thường đang hoạt động) |
| `GET /home`, `GET /videos`, `GET /settings` | public |
| `GET /announcements`, `POST /reports` | user, admin |
| `/admin/*` | **admin** |
| `POST /user/profile` | user, admin |
| `GET /user/:id/followers`, `GET /user/:id/following`, `GET /user/:id/posts` | user, admin; danh sách người theo dõi / đang theo dõi / bài công khai của một tài khoản (:id hoặc me) |
| `GET /user/search` | user, admin; tìm người theo tên (q ≥ 2 ký tự), không trả dữ liệu riêng |
| `GET /user/:id/profile`, `POST|DELETE /user/:id/follow` | user, admin; theo dõi bằng chính tài khoản đăng nhập (không tự theo dõi mình) |
| `POST /user/:id` (xoá tài khoản) | user: chỉ tài khoản của mình · admin: bất kỳ `:id` |
| `/chat/*` | user, admin (+ quyền `chatAi`, admin có thể tắt cho user); `/:id` phải là cuộc trò chuyện của mình |
| `/trip-plan/*` | user, admin; `/:id` phải là kế hoạch của mình |
| `POST /destinations/recommend`, `GET|PATCH|DELETE /destinations/history[/:id]` | user, admin; chỉ đọc / sửa / xóa gợi ý của chính mình (người khác 404) |
| `POST /trip-plan/:id/places` | user, admin; `:id` phải là kế hoạch của mình (thêm một địa điểm vào một ngày) |
| `GET /public-trip` (kể cả `?q=` tìm kiếm), `GET /public-trip/:id`, `GET /shared/:token`, `GET /destination-reviews` | public, chỉ đọc |
| `POST|PUT|DELETE /destination-reviews[/:id]` | user, admin; sửa / xóa chỉ với review của chính mình (người khác 403) |
| `GET|POST|DELETE /trip-plan/:id/post` | user, admin; `:id` phải là kế hoạch của mình (chia sẻ / gỡ bài viết) |
| `POST /public-trip/:id/report` | user, admin; không báo cáo được bài của mình, mỗi người một báo cáo cho mỗi bài |
| `POST /public-trip/:id/copy`, `POST|DELETE /public-trip/:id/like` | user, admin; like / unlike bằng chính tài khoản đăng nhập (bài riêng tư / đã xóa -> 404) |
| `POST|DELETE /public-trip/:id/save`, `GET /user/saved-posts` | user, admin; lưu / bỏ lưu bằng chính tài khoản đăng nhập, danh sách đã lưu **riêng tư** (không có tham số user id, người khác không xem được) |
| `/challenge/*` | user, admin; `chaId` phải thuộc kế hoạch của mình |
| `POST|GET /trips/:id/disruptions`, `/disruptions/:id/*` | user, admin (+ quyền `planTrips`); chủ chuyến hoặc thành viên `edit` mới ghi được, `view` chỉ đọc, người khác 404 (AI-009) |
| `/food-intelligence/*` | user, admin (+ quyền `planTrips`); dữ liệu chỉ của chính người dùng, người khác 404 (AI-010) |
| `/landmark-recognition/*` | user, admin (+ quyền `planTrips`); ảnh, lịch sử và bộ sưu tập chỉ của chính người dùng (AI-014) |
| `/language-coach/*` | user, admin (+ quyền `planTrips`); buổi luyện chỉ của chính người dùng (AI-013) |
| `/cultural-intelligence/*` | user, admin (+ quyền `planTrips`); cẩm nang và câu hỏi chỉ của chính người dùng (AI-012) |
| `/accessibility/*` | user, admin (+ quyền `planTrips`); sở thích và đánh giá chỉ của chính người dùng (AI-011) |

### Sao chép chuyến đi (Duplicate Trip)

`POST /trip-plan/:id/duplicate` (user, admin; `:id` phải là kế hoạch của mình) tạo bản sao của một kế hoạch.

- Trả 201 `{ message, tripId, nameTrip }`. Kế hoạch không tồn tại, của người khác hoặc `:id` không hợp lệ trả 404; không có token trả 401.
- Sao chép thông tin cơ bản (địa điểm, ngày đi/về, chi phí), các ngày và thử thách (địa điểm, toạ độ, điểm). Mọi bản ghi đều có ID mới, người gọi là chủ sở hữu, tiến độ thử thách bắt đầu lại (chưa hoàn thành, không chép ảnh check-in).
- Kế hoạch gốc chỉ được đọc, không bị thay đổi.
- Tên bản sao là `<tên> (bản sao)`, nếu trùng thì `(bản sao 2)`, `(bản sao 3)`... Nếu lỗi giữa chừng, bản sao dở dang bị xoá mềm và lỗi được trả về.
- Ghi nhật ký hoạt động với action `createTrip`.
- Web (`TripListPage`) và mobile (tab "Kế hoạch") có nút sao chép cạnh nút xoá, kèm thông báo thành công / thất bại.

### Chuyến đi yêu thích (Favorite Trip)

Quan hệ yêu thích lưu ở collection riêng `favoritetrips` (`userId`, `tripId`, `createdAt`) với unique index `(userId, tripId)`, nên không có dữ liệu trùng và danh sách thuộc về từng tài khoản.

| Endpoint | Mô tả |
|---|---|
| `GET /trip-plan/favorites` | Danh sách yêu thích của tài khoản đang đăng nhập (mới nhất trước). Chuyến đi đã xoá bị loại khỏi danh sách |
| `POST /trip-plan/:id/favorite` | Thêm yêu thích (idempotent, gọi lại không tạo bản ghi mới). `:id` phải là kế hoạch của mình, nếu không trả 404 |
| `DELETE /trip-plan/:id/favorite` | Bỏ yêu thích. Chỉ xoá bản ghi của chính người gọi; vẫn dùng được khi chuyến đi đã bị xoá |

- Không có token trả 401; `:id` không hợp lệ trả 404.
- Web (`TripListPage`: tab "Yêu thích", nút trái tim; `TripDetailPage`: nút trái tim) và mobile (tab "Kế hoạch": tab "Yêu thích", nút trái tim) cập nhật ngay khi thao tác, hoàn tác nếu lỗi, và có trạng thái loading / rỗng / lỗi.
- Không bao gồm Favorite Destination.

### Xuất lịch trình PDF (Export Trip to PDF)

`GET /trip-plan/:id/export-pdf?lang=vi|en` (user, admin; `:id` phải là kế hoạch của mình) trả file PDF của kế hoạch.

- Trả 200 `application/pdf`, `Content-Disposition: attachment` với tên file `<tên chuyến đi>.pdf` (ký tự không hợp lệ bị thay bằng khoảng trắng). Kế hoạch không tồn tại, của người khác, đã xoá hoặc `:id` không hợp lệ trả 404 (cùng middleware `ownTrip`); không có token trả 401.
- Nội dung: tên, địa điểm, ngày đi/về, tổng chi phí; từng ngày (tiêu đề, thứ/ngày, chi phí) với các hoạt động đánh số theo thứ tự lưu và địa điểm. Chuyến đi chưa có lịch trình hoặc ngày chưa có hoạt động vẫn xuất được, kèm dòng thông báo. Có số trang, khổ A4 để in.
- Dùng lại `getTripDetail`, chỉ đọc, không ghi gì vào database. PDF tạo bằng `pdfkit`, font DejaVu Sans (gói `dejavu-fonts-ttf`) để hiển thị tiếng Việt.
- Web: nút "Xuất PDF" ở trang chi tiết chuyến đi (tải file theo ngôn ngữ đang chọn). Mobile: nút "Xuất PDF" ở màn chi tiết, tải file kèm token bằng `react-native-blob-util` rồi mở bằng trình xem PDF của hệ thống (cần build lại app; iOS cần `pod install`). Chưa làm chia sẻ PDF hay đồng bộ file.

### Chia sẻ chuyến đi (Trip Sharing)

| Endpoint | Mô tả |
| --- | --- |
| `GET /trip-plan/:id/share` | Trạng thái chia sẻ (`isShared`, `permission`, `shareToken`, `sharedAt`). Chỉ chủ sở hữu (`ownTrip`, người khác 404, không token 401) |
| `POST /trip-plan/:id/share` | Bật chia sẻ, tạo link. Idempotent: đang bật thì trả lại cùng link |
| `DELETE /trip-plan/:id/share` | Tắt chia sẻ: xoá token, link cũ vô hiệu vĩnh viễn (bật lại sẽ ra link mới) |
| `GET /shared/:token` | **Công khai** (không cần đăng nhập, có rate limit), chỉ đọc. Token sai, không tồn tại, đã thu hồi hoặc chuyến đi đã xoá đều trả cùng một 404 |

- Token là 32 byte ngẫu nhiên (`crypto.randomBytes`, base64url 43 ký tự), không đoán được; sai định dạng bị từ chối trước khi chạm database. Phản hồi công khai `Cache-Control: no-store`.
- Quyền hiện có: `view` (chỉ xem). Link không có route ghi nào; sửa/xoá vẫn đòi đăng nhập + `ownTrip`. Không có cộng tác chỉnh sửa.
- Người xem link chỉ thấy kế hoạch (tên, địa điểm, ngày, chi phí, hoạt động) qua whitelist trường. Không lộ `userId`/thông tin chủ, tiến độ hoàn thành, ảnh check-in hay cấu hình chia sẻ.
- Web: nút "Chia sẻ" ở trang chi tiết (bật/tắt, trạng thái, sao chép link) và trang công khai `/shared/:token`.
- Mobile: nút chia sẻ ở màn chi tiết chuyến đi (bật/tắt, trạng thái, gửi/sao chép link qua share sheet của hệ thống). Link mở trang web, nên đặt `WEB_URL` (địa chỉ web) ở backend để API trả sẵn `shareUrl` đầy đủ; nếu để trống, mobile dùng tạm địa chỉ API.

### Chế độ hiển thị và khám phá (Trip Visibility)

Mỗi kế hoạch có `visibility`: `private` (mặc định, chỉ chủ sở hữu) hoặc `public` (ai cũng đọc được, chỉ đọc).

| Endpoint | Mô tả |
| --- | --- |
| `GET /trip-plan/:id/visibility` | Trạng thái hiện tại. Chỉ chủ sở hữu (`ownTrip`) |
| `PUT /trip-plan/:id/visibility` | `{ visibility: "public" \| "private" }`. Chỉ chủ sở hữu |
| `GET /public-trip?q&page&limit` | **Công khai**, danh sách thẻ kế hoạch công khai (tối đa 50 mỗi trang; `q` tìm theo tên / địa điểm / lời giới thiệu, xem Search Posts), mỗi thẻ có `likesCount` và `liked` (`liked` chỉ đúng khi gửi token hợp lệ) |
| `GET /public-trip/:id` | **Công khai**, chỉ đọc, kèm `likesCount` và `liked`. Kế hoạch riêng tư / đã xoá / không tồn tại đều trả 404 |
| `POST /public-trip/:id/copy` | user, admin: lưu bản sao riêng của một kế hoạch công khai (ghi nhật ký `createTrip`) |
| `POST /public-trip/:id/like`, `DELETE /public-trip/:id/like` | user, admin: thích / bỏ thích một bài công khai (idempotent, không trùng). Xem mục Like Post |
| `POST /public-trip/:id/save`, `DELETE /public-trip/:id/save` | user, admin: lưu / bỏ lưu một bài công khai để xem lại sau (idempotent, không trùng). Xem mục Save Post |
| `GET /user/saved-posts?page&limit` | user, admin: danh sách bài đã lưu **của chính mình**, mới lưu trước. Xem mục Save Post |

- Người xem chỉ thấy kế hoạch (qua whitelist trường): không thấy chủ sở hữu, tiến độ, ảnh check-in hay ghi chú.
- Web: nút đổi chế độ ở trang chi tiết, mục "Khám phá" trên thanh điều hướng chính, giữa Trợ lý và Xếp hạng (`/explore`; địa chỉ cũ `/assistant/explore` tự chuyển sang), và trang `/trip/:id`. Mobile: nút ở màn chi tiết, tab "Khám phá" (giữa Trợ lý và Xếp hạng) là danh sách kế hoạch công khai.

### Ghi chú cá nhân (Trip Notes)

Collection `tripnotes` (`tripId`, `userId`, `content` tối đa 2000 ký tự, tối đa 50 ghi chú mỗi chuyến đi).

| Endpoint | Mô tả |
| --- | --- |
| `GET /trip-plan/:id/notes` | Ghi chú của chính người gọi (mới nhất trước) |
| `POST /trip-plan/:id/notes` | `{ content }` |
| `PUT /trip-plan/:id/notes/:noteId` | `{ content }`, chỉ ghi chú của mình |
| `DELETE /trip-plan/:id/notes/:noteId` | Chỉ ghi chú của mình |

- Cần là chủ sở hữu kế hoạch (`ownTrip`) và chủ sở hữu ghi chú (`ownNote`). Ghi chú không bị sao chép theo kế hoạch và không bao giờ có trong chế độ xem chia sẻ / công khai.

### Theo dõi chi tiêu (Expense Tracker & AI Budget, AI-007)

Ghi lại **số tiền thực chi** trong từng chuyến đi và so với ngân sách AI đã ước tính. Hai thứ là hai model riêng: `TripBudgetEstimate` (dự báo của AI, `isEstimate: true`, giữ nguyên như cũ) và `TripExpense` (số tiền thật). Thêm / sửa / xóa chi tiêu **không bao giờ ghi vào ngân sách AI** và không đổi chi phí dự kiến của chuyến đi.

Collection `tripexpenses`: `tripId`, `userId`, `name` (tối đa 120 ký tự), `amount` (số nguyên VND, 1 đến 100 tỷ), `category`, `date` (ngày, lưu 00:00 UTC, trả về `yyyy-mm-dd`), `location` (tùy chọn, tối đa 200), `note` (tùy chọn, tối đa 500). Tối đa 1000 khoản mỗi chuyến đi.

Danh mục: `transport` (Transportation), `accommodation`, `food`, `activities`, `shopping`, `other`. Ngân sách AI không có `shopping`, nên khi so sánh, mua sắm được tính vào nhóm `other` của ngân sách.

| Endpoint | Mô tả |
| --- | --- |
| `GET /trip-plan/:id/expenses?from&to&category` | Chi tiêu của chính người gọi, ngày mới trước, kèm `total` của danh sách đã lọc. `from` / `to` là `yyyy-mm-dd` (gồm cả hai ngày), `category` một trong sáu danh mục; sai trả 400 |
| `GET /trip-plan/:id/expenses/summary` | So với ngân sách AI (chỉ đọc): `total`, `budget` (`null` nếu chưa ước tính), `remaining` (âm = vượt), `percentUsed`, `status` (`none` / `ok` / `near` từ 80% / `over`), `comparison` theo 5 nhóm ngân sách (`budget`, `spent`, `remaining`, `over`), `byCategory` (6 danh mục), `byDay` |
| `POST /trip-plan/:id/expenses` | `{ name, amount, category, date, location?, note? }` |
| `PUT /trip-plan/:id/expenses/:expenseId` | Cùng body với POST, chỉ khoản chi của mình |
| `DELETE /trip-plan/:id/expenses/:expenseId` | Chỉ khoản chi của mình |
| `GET /trip-plan/:id/expenses/export-pdf?lang` | Báo cáo PDF: tổng chi, ngân sách AI, còn lại / vượt, theo danh mục, so sánh, danh sách theo ngày (đúng quy ước xuất PDF của `export-pdf`: font DejaVu, `vi` / `en` / `fr`, ngôn ngữ CJK dùng nhãn tiếng Anh) |

- Quyền: chủ sở hữu chuyến đi (`ownTrip`) và chủ sở hữu khoản chi (`ownExpense`); người khác nhận 404 và không ghi gì. Không có chia sẻ để cùng chỉnh sửa. Chi tiêu không bị sao chép theo kế hoạch và không bao giờ có trong chế độ xem chia sẻ / công khai.
- Số tiền phải là **số** (chuỗi, `NaN`, <= 0 hoặc quá lớn trả 400), ngày phải là ngày có thật `yyyy-mm-dd` trong năm 2000 đến 2100, danh mục phải nằm trong danh sách, văn bản vượt giới hạn trả 400. Chỉ đọc các trường đã biết (không thể gửi `userId` / `tripId` giả).
- **Trang tổng quan ngân sách** (web `BudgetOverviewPage`, route `/assistant/trips/:idTrip/budget`; mobile màn hình `TripBudget`): tổng đã chi, ngân sách AI (gắn nhãn *Ước tính*), còn lại / vượt, thanh % đã dùng, cảnh báo khi dùng từ 80% và khi vượt ngân sách, biểu đồ chi tiêu theo danh mục, biểu đồ ngân sách so với thực chi theo nhóm (thanh CSS, không thêm thư viện) và nút xuất báo cáo PDF. Chỉ đọc; dùng `GET .../expenses/summary`.
- **Web (`TripExpenses`) và mobile (`TripExpenses`):** thẻ "Theo dõi chi tiêu" ở chi tiết chuyến đi (quản lý chi tiêu): tóm tắt ngắn (đã chi, ngân sách AI, còn lại, cảnh báo) kèm liên kết sang trang tổng quan, bộ lọc ngày + danh mục (`DropdownSelect` / `DropdownInput`), danh sách nhóm theo ngày, form thêm / sửa (chọn ngày bằng `DatePicker`), xác nhận xóa bằng `ConfirmModal` và nút xuất báo cáo PDF.
- **Quản trị:** chi tiêu là dữ liệu riêng tư của từng người nên admin **không xem nội dung từng khoản chi**; trang Trợ lý AI chỉ có thêm hai số tổng trong `features` của `GET /admin/ai`: `expensesTracked` (số khoản chi đã ghi) và `expenseTrackers` (số người dùng đang ghi chi tiêu). Khi chuyến đi bị xóa (kể cả bởi admin) chi tiêu không còn truy cập được vì mọi route đều qua `ownTrip`.

### Chỉnh sửa lịch trình bằng AI (AI Itinerary Editing)

Người dùng mô tả thay đổi bằng lời, AI **đề xuất** lịch trình mới, người dùng xem trước rồi mới Chấp nhận hoặc Từ chối.

| Endpoint | Mô tả |
| --- | --- |
| `POST /trip-plan/:id/ai-edit` | `{ instruction }` (tối đa 500 ký tự). Trả `{ proposal: { id, days } }`, **không ghi gì** vào lịch trình |
| `POST /trip-plan/:id/ai-edit/apply` | `{ proposalId }`. Lưu đề xuất **do server giữ**, không bao giờ lưu dữ liệu client gửi lên |
| `DELETE /trip-plan/:id/ai-edit/:proposalId` | Từ chối: server quên đề xuất |

- Đề xuất được kiểm tra chặt (đúng số ngày, mỗi ngày 1-10 hoạt động, chi phí >= 0); AI trả sai trả 502 `AI_INVALID_RESPONSE`, AI ngừng hoạt động trả 503. Lịch trình cũ luôn giữ nguyên khi có lỗi.
- Đề xuất lưu ở `TripAiProposal` và tự xoá sau 1 giờ (TTL). Địa điểm đã hoàn thành (đã có ảnh, điểm) không bao giờ bị AI bỏ: được đặt lại và đánh dấu `kept`.
- Chấp nhận giữ nguyên thử thách của địa điểm còn lại (giữ tiến độ), tạo thử thách mới cho địa điểm mới, xoá địa điểm bị bỏ và cập nhật tổng chi phí.

### Lập kế hoạch đi nước ngoài (Trips Abroad)

Trước đây form tạo kế hoạch chỉ nhận 63 tỉnh của Việt Nam nên một câu trả lời của chat AI về nước ngoài ("Lịch trình Tokyo 5 ngày") không chuyển được sang kế hoạch (không tìm được điểm đến, form báo lỗi, địa điểm không có toạ độ). Nay điểm đến có thể là **tỉnh trong nước, một quốc gia hoặc một thành phố nước ngoài**.

- **Form tạo kế hoạch (web `ProvinceField`, mobile `DropdownInput`):** vẫn gợi ý khi gõ (63 tỉnh, rồi các điểm đến nước ngoài phổ biến có nhãn "Nước ngoài": `web/src/features/trips/data/abroad.ts`, `mobile/src/lib/abroad.ts`), nhưng danh sách chỉ là gợi ý: **mọi điểm đến 2-100 ký tự đều hợp lệ** (ví dụ "Hallstatt, Áo"). Lỗi: `errorProvince` (rỗng / dưới 2 ký tự), `errorDestinationLong` (trên 100 ký tự). Trang Gợi ý điểm đến (AI-002) vẫn chỉ trong nước (`domesticOnly`).
- **Từ chat sang kế hoạch (`extractTripHints`):** nhận cả tên nước / thành phố nước ngoài (Tokyo, Nhật Bản, Singapore, Paris...) và cách viết khác (Japan, South Korea, Hong Kong, "Nước Pháp"...). Các tên trùng từ thường ngày sau khi bỏ dấu ("Anh", "Mỹ", "Ý", "Úc", "Lào", "Đức", "Pháp", "Séc") có trong danh sách để chọn nhưng **không tự đoán** từ câu chat (chỉ nhận khi viết "Nước Pháp", "Hoa Kỳ"...). Nhắc tới nhiều nơi thì lấy nơi nhắc đầu tiên.
- **Backend:** prompt tạo kế hoạch, sửa kế hoạch bằng AI và tạo lại một ngày (`backend/src/utils/tripPromptRules.js`) không còn ép địa điểm "tiếng Việt": ở nước ngoài `name_location` là tên gốc / quốc tế dễ tìm trên bản đồ, `province` là "thành phố, quốc gia", chi phí luôn tính bằng VND. Một chuyến là **trong nước** khi `location` đúng tên một tỉnh (hoặc trống, như các chuyến đầu tiên), còn lại là **nước ngoài** (`isDomesticLocation`, `utils/provinces.js`).
- **Tra toạ độ (`getLocationFromNameLocation(name, province, domestic = true)`):** chuyến trong nước giữ nguyên giới hạn Việt Nam (HERE `politicalView=VNM`, OSM `countrycodes=vn`); chuyến nước ngoài **không giới hạn / không lệch về Việt Nam**, nên địa điểm có toạ độ, hiện trên bản đồ, tối ưu tuyến đường và check-in được. Dùng cho lưu chuyến, áp dụng sửa bằng AI, tạo lại ngày, thêm địa điểm và check-in bù toạ độ.
- **Giới hạn:** đánh giá điểm đến, lượt xem gần đây và ảnh bìa vẫn theo 63 tỉnh (chuyến nước ngoài không có ảnh bìa, giao diện ẩn ảnh); thống kê admin theo điểm đến hiện tên nước ngoài như một điểm đến riêng.
- **Kiểm thử:** backend (`geocode`, `provinces`, `tripService`, `tripAiEditService`, `tripDayRegenerateService` + `ai-geo.cy.ts`), web (`validation`, `tripHints`, `CreateTripPage`, `staticData` + `create.cy.ts`), mobile (`validation`, `tripHints`, `screensTrips`).

### Gợi ý địa điểm bằng AI (AI Destination Recommendation, AI-002)

`POST /destinations/recommend` (user, admin, có rate limit, ghi nhật ký `useAi`). Không đụng tới chuyến đi nào; thứ duy nhất được ghi là **một bản lưu của câu trả lời** trong lịch sử gợi ý (mục dưới).

- Body: `{ query?, interests?, region?, budget? }`. Cần ít nhất một trường. `query` tối đa 500 ký tự, `interests` tối đa 10 mục (mảng hoặc chuỗi cách nhau bằng dấu phẩy), `region` tối đa 100, `budget` là chuỗi tối đa 50 hoặc số >= 0. Sai trả 400 trước khi gọi AI.
- Trả `{ recommendations: [{ name, province, description, reason, inApp, place? }], historyId, message }`, tối đa 5 mục, mỗi mục bắt buộc có tên, mô tả và lý do (mục thiếu hoặc trùng bị loại, không tự bịa).
- **Kết hợp dữ liệu nội bộ:** không có model Destination; dữ liệu địa điểm có sẵn là `Showcase` (kind `suggestion`, điểm đến ở trang chủ do admin quản lý) và `Video`. Gợi ý khớp tên (không phân biệt dấu) với một điểm đến nội bộ thì `inApp: true` kèm `place` (ảnh, tỉnh, tối đa 3 video cùng tỉnh). Còn lại là gợi ý **chưa xác minh** của AI (`inApp: false`, không có `place`) và UI phải ghi rõ.
- Prompt yêu cầu chỉ gợi ý địa điểm có thật, không bịa số liệu (giá vé, giờ mở cửa); danh sách rỗng khi không có gì phù hợp.
- Không có kết quả phù hợp: 200 với `recommendations: []`. AI trả câu không đọc được hoặc rỗng: 502 `AI_INVALID_RESPONSE`. AI ngừng hoạt động: 503.
- Web: tab "Gợi ý" trong Trợ lý (`/assistant/recommend`): ô nhu cầu, sở thích (chip), khu vực (`ProvinceField`), ngân sách (`BudgetField`, 3 mức cho 1 người, bấm lại để bỏ chọn). Mobile: màn "Gợi ý điểm đến bằng AI" mở từ tab "Kế hoạch" (`DropdownInput` cho khu vực và ngân sách).
- "Xem chi tiết" chỉ hiện cho mục `inApp` (ảnh, video YouTube).
- **Tạo kế hoạch từ gợi ý:** mọi gợi ý (kể cả của AI) có nút "Tạo kế hoạch từ gợi ý này" (cùng tên với nút của chat), mở form tạo kế hoạch với tỉnh điền sẵn (chỉ khi tỉnh nằm trong danh sách 63 tỉnh) và `<tên> (<tỉnh>): <mô tả>` trong ô Ghi chú (tối đa 1500 ký tự). AI tạo kế hoạch ưu tiên các địa điểm trong ghi chú, giống nút của chat; form hiện dòng "Đã điền sẵn từ gợi ý điểm đến của AI". Ngược lại, form tạo kế hoạch có dòng "Chưa biết đi đâu? Nhờ AI gợi ý điểm đến" dẫn sang trang gợi ý, nên hai màn hình nối liền nhau.
- **Chat và Gợi ý có vai trò riêng, nối với nhau:** Chat là "hỏi đáp và trò chuyện về du lịch", Gợi ý là "tìm điểm đến theo tiêu chí". Đầu trang chat có dòng "Muốn danh sách có sẵn để chọn? Dùng Gợi ý điểm đến" (`assistant.roleHint`, `toRecommend`), đầu trang gợi ý có "Muốn hỏi thêm? Mở Chat" (`destinations.toChat` / `recommend.toChat`). Khi thêm tính năng gợi ý mới, giữ hai dòng này để người dùng không bị lẫn. Không ghi gì vào chuyến đi có sẵn. Không làm tạo cả lịch trình bằng AI trong ticket này.

#### Lịch sử gợi ý (Suggestion history)

Mỗi câu trả lời có ít nhất một địa điểm được lưu ở collection `destinationsearches` (`userId`, `query`, `interests`, `region`, `budget`, `recommendations`, `status`, `tripId?`). Câu trả lời rỗng không được lưu. Mỗi người giữ tối đa **30** lần gần nhất (cũ hơn tự bị xóa).

| Endpoint | Mô tả |
| --- | --- |
| `GET /destinations/history?status=draft|created` | Danh sách tóm tắt (yêu cầu, số địa điểm, 3 tên đầu, trạng thái), mới nhất trước. `status` sai trả 400 |
| `GET /destinations/history/:id` | Mở lại một gợi ý cùng toàn bộ địa điểm |
| `PATCH /destinations/history/:id` | `{ status: "draft" | "created", tripId? }` |
| `DELETE /destinations/history/:id` | Xóa gợi ý (không ảnh hưởng kế hoạch đã tạo) |

- Hai nhóm: **Bản nháp** (`draft`: chưa dùng để tạo kế hoạch) và **Đã tạo** (`created`). Client chuyển sang `created` khi người dùng bấm "Tạo kế hoạch từ gợi ý này" hoặc thêm một địa điểm của gợi ý vào chuyến đi có sẵn (kèm `tripId`).
- Mọi truy vấn đều lọc theo `userId`: id không phải của mình hoặc sai định dạng đều trả 404.
- UI (web `SearchHistory`, mobile `SearchHistory`): dưới form gợi ý có "Lịch sử gợi ý" chia hai nhóm. **Xem lại** nạp yêu cầu cũ vào form và hiện lại các địa điểm (sửa yêu cầu rồi hỏi lại được); **Xóa** luôn hỏi xác nhận bằng `ConfirmModal`.

#### Tự lưu bản nháp (Drafts)

Form **tạo kế hoạch** và form **gợi ý AI** tự lưu khi người dùng nhập (sau 0,4 giây ngừng gõ) để tải lại trang, mất mạng hay thoát ra không mất công nhập lại. Lưu ở trình duyệt (web: `localStorage`, mobile: `AsyncStorage`), không qua server.

- Khóa `draft:<tên form>:<username>`: mỗi tài khoản một bản nháp, người khác dùng chung máy không thấy. Form trống không được lưu (và xóa bản nháp khi người dùng xóa hết).
- Quay lại hoặc tải lại: hiện "Bạn có một bản nháp chưa hoàn thành. Tiếp tục chỉnh sửa?" với **Tiếp tục** / **Tạo mới**. Trong lúc chờ chọn, form trống không ghi đè bản nháp. Bản nháp cũ có ngày bắt đầu đã qua thì dời về hôm nay, giữ nguyên số ngày.
- Form tạo kế hoạch mở sẵn từ một gợi ý (chat, trang chủ, gợi ý AI) không hỏi bản nháp. Bản nháp tạo kế hoạch được xóa khi kế hoạch đã lưu; bản nháp gợi ý được xóa khi AI đã trả lời (vì lịch sử đã giữ).
- Code: `lib/drafts` + `hooks/useDraft` + `DraftBanner` (web `components/ui`, mobile `components`).

#### Thêm địa điểm gợi ý vào chuyến đi có sẵn

`POST /trip-plan/:id/places` (user, admin; `:id` phải là kế hoạch của mình) thêm **một** địa điểm vào một ngày của chuyến đi.

- Body: `{ name, dayId, province?, summary? }`. `name` tối đa 200 ký tự, `summary` tối đa 1000 (mặc định là tên), `dayId` phải là một ngày của chính chuyến đi đó.
- Trả 201 `{ message, challengeId, day: { id, title }, located }`. Địa điểm trở thành thử thách thường của ngày đó (10 điểm) kèm tiến độ mới. Server tra tọa độ (HERE rồi OpenStreetMap); không tìm thấy thì vẫn thêm dạng chữ và trả `located: false`.
- Lỗi: 400 (thiếu tên / ngày), 404 (không phải chuyến đi của mình hoặc ngày thuộc chuyến khác), 409 `PLACE_ALREADY_IN_TRIP` (chuyến đi đã có địa điểm cùng tên, không phân biệt hoa thường), 409 `DAY_FULL` (mỗi ngày tối đa 10 địa điểm). Không có lỗi nào ghi dữ liệu dở dang.
- Không dùng AI và không đổi các địa điểm khác của chuyến đi.
- **UX (web `AddToTripDialog`, mobile `AddToTripModal`):** nút "Thêm vào chuyến đi có sẵn" trên mỗi gợi ý mở hộp thoại từng bước: 1) chọn chuyến đi (chuyến cùng tỉnh lên đầu, có nhãn "Cùng tỉnh"; chưa có chuyến đi thì gợi ý tạo mới), 2) chọn ngày (hiện số địa điểm; ngày đã đầy bị khóa), rồi một câu tóm tắt "Thêm X vào Ngày N của chuyến Y" (kèm cảnh báo nếu là gợi ý AI chưa xác minh). Chỉ khi bấm "Thêm vào chuyến đi" mới ghi. Thành công thì hiện màn kết quả với nút "Xem chuyến đi"; lỗi hiển thị ngay trong hộp thoại và giữ nguyên lựa chọn.

### Tạo lại lịch trình một ngày (AI Itinerary Regeneration, AI-005)

AI viết lại **một ngày** của chuyến đi; các ngày còn lại không bị đụng tới. Không phải chỉnh sửa cả chuyến đi (việc đó là `ai-edit`).

- `POST /trip-plan/:id/day-regeneration` body `{ dayId, instruction? }` (chủ chuyến đi; `instruction` tùy chọn, tối đa 500 ký tự): chỉ gửi **ngày được chọn** cho AI. Trả `{ proposal: { id, dayId, day }, current }` (ngày đề xuất và ngày hiện tại). **Không ghi lịch trình**, chỉ lưu đề xuất trên server (tự xóa sau 1 giờ).
- `POST /trip-plan/:id/day-regeneration/apply` body `{ proposalId }` = **Chấp nhận**: server ghi đúng đề xuất đã lưu (không tin dữ liệu client gửi lên) vào đúng ngày đó: tiêu đề, chi phí và các địa điểm của ngày, rồi tính lại tổng chi phí chuyến đi từ ngày mới + các ngày khác giữ nguyên. Địa điểm còn lại giữ thử thách (tiến độ, ảnh); địa điểm mới có thử thách và tiến độ mới; địa điểm bị bỏ bị xóa, **trừ địa điểm đã hoàn thành** (luôn được giữ lại và đánh dấu `kept` trong bản xem trước).
- `DELETE /trip-plan/:id/day-regeneration/:proposalId` = **Từ chối**: server bỏ đề xuất, lịch trình giữ nguyên.
- Lỗi (lịch trình luôn giữ nguyên): 404 `DAY_NOT_FOUND` (ngày không thuộc chuyến đi), 400 (yêu cầu quá dài), 502 `AI_INVALID_RESPONSE` (AI trả về không đọc được / thiếu tiêu đề, chi phí âm, quá 10 hoạt động), 502 `AI_EMPTY_DAY` (AI trả về ngày không có hoạt động), 503 (AI không khả dụng), 404 `AI_PROPOSAL_NOT_FOUND` khi chấp nhận (đề xuất không có / hết hạn / của người khác), 409 `DAY_CHANGED` (ngày đã thêm/bớt địa điểm kể từ lúc đề xuất).
- Quyền: chỉ chủ chuyến đi (middleware `ownTrip`), đề xuất gắn với chuyến đi và người dùng đã tạo.
- Dữ liệu: model `TripDayProposal` (`tripId`, `userId`, `dayId`, `baseIds`, `day`, TTL 1 giờ).
- **UX (web `DayRegeneratePanel`, mobile `DayRegeneratePanel`):** thẻ "Tạo lại một ngày" trong chi tiết chuyến đi: chọn ngày, nhập yêu cầu (tùy chọn), xem ngày hiện tại và ngày đề xuất cạnh nhau (địa điểm mới / đã hoàn thành được đánh dấu), rồi **Chấp nhận** hoặc **Từ chối**.

### Tối ưu tuyến đường (AI Route Optimization, AI-004)

Sắp xếp lại thứ tự tham quan của **một ngày**. Không gợi ý địa điểm mới, không thêm hay bớt địa điểm nào, chỉ đổi thứ tự.

- `POST /trip-plan/:id/route-optimization` body `{ dayId }` (chủ chuyến đi): trả thứ tự hiện tại (`currentOrder`) và thứ tự đề xuất (`proposedOrder`), tổng quãng đường / thời gian của từng thứ tự (`current`, `proposed`, kèm `legs`), `improved`, `proposalId`, `source`, `missingCoordinates`. **Không ghi lịch trình**, chỉ lưu đề xuất trên server (tự xóa sau 1 giờ).
- `POST /trip-plan/:id/route-optimization/apply` body `{ proposalId }` = **Chấp nhận**: server áp dụng đúng đề xuất đã lưu (không tin dữ liệu client gửi lên), chỉ ghi vị trí `order` của từng địa điểm. Trả 409 `ROUTE_DAY_CHANGED` nếu ngày đã thêm/bớt địa điểm kể từ lúc đề xuất (không bao giờ làm mất địa điểm), 404 `ROUTE_PROPOSAL_NOT_FOUND` nếu đề xuất không có / hết hạn.
- `DELETE /trip-plan/:id/route-optimization/:proposalId` = **Từ chối**: server bỏ đề xuất, lịch trình giữ nguyên.
- **Thuật toán, không dùng LLM** (để không bịa số): lấy tọa độ lưu trên từng địa điểm, hỏi OSRM (`/table`, cùng dịch vụ đang dùng cho bản đồ) ma trận quãng đường và thời gian đi xe thật, rồi tìm đường đi ngắn nhất theo **thời gian** (chính xác với ≤ 12 địa điểm, ngược lại gần nhất + 2-opt). Địa điểm đầu tiên có tọa độ giữ làm điểm xuất phát. Chỉ khi có thứ tự **ngắn hơn hẳn** mới tạo đề xuất; nếu không, `improved: false`, `proposalId: null` và không có gì để chấp nhận.
- Nếu OSRM lỗi: `source: "straight-line"`, khoảng cách là đường chim bay tính từ tọa độ và **không hiển thị thời gian** (`duration: null`); giao diện ghi rõ điều này.
- Địa điểm thiếu hoặc sai tọa độ (rỗng, không phải số, ngoài miền, hoặc 0,0) không được sắp xếp: giữ nguyên vị trí trong danh sách và được liệt kê ở `missingCoordinates`. Cần ít nhất 3 địa điểm có tọa độ, nếu không trả 400 `ROUTE_NOT_ENOUGH_COORDINATES`. Tối đa 25 địa điểm mỗi ngày (400 `ROUTE_TOO_MANY_PLACES`).
- Dữ liệu: thêm `Challenge.order` (số, tùy chọn). Địa điểm có `order` xếp trước theo `order`, địa điểm chưa có xếp sau theo thời điểm tạo, nên chuyến đi cũ và địa điểm thêm sau vẫn đúng thứ tự.
- **UX (web `RouteOptimizePanel`, mobile `RouteOptimizePanel`):** thẻ "Tối ưu tuyến đường" trong chi tiết chuyến đi: chọn ngày, bấm "Tối ưu tuyến đường", xem hai danh sách (hiện tại / đề xuất) với tổng quãng đường và thời gian, rồi **Chấp nhận** hoặc **Từ chối**.

### Tùy chỉnh thông báo (Notification Preferences, UX-005)

Cho người dùng chọn loại thông báo muốn nhận. Thông báo của app là **announcement** (admin soạn, hiện ở màn Thông báo); **không có Push Notification** trong ticket này. Model `Notification` cũ (nhắc lịch theo ngày) lúc đó chưa được dùng ở đâu nên không đụng tới; nó được nâng cấp ở NOTIFICATION-001 (xem mục "Nhắc lịch trình" bên dưới).

- **Loại thông báo:** `Announcement.category` = `system` (mặc định, **bắt buộc**: bảo trì, bảo mật, chính sách), `updates` (cập nhật sản phẩm), `tips` (mẹo du lịch), `promotions` (khuyến mãi). Announcement cũ chưa có `category` được coi là `system` nên vẫn gửi cho mọi người.
- **Lưu theo tài khoản:** `User.notificationPreferences = { updates, tips, promotions }` (boolean; COMMUNITY-010 thêm `likes`, `comments`, `replies`, `follows`, `mentions`, `interactions` cho thông báo hoạt động cộng đồng). **Mặc định cho tài khoản mới:** chưa có giá trị lưu thì mọi loại tùy chọn đều **bật**; trường thiếu cũng lấy mặc định bật.
- **API (role user|admin, chỉ của chính mình):** `GET /user/notification-preferences` → `{ preferences, mandatory: ["system"] }`; `PUT /user/notification-preferences` body `{ updates?, tips?, promotions? }` (chỉ đổi các loại được gửi). Gửi `system` (tắt hay bật), loại lạ, giá trị không phải boolean hoặc body rỗng → 400 và không lưu gì.
- **Áp dụng khi tạo / trả thông báo:** `GET /announcements` loại các category người dùng đã tắt (`category: { $nin }` ở `contentRepository.listVisibleAnnouncements`), nên loại đã tắt **không bao giờ được gửi**; `system` không bao giờ nằm trong danh sách loại. Logic ở `services/notificationPreferenceService.js` (`disabledCategories`, `isEnabled`).
- **Admin:** form thông báo (web) có thêm chọn **Loại**, bảng hiện cột Loại; API `/admin/announcements` nhận `category` (sai → 400). Admin vẫn xóa / sửa / lên lịch như trước; thông báo `system` luôn tới mọi người dùng.
- **UX:** web `/profile/notification-preferences` (`NotificationPreferencesPage`, công tắc lưu ngay, hoàn lại khi lỗi), link từ màn Thông báo; mobile màn `NotificationPreferences` (cùng cách hoạt động), link từ màn Thông báo. Thông báo bắt buộc hiện là "Luôn bật", không có công tắc.
- **Test:** backend `unit/services/notificationPreferenceService`, `contentService`, `contentRepository`, `models`, `integration/notificationPreferences.test.js`; web `__tests__/features/profile/NotificationPreferencesPage.test.tsx` (+ admin `listPages`, `validation`, `featureApis`); mobile `__tests__/notificationPreferences.test.tsx` (+ `screensAuth`, `apiModule`, `rootNavigator`); automation `backend/.../notificationPreferences.cy.ts`, `web/.../profile/notification-preferences.cy.ts`.

### Nhắc lịch trình (Trip Schedule Reminders, NOTIFICATION-001)

Hệ thống nhắc lịch cho từng người dùng: nhắc **trước ngày khởi hành**, **trước ngày kết thúc** và **lịch trình ngày mai**, kèm trung tâm thông báo (lịch sử, đã đọc, xóa, huy hiệu chưa đọc) và trang cài đặt nhắc lịch trên web và mobile.

**Model `Notification` cũ không đủ nên đã nâng cấp** (kiểm tra code thực tế trước khi sửa): model cũ chỉ có `tripDayId`, `notificationDate`, `isRead`, không có chủ sở hữu nên không biết thông báo của ai, không có loại, nội dung hay khóa chống trùng, và chưa được dùng ở đâu. Giữ nguyên ba trường cũ, thêm: `userId`, `type` (`trip_start` / `trip_end` / `daily_itinerary`), `tripId`, `data` (sự kiện: tên chuyến đi, ngày, hoạt động...; **client tự dịch thành câu** theo ngôn ngữ người dùng), `dedupeKey`, `readAt`, `createdAt`. Không cần migrate: tài liệu cũ (không có `dedupeKey`) không nằm trong chỉ mục duy nhất. Thông báo **announcement** của admin (UX-005) là thứ khác, vẫn ở `GET /announcements` và hiện cùng màn Thông báo.

**Cài đặt (lưu ở `User.reminderSettings`, mặc định bật hết, không cần làm gì):**

| Trường | Mặc định | Ý nghĩa |
|---|---|---|
| `tripStart: { enabled, daysBefore }` | bật, 3 | nhắc `daysBefore` ngày (0 đến 14; 0 = đúng ngày) trước ngày khởi hành |
| `tripEnd: { enabled, daysBefore }` | bật, 1 | nhắc trước ngày kết thúc (không bao giờ trước ngày bắt đầu chuyến đi) |
| `tripTime` | `08:00` | giờ gửi hai nhắc nhở trên (giờ địa phương của người dùng) |
| `daily: { enabled, time }` | bật, `20:00` | mỗi ngày vào giờ này, nhắc **lịch trình của ngày hôm sau** (tên ngày, danh sách hoạt động tối đa 8) nếu hôm sau có kế hoạch |
| `timezone` | `DEFAULT_TIMEZONE` (mặc định `Asia/Ho_Chi_Minh`) | múi giờ IANA. Web / mobile hiện và lưu múi giờ của thiết bị ở lần lưu đầu tiên |

**Scheduler (`services/reminderScheduler.js` + `reminderService.js`):** `server.js` gọi `startReminderScheduler()`; mỗi `REMINDER_INTERVAL_SECONDS` giây (mặc định 60) chạy một lượt `reminderService.run(now)`, không bao giờ hai lượt chồng nhau, lượt lỗi chỉ ghi log rồi thử lại ở lượt sau. Mỗi lượt lấy các chuyến đi đang hoạt động bắt đầu / kết thúc trong cửa sổ 16 ngày tới và các ngày (`TripDay`) sắp tới, nạp cài đặt của chủ chuyến đi (chỉ tài khoản `active`) rồi tạo thông báo cho những lời nhắc **đã đến giờ**. Tắt job ở một instance: `REMINDER_SCHEDULER=off`.

- **Múi giờ:** ngày của chuyến đi là *ngày lịch* (phần ngày UTC của giá trị lưu, ví dụ `2026-12-20T00:00Z` là "20/12"); "bây giờ" được đọc theo múi giờ của **chủ chuyến đi** (`Intl.DateTimeFormat`, tự theo giờ mùa hè). Cùng một thời điểm có thể đã đến giờ ở Tokyo nhưng chưa đến ở Los Angeles. `utils/timezone.js`: `localNow`, `addDays`, `zonedInstant`; múi giờ lưu hỏng thì dùng múi giờ mặc định.
- **Không gửi trùng:** mỗi lời nhắc có `dedupeKey` (`trip_start:<tripId>:<ngày bắt đầu>`, `trip_end:<tripId>:<ngày kết thúc>`, `daily_itinerary:<tripId>:<ngày>`) và chỉ mục duy nhất `{ userId, dedupeKey }`; tạo bằng `updateOne(..., { upsert })` + `$setOnInsert` nên **nguyên tử**: chạy lại bao nhiêu lần, hay nhiều instance cùng chạy, vẫn chỉ có một thông báo. Đổi ngày chuyến đi thì khóa mới nên được nhắc lại cho ngày mới. Xóa thông báo chỉ **ẩn** nó (`deleted: true`, vẫn giữ `dedupeKey`) nên lượt quét sau **không tạo lại** lời nhắc đã xóa; muốn không nhận nữa thì tắt loại nhắc đó ở cài đặt.
- Chuyến đi vừa tạo mà mốc nhắc đã qua (ví dụ tạo trước ngày đi 1 ngày với "3 ngày trước") sẽ được nhắc ngay ở lượt kế tiếp sau giờ nhắc, miễn là chưa qua ngày bắt đầu. Xóa chuyến đi (người dùng hoặc admin) xóa luôn thông báo của nó; chuyến đã xóa không còn được nhắc.

**API** `/notifications` (role user|admin, **chỉ thông báo của chính người gọi**, id thông báo của người khác trả 404):

| Endpoint | Mô tả |
|---|---|
| `GET /notifications?page&limit&unread=true&type` | lịch sử, mới nhất trước (limit tối đa 50) → `{ items, page, limit, total, unreadCount }`; `type` lạ → 400 |
| `GET /notifications/unread-count` | số trên huy hiệu `{ unreadCount }` |
| `PATCH /notifications/:id/read` · `/unread` | đánh dấu đã đọc / chưa đọc → `{ notification, unreadCount }` |
| `POST /notifications/read-all` | đánh dấu tất cả đã đọc |
| `DELETE /notifications/:id` · `DELETE /notifications` | xóa một / xóa toàn bộ |
| `GET /notifications/reminder-settings` | `{ settings, configured, maxDaysBefore }` (`configured: false` = chưa lưu lần nào) |
| `PUT /notifications/reminder-settings` | chỉ đổi phần được gửi: `{ timezone?, tripTime?, tripStart?: { enabled?, daysBefore? }, tripEnd?: {...}, daily?: { enabled?, time? } }`. Trường lạ, múi giờ sai, giờ không phải `HH:MM`, `daysBefore` ngoài 0 đến 14 hoặc không nguyên, body rỗng → 400, không lưu gì |

**Giao diện:** web `/notification` (`NotificationsPage`: nhắc lịch ở trên, announcement ở dưới; bấm vào lời nhắc = đánh dấu đã đọc và mở chuyến đi (lời nhắc lịch ngày mở đúng **ngày đó**: web `/assistant/trips/:id?day=<dayId>` mở rộng và cuộn tới ngày, mobile truyền `dayId` cho `TripDetail`); đánh dấu chưa đọc, xóa từng cái, đọc hết, xóa hết bằng hộp thoại xác nhận của app, "Xem thêm") và `/profile/reminder-settings` (`ReminderSettingsPage`: công tắc lưu ngay, hoàn lại khi lỗi, `DropdownSelect` cho số ngày / giờ / múi giờ, **không dùng `<select>` hay `window.confirm`**); mobile màn `Notifications` và `ReminderSettings` (`DropdownInput`, `alert.confirm`), cùng link từ màn cài đặt thông báo. **Huy hiệu chuông** ở trang chủ = announcement chưa xem + lời nhắc chưa đọc, hỏi lại server mỗi 60 giây khi app mở.

**Push notification trên mobile: chưa hỗ trợ.** Kiến trúc hiện tại chưa có thư viện FCM / APNs ở app (`User.fcmToken` có sẵn nhưng không có gì ghi hoặc dùng), backend cũng không có dịch vụ gửi push. Nên lời nhắc hiện trong trung tâm thông báo và huy hiệu (app đang mở); trang cài đặt có ghi chú này. Muốn bật push cần: thêm `@react-native-firebase/messaging` vào app và lưu token qua một endpoint, thêm credential Firebase Admin ở backend, rồi gọi gửi push ngay sau `notificationRepository.createOnce` trong `reminderService.run` (khi `createOnce` trả `true`).

**Cấu hình dịch vụ nhắc lịch (`backend/.env`):**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `REMINDER_SCHEDULER` | `on` | `off` = instance này không chạy job (đặt `off` ở các instance phụ; chạy nhiều instance vẫn không trùng) |
| `REMINDER_INTERVAL_SECONDS` | `60` | tần suất kiểm tra, tối thiểu 10. Giờ nhắc chính xác theo phút; giá trị lớn hơn 60 làm lời nhắc trễ tối đa chừng đó giây |
| `DEFAULT_TIMEZONE` | `Asia/Ho_Chi_Minh` | múi giờ của tài khoản chưa chọn múi giờ |

Job chạy cùng tiến trình API (`npm start` / `npm run dev`), cần MongoDB đang kết nối; mất kết nối thì lượt đó lỗi và tự thử lại. Với Docker / nhiều bản sao, để nguyên `on` ở mọi bản sao hoặc chỉ một bản (cả hai đều an toàn). Có thể chạy tay một lượt tại thời điểm bất kỳ để kiểm thử: `reminderService.run(new Date("2026-12-17T01:00:00Z"))` (automation dùng endpoint `POST /__test/reminders/run`).

**Admin:** không thêm màn quản trị riêng: đây là nhắc lịch **riêng tư** do hệ thống sinh ra cho từng người, không có nội dung người khác nhìn thấy nên không cần gỡ / kiểm duyệt, và không có báo cáo hay link cần thu hồi. Admin vẫn xóa chuyến đi (kéo theo xóa lời nhắc của chuyến đó) và vẫn dùng `/admin/announcements` cho thông báo chung.

**Test:** backend `unit/utils/timezone`, `unit/services/reminderService` (giờ nhắc, đổi cấu hình, múi giờ Tokyo / Los Angeles / Auckland, trùng lặp, chủ chuyến đi không hoạt động), `reminderScheduler` (khoảng thời gian, không chồng lượt, lỗi), `reminderSettingsService`, `notificationService`, `unit/repositories/notificationRepository`, `models`, `config/env`, `server`, `integration/notifications.test.js`; web `__tests__/features/profile/reminders.test.tsx` (+ `profile`, `home`); mobile `__tests__/reminders.test.tsx` (+ `screensTrips`, `rootNavigator`); automation `backend/.../notifications.cy.ts` (chạy scheduler tại thời điểm cố định bằng `POST /__test/reminders/run`: bật / tắt, nhận, đọc, xóa, múi giờ, không trùng, quyền sở hữu) và `web/.../profile/reminders.cy.ts`.

### Thông báo hoạt động cộng đồng (In-app Activity Notifications, COMMUNITY-010)

Người dùng nhận thông báo trong app khi **người khác** thích, bình luận, trả lời, theo dõi, nhắc tên (`@username`) hoặc tương tác với nội dung của mình. **Không tạo hệ thống riêng**: mở rộng `Notification`, trung tâm thông báo, huy hiệu chuông, các endpoint `/notifications` và `User.notificationPreferences` của NOTIFICATION-001 / UX-005. Không có push notification (như ghi ở mục nhắc lịch).

**Các loại thông báo (`Notification.type`):**

| `type` | Khi nào | Người nhận | Công tắc (`notificationPreferences`) | Mở ra |
|---|---|---|---|---|
| `post_like` | ai đó thả cảm xúc bài viết (`data.reaction`) | chủ bài | `likes` | bài viết |
| `post_comment` | ai đó bình luận / trả lời trong bài | chủ bài | `comments` | bài viết tại bình luận |
| `comment_reply` | ai đó trả lời bình luận của mình | người viết bình luận được trả lời | `replies` | bài viết tại bình luận |
| `mention` | bình luận có `@username` (lúc đăng, hoặc khi **sửa** bình luận thêm tên mới) | người được nhắc | `mentions` | bài viết tại bình luận |
| `new_follower` | ai đó theo dõi mình | người được theo dõi | `follows` | hồ sơ người theo dõi |
| `comment_like` | ai đó thả cảm xúc bình luận của mình | người viết bình luận | `interactions` | bài viết tại bình luận |
| `post_save` | ai đó lưu bài viết của mình | chủ bài | `interactions` | bài viết |

**Quy tắc (`services/activityNotificationService.js`):**

- **Không bao giờ gửi cho chính người thực hiện** (tự thích bài mình, tự bình luận bài mình, tự nhắc tên mình, trả lời bình luận của mình: không có thông báo).
- **Một người chỉ nhận một thông báo cho một bình luận**, loại cụ thể nhất: `mention` > `comment_reply` > `post_comment`. Ví dụ trả lời bình luận của A trong bài của B và nhắc `@B`: A nhận `comment_reply`, B nhận `mention`.
- **Chống trùng:** mỗi thông báo có `dedupeKey` và dùng chung chỉ mục duy nhất `{ userId, dedupeKey }` + `createOnce` (upsert nguyên tử) của NOTIFICATION-001: `post_like:<post>:<actor>`, `post_save:<post>:<actor>`, `new_follower:<recipient>:<actor>`, `comment_like:<comment>:<actor>`, `post_comment|comment_reply:<comment>:<recipient>`, `mention:<comment>:<recipient>`. Thích → bỏ thích → thích lại, hay theo dõi → bỏ → theo dõi lại, vẫn chỉ **một** thông báo. Thông báo đã xóa chỉ bị ẩn nên không quay lại khi lặp hành động (xem NOTIFICATION-001).
- **Tôn trọng cài đặt:** người nhận đã tắt loại đó (xem bảng) thì **không tạo** thông báo (không phải tạo rồi giấu). Mặc định bật hết. Người nhận không còn `active` (chưa kích hoạt, bị đình chỉ, đã xóa) thì không nhận. Công tắc lưu trong `User.notificationPreferences` cùng ba loại announcement; `PUT /user/notification-preferences` nhận thêm `likes`, `comments`, `replies`, `follows`, `mentions`, `interactions` (sai tên / không phải boolean → 400). Ba loại announcement (`updates`, `tips`, `promotions`) vẫn là thứ duy nhất lọc `GET /announcements`; thông báo `system` bắt buộc không đổi.
- **Mention (`@username`):** tên người dùng là chữ thường, 3 đến 30 ký tự (`a-z 0-9 . _ -`); email (`a@b.com`) không phải mention; tối đa 10 mention một bình luận; sửa bình luận chỉ thông báo cho **tên mới thêm** (tên đã được báo thì bị chống trùng chặn); tên không tồn tại hoặc tài khoản không hoạt động bị bỏ qua. **Người không đọc được bài** (bài chỉ người theo dõi / chỉ mình tôi, dùng `postAccessService.canView`) **không nhận** mention, để không lộ nội dung bình luận.
- **Event-based:** các service Like, Comment, Follow, Save gọi `activityNotificationService` **sau khi** thao tác của chính chúng đã thành công; hàm ở đây **không bao giờ ném lỗi** (lỗi chỉ ghi log), nên lỗi thông báo không làm hỏng việc thích / bình luận. Không dùng message queue vì kiến trúc hiện tại là một tiến trình, gọi trực tiếp đơn giản và đủ; muốn đẩy push sau này chỉ cần thêm một bước sau `createOnce` trả `true`.
- **Dọn dẹp:** xóa bình luận (người viết, chủ bài hoặc admin) xóa luôn thông báo về bình luận đó và các trả lời của nó (`notificationRepository.removeByComments`); xóa chuyến đi xóa thông báo của bài (`removeByTrip`).

**Model:** `Notification` thêm `actorId` (người thực hiện) và `commentId` (bình luận liên quan; `tripId` là bài viết), `data = { postTitle, snippet (100 ký tự đầu bình luận), reaction }`. Tên và ảnh người thực hiện **không lưu** mà đọc lại khi trả danh sách (một truy vấn cho cả trang), nên đổi tên / ảnh thì thông báo cũ cũng đổi theo; tài khoản đã mất thì `actor: null` (client hiện "Một người dùng"). Client tự dịch câu từ `type` + `data` như nhắc lịch.

**API** (dùng chung `/notifications`, role user|admin, **chỉ thông báo của chính người gọi**; id của người khác trả 404; xem bảng ở mục NOTIFICATION-001): `GET /notifications?page&limit&unread=true&type=<post_like|post_comment|comment_reply|comment_like|new_follower|mention|post_save|trip_start|trip_end|daily_itinerary>` mỗi phần tử có thêm `commentId` và `actor: { id, fullname, image } | null`; `GET /notifications/unread-count` (huy hiệu: gồm cả nhắc lịch); `PATCH /notifications/:id/read|unread`, `POST /notifications/read-all`, `DELETE /notifications/:id`, `DELETE /notifications`. Phân trang bằng `page` / `limit` (tối đa 50).

**Giao diện:** web `/notification` (`NotificationsPage`: danh sách chung hoạt động + nhắc lịch, avatar người thực hiện kèm biểu tượng loại, chấm đỏ + viền cho chưa đọc, nút **Chỉ chưa đọc**, đánh dấu đã đọc / chưa đọc từng cái, **Đọc hết**, xóa, "Xem thêm", trạng thái loading / rỗng / lỗi; bấm vào = đánh dấu đã đọc và mở bài viết `/trip/:id?comment=<id>` (cuộn tới bình luận nếu đã tải) hoặc hồ sơ `/user/:id`) và `/profile/notification-preferences` (nhóm **Hoạt động cộng đồng** với sáu công tắc, dùng lại công tắc lưu ngay của UX-005); mobile màn `Notifications` và `NotificationPreferences` tương tự (mở `PublicTripDetail` / `UserProfile`). Huy hiệu chuông ở Trang chủ đã gồm số chưa đọc của mọi loại. **Không dùng `<select>` hay `window.confirm`** (xóa hết dùng hộp thoại của app).

**Admin:** không thêm màn riêng. Thông báo là dữ liệu **riêng tư của từng người**, tự sinh từ hành động đã có nên không có nội dung mới nào để kiểm duyệt (chỉ trích 100 ký tự của bình luận mà chính người nhận đọc được); các công cụ gỡ nội dung hiện có đã đủ: admin xóa bình luận vi phạm (xóa luôn thông báo về nó), gỡ bài (`/admin/trips/:id/unpublish`; thông báo cũ trỏ tới bài sẽ mở ra "không tìm thấy bài"), xử lý báo cáo, đình chỉ tài khoản (tài khoản bị đình chỉ không nhận thông báo mới và không tạo được hành động mới). Không có số liệu cần theo dõi riêng nên không đưa vào Dashboard / Báo cáo (số bài, bình luận, lượt thích đã có).

**Test:** backend `unit/services/activityNotificationService` (người thực hiện, tài khoản không hoạt động, cài đặt tắt, trùng lặp, mention, một thông báo cho một bình luận, quyền đọc bài, không ném lỗi), `notificationService` (actor đọc live), `notificationPreferenceService`, `postLikeService` / `postCommentService` / `followService` / `savedPostService` (gọi đúng sự kiện), `unit/repositories/notificationRepository`, `integration/activityNotifications.test.js` (thích, bình luận, trả lời, mention, theo dõi, lưu qua HTTP); web `__tests__/features/profile/activityNotifications.test.tsx`, `NotificationPreferencesPage.test.tsx`, `reminders.test.tsx`, `CommentSectionFacebook.test.tsx`; mobile `__tests__/activityNotifications.test.tsx`, `notificationPreferences.test.tsx`, `reminders.test.tsx`; automation `backend/.../activityNotifications.cy.ts` (thông báo thật trên MongoDB: thích, bình luận, trả lời, mention, theo dõi, lưu, chống trùng, phân trang, đã đọc / chưa đọc, quyền truy cập, tắt từng loại, xóa bình luận) và `web/.../profile/activity-notifications.cy.ts`, `notification-preferences.cy.ts`.

### Chia sẻ chuyến đi có quyền chỉnh sửa (Editable Trip Sharing, TRIP-001)

Chủ chuyến đi mời người khác bằng **tên đăng nhập hoặc e-mail** với quyền **VIEW** (chỉ xem) hoặc **EDIT** (xem và sửa kế hoạch). **Chủ sở hữu luôn có toàn quyền** và không nằm trong danh sách thành viên (`Tripplan.userId`). Không làm cộng tác thời gian thực (realtime collaboration). Link chia sẻ công khai cũ (`sharePermission`) giữ nguyên, chỉ xem, **không có link chỉnh sửa ẩn danh**.

| Việc | Owner | EDIT | VIEW | Người lạ |
| --- | --- | --- | --- | --- |
| Xem chuyến đi, xuất PDF, danh sách thành viên | có | có | có | 404 |
| Thêm địa điểm, chỉnh sửa bằng AI, tối ưu lộ trình, tạo lại ngày (và áp dụng / xóa đề xuất) | có | có | **403 `VIEW_ONLY`** | 404 |
| Ghi chú, chi phí, ngân sách, link chia sẻ, hiển thị công khai, đăng bài, yêu thích, nhân bản, xóa, check-in ảnh | có | 404 | 404 | 404 |
| Mời, đổi quyền, xóa thành viên, xem lịch sử thay đổi | có | không | không | 404 |
| Rời chuyến đi (tự xóa mình) | – | có | có | – |

- Backend: middleware `viewTrip` / `editTrip` (`middleware/ownership.js`) nạp `req.trip` và `req.tripRole` (`owner|edit|view`); chuyến đi không tồn tại, đã xóa hoặc người lạ → 404, VIEW trên route sửa → 403 `VIEW_ONLY`. `GET /trip-plan/get-trip/:id` trả thêm `role`. Không thể đổi quyền của chủ (403 `OWNER_PROTECTED`).
- API: `GET /trip-plan/shared-with-me` · `GET /trip-plan/:id/members` (mọi thành viên) · `POST /trip-plan/:id/members` `{ identifier, role }` (owner; **từ TRIP-002 chỉ tạo lời mời đang chờ, người được mời chỉ thành thành viên khi chấp nhận**; đồng nghĩa với `POST /trip-plan/:id/invitations`; mặc định `view`; lỗi `USER_NOT_FOUND` 404, `CANNOT_INVITE_OWNER` 400, `ALREADY_MEMBER` / `MEMBER_LIMIT` 409, tối đa 20 thành viên) · `PATCH /trip-plan/:id/members/:userId` `{ role }` (owner) · `DELETE /trip-plan/:id/members/:userId` (owner xóa bất kỳ ai; thành viên chỉ tự xóa mình) · `GET /trip-plan/:id/history?page&limit` (owner).
- **Lịch sử thay đổi:** mỗi thay đổi thành công ghi *ai, vai trò, hành động, nội dung, thời gian* (`addPlace`, `applyAiEdit`, `applyRoute`, `applyDayRegeneration`, `inviteMember`, `changeMemberRole`, `removeMember`, `leaveTrip`). Ghi lỗi không làm hỏng thao tác chính.
- **Thông báo:** mời xong người được mời nhận thông báo `trip_invite` (kèm quyền) trong trung tâm thông báo; luôn gửi, không phụ thuộc cài đặt thông báo.
- **Admin:** trong chi tiết chuyến đi (`/admin/trips`) xem thành viên, lịch sử và xóa thành viên: `GET /admin/trips/:id/members`, `DELETE /admin/trips/:id/members/:userId` (ghi nhật ký `removeMember`; không xóa được chủ), `GET /admin/trips/:id/history`.
- **Database:** collection `tripmembers` (`tripId`, `userId`, `role: view|edit`, `invitedBy`, timestamps; unique `(tripId, userId)`, index `(userId, createdAt)`) và `tripchanges` (`tripId`, `actorId`, `actorRole: owner|edit|admin`, `action`, `summary` ≤ 300, `createdAt`). `Notification.type` thêm `trip_invite`; `ActivityLog.action` thêm `removeMember`.
- **Giao diện:** web: nút "Thành viên" ở chi tiết chuyến đi (`TripMembersDialog`: form mời, `DropdownSelect` đổi quyền, `ConfirmModal` xóa, tab Lịch sử), tab "Được chia sẻ" ở danh sách, huy hiệu quyền VIEW / EDIT, ẩn công cụ sửa với VIEW; mobile: `TripMembersModal`, tab "Được chia sẻ" ở màn Chuyến đi (`DropdownInput`, `ConfirmModal`). Không dùng `window.confirm` hay `<select>`.

**Schema database (TRIP-001):**

| Collection | Trường | Index / ràng buộc |
| --- | --- | --- |
| `tripmembers` | `tripId` (ref Tripplan), `userId` (ref User), `role`: `view` \| `edit`, `invitedBy`, `createdAt`, `updatedAt` | unique `(tripId, userId)`; index `(userId, createdAt)`; tối đa 20 thành viên mỗi chuyến; chủ chuyến **không** có dòng ở đây |
| `tripchanges` | `tripId`, `actorId`, `actorRole`: `owner` \| `edit` \| `admin`, `action` (xem danh sách trên), `summary` ≤ 300, `createdAt` | index `(tripId, createdAt)` |
| `notifications` | thêm `type: trip_invite`, `data: { tripName, role }` | `dedupeKey = trip_invite:<trip>:<user>:<ms>` (TRIP-002 đổi thành `trip_invite:<invitation>`) |
| `activitylogs` | thêm `action: removeMember` (admin xóa thành viên) | – |
| `tripplans` | **không đổi**: `sharePermission` vẫn chỉ `view` (link công khai chỉ xem) | – |

**Test:** backend `unit/models/tripMemberChange`, `unit/repositories/tripMemberChangeRepository`, `unit/services/tripMemberService`, `tripChangeService`, `unit/middleware/tripAccess`, `integration/tripMembers.test.js` (ma trận quyền, 403 VIEW_ONLY, 404 người lạ, mời / đổi quyền / xóa, lịch sử, admin); web `__tests__/features/trips/sharing/*`, `features/admin/tripSharing.test.tsx`; mobile `__tests__/tripSharing.test.tsx`, `tripDetailRoles.test.tsx`; automation `backend/cypress/e2e/trip-sharing.cy.ts` (mời, đổi quyền, thu hồi, rời, thông báo, truy cập trái phép, lịch sử, admin) và `web/cypress/e2e/trips/sharing.cy.ts` (mời, lỗi mời, đổi quyền, thu hồi có xác nhận, lịch sử, thành viên VIEW chỉ đọc và rời chuyến, tab được chia sẻ).

### Thành viên chuyến đi nhóm và lời mời (Group Trip Collaborators, TRIP-002)

Phụ thuộc TRIP-001: dùng lại `TripMember` (quyền `view` / `edit`) và `Tripplan.userId` (chủ chuyến). Mời xong người được mời **chưa** là thành viên: họ nhận lời mời **đang chờ** và phải **chấp nhận**. **Không làm realtime** (danh sách làm mới khi mở lại / sau mỗi thao tác; thông báo nằm trong trung tâm thông báo, không đẩy).

**Quan hệ TripPlan ↔ User:** `Tripplan.userId` = người tạo / chủ (luôn có toàn quyền, hiển thị là "Người tạo chuyến đi", không nằm trong `tripmembers`). `TripMember` = quan hệ n–n giữa trip và user kèm quyền. `TripInvitation` (mới) = lời mời trước khi thành quan hệ đó.

**Vòng đời lời mời:** `pending` → `accepted` (tạo `TripMember` với quyền đã mời) · `declined` (người được mời từ chối) · `revoked` (chủ hoặc admin thu hồi) · `expired` (quá 7 ngày không trả lời). Chỉ `pending` mới đổi được; các trạng thái khác là cuối. `expired` vừa được suy ra khi đọc (`expiresAt` đã qua) nên một lời mời quá hạn không bao giờ hiện là đang chờ hay chấp nhận được, vừa được **dọn nền**: `invitationExpiryScheduler` (chung khoảng thời gian và công tắc `REMINDER_SCHEDULER` với nhắc lịch, không chạy chồng) đánh dấu `expired` cho mọi lời mời `pending` đã quá hạn (`updateMany`), nhờ vậy trạng thái lưu trữ và thống kê admin luôn đúng.

| Việc | Ai | API |
| --- | --- | --- |
| Gửi lời mời `{ identifier: username/e-mail, role? }` | chủ chuyến | `POST /trip-plan/:id/invitations` (hoặc `POST /trip-plan/:id/members`) → 201 |
| Xem lời mời của chuyến (mọi trạng thái, mới nhất trước) | chủ chuyến | `GET /trip-plan/:id/invitations` |
| Thu hồi lời mời đang chờ | chủ chuyến | `DELETE /trip-plan/:id/invitations/:invitationId` |
| Xem lời mời đang chờ của mình / số lượng (huy hiệu) | người được mời | `GET /trip-plan/invitations`, `GET /trip-plan/invitations/count` |
| Chấp nhận / từ chối | **đúng người được mời** | `POST /trip-plan/invitations/:invitationId/accept` · `/decline` |
| Rời chuyến đi | thành viên | `DELETE /trip-plan/:id/members/:userId` (chính mình) |
| Xóa thành viên, đổi quyền VIEW/EDIT | chủ chuyến | `DELETE` / `PATCH /trip-plan/:id/members/:userId` |
| Xem danh sách thành viên + người tạo | chủ + mọi thành viên | `GET /trip-plan/:id/members` |

- **Validation / lỗi:** thiếu danh tính 400 `IDENTIFIER_REQUIRED`, quyền không phải view/edit 400 `INVALID_ROLE`, tự mời chủ 400 `CANNOT_INVITE_OWNER`, tài khoản không có / không hoạt động 404 `USER_NOT_FOUND` (không phân biệt), đã là thành viên 409 `ALREADY_MEMBER`, đã có lời mời đang chờ 409 `ALREADY_INVITED` (unique index một phần `(tripId, inviteeId)` khi `pending` chặn cả khi gửi đồng thời), đủ 20 chỗ (thành viên + lời mời đang chờ) 409 `MEMBER_LIMIT`. Trả lời: lời mời của người khác hoặc không tồn tại 404 `INVITATION_NOT_FOUND` (không lộ sự tồn tại), đã được trả lời / thu hồi 409 `INVITATION_NOT_PENDING`, quá hạn 410 `INVITATION_EXPIRED` (đánh dấu `expired`), chuyến đã xóa 404 `TRIP_NOT_FOUND`. Chuyển `pending` → trạng thái khác là **nguyên tử** (`findOneAndUpdate` có điều kiện `status: pending`): bấm đúp hay hai thiết bị chỉ có một người thắng, chỉ người thắng tạo `TripMember`. Mời lại được sau khi bị từ chối / thu hồi / hết hạn / đã rời chuyến.
- **Thông báo (không realtime):** `trip_invite` cho người được mời (có `invitationId`; bấm mở tab "Lời mời"), `trip_invite_accepted` / `trip_invite_declined` cho chủ chuyến (bấm mở chuyến đi). Luôn gửi, không phụ thuộc cài đặt thông báo.
- **Lịch sử thay đổi:** thêm `revokeInvitation`, `acceptInvitation`, `declineInvitation`.
- **Database:** collection `tripinvitations` (`tripId`, `inviteeId`, `inviterId`, `role: view|edit`, `status`, `expiresAt`, `respondedAt`, `createdAt`; unique một phần `(tripId, inviteeId)` khi `status = pending`; index `(inviteeId, status, createdAt)` và `(tripId, createdAt)`). `Notification.type` thêm `trip_invite_accepted`, `trip_invite_declined`; `TripChange.action` thêm 3 hành động trên; `ActivityLog.action` thêm `revokeInvitation`. `tripmembers` không đổi.
- **Giao diện web:** `TripMembersDialog` (người tạo chuyến, avatar + tên + ngày tham gia, quyền, mục "Lời mời" với trạng thái `Đang chờ / Đã chấp nhận / Đã từ chối / Đã thu hồi / Hết hạn`, nút thu hồi có `ConfirmModal`), **trang riêng `/invitations`** (`InvitationsPage`, thông báo mở trang này) và cũng là tab **"Lời mời"** ở danh sách chuyến đi (`PendingInvitations`, huy hiệu số lời mời, `/assistant/trips?tab=invitations`; Chấp nhận / Từ chối, lỗi hết hạn / đã xử lý / chuyến đã xóa / đầy). **Mobile:** `TripMembersModal` (cùng nội dung), màn riêng `Invitations` (thông báo mở màn này) và tab "Lời mời" ở màn Chuyến đi (`PendingInvitationsList`; `Assistant` vẫn nhận `params.tab`). Không dùng `window.confirm` hay `<select>`.
- **Admin (đánh giá quyền quản lý thành viên):** admin **không** là thành viên và **không** chấp nhận / từ chối thay người dùng (đó là quyết định cá nhân); admin có quyền kiểm duyệt: xem chủ + thành viên + **mọi lời mời kèm trạng thái** (`GET /admin/trips/:id/members`, `/invitations`, `/history`), **xóa thành viên** (`DELETE /admin/trips/:id/members/:userId`, nhật ký `removeMember`, không xóa được chủ) và **thu hồi lời mời đang chờ** (`DELETE /admin/trips/:id/invitations/:invitationId`, nhật ký `revokeInvitation` mức cảnh báo, ghi vào lịch sử với `actorRole: admin`; lời mời đã xử lý 409). Không có e-mail trong dữ liệu trả về. Giao diện: `TripSharingSection` trong chi tiết chuyến đi `/admin/trips` (danh sách lời mời + thu hồi có xác nhận). **Thống kê:** `GET /admin/invitations/stats` → `{ total, byStatus: { pending, accepted, declined, revoked, expired }, acceptRate }` (lời mời `pending` quá hạn tính là `expired`; `acceptRate` = chấp nhận / (chấp nhận + từ chối), `null` khi chưa ai trả lời), hiển thị ở đầu trang `/admin/trips`. Chưa làm (ngoài phạm vi): giới hạn tần suất mời riêng.

**Test:** backend `unit/models/tripInvitation`, `unit/repositories/tripInvitationRepository`, `unit/services/tripInvitationService` (gửi, trùng, đủ chỗ, hết hạn, chấp nhận, từ chối, thu hồi, thắng/thua khi đồng thời, người khác trả lời), `integration/tripInvitations.test.js` (vòng đời qua HTTP, phân quyền, admin); web `__tests__/features/trips/sharing/PendingInvitations.test.tsx`, `TripMembersInvitations.test.tsx`, `inviteNotification.test.tsx`, `tripsApiMembers.test.ts`, `features/admin/tripSharing.test.tsx`; mobile `__tests__/tripInvitations.test.tsx`; automation `backend/cypress/e2e/trip-invitations.cy.ts` (toàn bộ vòng đời trên MongoDB thật: gửi → thông báo → chấp nhận / từ chối / thu hồi, mời lại, phân quyền, chuyến đã xóa, admin) và `web/cypress/e2e/trips/sharing.cy.ts`, `admin/trips.cy.ts`.

### Chia tiền nhóm (Group Expense Splitting, TRIP-003)

Phụ thuộc AI-007 (sổ chi tiêu) và TRIP-002 (thành viên nhóm). **Không có cổng thanh toán**: ứng dụng chỉ **ghi nhận** ai đã trả ai; tiền được chuyển ngoài ứng dụng (tiền mặt, chuyển khoản...). Chi tiêu nhóm **tách riêng** khỏi sổ chi tiêu cá nhân của chủ chuyến (`/trip-plan/:id/expenses`, vẫn riêng tư): cùng collection `tripexpenses` nhưng có `splitType` khác `none`, và truy vấn cá nhân loại các khoản này ra (nên không tính vào ngân sách AI).

**Quy ước tính tiền:**
- Tiền là **VND nguyên** (không có số lẻ). Chia đều `n` người: mỗi người `floor(amount / n)`, phần dư được cộng **+1 VND cho những người đầu tiên** → tổng các phần luôn đúng bằng số tiền (ví dụ 100 VND / 3 người = 34 + 33 + 33).
- Chia tùy chỉnh: mỗi người một số nguyên ≥ 1, **tổng phải đúng bằng số tiền** (lỗi `INVALID_SHARES`). Người trả (`paidBy`) và người tham gia phải là chủ chuyến hoặc thành viên (`INVALID_SPLIT` / `INVALID_PARTICIPANTS`); người trả không bắt buộc phải tham gia chia.
- Số dư mỗi người: `net = đã trả − phải chịu + đã chuyển − đã nhận` (`net > 0`: nhóm nợ người đó, `net < 0`: người đó nợ nhóm). **Công nợ** tính bằng thuật toán tham lam: người nợ nhiều nhất trả cho người được nợ nhiều nhất, lặp lại → ít khoản chuyển nhất có thể, tổng nợ = tổng được nợ.
- Các lần "đã trả" là bản ghi riêng (`TripSettlement`): `paid` hoặc `voided` (hoàn tác). Bản ghi `voided` **không** tính vào số dư nhưng được giữ trong lịch sử. Một lần trả không được vượt quá khoản nợ hiện tại giữa hai người (`AMOUNT_TOO_HIGH`; không có nợ `NO_DEBT`).

| Việc | Ai | API |
| --- | --- | --- |
| Xem khoản chi nhóm | chủ chuyến + mọi thành viên (xem / sửa) | `GET /trip-plan/:id/split/expenses`, `GET .../:expenseId` |
| Thêm khoản chi `{ name, amount, category, date, splitType: equal\|custom, paidBy, participants }` | chủ chuyến + mọi thành viên | `POST /trip-plan/:id/split/expenses` → 201 |
| Sửa / xóa khoản chi | **người tạo khoản chi** hoặc chủ chuyến (`EXPENSE_FORBIDDEN` 403) | `PUT` / `DELETE /trip-plan/:id/split/expenses/:expenseId` |
| Số dư từng người + công nợ ai nợ ai | mọi thành viên | `GET /trip-plan/:id/split/balances` |
| Lịch sử thanh toán | mọi thành viên | `GET /trip-plan/:id/split/settlements` |
| Đánh dấu đã trả `{ from, to, amount?, note? }` (mặc định trả hết nợ) | **người nợ, người được nợ** hoặc chủ chuyến (`SETTLEMENT_FORBIDDEN` 403) | `POST /trip-plan/:id/split/settlements` → 201 |
| Hoàn tác một lần trả | người nợ, người được nợ hoặc chủ chuyến (đã hoàn tác: 409 `ALREADY_VOIDED`) | `POST /trip-plan/:id/split/settlements/:settlementId/void` |

- **Phân quyền:** mọi route dùng `viewTrip`: **người ngoài nhận 404** (không lộ sự tồn tại của chuyến), nên không đọc / sửa được dữ liệu. Thành viên chỉ-xem vẫn được ghi khoản chi và đánh dấu trả vì đây là việc của chính họ (không sửa lịch trình). Khi một thành viên rời / bị xóa, các khoản chi và công nợ của họ **được giữ** (hiện là "không còn là thành viên", `isMember: false`) để số dư không bị sai.
- **Giao diện web:** khối `GroupExpenses` ở trang chi tiết chuyến đi với 3 tab: *Khoản chi* (danh sách theo ngày, mở chi tiết thấy người trả + phần của từng người, form thêm / sửa: người trả bằng `DropdownSelect`, chọn người tham gia, chia đều hiện sẵn số tiền mỗi người, chia tùy chỉnh hiện số còn lại / vượt), *Công nợ* (đã trả / phải chịu / trạng thái `Được nhận · Cần trả · Đã cân bằng` của từng người, danh sách ai nợ ai và nút "Đánh dấu đã trả" mở form số tiền + ghi chú), *Lịch sử* (mỗi lần trả, trạng thái đã trả / đã hoàn tác, hoàn tác bằng `ConfirmModal`). **Mobile:** `GroupExpenses` trong màn chi tiết chuyến đi (cùng 3 tab; hiện cho mọi vai trò, trước đây sổ chi tiêu chỉ dành cho chủ), `DropdownInput` cho người trả. Không dùng `window.confirm`, `Alert` xác nhận hay `<select>`.
- **Admin (đánh giá tranh chấp / sửa nợ):** admin **không** sửa số tiền hay tự đánh dấu trả thay người dùng (đó là thỏa thuận giữa các thành viên) nhưng có công cụ xử lý tranh chấp: xem toàn bộ chia tiền của chuyến (`GET /admin/trips/:id/split` → khoản chi, số dư, công nợ, lịch sử), **xóa khoản chi** (`DELETE /admin/trips/:id/split/expenses/:expenseId`, nhật ký `removeGroupExpense`) và **hoàn tác một lần trả** (`POST /admin/trips/:id/split/settlements/:settlementId/void`, nhật ký `voidSettlement`; đã hoàn tác 409). **Thống kê:** `GET /admin/split/stats` → `{ groupExpenses, settlements, voidedSettlements, settledAmount }`, hiện ở đầu trang `/admin/trips`; chi tiết chuyến đi admin có mục `TripSplitSection`. Cả hai thao tác ghi vào nhật ký hoạt động.
- **Database:** `tripexpenses` thêm `paidBy`, `splitType: none|equal|custom` (mặc định `none` = khoản chi cá nhân cũ, không cần migrate), `shares: [{ userId, amount }]`, index `(tripId, splitType, date)`. Collection mới `tripsettlements` (`tripId`, `fromUserId`, `toUserId`, `amount`, `note ≤ 200`, `status: paid|voided`, `createdBy`, `voidedBy`, `voidedAt`, `createdAt`). `ActivityLog.action` thêm `removeGroupExpense`, `voidSettlement`.
- **Chưa làm (ngoài phạm vi):** cổng thanh toán / chuyển tiền thật, nhiều loại tiền tệ, chia theo phần trăm, nhắc nợ tự động.

**Test:** backend `unit/services/expenseSplit.test.js` (thuật toán: chia đều và phần dư, chia tùy chỉnh, số dư, rút gọn công nợ, tính chất tổng = 0), `unit/services/tripSplitService.test.js` (nghiệp vụ + phân quyền), `unit/repositories/tripSettlementRepository.test.js`, `integration/tripSplit.test.js` (qua HTTP: người ngoài 404, sửa / xóa của người tạo, thanh toán, hoàn tác, admin); web `__tests__/features/trips/splitValidation.test.ts`, `tripsApiSplit.test.ts`, `components/GroupExpenses.test.tsx`, `features/admin/tripSplit.test.tsx`; mobile `__tests__/splitLib.test.ts`, `apiSplit.test.ts`, `groupExpenses.test.tsx`; automation `backend/cypress/e2e/trip-split.cy.ts` (chia đều, chia tùy chỉnh, thanh toán, hoàn tác, người ngoài, admin trên MongoDB thật) và `web/cypress/e2e/trips/group-expenses.cy.ts`.

### Danh sách chuẩn bị & checklist du lịch bằng AI (Packing List, TRIP-004)

AI gợi ý những thứ cần mang theo dựa trên **điểm đến, ngày khởi hành, số ngày, các hoạt động đã lên lịch** (lấy từ lịch trình của chuyến), loại hình chuyến đi và ghi chú thêm của người dùng (và sở thích du lịch đã lưu, nếu có), rồi người dùng quản lý một **checklist** của riêng mình: thêm / sửa / xóa món, đánh dấu đã chuẩn bị, tự tạo nhóm, xem tiến độ, gợi ý lại. **Dùng lại `utils/gemini.js` (`startChat`, `getResponseText`), `parseJsonObject`, `languageRule()` và `travelPreferenceService.promptSection`: không có AI service mới.**

**Quy ước:**
- **Mỗi người một danh sách riêng cho mỗi chuyến** (unique `(tripId, userId)`). Chủ chuyến, thành viên sửa và thành viên chỉ-xem đều có danh sách của mình; **không ai thấy danh sách của người khác** (mọi truy vấn lọc theo `req.user.id`, mở `itemId` của người khác trả 404). Quyền dùng middleware `viewTrip`: **người ngoài nhận 404** (không lộ sự tồn tại của chuyến). Thành viên chỉ-xem vẫn dùng được vì đây là dữ liệu cá nhân, không sửa lịch trình.
- **7 nhóm chuẩn:** `clothing` (quần áo), `toiletries` (đồ dùng cá nhân), `medical` (thuốc & y tế cơ bản), `documents` (giấy tờ), `electronics` (đồ điện tử), `accessories` (phụ kiện du lịch), `other` (khác). Ngoài ra người dùng tạo **nhóm riêng** (tối đa 10, tên ≤ 40 ký tự, không trùng tên không phân biệt hoa thường / dấu: `CATEGORY_EXISTS` 409; quá 10: `LIMIT`). `item.category` là khóa nhóm chuẩn hoặc `_id` của nhóm riêng; **xóa nhóm riêng thì các món chuyển sang `other`**.
- **Giới hạn món:** tên 1–80 ký tự (`INVALID_NAME`), số lượng nguyên 1–99 (`INVALID_QUANTITY`), ghi chú ≤ 200 (`INVALID_NOTE`), nhóm không tồn tại (`INVALID_CATEGORY`), tối đa 300 món / danh sách (`LIMIT`). **Trùng tên món** (không phân biệt hoa thường, dấu, khoảng trắng) → 409 `ITEM_EXISTS`. Sửa món do AI gợi ý thì món đó thành `source: "manual"` (lần gợi ý lại sẽ không thay nó).
- **Tiến độ:** `progress = { total, packed, percent, complete, byCategory: [{ category, total, packed }] }` được tính ở backend và trả kèm mỗi thao tác thêm / sửa / đánh dấu / xóa món.
- **Gợi ý bằng AI (`POST /trip-plan/:id/packing/generate`, body tùy chọn `{ tripType?, notes? }`):** `tripType` là một trong các loại hình của sở thích du lịch (`relaxation, adventure, cultural, family, romantic, backpacking, luxury, foodie`: `INVALID_TRIP_TYPE`), `notes` ≤ 300 ký tự (`INVALID_NOTES`). AI trả JSON `{ items: [{ name, category, quantity, reason }], notes: [] }` (khoảng 25–45 món, đủ 7 nhóm), backend **kiểm tra trước, chỉ ghi khi hợp lệ**: món thiếu tên / sai nhóm bị bỏ, trùng tên chỉ giữ một, ít hơn 3 món dùng được thì lỗi. AI hỏng, trả không phải JSON hoặc quá ít món → **không lưu gì, danh sách giữ nguyên** (502 `AI_INVALID_RESPONSE`; AI không dùng được → lỗi 503 của Gemini). **Gợi ý lại:** món người dùng tự thêm / đã sửa và **mọi món đã đánh dấu chuẩn bị được giữ**, các món AI **chưa chuẩn bị** được thay bằng gợi ý mới, tên đã có trên danh sách không được thêm lần hai; kết quả `summary: { added, removed, kept }`. Route ghi nhật ký `useAi`.
- **Thời tiết:** (từ TRIP-005 đã có dự báo thật cho chuyến gần ngày đi, xem mục *Dự báo thời tiết*; danh sách chuẩn bị chưa dùng nó) khi viết mục này **chưa có nguồn dữ liệu thời tiết** trong dự án nên không giả vờ có dự báo: prompt yêu cầu AI dựa vào **khí hậu điển hình của điểm đến vào thời điểm khởi hành** và ghi rõ trong `notes` rằng đó là ước đoán theo mùa (giao diện hiện `notes` và một dòng giải thích). Khi có nguồn thời tiết thật, chỉ cần thêm dữ liệu vào `buildPrompt` của `tripPackingService`.

| Việc | API |
| --- | --- |
| Xem danh sách của tôi (`packing: null` khi chưa có) | `GET /trip-plan/:id/packing` |
| Tạo danh sách trống (đã có thì 200, mới tạo 201) | `POST /trip-plan/:id/packing` |
| Xóa toàn bộ danh sách (idempotent) | `DELETE /trip-plan/:id/packing` |
| Gợi ý bằng AI / gợi ý lại `{ tripType?, notes? }` | `POST /trip-plan/:id/packing/generate` |
| Thêm món `{ name, category?, quantity?, note? }` (chưa có danh sách thì tạo luôn) | `POST /trip-plan/:id/packing/items` → 201 |
| Sửa món | `PUT /trip-plan/:id/packing/items/:itemId` (không có gì để sửa: `NOTHING_TO_UPDATE`) |
| Đánh dấu / bỏ đánh dấu đã chuẩn bị `{ packed: true\|false }` | `PATCH /trip-plan/:id/packing/items/:itemId/packed` (`INVALID_PACKED`) |
| Xóa món | `DELETE /trip-plan/:id/packing/items/:itemId` |
| Thêm / đổi tên / xóa nhóm riêng `{ name }` | `POST /trip-plan/:id/packing/categories` → 201, `PUT` / `DELETE .../categories/:categoryId` |

- **Giao diện web:** khối `PackingList` ở trang chi tiết chuyến đi (cho mọi vai trò): thanh tiến độ (`role="progressbar"`, "đã chuẩn bị x/y", phần trăm, thông báo khi xong), panel **AI gợi ý** (loại chuyến đi bằng `DropdownSelect`, ô ghi chú, ghi chú của AI, nút *Gợi ý* / *Gợi ý lại*; gợi ý lại khi còn món AI chưa chuẩn bị thì hỏi bằng `ConfirmModal`), danh sách theo nhóm (nhóm chuẩn có món, rồi mọi nhóm riêng), checkbox đánh dấu **cập nhật ngay và hoàn lại nếu server từ chối**, nhãn *AI*, số lượng, ghi chú, bộ lọc "chỉ món chưa chuẩn bị", form thêm / sửa (nhóm chọn bằng `DropdownSelect`), quản lý nhóm riêng (thêm, đổi tên, xóa có xác nhận), xóa cả danh sách có xác nhận. Xóa một món thì xóa ngay. Responsive, không dùng `window.confirm` hay `<select>`. **Mobile:** `components/PackingList` (`index.tsx`, `AiPanel.tsx`, `ItemForm.tsx`) trong `TripDetail` cho mọi vai trò, cùng chức năng, dùng `DropdownInput` và `ConfirmModal`.
- **Admin:** danh sách chuẩn bị là **dữ liệu cá nhân, riêng tư** nên admin **không xem hay sửa nội dung** (cũng không có route admin đọc danh sách: admin không thuộc chuyến sẽ nhận 404 như người ngoài). Admin chỉ xem **số liệu tổng** ở trang Trợ lý AI, mục "Các công cụ AI khác": `features.packingLists` (số danh sách), `features.packingAiLists` (số danh sách đã có gợi ý AI) và `features.packingItems` (số món) trong `GET /admin/ai`. Việc dùng AI đã nằm trong nhật ký hoạt động (`useAi`). Xóa chuyến đi là xóa mềm: danh sách được giữ nhưng không truy cập được nữa.
- **Database:** collection mới `packinglists` (`tripId`, `userId`, `customCategories: [{ name }]`, `aiNotes: []`, `aiGeneratedAt`, timestamps; unique `(tripId, userId)`) và `packingitems` (`listId`, `tripId`, `userId`, `name`, `category`, `quantity`, `note`, `packed`, `packedAt`, `source: ai\|manual`, timestamps; index `(listId, createdAt)`). Không cần migrate.
- **Chưa làm (ngoài phạm vi):** dữ liệu thời tiết thực tế, mẫu danh sách dùng lại giữa các chuyến, chia sẻ / giao món cho thành viên khác, nhắc nhở chưa chuẩn bị xong trước ngày đi.

**Test:** backend `unit/models/packing.test.js`, `unit/repositories/packingRepositories.test.js`, `unit/services/tripPackingService.test.js` (nghiệp vụ, tiến độ, nhóm riêng, kiểm tra câu trả lời AI, gợi ý lại giữ món thủ công / đã chuẩn bị, AI lỗi không lưu gì), `unit/controllers/tripPackingController.test.js`, `integration/tripPacking.test.js` (qua HTTP: mỗi người một danh sách, người ngoài 404, không đụng được món của người khác), cập nhật `unit/services/adminService.test.js`; web `__tests__/features/trips/packingValidation.test.ts`, `packingProgress.test.ts`, `tripsApiPacking.test.ts`, `components/PackingList.test.tsx`, `pages/TripDetailPage.test.tsx` và `features/admin/adminCommunity.test.tsx` (số liệu ở trang AI); mobile `__tests__/packingLib.test.ts`, `apiPacking.test.ts`, `packingList.test.tsx`; automation `backend/cypress/e2e/trip-packing.cy.ts` (MongoDB thật + AI giả: tạo danh sách, thêm / sửa / xóa món, đánh dấu và tiến độ, nhóm riêng, gợi ý và gợi ý lại, phân quyền, số liệu admin), `web/cypress/e2e/trips/packing.cy.ts` (tạo danh sách, thêm món, đánh dấu đã chuẩn bị / bỏ đánh dấu, AI gợi ý, nhóm riêng) và `web/cypress/e2e/admin/notifications-logs-ai.cy.ts`.

### Dự báo thời tiết cho chuyến đi (Trip Weather Forecast, TRIP-005)

Hiển thị **thời tiết tại điểm đến theo từng ngày của chuyến đi** (nhiệt độ thấp / cao, tình trạng, khả năng mưa, lượng mưa, gió), thời tiết **từng địa điểm** trong ngày, **cảnh báo** ngày bất lợi, và đưa dữ liệu này cho AI để **gợi ý** đổi lịch (trời mưa → hoạt động trong nhà, trời đẹp → ngoài trời). **AI chỉ đề xuất và nêu lý do: không tự đổi lịch trình, người dùng bấm Chấp nhận mới lưu.**

**Nhà cung cấp:** [Open-Meteo](https://open-meteo.com/) (miễn phí, **không cần API key**; dự báo theo ngày, múi giờ của điểm đến `timezone=auto`). Muốn dùng gói thương mại thì đặt `WEATHER_API_KEY` (tự chuyển sang `customer-api.open-meteo.com`). Nhà cung cấp khác chỉ cần cài lại `fetchForecast({ latitude, longitude })` trong `services/weatherProvider.js`.

**Biến môi trường (`backend/.env`, tất cả tùy chọn):** `WEATHER_API_KEY` (trống = dùng bản miễn phí), `WEATHER_API_URL` (đổi địa chỉ API), `WEATHER_FORECAST_DAYS` (số ngày xin dự báo, 1–16, mặc định 16), `WEATHER_CACHE_MINUTES` (thời gian lưu bộ nhớ đệm, mặc định 60), `WEATHER_TIMEOUT_MS` (mặc định 8000), `WEATHER_COOLDOWN_MINUTES` (nghỉ bao lâu sau khi bị giới hạn 429, mặc định 10). Khóa không bao giờ gửi xuống web / mobile.

**Quy ước:**
- **Phạm vi dự báo thật, không giả định.** Nhà cung cấp chỉ dự báo tối đa **16 ngày từ hôm nay** (hôm nay tính theo múi giờ điểm đến). Mỗi ngày của chuyến có `status`: `forecast` (có dự báo), `past` (đã qua: **không** hiện dự báo cũ như thời tiết hiện tại), `beyond_range` (xa hơn phạm vi, kèm `availableFrom` = ngày sẽ có dự báo), `no_date`, `no_location`, `unavailable`. Phản hồi luôn kèm `range { from, to }`, `today`, `maxDays` để giao diện ghi rõ "Dự báo từ … đến …"; chuyến ở xa chỉ nhận thông báo "chưa có dự báo", **không có số liệu bịa**.
- **Tọa độ & múi giờ:** điểm đến được geocode từ `location` của chuyến (lưu 30 ngày); không có thì dùng tâm các địa điểm có tọa độ; không xác định được thì `available: false` (`NO_LOCATION`). Ngày được so theo múi giờ của điểm đến. Thời tiết từng địa điểm dùng tọa độ của địa điểm (làm tròn 2 chữ số để dùng chung bộ nhớ đệm).
- **Bộ nhớ đệm & giới hạn:** collection `weathercaches` (TTL index) lưu dự báo `WEATHER_CACHE_MINUTES` phút; **bản ghi hết hạn không bao giờ được đọc** (không coi dữ liệu cũ là hiện tại); nhiều người cùng xem một điểm đến chỉ gọi nhà cung cấp một lần (gộp request đang chạy). Nhà cung cấp trả 429 → nghỉ theo `Retry-After` hoặc `WEATHER_COOLDOWN_MINUTES`; lỗi mạng / 5xx thử lại một lần. Lỗi trả mã: `WEATHER_RATE_LIMITED` (503), `WEATHER_UNAVAILABLE` (503), `WEATHER_PROVIDER_ERROR` (502).
- **Cảnh báo:** từ mã thời tiết WMO và ngưỡng (`utils/weatherCodes.js`): `storm`, `heavy_rain`, `rain`, `snow`, `heat`, `cold`, `wind`, `fog`; mức `caution` hoặc `severe`. Server chỉ trả khóa, giao diện dịch.
- **Tích hợp AI:** dự báo (chỉ các ngày thật sự có) được đưa vào prompt của **chỉnh sửa lịch trình bằng AI** và **tạo lại một ngày** kèm quy tắc "mưa → ưu tiên trong nhà, đẹp → ngoài trời, ngày không có dự báo thì không đoán"; lỗi thời tiết **không chặn** AI (chạy không có dự báo). Nút **Gợi ý theo thời tiết** gọi `POST /trip-plan/:id/weather/ai-suggestion { dayId }`: trả **bản đề xuất** của ngày đó (`proposal.day.reason` ≤ 300 ký tự giải thích vì sao đổi) cùng `weather.mode` (`indoor` / `outdoor`); **không lưu gì** cho đến khi `POST /day-regeneration/apply`; Từ chối = `DELETE /day-regeneration/:proposalId`. Ngày không có dự báo → 409 `WEATHER_NOT_AVAILABLE` và **không gọi AI**.

| Việc | API | Quyền |
| --- | --- | --- |
| Thời tiết cả chuyến (từng ngày, phạm vi, cảnh báo) | `GET /trip-plan/:id/weather` | mọi người xem được chuyến (người ngoài 404) |
| Thời tiết một ngày + từng địa điểm | `GET /trip-plan/:id/weather/days/:dayId` | như trên |
| AI đề xuất đổi ngày theo thời tiết `{ dayId }` | `POST /trip-plan/:id/weather/ai-suggestion` | chủ chuyến / thành viên sửa (chỉ-xem 403); ghi nhật ký `useAi` |
| Xóa bộ nhớ đệm thời tiết | `DELETE /admin/weather/cache` | admin |

- **Giao diện web:** khối `WeatherWidget` ở trang chi tiết chuyến (phạm vi dự báo thật, số ngày cần chú ý, từng ngày với nhiệt độ / tình trạng / % mưa / gió, nguồn "Open-Meteo" và giờ cập nhật; trạng thái đang tải, lỗi có nút thử lại, không có vị trí), bấm vào ngày để xem **thời tiết từng địa điểm** và nút **Gợi ý trong nhà / ngoài trời** (chỉ người sửa được); bản đề xuất hiện cạnh ngày hiện tại kèm lý do, nút Chấp nhận / Từ chối. Mỗi ngày trong lịch trình có **chấm thời tiết** (`WeatherBadge`). **Mobile:** `components/WeatherWidget` (`index`, `Summary`, `DayDetail`, `Suggestion`, `WeatherBadge`) trong `TripDetail`, `DayCard` nhận prop `weather`. Không dùng `window.confirm` hay `<select>`.
- **Admin:** trang Trợ lý AI có thẻ **Dịch vụ thời tiết** (nhà cung cấp, đã đặt key hay chưa, đang nghỉ do giới hạn hay sẵn sàng, số dự báo / vị trí đang lưu, thời gian lưu) trong `features.weather` của `GET /admin/ai` và nút **Xóa bộ nhớ đệm** (có hộp xác nhận, ghi nhật ký `clearWeatherCache`, xóa luôn trạng thái nghỉ để lần xem sau hỏi lại nhà cung cấp). Thời tiết không chứa dữ liệu riêng tư nên không có gì khác để kiểm duyệt; lượt dùng AI đã nằm trong nhật ký (`useAi`).
- **Database:** collection mới `weathercaches` (`key` unique, `kind: forecast|geo`, `payload`, `fetchedAt`, `expiresAt` với TTL index). Không cần migrate.
- **Chưa làm (ngoài phạm vi):** dự báo theo giờ, cảnh báo thời tiết khắc nghiệt theo thời gian thực, thông báo đẩy khi dự báo đổi, khí hậu theo mùa cho chuyến quá xa (hiện chỉ báo "chưa có dự báo").

**Test:** backend `unit/utils/weatherCodes.test.js`, `unit/services/weatherProvider.test.js` (chuẩn hóa dữ liệu, 429, thử lại), `unit/services/weatherService.test.js` (phạm vi, `beyond_range` / `past`, múi giờ, bộ nhớ đệm hết hạn, gộp request, geocode), `unit/repositories/weatherCacheRepository.test.js`, `unit/controllers/tripWeatherController.test.js`, `integration/tripWeather.test.js` (qua HTTP với nhà cung cấp giả), cập nhật `env.test.js`, `adminService.test.js`, `tripAiEditService.test.js`, `tripDayRegenerateService.test.js`; web `__tests__/features/trips/weatherUi.test.ts`, `tripsApiWeather.test.ts`, `components/WeatherBadge.test.tsx`, `components/WeatherWidget.test.tsx`, `pages/TripDetailPage.test.tsx`, `sharing/TripDetailRoles.test.tsx`, `admin/adminCommunity.test.tsx`; mobile `__tests__/weatherLib.test.ts`, `apiWeather.test.ts`, `weatherWidget.test.tsx`, `tripDetailRoles.test.tsx`; automation `backend/cypress/e2e/trip-weather.cy.ts` (MongoDB thật + **nhà cung cấp thời tiết giả** `stubs/weatherProvider.js` + AI giả: phạm vi, `beyond_range`, `past`, cảnh báo, bộ nhớ đệm, lỗi nhà cung cấp, đề xuất AI không tự lưu, phân quyền, admin xóa cache), `web/cypress/e2e/trips/weather.cy.ts` (xem thời tiết, ngày ngoài phạm vi, thời tiết từng địa điểm, lỗi + thử lại, gợi ý AI chấp nhận / từ chối) và `web/cypress/e2e/admin/notifications-logs-ai.cy.ts`.

### Đa tiền tệ và quy đổi tiền tệ (Multi-Currency & Currency Converter, TRIP-006)

Cho phép chọn **đồng tiền mặc định của chuyến đi**, ghi chi tiêu bằng **bất kỳ đồng tiền nào được hỗ trợ**, xem tỷ giá hiện tại kèm **thời điểm nhà cung cấp cập nhật**, quy đổi chi tiêu thực tế sang một đồng tiền tổng hợp và xem **ngân sách AI** theo đồng tiền người dùng chọn. Có **máy quy đổi** (số tiền, từ, sang, đảo chiều) trên web và mobile.

**Nhà cung cấp:** [ExchangeRate-API](https://www.exchangerate-api.com/docs/free) — bản open access **không cần API key** (`https://open.er-api.com/v6/latest/USD`, cập nhật mỗi ngày một lần). Có key trả phí thì đặt `EXCHANGE_RATE_API_KEY` (tự chuyển sang `https://v6.exchangerate-api.com/v6/<key>/latest/USD`). Một lần gọi trả bảng tỷ giá của **mọi** đồng tiền theo USD nên cả ứng dụng chỉ cần vài lần gọi mỗi ngày; tỷ giá chéo `A → B = rate[B] / rate[A]`. **Không có tỷ giá nào được viết cứng trong code** (test dùng nhà cung cấp giả). Nhà cung cấp khác chỉ cần cài lại `fetchRates(base)` trong `services/currencyProvider.js`.

**Biến môi trường (`backend/.env`, tất cả tùy chọn):** `EXCHANGE_RATE_API_KEY` (trống = bản miễn phí), `EXCHANGE_RATE_API_URL` (đổi địa chỉ API), `EXCHANGE_RATE_CACHE_MINUTES` (bảng tỷ giá được dùng bao lâu trước khi hỏi lại, mặc định 360), `EXCHANGE_RATE_STALE_HOURS` (khi nhà cung cấp lỗi vẫn trả bảng cũ, gắn `stale: true`, tối đa bấy nhiêu giờ, mặc định 72), `EXCHANGE_RATE_TIMEOUT_MS` (mặc định 8000), `EXCHANGE_RATE_COOLDOWN_MINUTES` (nghỉ sau khi bị giới hạn 429, mặc định 30). Khóa không bao giờ gửi xuống web / mobile.

**Thiết kế sổ cái (ledger):**
- **VND là tiền sổ cái.** `TripExpense.amount` vẫn là **số VND nguyên**: mọi tổng, so sánh với ngân sách, số dư chia tiền nhóm đều dùng nó nên code cũ và dữ liệu cũ không đổi. Khoản chi cũ (không có trường mới) được đọc là `currency: "VND"`, `originalAmount = amount`, `exchangeRate = 1`.
- **Không làm mất giá trị gốc, lịch sử không đổi theo tỷ giá mới.** Mỗi khoản chi lưu thêm `currency`, `originalAmount` (số tiền người dùng thật sự trả, đúng số lẻ của đồng tiền đó), `exchangeRate` (VND cho 1 đơn vị **tại thời điểm ghi nhận**), `rateAt` (nhà cung cấp tính tỷ giá lúc nào) và `rateSource`. `amount = làm tròn(originalAmount × exchangeRate)`. Sửa khoản chi: giữ nguyên tỷ giá đã lưu nếu **đồng tiền và số tiền không đổi** (đổi tên, ngày, ghi chú không làm đổi giá trị), đổi số tiền hoặc đồng tiền thì dùng tỷ giá hiện tại; không gửi `currency` khi sửa = giữ đồng tiền của khoản chi. Client **không bao giờ gửi tỷ giá**.
- **Hiển thị theo đồng tiền khác:** `?currency=USD` trên danh sách chi tiêu, báo cáo (`/expenses/summary`) và `budget-estimate`. Mỗi khoản chi được quy đổi **riêng** (khoản đã bằng đồng tiền đó hiện đúng số đã trả) và tổng là **tổng các dòng đã làm tròn** nên cột luôn cộng khớp; ngân sách quy đổi theo tỷ giá hiện tại. Phản hồi có khối `display { currency, decimals, rate, ... }`; các số VND gốc vẫn nằm trong phản hồi và trong database.
- **Làm tròn & độ chính xác:** làm tròn theo **đơn vị nhỏ nhất của đồng tiền** (VND / JPY / KRW 0 số lẻ, USD / EUR 2, KWD 3 — theo ISO 4217), **half away from zero**, có chuẩn hóa nhiễu nhị phân (`1.005 → 1,01`); tỷ giá làm tròn 10 chữ số có nghĩa. Web, mobile và backend dùng cùng quy tắc nên số xem trước chính là số server lưu. Số tiền nhập: đồng tiền không có số lẻ chỉ nhận số nguyên (mọi dấu `.` `,` là dấu nghìn); đồng tiền có số lẻ nhận cả `19,99` lẫn `19.99` (`1.234` = một nghìn hai trăm ba mươi bốn); nhỏ hơn đơn vị nhỏ nhất thì báo lỗi `amountInvalidDecimal`. Tối đa `1.000.000.000.000` khi quy đổi.
- **Chuyến đi:** `TripPlan.currency` (mặc định VND) là đồng tiền ô nhập chi tiêu khởi đầu; mọi người xem được chuyến đều đọc được, **chỉ chủ chuyến** đổi.
- **Ngoài phạm vi:** chi tiêu **chia nhóm** (TRIP-003) vẫn bằng VND; báo cáo PDF vẫn bằng VND; tỷ giá lịch sử theo ngày bất kỳ (chỉ lưu tỷ giá lúc ghi nhận).
- **Lỗi nhà cung cấp:** mã `CURRENCY_RATE_LIMITED` (503, kèm `retryAfter`), `CURRENCY_UNAVAILABLE` (503), `CURRENCY_PROVIDER_ERROR` (502), `CURRENCY_NOT_SUPPORTED` (400). Nhà cung cấp báo 429 → nghỉ theo `Retry-After` hoặc `EXCHANGE_RATE_COOLDOWN_MINUTES`; lỗi mạng / 5xx thử lại một lần; còn bảng cũ trong hạn thì vẫn dùng (`stale`). Gọi tạo khoản chi ngoại tệ khi không có tỷ giá → lỗi, **không tạo khoản chi với tỷ giá bịa**; chi bằng VND không bao giờ cần tỷ giá. Nhiều request cùng lúc chỉ gọi nhà cung cấp một lần.

| Việc | API | Quyền |
| --- | --- | --- |
| Danh sách đồng tiền hỗ trợ + số lẻ (`base` = VND) | `GET /currency/currencies` | đã đăng nhập |
| Tỷ giá `from → to` (kèm `updatedAt`, `fetchedAt`, `stale`, `provider`) | `GET /currency/rate?from=USD&to=VND` | đã đăng nhập |
| Quy đổi `amount` (kết quả đã làm tròn đúng đơn vị) | `GET /currency/convert?from=&to=&amount=` | đã đăng nhập |
| Đồng tiền của chuyến | `GET /trip-plan/:id/currency`, `PUT /trip-plan/:id/currency { currency }` | xem: mọi người xem được chuyến; đổi: chủ chuyến |
| Ghi chi tiêu ngoại tệ | `POST/PUT /trip-plan/:id/expenses { ..., amount, currency }` | như Expense Tracker (chủ chuyến) |
| Xem theo đồng tiền khác | `GET /trip-plan/:id/expenses?currency=`, `.../expenses/summary?currency=`, `.../budget-estimate?currency=` | như API gốc |
| Xóa bộ nhớ đệm tỷ giá | `DELETE /admin/currency/cache` | admin |

- **Giao diện web:** ở khối chi tiêu của chuyến: chọn **đồng tiền của chuyến**, **"Hiển thị số tiền theo"** (lưu theo từng chuyến trên thiết bị, dùng chung cho chi tiêu / tổng kết / ngân sách AI / trang tổng quan ngân sách), nút **Chuyển đổi tiền tệ**, form chi tiêu có chọn đồng tiền (`CurrencySelect` dựng trên `DropdownSelect`, **không dùng `<select>` gốc**) và dòng "≈ … theo tỷ giá hôm nay" + ghi chú tỷ giá được lưu cùng khoản chi. Mỗi khoản chi hiện **số đã trả** trước, rồi giá trị VND và tỷ giá lúc ghi nhận. `RateNote` luôn hiện tỷ giá, giờ nhà cung cấp cập nhật, nguồn, và cảnh báo khi dùng tỷ giá cũ. Lỗi tỷ giá có thông báo đúng nguyên nhân và nút thử lại.
- **Giao diện mobile:** cùng chức năng, dùng `DropdownInput` (không dùng picker gốc): `components/Currency/` (`CurrencySelect`, `DisplayCurrencyPicker`, `CurrencyConverter`, `RateNote`), `lib/currency.ts` (làm tròn / định dạng / đọc số), `lib/displayCurrency.ts`; tích hợp vào `TripExpenses`, `ExpenseSummary`, `BudgetEstimatePanel` và màn hình tổng quan ngân sách. Chuỗi dịch `currency.*` và `trips.expenses.form.*` có đủ 6 ngôn ngữ ở web và mobile.
- **Admin:** trang Trợ lý AI có thẻ **Tỷ giá** (nhà cung cấp, key đã đặt hay chưa — không bao giờ hiện key, sẵn sàng / đang nghỉ do giới hạn, số bảng tỷ giá đang lưu, số đồng tiền hỗ trợ, thời gian lưu) trong `features.currency` của `GET /admin/ai` và nút **Xóa bộ nhớ đệm** (có hộp xác nhận, ghi nhật ký `clearCurrencyCache`). Tỷ giá không chứa dữ liệu riêng tư và khoản chi ngoại tệ vẫn là chi tiêu riêng tư của chủ chuyến nên không có gì khác để kiểm duyệt. Xuất báo cáo của admin vẫn là PDF.
- **Database:** collection mới `currencyratecaches` (`base` unique, `rates`, `providerUpdatedAt`, `fetchedAt`, `expiresAt`, `deleteAt` với TTL index); `tripexpenses` thêm `currency`, `originalAmount`, `exchangeRate`, `rateAt`, `rateSource`; `tripplans` thêm `currency`. **Không cần migrate:** dữ liệu cũ được đọc như VND.

**Test:** backend `unit/utils/currencies.test.js` (làm tròn, số lẻ), `unit/services/currencyProvider.test.js` (chuẩn hóa, 429, thử lại, lỗi trong body 200), `currencyService.test.js` (tỷ giá chéo, bộ nhớ đệm, bảng cũ, gộp request), `tripExpenseCurrency.test.js` (snapshot tỷ giá, sửa không đổi tỷ giá, hiển thị theo đồng tiền khác, tổng khớp), `tripBudgetCurrency.test.js`, `tripCurrencyService.test.js`, `unit/repositories/currencyRateRepository.test.js`, `unit/controllers/currencyController.test.js`, `integration/currency.test.js` (qua HTTP), cập nhật `env.test.js`, `adminService.test.js`; web `__tests__/features/currency/` (`format`, `currencyApi`, `CurrencyConverter`, `CurrencySelect`), `features/trips/` (`tripsApiCurrency`, `expenseValidationCurrency`, `budgetCurrency`, `components/TripExpensesCurrency`), `features/admin/adminCommunity.test.tsx` (thẻ Tỷ giá); mobile `__tests__/` (`currencyLib`, `expensesLibCurrency`, `apiCurrency`, `currencyComponents`, `tripExpensesCurrency`, `budgetCurrency`); automation `automation/backend/cypress/e2e/trip-currency.cy.ts` (nhà cung cấp giả `stubs/currencyProvider.js`, điều khiển bằng `external.currency`: `rates`, `updatedAt`, `error`), `automation/web/cypress/e2e/trips/currency.cy.ts` và thẻ Tỷ giá trong `admin/notifications-logs-ai.cy.ts`.

### Trợ lý du lịch trực tiếp (Live Travel Copilot, AI-008)

Trợ lý AI trò chuyện **trong ngữ cảnh một chuyến đi**: người dùng mở từ chi tiết kế hoạch, hỏi nhiều lượt ("trong lúc chờ làm gì?", "còn kịp ghé thêm điểm nào không?", "mai cần chuẩn bị gì?", "buổi chiều còn lại hợp với hoạt động nào?") và nhận câu trả lời **dựa trên lịch trình thật**, kèm lý do, tham chiếu tới ngày / địa điểm trong kế hoạch và phương án thay thế. Đây **không phải** tạo lịch trình (tạo lịch trình, tạo lại một ngày AI-005 và chỉnh lịch trình bằng AI giữ nguyên; Copilot không sửa kế hoạch) và **không phải** chat tự do (`/chat`, `ChatAi` giữ nguyên, không có chuyến đi): Copilot dùng lại **cùng hàm gọi Gemini** (`utils/gemini.js`, khóa `API_KEY_CHAT`) nhưng có model, quyền truy cập và dữ liệu riêng.

- **Model mới (4 collection):** `TravelConversation` { userId, tripPlanId, title (≤ 120), selectedDate (`YYYY-MM-DD` hoặc trống = cả chuyến), messageCount }; `TravelMessage` { conversationId, role `user` / `assistant`, content, `metadata` (ngày hỏi, tham chiếu, nguồn, khuyến nghị, giả định, thống kê ngữ cảnh) }; `TravelAssistantUsage` (mỗi yêu cầu một dòng **không có nội dung**: userId, kết quả `ok` / `failed` / `blocked` / `rate_limited`, mã lỗi, độ trễ; **tự xóa sau 90 ngày**); `TravelAssistantSettings` (một bản duy nhất, xem "Cấu hình"). Xóa cuộc trò chuyện xóa luôn tin nhắn của nó.
- **API (`/travel-assistant/*`, sau `authenticate` + role `user` / `admin` + quyền `chatAi`; 401 không token, 403 khi admin đã tắt quyền `chatAi` của role `user`):**

| Endpoint | Làm gì |
| --- | --- |
| `GET /trips/:tripPlanId/context` | chuyến đi + các ngày / địa điểm có thể chọn khi hỏi (`{ trip, role, itinerary: { days[{ id, number, date, title, activities[{ id, name, location }] }], omittedDays } }`), không trả ghi chú hay chi phí. Người lạ → 404 |
| `POST /conversations` | tạo cuộc trò chuyện `{ tripPlanId, title?, date? }` → 201 `{ conversation }` |
| `GET /conversations?tripPlanId=` | các cuộc trò chuyện **của chính mình**, mới nhất trước (tối đa 100); mỗi dòng có `tripAccessible` và `trip` (`null` nếu không còn mở được chuyến) |
| `GET /conversations/:id` | `{ conversation, messages }` |
| `PATCH /conversations/:id` | đổi tên `{ title }` (1–120 ký tự) |
| `DELETE /conversations/:id` | xóa cuộc trò chuyện cùng tin nhắn |
| `POST /conversations/:id/messages` | hỏi `{ message, date?, today?, references?: [{ type: "day" \| "activity", id }] }` → 201 `{ message, conversation, userMessage, assistantMessage }` |

- **Kiểm soát truy cập (không đọc được chuyến đi mình không xem được):** cuộc trò chuyện thuộc về **một người dùng**; người khác, thành viên cùng chuyến và cả **admin** đều nhận **404** khi đọc / sửa / xóa / hỏi (không lộ là có tồn tại). Mỗi lần mở hoặc gửi tin, chuyến đi được **kiểm tra lại** (`tripAccessService`: chủ chuyến hoặc thành viên `view` / `edit`, kế hoạch chưa xóa). Mất quyền (bị xóa khỏi nhóm, chuyến bị xóa) → **403 `TRIP_ACCESS_LOST`**, không có gì của chuyến bị trả về; người đó vẫn đổi tên và xóa được cuộc trò chuyện. AI chỉ nhận **đúng chuyến của cuộc trò chuyện** và sở thích du lịch **của chính người hỏi**; `date` phải là ngày của chuyến (400 `DATE_NOT_IN_TRIP`), `references` phải thuộc chuyến (400 `INVALID_REFERENCE`, tối đa 5).
- **Lấy ngữ cảnh (`travelContextService`):** đọc lịch trình thật (ngày, địa điểm, mô tả ngắn), thông tin chuyến, sở thích của người hỏi và dự báo thời tiết **chỉ khi** nhà cung cấp đã trả lời (TRIP-005; không có thì nói rõ là không biết). **Không đọc** ghi chú, chi phí, ngân sách, danh sách đồ, công nợ nhóm. Mỗi ngày / địa điểm có mã ngắn `D1`, `D1.A2` để AI trích dẫn. **Giới hạn kích thước:** tối đa 30 ngày, 10 địa điểm mỗi ngày, ~7000 ký tự ngữ cảnh (phần xa ngày đang hỏi bị cắt trước, trả lời có `context.truncated`), 12 tin nhắn / 6000 ký tự lịch sử, 1000 ký tự mỗi câu hỏi, 1200 token trả lời. Văn bản của người dùng đi vào prompt là **dữ liệu** (một dòng, bỏ `<` `>`, nằm trong khối `<trip_data>`), không thể đóng khối hay giả làm chỉ dẫn.
- **Câu trả lời và độ tin cậy:** AI được yêu cầu trả JSON `{ answer, recommendations[{ title, why, ref, alternative }], references[], assumptions[] }` (Gemini JSON mode). Server **kiểm tra lại**: mã trích dẫn không có trong kế hoạch bị bỏ, id bịa không bao giờ tới người dùng. Giao diện tách rõ **"Đã đối chiếu với kế hoạch"** (nguồn và tham chiếu do **server** gắn: lịch trình, sở thích, thời tiết) với **"AI giả định"** (`assumptions`, chưa xác minh); câu không gắn với kế hoạch nào có `grounded: false`. Trả lời không phải JSON vẫn được giữ nguyên văn (`structured: false`, không có tham chiếu). Prompt cấm bịa giờ mở cửa, giá, giao thông; không có nhà cung cấp dữ liệu trực tiếp thì nói là chưa biết.
- **Lỗi và thử lại (yêu cầu lỗi không lưu gì, gửi lại đúng câu hỏi là thử lại):** quá hạn → **504 `AI_TIMEOUT`**; nhà cung cấp lỗi → **502 `AI_ERROR`** (`retryable: true`); không có câu trả lời (bộ lọc an toàn) → **502 `AI_NO_ANSWER`**; JSON không có `answer` → **502 `AI_INVALID_RESPONSE`**; vượt hạn mức → **429 `COPILOT_RATE_LIMITED`** (`scope`, `limit`, `retryAfterSeconds`); đã tắt → **503 `COPILOT_DISABLED`** (chỉ tạo mới và hỏi; vẫn đọc, đổi tên, xóa được); tối đa **100 cuộc trò chuyện** (409 `CONVERSATION_LIMIT`) và **200 tin nhắn** mỗi cuộc (409 `CONVERSATION_FULL`); câu hỏi trống 400 `INVALID_MESSAGE`, quá 1000 ký tự 400 `MESSAGE_TOO_LONG`. **Yêu cầu lỗi không tính vào hạn mức.**
- **Cấu hình AI:** biến môi trường dùng chung với chat (`API_KEY_CHAT`, `MODEL_NAME`, `MODEL_FALLBACKS`); khóa **không bao giờ** gửi ra giao diện. Admin chỉnh thêm trong `/admin/travel-assistant` (lưu ở `TravelAssistantSettings`, đổi có hiệu lực từ yêu cầu kế tiếp): `enabled` (mặc định bật), `hourlyLimit` 1–1000 (mặc định 30) và `dailyLimit` 1–10000 (mặc định 150, không thấp hơn giới hạn theo giờ) **cho mỗi người dùng**, `timeoutSeconds` 5–60 (mặc định 25), `preferredModel` (chỉ nhận mô hình có trong cấu hình máy chủ, trống = mô hình mặc định). Dữ liệu sai → 400 (`INVALID_SETTINGS`, `INVALID_LIMITS`, `INVALID_MODEL`, `NO_SETTINGS`).
- **Mở rộng giọng nói:** đầu vào đi qua `inputAdapters` trong `travelAssistantService` (hiện chỉ có `text`; lưu ở `metadata.inputType`); ô nhập của web (`CopilotComposer`) và mobile (`CopilotComposer`) có sẵn khe `extra` để gắn nút micro chỉ cần đưa chữ vào ô nhập. Chưa có nhận dạng giọng nói trong ticket này.
- **Web:** nút **Hỏi trợ lý** ở chi tiết kế hoạch và liên kết **Hỏi trợ lý về ngày này** trong từng ngày dẫn tới `/assistant/trips/:id/copilot` (`?day=` mở sẵn ngày đó, `?c=` mở lại một cuộc trò chuyện). Trang có: khung ngữ cảnh chuyến đang dùng (tên, nơi đến, ngày, số ngày / địa điểm AI biết, ngày đang hỏi, lưu ý không có dữ liệu trực tiếp), câu hỏi gợi ý, chọn ngày và địa điểm bằng `DropdownSelect`, bong bóng người dùng / AI, chấm **đang trả lời**, chip tham chiếu mở đúng ngày của chuyến (địa điểm còn có liên kết tới trang điểm đến), khuyến nghị kèm lý do và phương án thay thế, danh sách giả định, ngăn **Cuộc trò chuyện** (mở, đổi tên, xóa bằng hộp thoại của app, **không dùng `window.confirm`**, tạo mới), trạng thái trống / đang tải / lỗi và nút **Thử lại**.
- **Mobile:** màn `TripCopilot` (đăng ký trong `RootNavigator`) cùng cấu trúc: nút nổi **Hỏi trợ lý** ở chi tiết kế hoạch, liên kết hỏi theo ngày trong `DayCard`, `CopilotContextBanner`, `CopilotMessage`, `CopilotReference` (mở ngày trong kế hoạch hoặc trang đánh giá điểm đến), `CopilotComposer` (chọn ngày / địa điểm bằng `DropdownInput`), `CopilotHistory` (đổi tên, xóa bằng `alert.confirm`), hook `useCopilotChat`.
- **Quản trị (admin):** trang **Trợ lý chuyến đi** `/admin/travel-assistant` (menu quản trị; quyền xem `viewReports`, đổi quy tắc `manageSettings`) theo dõi **chỉ bằng số liệu**: số cuộc trò chuyện, tin nhắn, người đang dùng, số yêu cầu / lỗi / vượt giới hạn, tỷ lệ lỗi, thời gian trả lời trung bình, biểu đồ theo ngày, lỗi theo nguyên nhân, người dùng nhiều nhất (chỉ số yêu cầu), nhà cung cấp và danh sách mô hình (không có khóa), kỳ 7 / 14 / 30 ngày (`?days=`, khác → 400 `INVALID_PERIOD`), **xuất PDF** (`POST /admin/export/pdf`) và biểu mẫu **Quy tắc sử dụng** (bật / tắt, hạn mức, timeout, mô hình). Mỗi lần đổi quy tắc ghi nhật ký `updateTravelAssistant`; lưu lại đúng giá trị đang có thì không ghi gì (`Settings unchanged`). **Nội dung cuộc trò chuyện là riêng tư:** admin không đọc được tin nhắn, tiêu đề hay tên chuyến (API quản trị không trả về), nên **không có chức năng gỡ / kiểm duyệt nội dung**; biện pháp có sẵn là tắt cả tính năng, hạ hạn mức hoặc tắt quyền `chatAi` của role `user` (ADMIN-002, Copilot đi theo quyền này).
- **Test:** backend `unit/models/travelAssistant.test.js`, `unit/repositories/travelRepositories.test.js`, `unit/services/` (`travelContextService`, `travelAssistantService` với Gemini mock: JSON hợp lệ / sai, timeout, lỗi nhà cung cấp, không có câu trả lời, lịch sử và giới hạn; `tripAccessService`, `travelAssistantSettingsService`, `travelAssistantUsageService`, `travelAssistantAdminService`), `unit/middleware/travelConversation.test.js`, `unit/controllers/travelAssistantController.test.js`, `integration/travelAssistant.test.js` (HTTP: cách ly người dùng, thành viên, admin, mất quyền, xác thực, quota, tắt tính năng) và `integration/travelAssistantAdmin.test.js`; web `__tests__/features/travelAssistant/` (api, tin nhắn, ô nhập, danh sách cuộc trò chuyện, trang) và `features/admin/travelAssistant*.test.*`; mobile `__tests__/` (`copilotLib`, `copilotComponents`, `copilotHistory`, `tripCopilot` và lối vào trong `tripDetailRoles`); automation: `automation/backend/cypress/e2e/travel-assistant.cy.ts` (API thật, AI giả; đọc lại những gì AI nhận được) và `automation/web/cypress/e2e/assistant/copilot.cy.ts`, `admin/travel-assistant.cy.ts` (giao diện: tạo, hỏi, lịch sử, đổi tên, xóa, thử lại, lỗi, trang quản trị).

### Trợ lý khôi phục sự cố chuyến đi (AI Travel Disruption Recovery, AI-009)

Khi có sự cố ngoài dự kiến (chuyến bay trễ / hủy, sự cố di chuyển, điểm tham quan đóng cửa, lỡ lịch đặt, đổi lịch, việc cá nhân, khác), người dùng **báo sự cố**, AI **phân tích ảnh hưởng**, đề xuất **nhiều phương án khôi phục**, người dùng **xem trước** rồi **tự xác nhận** mới áp dụng, và **hoàn tác** được. Tính năng này **tách riêng** khỏi tạo lại một ngày (AI-005), tối ưu tuyến (AI-004) và chỉnh lịch trình bằng AI: chúng giữ nguyên. Ứng dụng **không đặt lại vé hay đặt chỗ** và không có nhà cung cấp dữ liệu chuyến bay / đặt chỗ, nên mọi sự cố được ghi là **do người dùng báo** (`source: "user_reported"`) và giao diện luôn nhắc điều đó.

- **Model mới (5 collection):** `TravelDisruption` { tripPlanId, reportedBy, category, customCategory, description, affectedActivityIds, date, expectedDelayMinutes, attachments, source, status, analysis, createdAt }; `RecoverySuggestion` { disruptionId, scenario, title, impactSummary, proposedChanges, timeImpactMinutes, pros, cons, verify, baseFingerprint, status, createdAt }; `RecoveryHistory` { tripPlanId, disruptionId, suggestionId, previousSnapshot, appliedSnapshot, appliedBy, undoneAt, undoneBy, createdAt }; `DisruptionAssistantSettings` (một bản duy nhất); `DisruptionAssistantUsage` (mỗi yêu cầu một dòng **không có nội dung**, tự xóa sau 90 ngày).
- **Trạng thái:** `reported` → `analyzed` → `options_ready` → `applying` → `applied` → `undone`.
- **API** (sau `authenticate` + role `user` / `admin` + quyền `planTrips`):

| Endpoint | Làm gì |
| --- | --- |
| `POST /trips/:tripId/disruptions` | báo sự cố `{ category: flight\|transport\|attraction_closure\|missed_reservation\|schedule_change\|personal\|other, customCategory? (≤ 60, chỉ với other), description (1–1000), affectedActivityIds? (≤ 20, thuộc chuyến), date? (ngày của chuyến; mặc định ngày sớm nhất của địa điểm đã chọn), expectedDelayMinutes? (0–10080), attachments? (≤ 3 ảnh do chính người báo tải lên) }` → 201 |
| `GET /trips/:tripId/disruptions` | lịch sử sự cố của chuyến, mới nhất trước |
| `GET /disruptions/:id` | sự cố, phân tích, các phương án kèm xem trước so với lịch hiện tại (`stale`, `applicable`), lịch sử áp dụng, `canEdit` |
| `POST /disruptions/:id/analyze` | AI phân tích ảnh hưởng; không đổi lịch |
| `POST /disruptions/:id/recovery-options` | AI đề xuất phương án (cần phân tích trước); không đổi lịch |
| `POST /disruptions/:id/apply` | `{ suggestionId, confirm: true }`; **cách duy nhất** để một phương án đổi lịch |
| `POST /disruptions/:id/undo` | `{ confirm: true }`; khôi phục các ngày như trước |

- **Quyền:** chủ chuyến và thành viên `edit` được báo, phân tích, áp dụng, hoàn tác; thành viên `view` chỉ đọc (403 `VIEW_ONLY` khi ghi); người lạ và **admin** nhận 404.
- **AI (Gemini JSON mode, temperature 0.4):** phân tích trả tóm tắt, địa điểm bị ảnh hưởng (`blocked` / `delayed` / `at_risk`), phụ thuộc, xung đột lịch, thời gian còn lại, việc cần xác minh. Địa điểm người dùng đã chọn luôn được giữ; **server tự tính** các hoạt động phía sau và số ngày còn lại; mã bịa bị bỏ. Phương án: `minor_adjust` (giữ lịch, chỉ đổi thứ tự), `replace`, `move`, `skip`. Mỗi phương án được **mô phỏng trên lịch thật** và bị loại nếu đụng địa điểm đã hoàn thành, ngày trước sự cố, chuyển vào chính ngày đó, quá 10 địa điểm một ngày, trùng địa điểm hay đổi một địa điểm hai lần; cần ít nhất 2 phương án hợp lệ. Câu nào nói đã đặt / đặt lại chỗ bị loại. **Chi phí phát sinh luôn để trống** (không có nguồn giá tin cậy); chi phí từng ngày của chuyến giữ nguyên.
- **Áp dụng và hoàn tác:** bản gốc được lưu vào `RecoveryHistory` **trước** lần ghi đầu tiên, ghi lỗi thì khôi phục ngay. Lịch đã đổi từ lúc tạo phương án → 409 `ITINERARY_CHANGED` (tạo lại phương án). Không hoàn tác được (409 `UNDO_CONFLICT`) nếu lịch đã bị sửa sau khi áp dụng hoặc địa điểm thay thế đã được hoàn thành. Lịch sử thay đổi của chuyến ghi `applyRecovery` / `undoRecovery`.
- **Lỗi:** 400 `INVALID_CATEGORY` / `INVALID_DESCRIPTION` / `INVALID_ACTIVITY` / `DATE_NOT_IN_TRIP` / `INVALID_DELAY` / `INVALID_ATTACHMENT` / `CONFIRMATION_REQUIRED`; 404 `SUGGESTION_NOT_FOUND`; 409 `NOT_ANALYZED` / `ALREADY_APPLIED` / `NOTHING_TO_UNDO` / `DISRUPTION_LIMIT` (tối đa 50 báo cáo mỗi chuyến); 429 `DISRUPTION_RATE_LIMITED` (`scope`, `limit`, `retryAfterSeconds`); 502 `AI_INVALID_RESPONSE`; 503 với mã `AI_*` khi nhà cung cấp lỗi, `DISRUPTION_DISABLED` khi admin tắt. AI lỗi thì không đổi gì; chỉ yêu cầu **được trả lời** mới tính vào hạn mức.
- **Web:** nút cảnh báo ở chi tiết kế hoạch → `/assistant/trips/:id/disruptions` (biểu mẫu báo sự cố với `DropdownSelect`, ảnh đính kèm, lịch sử) → `/assistant/trips/:id/disruptions/:disruptionId` (phân tích, so sánh phương án, xem trước trước / sau, xác nhận bằng `ConfirmModal`, hoàn tác).
- **Mobile:** màn `TripDisruptions` và `Disruption` cùng cấu trúc, mở từ nút cảnh báo ở chi tiết kế hoạch.
- **Quản trị (admin):** trang `/admin/disruptions` (xem: `viewReports`; đổi quy tắc: `manageSettings`) chỉ hiện **số tổng**: số sự cố, người dùng, yêu cầu AI, lỗi của nhà cung cấp theo nguyên nhân, loại sự cố, trạng thái, biểu đồ theo ngày (kỳ 7 / 14 / 30), xuất PDF; bật / tắt, hạn mức mỗi người theo giờ (1–1000, mặc định 10) và theo ngày (1–10000, mặc định 40), timeout (5–90 giây, mặc định 40). Admin **không đọc được** mô tả, chuyến đi, nội dung phân tích hay ai đã báo, nên không có chức năng gỡ nội dung. Đổi quy tắc ghi nhật ký `updateDisruptionAssistant`.
- **Test:** backend `integration/disruption.test.js`, `unit/repositories/disruptionRepositories.test.js`; web `__tests__/features/disruption/`, `features/admin/disruptions.test.tsx`; mobile `__tests__/disruption.test.tsx`, `apiDisruption.test.ts`; automation `automation/backend/cypress/e2e/disruption.cy.ts`, `automation/web/cypress/e2e/trips/disruption.cy.ts`, `admin/disruptions.cy.ts`.

### Trợ lý ẩm thực và thực đơn bằng AI (AI Food & Menu Intelligence, AI-010)

Chụp hoặc tải ảnh thực đơn, AI đọc chữ (nhiều ngôn ngữ) và liệt kê món, giá, nhóm món; đối chiếu với chế độ ăn của người dùng. **Một bức ảnh không bao giờ chứng minh được món ăn không chứa chất gây dị ứng**: ứng dụng không có trạng thái "an toàn", luôn hiện lời nhắc hỏi lại nhà hàng.

- **Model mới (6 collection):** `MenuAnalysis` { userId, tripPlanId, imageReference, language, menuLanguage, extractedText, status, errorCode, dishCount, createdAt }; `RecognizedDish` { analysisId, userId, name, translatedName, description, category, cookingMethod, ingredients (`source`: `menu` | `inferred`), estimatedPrice, confidence, metadata }; `FoodPreference` { userId, preferenceType, excludedIngredients }; `SavedDish` (bản sao của món, tối đa 500, còn lại khi xóa lần phân tích); `FoodIntelligenceSettings`; `FoodIntelligenceUsage` (không có nội dung, tự xóa sau 90 ngày).

| API (user, admin + quyền `planTrips`; chỉ của chính mình, người khác 404) | Việc |
|---|---|
| `POST /food-intelligence/analyze` | multipart `image` (JPEG / PNG / WEBP), `tripPlanId?` → 201 `{ analysis, extractedText, preferences, dishes }` |
| `GET /food-intelligence/analyses?page=` | lịch sử (20 mỗi trang) và giới hạn tải lên |
| `GET\|DELETE /food-intelligence/analyses/:id` | kết quả; xóa cả ảnh |
| `GET /food-intelligence/analyses/:id/image` | ảnh riêng tư (`Cache-Control: private, no-store`) |
| `GET /food-intelligence/dishes/:id` | món, các câu đã hỏi |
| `POST /food-intelligence/dishes/:id/questions` | `{ question }` (1–300 ký tự) → 201 |
| `POST /food-intelligence/dishes/:id/save` | lưu vào bộ sưu tập |
| `GET /food-intelligence/saved-dishes`, `DELETE .../:id` | bộ sưu tập |
| `GET\|PUT /food-intelligence/preferences` | `preferenceType`: `vegetarian`, `vegan`, `halal`, `gluten_free`, `dairy_free`; `excludedIngredients` (≤ 30, mỗi mục ≤ 40 ký tự) |

Mã lỗi: `IMAGE_MISSING`, `IMAGE_TYPE`, `IMAGE_TOO_LARGE` (413), `UPLOAD_ERROR`, `MENU_UNREADABLE` (422), `AI_INVALID_RESPONSE` (502), `AI_*`, `FOOD_DISABLED` (503), `FOOD_RATE_LIMITED` (429), `INVALID_PREFERENCES`, `INVALID_QUESTION`, `COLLECTION_FULL` (409).

- **Đã ghi và AI đoán:** nguyên liệu chỉ được coi là "ghi trên thực đơn" khi đúng những chữ đó có trong tên hoặc mô tả món; còn lại là ước đoán, kèm mức độ chắc chắn. Câu AI khẳng định món an toàn bị loại bỏ.
- **Độ phù hợp:** tính ở server mỗi lần đọc (đổi sở thích áp dụng cả cho kết quả cũ): `conflict`, `possible_conflict`, `unknown`, `no_conflict_found`, `not_checked`; nêu lý do, nguồn và món thay thế. Halal: thịt, gia cầm cần hỏi về chứng nhận.
- **Bảo vệ ảnh:** bucket GridFS riêng `menuImages`, chỉ chủ ảnh đọc được; ảnh không đọc được bị xóa ngay; tác vụ mỗi giờ xóa ảnh quá hạn (mặc định 30 ngày), kết quả món vẫn giữ.
- **Web:** `/food` (chụp / chọn ảnh, xem trước và cắt ảnh, tiến trình, lịch sử), `/food/analyses/:id`, `/food/dishes/:id`, `/food/saved`, `/food/preferences`; lối vào ở trang chủ và chi tiết kế hoạch.
- **Mobile:** màn hình `FoodMenu`, `FoodAnalysis`, `FoodDish`, `FoodSaved`, `FoodPreferences` (máy ảnh và thư viện). xem trước và cắt ảnh bằng `react-native-image-crop-picker` (sau khi kéo code: `npm install`, build lại app; iOS chạy `pod install`).
- **Quản trị (admin):** trang `/admin/food-intelligence` (xem: `viewReports`; đổi quy tắc: `manageSettings`): số lần phân tích và câu hỏi, lỗi theo nguyên nhân, thời gian xử lý, số ảnh đang lưu, xuất PDF; bật / tắt, hạn mức theo giờ (mặc định 20) và ngày (60), timeout (10–120 giây), ảnh lớn nhất (1–10 MB, mặc định 5), số ngày giữ ảnh, mô hình thử trước (Google Gemini, dùng chung cấu hình AI, không cần biến môi trường mới). Admin **không xem được** ảnh hay món của người dùng.
- **Test:** backend `integration/foodIntelligence.test.js`, `unit/services/foodRules.test.js`, `unit/repositories/foodRepositories.test.js`; web `__tests__/features/food/`, `features/admin/foodIntelligence.test.tsx`; mobile `__tests__/foodIntelligence.test.tsx`; automation `automation/backend/cypress/e2e/foodIntelligence.cy.ts`, `automation/web/cypress/e2e/food/food.cy.ts`, `admin/food.cy.ts`.

### Quản lý vai trò người dùng (Manage User Roles, ADMIN-001)

Admin đổi vai trò của tài khoản. **Hệ thống role đã có sẵn và được giữ nguyên**: `User.role` ∈ `ROLES = ["user", "admin"]` (`backend/src/models/User.js`), mặc định `user`; **không thêm role mới** (xác minh trong source: `requireRole("user", "admin")` và `requireRole("admin")` chỉ biết hai role này). Ticket chỉ thêm route riêng và siết quy tắc.

- **Ai được đổi:** chỉ role `admin` (`router.use(authenticate, requireRole("admin"))` cho cả `/admin/*`). Role đọc từ database ở **mỗi request** (`authenticate`), nên người bị hạ quyền mất quyền admin ngay, người được nâng quyền dùng được ngay, không cần đăng nhập lại. Người dùng thường: 403 (token thiếu: 401).
- `PATCH /admin/users/:id/role` body `{ role: "user" | "admin" }` → trả tài khoản sau khi đổi. Lỗi: **400** role không thuộc danh sách (`Role must be one of: user, admin`) hoặc id sai định dạng → 404; **403** đổi role của **chính mình** (không ai tự nâng hay tự hạ quyền; vì vậy admin cuối cùng không bao giờ bị hạ: người thao tác luôn là một admin khác); **404** tài khoản không có / đã xóa; **409** tài khoản đã có role đó (không ghi gì, không ghi nhật ký). `PATCH /admin/users/:id` với `role` dùng chung các quy tắc (kiểm tra role, đã xóa, trùng role).
- `GET /admin/roles` trả thêm `roles` (danh sách role hợp lệ) cùng `members` và `permissions`.
- **Nhật ký:** mỗi lần đổi ghi `ActivityLog` `changeRole` mức `warning`, `target` = `@username: cũ → mới` (ai đổi = `actor`), xem ở `/admin/activity-logs`.
- **UX (web `UserRoleDialog`):** menu hàng người dùng → **Đổi vai trò** (vô hiệu với tài khoản của chính mình): hiện vai trò hiện tại, danh sách vai trò kèm mô tả tác động, nút **Đổi vai trò** chỉ bật khi chọn role khác, cần bấm xác nhận trong hộp thoại; thành công thì đóng, hiện thông báo và làm mới danh sách, số thành viên ở trang Vai trò và nhật ký; lỗi thì hộp thoại ở lại kèm thông báo của backend. Mobile không có khu vực admin nên không đổi.
- **Test:** backend `unit/services/adminUsers.test.js` (`changeUserRole`: nâng / hạ, tự đổi, role sai, tài khoản không có / đã xóa, trùng role, ghi nhật ký), `unit/controllers/adminContentControllers.test.js`, `integration/app.test.js` (401 / 403 người dùng thường / tự đổi / role sai); web `__tests__/features/admin/users.test.tsx`, `features/api/adminApis.test.ts`; automation `backend/.../admin.cy.ts`, `web/.../admin/users.cy.ts`.

### Quản lý quyền truy cập (Manage Permissions, ADMIN-002)

Admin xem và chỉnh quyền của từng role. **Cơ chế phân quyền cũ được giữ nguyên**: role cố định `user` | `admin`, các route vẫn có `authenticate` + `requireRole(...)`. Ticket chỉ thêm một lớp `requirePermission(name)` đặt **sau** `requireRole` ở 3 router mà quyền có thể tắt: `/trip-plan/*` (`planTrips`), `/chat/*` (`chatAi`), `/challenge/*` (`completeChallenges`). Kiểm tra nằm ở backend, ẩn nút trên web không thay thế được.

- **Danh mục quyền** (`services/permissionService.js`, `PERMISSIONS`): 10 quyền, mỗi quyền có role mặc định và cờ `editable`. Chỉ 3 quyền trên (`editable: true`) và chỉ cho role `user` mới đổi được; các quyền còn lại (xem bảng xếp hạng, xóa tài khoản của mình, các quyền chỉ của admin) là cố định. **Role `admin` luôn giữ mọi quyền** (không tự khóa mình), và không ai cấp được quyền chỉ của admin cho user (chống leo thang đặc quyền).
- **Lưu trữ:** model `RolePermission` { role (unique), denied[], updatedBy, updatedAt } chỉ lưu những quyền **đã bị thu hồi**; không có bản ghi = dùng mặc định, nên không cần migrate. Quyền được đọc từ database ở **mỗi request** (admin luôn qua, không đọc DB), nên đổi xong có hiệu lực ngay.
- `GET /admin/roles` → `{ roles, members, permissions: [{ permission, roles, editable }] }` (ma trận hiện hành). `GET /admin/roles/:role/permissions` → `{ role, members, permissions: [{ permission, editable, allowed }] }` (404 role lạ).
- `PUT /admin/roles/:role/permissions` body `{ permissions: string[], confirm?: boolean }` (danh sách đầy đủ quyền role đó được có). Trả như GET theo role. Lỗi: **401** không token; **403** người dùng thường (kiểm tra ở route `requireRole("admin")` **và** lại trong service), đổi role `admin`, hoặc đổi quyền cố định / cấp quyền chỉ của admin; **400** `permissions` không phải mảng hoặc có tên lạ; **404** role lạ; **409** không có gì đổi.
- **Cảnh báo thay đổi lớn:** thu hồi quyền của role đang có thành viên mà thiếu `confirm: true` → **409** `{ code: "CONFIRMATION_REQUIRED", impact: { role, members, removed } }`, chưa ghi gì. Cấp thêm quyền không cần xác nhận.
- **Nhật ký:** `ActivityLog` `updatePermissions`, `target` = `user: -chatAi +planTrips`, mức `warning` khi có thu hồi.
- **UX (web `RolesPage`):** cột Người dùng của ma trận có ô chọn cho các quyền `editable`; quyền cố định và cột Quản trị chỉ hiện biểu tượng. Có thay đổi thì hiện **Lưu thay đổi / Hoàn tác**; khi backend trả 409 hiện hộp thoại xác nhận (số tài khoản bị ảnh hưởng, quyền bị thu hồi), đồng ý mới gửi lại với `confirm: true`; lỗi khác hiện thông báo của backend. Mobile không có khu vực admin, nhưng xử lý 403 `Permission denied` (`isPermissionDenied` trong `lib/apiClient.ts`; 403 khác như tài khoản bị khóa giữ nguyên thông báo riêng): `errorText` trả câu đã dịch "Quản trị viên đã tắt tính năng này…" (`common.permissionDenied`), chat hiện câu đó thay vì thông báo lỗi chung, màn hình kế hoạch AI hiện câu đó và ẩn nút Thử lại.
- **Test:** backend `integration/permissions.test.js` (401 / 403 người dùng thường, đọc, cấp / thu hồi, xác nhận, quyền cố định, role admin, route bị chặn thật sự và admin luôn qua), `unit/middleware/requirePermission.test.js`, `unit/repositories/permissionRepository.test.js`, `unit/models/rolePermission.test.js` (+ `helpers/setup.js`: mặc định không thu hồi quyền nào); web `__tests__/features/admin/otherPages.test.tsx` (`RolesPage`), `features/api/adminApis.test.ts`; automation `backend/.../admin.cy.ts`, `web/.../admin/roles-settings.cy.ts`; mobile `__tests__/apiClient.test.ts`, `hooks.test.tsx` (`useChat`), `components2.test.tsx` (`GenerateError`), `screensTrips.test.tsx` (`GenerateTrips`).

### Lịch sử kiểm duyệt nội dung (Content Moderation History, ADMIN-004)

Admin xem lại các báo cáo nội dung đã được xử lý. **Không thêm model và không tạo dữ liệu giả**: lịch sử là các `ContentReport` có `status` `approved` / `rejected` (`decidedBy` và `decidedAt` đã được `PATCH /admin/moderation/:id` lưu sẵn), cộng với các mục `ActivityLog` do chính quyết định đó ghi (`moderate`, và `removePost` khi từ chối báo cáo bài viết). Báo cáo được xử lý **trước khi** hai trường đó được lưu trả `decidedBy: null` / `decidedAt: null`, web hiện "Không có ghi nhận"; không có lịch sử nào được suy đoán hay bù vào.

- `GET /admin/moderation/history?status=approved|rejected&from=&to=` → mảng báo cáo đã xử lý, quyết định mới nhất trước (tối đa 1000): `{ id, type, reason, content, author, reportedAt, status, details, targetId, decidedAt, decidedBy: { id, name } | null }`. `from` / `to` là ngày xử lý (ISO hoặc `yyyy-mm-dd`; `to` dạng ngày trần tính hết ngày đó). **400** nếu `status` không phải `approved` / `rejected` (báo cáo chưa xử lý vẫn ở `/admin/moderation`), ngày sai, hoặc `from` sau `to`.
- `GET /admin/moderation/history/:id` → như trên kèm `activity: [{ at, action, target, level }]` (các mục nhật ký của quyết định: cùng admin, trong 60 giây sau `decidedAt`, `moderate` phải khớp đúng `status: nội dung`). **404** nếu id sai, không tồn tại hoặc báo cáo còn chờ xử lý.
- **Phân quyền:** cả hai route nằm sau `authenticate` + `requireRole("admin")`: **401** không token, **403** người dùng thường (không có truy vấn nào chạy). **Không bao giờ trả `reporterId`** (giữ nguyên quy tắc bảo vệ người báo cáo).
- **UX (web `ModerationHistoryPage`, `/admin/moderation-history`, mục "Lịch sử kiểm duyệt"):** bảng nội dung bị báo cáo (loại, tác giả), lý do, quyết định, quản trị viên và thời gian xử lý; tìm theo nội dung / tác giả / admin, lọc theo quyết định và khoảng ngày (gửi lên API); nút mắt mở chi tiết (ghi chú người báo cáo, liên kết mở bài, nhật ký của quyết định). Mobile không có khu vực admin nên không có thay đổi.
- **Admin cần quản lý gì thêm:** không. Đây là bản ghi **chỉ đọc** của quyết định đã có; xóa lịch sử sẽ phá dấu vết kiểm toán nên không có chức năng xóa.
- **Test:** backend `unit/repositories/contentRepository.test.js`, `unit/services/adminService.test.js`, `unit/controllers/adminContentControllers.test.js`, `integration/moderationHistory.test.js` (401 / 403, bộ lọc, 400, chi tiết, báo cáo cũ không có admin / thời gian, không lộ người báo cáo); web `__tests__/features/admin/moderationHistory.test.tsx`, `features/api/adminApis.test.ts`; automation `backend/.../admin.cy.ts`, `web/.../admin/moderation-history.cy.ts`.

### Dashboard phân tích cho Admin (Admin Analytics Dashboard, ADMIN-005)

Trang `/admin/analytics` (mục "Phân tích" ở nhóm Tổng quan) cho admin xem số liệu theo **khoảng ngày** tùy chọn. **Không thêm model và không tải bản ghi lên web**: mỗi chỉ số do MongoDB đếm bằng một `aggregate` / `countDocuments` (nhóm theo ngày UTC), service chỉ gom kết quả theo ngày thành tuần / tháng. Web không tự tính lại gì.

- `GET /admin/analytics?from=yyyy-mm-dd&to=yyyy-mm-dd&granularity=day|week|month` (ngày UTC, tính cả hai đầu; mặc định 30 ngày gần nhất tới hôm nay; tối đa 366 ngày; `granularity` tùy chọn, bỏ trống thì server tự chọn theo độ dài khoảng, `day` chỉ cho khoảng ≤ 92 ngày). Trả về:
  - `range: { from, to, days, granularity }` và `previousRange` (kỳ trước **cùng độ dài**, ngay trước `from`). `granularity`: `day` (≤ 31 ngày), `week` (≤ 183 ngày, mỗi tuần 7 ngày tính từ `from`), `month` (tháng lịch).
  - `totals: { users, trips, posts, reports }` (toàn hệ thống, không phụ thuộc khoảng ngày).
  - `summary`: `newUsers`, `trips`, `posts`, `reports` dạng `{ value, previous, delta }`; `delta` là tỉ lệ (0.12 = +12 %) và **`null` khi kỳ trước bằng 0** (không có gì để so, không bịa ra 0 % hay vô cực). `activeUsers: { available, value }`.
  - `series: { users, trips, posts, reports }`: mỗi mục là `[{ date, value }]` theo `granularity`, đủ điểm kể cả ngày bằng 0.
  - `reports: { byStatus, byReason, byType }`: số báo cáo nhận được trong khoảng ngày, **luôn đủ mọi khóa** (0 nếu không có) để biểu đồ không thiếu cột.
- **Nguồn dữ liệu:** người dùng mới = `User.createdAt`; chuyến đi = thời điểm trong `_id` của `TripPlan` (không xóa); bài viết = `TripPlan.postedAt` của chuyến công khai chưa xóa; báo cáo = `ContentReport.createdAt`.
- **Người dùng hoạt động:** hệ thống chỉ lưu **lần hoạt động gần nhất** (`User.lastActiveAt`), nên chỉ tính chính xác cho khoảng ngày kết thúc **hôm nay** (đếm tài khoản có `lastActiveAt` trong khoảng, bỏ tài khoản đã xóa). Với khoảng ngày trong quá khứ trả `{ available: false, value: null }` và web hiện "—" kèm giải thích; không so với kỳ trước vì không thể biết.
- **Phân quyền:** route nằm sau `authenticate` + `requireRole("admin")` + `requirePermission("viewReports")`: **401** không token, **403** người dùng thường (không có truy vấn nào chạy). Chỉ trả số đếm tổng hợp, **không có bản ghi, email hay id người dùng / người báo cáo**. **400** nếu `from` / `to` sai định dạng hoặc không tồn tại (`2026-02-31`), `from` sau `to`, `to` ở tương lai, hoặc dài hơn 366 ngày.
- **Web (`AnalyticsPage`):** bộ lọc có sẵn 7 ngày / 30 ngày / 90 ngày / 12 tháng và "Tùy chọn" (hai ô ngày; khoảng không hợp lệ chỉ báo lỗi, không gọi API và giữ dữ liệu cũ). Dùng lại `AdminBarChart` (biểu đồ cột có sẵn của admin, kèm bảng số liệu "Hiện dạng bảng"), `AdminStatCard`, `AdminMeter`; có trạng thái đang tải, lỗi (nút "Làm mới"), trống, và responsive (lưới 2 / 3 / 6 cột).
- **Nhóm theo ngày / tuần / tháng:** ô "Nhóm theo" (Tự động / Theo ngày / Theo tuần / Theo tháng) đổi cách gom của cả 4 biểu đồ; "Theo ngày" chỉ có khi khoảng ≤ 92 ngày (khoảng dài hơn quay về Tự động). **Chỉ mục (index)** thêm cho truy vấn thống kê: `User.createdAt`, `User.lastActiveAt`, `TripPlan {visibility, postedAt}`, `ContentReport.createdAt` (chuyến đi dùng `_id` nên đã có sẵn).
- **Xuất PDF:** nút "Xuất PDF" dùng quy ước chung của dự án (web dựng bảng từ chính dữ liệu đang hiển thị rồi `POST /admin/export/pdf`, backend dựng PDF bằng pdfkit + font DejaVu). Nội dung gồm tiêu đề có khoảng ngày / kỳ trước / cách nhóm, các chỉ số (kèm kỳ trước và % thay đổi), từng điểm của 4 biểu đồ và 3 bảng báo cáo. Nút bị khóa khi chưa có dữ liệu của bộ lọc hiện tại nên file luôn khớp bộ lọc.
- **Admin cần quản lý gì thêm:** không. Đây là trang **chỉ đọc** tổng hợp số liệu; không có thao tác xóa / kiểm duyệt (đã có ở `/admin/moderation`, `/admin/users`, `/admin/trips`).
- **Mobile:** không có khu vực admin nên không thay đổi.
- **Test:** backend `unit/services/adminAnalyticsService.test.js` (khoảng ngày, gom ngày / tuần / tháng, so kỳ trước, `delta` null, active users, đủ khóa báo cáo), `unit/repositories/adminAnalyticsRepository.test.js` (truy vấn đếm trong DB), `integration/adminAnalytics.test.js` (401 / 403, 400, khoảng ngày xuống truy vấn); web `__tests__/features/admin/analytics.test.tsx`, `exports.test.ts`, `components.test.tsx`, `features/api/adminApis.test.ts`; automation `backend/.../adminAnalytics.cy.ts`, `admin.cy.ts`, `web/.../admin/analytics.cy.ts` (lọc, khoảng ngày sai, trống, lỗi, xuất PDF).

### Đình chỉ và kiểm duyệt tài khoản (User Suspension & Account Moderation, ADMIN-006)

Admin đình chỉ tài khoản vi phạm **có thời hạn** hoặc **vô thời hạn**, khôi phục lại, và xem lịch sử kiểm duyệt của từng tài khoản. **Cơ chế khóa cũ được giữ và mở rộng** (`User.isActive = "suspended"`, `suspendReason`, `suspendedAt`; `PATCH /admin/users/:id` và `POST /admin/users/bulk-status` vẫn dùng được), không thêm trạng thái hay role mới. **Dữ liệu và nội dung của người dùng không bao giờ bị xóa hay sửa**: đình chỉ chỉ chặn đăng nhập và mọi request có token; khôi phục là mọi thứ trở lại như cũ.

- **Trường mới trên `User`:** `suspendedUntil` (ngày kết thúc; **trống = vô thời hạn**), `suspendedBy` (tên admin thực hiện). **Model mới `UserSuspension`** (lịch sử kiểm duyệt, chỉ thêm, không sửa / xóa): { userId, kind `suspend` | `restore` | `expire`, reason, until, days, actorId, actorName (`system` khi tự hết hạn), createdAt }, index `{ userId, createdAt }`; thêm index `User { isActive, suspendedUntil }` cho việc tự hết hạn. Tài khoản đã bị khóa trước ticket này không có `suspendedUntil` nên được coi là vô thời hạn (không cần migrate).
- **API (đều sau `authenticate` + `requireRole("admin")`: 401 không token, 403 người dùng thường, không ghi gì):**
  - `POST /admin/users/:id/suspend` body `{ reason, days? }` — `reason` bắt buộc (≥ 3 ký tự, cắt ở 500); `days` là số ngày nguyên **1–3650**, **bỏ trống / null / "indefinite" = vô thời hạn**; sai → **400**. Trả tài khoản kèm `suspendedUntil`, `suspendedBy`. Các phiên đang mở bị cắt (`refreshToken` xóa).
  - `POST /admin/users/:id/restore` body `{ note? }` — đưa về `active`, xóa lý do / ngày kết thúc, ghi một dòng `restore` (kèm ghi chú) vào lịch sử. **409** nếu tài khoản không bị đình chỉ / đã xóa.
  - `GET /admin/users/:id/suspensions` → lịch sử mới nhất trước `[{ id, kind, reason, until, days, actor, at }]`; `GET /admin/users/:id` trả thêm cùng mảng đó ở `suspensions`. `PATCH /admin/users/:id` nhận thêm `suspendDays` / `restoreNote`, `POST /admin/users/bulk-status` nhận thêm `suspendDays` (mỗi tài khoản một dòng lịch sử).
  - Quy tắc: **admin không đình chỉ / khôi phục chính mình** (403 ở hai route riêng; 400 ở `PATCH` cũ), không đình chỉ admin khác (409, hạ vai trò trước), chỉ đình chỉ tài khoản `active` (409 nếu đã bị đình chỉ), id sai / không có → 404. Mỗi lần ghi `ActivityLog` `suspendUser` (`@user (7d|indefinite) — lý do`), `restoreUser`, và `expireSuspension` khi tự hết hạn; người thực hiện và lý do cũng nằm trong lịch sử kiểm duyệt.
- **Chặn hành động (middleware):** `authenticate` kiểm tra trạng thái **trước** `requireRole` / `requirePermission` ở mọi route, nên tài khoản đình chỉ bị chặn khỏi **mọi** thao tác cần đăng nhập (kể cả admin bị đình chỉ vào `/admin/*`) bằng **403** `{ message, code: "ACCOUNT_SUSPENDED", reason, until, suspendedAt }` (`until: null` = vô thời hạn). Đăng nhập (`POST /auth/login`) và làm mới token trả cùng 403. Tài khoản xóa / chưa kích hoạt vẫn là 401 như cũ. Tài khoản đình chỉ cũng không hiện ở tìm người, gợi ý @mention, bảng xếp hạng; nội dung của họ được giữ nguyên trong database.
- **Tự hết hạn:** (1) tức thì — request / đăng nhập đầu tiên sau `suspendedUntil` khôi phục tài khoản rồi cho đi tiếp (`suspensionService.expireIfDue`); (2) nền — `suspensionExpiryScheduler` (cùng chu kỳ và công tắc `REMINDER_SCHEDULER` với nhắc lịch / lời mời) khôi phục hàng loạt; (3) `GET /admin/users` và `/admin/users/:id` khôi phục trước khi trả để admin không thấy trạng thái cũ. Mỗi lần ghi một dòng `expire` (người thực hiện `system`) và nhật ký `expireSuspension`.
- **Tương thích role / permission:** không đổi `ROLES` hay ma trận quyền (ADMIN-001 / ADMIN-002); đình chỉ là lớp kiểm tra trạng thái đứng **trước** cả hai, không cấp thêm quyền nào và không ai tự khóa / tự đình chỉ được mình (admin cuối cùng không thể bị đình chỉ vì admin không bị đình chỉ và người thao tác luôn là admin khác).
- **UX web (admin):** hộp thoại **Đình chỉ tài khoản** (menu hàng người dùng, trang chi tiết, thao tác hàng loạt) có ô **Thời hạn** (1 / 3 / 7 / 14 / 30 / 90 ngày, 1 năm, **Vô thời hạn**; mặc định 7 ngày) dùng `AdminSelect` và ô **Lý do** bắt buộc; lỗi của backend hiện trong hộp thoại. Trang chi tiết có banner (lý do, ai, khi nào, **đến khi nào** hoặc "Vô thời hạn") và tab thứ 5 **Kiểm duyệt** (`ModerationPanel`): lịch sử đình chỉ / khôi phục / tự hết hạn, chỉ đọc. Khôi phục dùng hộp thoại có sẵn.
- **UX web (người dùng bị đình chỉ):** đăng nhập → khung cảnh báo trên trang đăng nhập (`SuspendedNotice`): **lý do**, **ngày kết thúc** (hoặc không có ngày kết thúc, liên hệ hỗ trợ) và "chuyến đi và nội dung của bạn vẫn được giữ". Nếu bị đình chỉ khi đang dùng, request tiếp theo nhận 403 `ACCOUNT_SUSPENDED`: `apiClient` đăng xuất, lưu thông báo (`sessionStorage`) và chuyển về `/login` hiện đúng khung đó. Có đủ 6 ngôn ngữ (`auth.suspended.*`, `admin.users.*`).
- **Mobile:** `lib/apiClient.ts` nhận 403 `ACCOUNT_SUSPENDED`: `errorText` trả đoạn đã dịch (tiêu đề, lý do, ngày kết thúc hoặc "không có ngày kết thúc", "dữ liệu được giữ"), màn hình đăng nhập hiện đoạn đó; nếu bị đình chỉ khi đang dùng, request kế tiếp đăng xuất và màn hình đăng nhập hiện lý do (đọc một lần). Có `auth.suspended.*` ở 6 ngôn ngữ.
- **Bảo mật đăng nhập:** `POST /auth/login` chỉ trả lý do / ngày kết thúc khi **mật khẩu đúng** (sai mật khẩu → 401 như mọi tài khoản), nên biết username không đủ để đọc lý do.
- **Khôi phục kèm ghi chú:** hộp thoại khôi phục có ô **Ghi chú** (không bắt buộc) lưu vào lịch sử (`restoreNote`, cả hàng loạt). Bảng người dùng hiện thêm "Đến <ngày>" / "Vô thời hạn" dưới huy hiệu của tài khoản bị đình chỉ.
- **Admin cần quản lý gì thêm:** đã đủ — đình chỉ, khôi phục, xem lịch sử, xuất danh sách PDF có sẵn. Lịch sử là bản ghi kiểm toán nên **không có chức năng xóa**.
- **Test:** backend `unit/services/suspensionService.test.js`, `suspensionExpiryScheduler.test.js`, `adminUsers.test.js` (độ dài, vô thời hạn, lý do, tự đình chỉ, admin khác, khôi phục, lịch sử, hàng loạt), `unit/middleware/auth.test.js` (403 + lý do / ngày, vô thời hạn, tự hết hạn), `unit/services/authService.test.js`, `integration/adminSuspension.test.js` (401 / 403, chặn mọi route sau khi đình chỉ, khôi phục, tự hết hạn, lịch sử), `postLike.test.js` / `savedPost.test.js` (403); mobile `__tests__/apiClient.test.ts`, `screensAuth.test.tsx` (thông báo, đăng xuất khi bị đình chỉ); web `__tests__/features/admin/users.test.tsx` (hộp thoại, thời hạn, ghi chú khôi phục, banner, cột hạn, tab Kiểm duyệt), `features/auth/pages/authPages.test.tsx` (khung thông báo), `lib/apiClient.test.ts`, `lib/suspension.test.ts`, `features/api/adminApis.test.ts`; automation `backend/.../admin.cy.ts` (đình chỉ có / không thời hạn, khôi phục, tự hết hạn thật trên backend, 401 / 403 / 400 / 409, admin bị đình chỉ), `web/.../admin/users.cy.ts`, `user-details.cy.ts`, `auth/login.cy.ts`.

### Thống kê hồ sơ cá nhân (Profile Statistics, UX-004)

Hiển thị số liệu hoạt động du lịch dưới tên người dùng ở trang hồ sơ. **Không thêm model hay endpoint mới**: mở rộng `GET /user/:id/profile` (`:id` hoặc `me`, role user|admin) với trường `user.stats`.

- **Số liệu và nguồn dữ liệu (tính trực tiếp từ dữ liệu thật mỗi lần gọi, không lưu sẵn nên tự cập nhật khi tạo / xóa chuyến đi, đăng / gỡ bài, lưu / bỏ lưu, follow / unfollow):** `trips` = số chuyến đi chưa xóa của chính chủ (kể cả riêng tư), `posts` = số bài viết = chuyến đi `visibility: "public"` chưa xóa (Community), `favorites` = số chuyến đi yêu thích (`FavoriteTrip`) mà chuyến đi còn tồn tại, `followers` / `following` (`Follow`).
- **Riêng tư:** người xem khác chỉ nhận `{ posts, followers, following }`; `trips` và `favorites` **chỉ chính chủ** mới có (khóa không xuất hiện, không phải 0) và server không truy vấn chúng khi xem người khác. Không trả email, số điện thoại, địa chỉ.
- **Hiệu năng:** đếm bằng `countDocuments` song song (`Promise.all`), `favorites` = 1 truy vấn lấy id + 1 truy vấn đếm; không tải bản ghi, không N+1. Xem người khác chạy 1 truy vấn đếm bài viết.
- **Tài khoản mới:** mọi số là 0, không lỗi. Client **chỉ hiện số > 0**; nếu chính chủ chưa có gì thì hiện lời nhắc "Chưa có hoạt động nào".
- **Admin:** không cần quản lý. Đây là số liệu **chỉ đọc, suy ra** từ dữ liệu đã có (bài viết, follow, yêu thích đã có công cụ gỡ / kiểm duyệt riêng) nên không có gì để gỡ hay thu hồi.
- **UX:** web `ProfileStats` (`features/community/components`) dùng ở `ProfilePage` và `UserProfilePage`; mobile `components/ProfileStats` dùng ở `Profile` và `UserProfile`. Followers / following lấy từ `followersCount` / `followingCount` (luôn mới sau khi follow / unfollow).
- **Test:** backend `unit/services/followService` (người xem khác không lộ dữ liệu riêng, chính chủ đủ số, tài khoản mới), `unit/repositories` (`tripPlan`, `favoriteTrip`), `integration/userFollow.test.js` (số đúng, đổi theo dữ liệu, không lộ); web `__tests__/features/community/ProfileStats.test.tsx`; mobile `__tests__/profileStats.test.tsx`; automation `backend/.../profileStats.cy.ts`, `web/.../profile/profile.cy.ts`.

### Sở thích người dùng (User Preferences, UX-003; nền tảng từ AI-006)

Người dùng tự thiết lập sở thích để AI cá nhân hóa gợi ý. **Không bắt buộc**: không thiết lập thì AI hoạt động đúng như trước.

- **Một hệ thống duy nhất:** UX-003 mở rộng `User.travelPreferences` của AI-006 (không tạo model hay endpoint thứ hai). Dữ liệu lưu theo tài khoản: `{ categories, travelStyles, cuisines, activities, destinationTypes, notes, updatedAt }` (chưa thiết lập thì không có trường này). Mỗi nhóm là tập con của một danh sách cố định: `categories` (sở thích chung: `nature`, `food`, `culture`, `shopping`, `discovery`), `travelStyles` (loại hình du lịch: `relaxation`, `adventure`, `cultural`, `family`, `romantic`, `backpacking`, `luxury`, `foodie`), `cuisines` (ẩm thực: `vietnamese`, `streetFood`, `seafood`, `vegetarian`, `cafe`, `bbq`, `asian`, `western`), `activities` (hoạt động: `swimming`, `hiking`, `camping`, `photography`, `sightseeing`, `nightlife`, `museums`, `festivals`, `spa`), `destinationTypes` (loại điểm đến: `beach`, `mountain`, `island`, `city`, `countryside`, `ancientTown`, `nationalPark`, `waterfall`); `notes` là ghi chú ngắn (≤ 300 ký tự). Việc bỏ qua được lưu ở trường riêng `User.preferencesSkippedAt` (không nằm trong `travelPreferences` nên không bị tính là đã thiết lập).
- `GET /user/preferences`: trả `{ preferences: { categories, travelStyles, cuisines, activities, destinationTypes, notes, updatedAt, skipped } }` (các nhóm rỗng nếu chưa có; `skipped: true` khi người dùng đã bỏ qua bước thiết lập và chưa lưu gì). Trang cài đặt dùng chính kết quả này để hiện lại các lựa chọn hiện tại.
- `PUT /user/preferences` body `{ categories?, travelStyles?, cuisines?, activities?, destinationTypes?, notes? }`: tạo hoặc cập nhật; chỉ trường nào gửi lên mới đổi, trường còn lại giữ nguyên (gửi `[]` để bỏ chọn cả một nhóm). Giá trị được lọc trùng và sắp theo thứ tự cố định. 400 nếu nhóm không phải mảng chuỗi, có giá trị ngoài danh sách, ghi chú quá dài / sai kiểu, body rỗng, hoặc kết quả không còn lựa chọn lẫn ghi chú (muốn xóa hết thì dùng DELETE). Chỉ ghi `travelPreferences` (và xóa `preferencesSkippedAt`), **không đụng tới hồ sơ** (tên, email, điện thoại, địa chỉ, ảnh...), và `POST /user/profile` cũng không đụng tới sở thích.
- `DELETE /user/preferences`: xóa toàn bộ sở thích.
- `POST /user/preferences/skip`: "Bỏ qua" bước thiết lập; ghi `preferencesSkippedAt` (không làm gì nếu đã có sở thích, và không ghi lại lần nữa nếu đã bỏ qua). Lưu sở thích sau đó sẽ xóa trạng thái bỏ qua.
- **Chỉ quản lý sở thích của chính mình**: mọi endpoint lấy id từ token đăng nhập, bỏ qua `userId` / `_id` do client gửi.
- **Dùng trong AI**: `travelPreferenceService.promptSection(userId)` thêm một đoạn (liệt kê cả 5 nhóm) vào prompt của **gợi ý địa điểm** (`POST /destinations/recommend`) và **tạo lịch trình** (`POST /trip-plan`). Sở thích chỉ là dữ liệu để cá nhân hóa (ghi chú được bọc trong dấu nháy, không phải lệnh) và **không thắng yêu cầu trực tiếp** của người dùng trong cùng request. Không có sở thích, hoặc không đọc được, thì prompt giữ nguyên và request vẫn chạy bình thường. Không có hệ thống recommendation riêng nào trong ticket này.
- **Bước thiết lập lần đầu:** sau khi đăng nhập, tài khoản `user` chưa có sở thích và chưa bỏ qua (`GET /user/preferences` trả nhóm rỗng, `skipped: false`) được chuyển tới trang sở thích ở chế độ thiết lập (web: `/profile/preferences` với state `{ setup, next }` trong `LoginPage`; mobile: `PreferencesSetupGate` trong `Tabs`). **Bỏ qua** hoặc **Lưu** đều đi tiếp (web: tới trang người dùng định vào; mobile: đóng màn hình); bỏ qua được ghi `preferencesSkippedAt` nên không hỏi lại ở các lần đăng nhập sau. Admin không bị hỏi; không đọc được sở thích thì cứ vào app bình thường. Khi lỗi lúc thiết lập không chặn việc đăng nhập.
- **UX (web `PreferencesPage`, mobile `Preferences`):** mục "Sở thích du lịch cho AI" trong trang Tài khoản: chọn bằng chip theo 5 nhóm (sở thích chung, loại hình du lịch, ẩm thực, hoạt động, điểm đến), nhập ghi chú, **Lưu**; nút **Bỏ qua** (chỉ hiện khi chưa lưu gì) ghi nhận việc bỏ qua rồi quay lại trang Tài khoản; nút **Xóa sở thích** (chỉ hiện khi đã có) hỏi xác nhận bằng hộp thoại của ứng dụng trước khi xóa.

### Theo dõi người dùng (Follow User, COMMUNITY-001)

Người dùng theo dõi tài khoản khác trong cộng đồng. Ticket này **chưa có News Feed**: chỉ lưu quan hệ, hiển thị trạng thái và số lượng.

- Dữ liệu: model `Follow` = `{ followerId, followingId, createdAt }`, **mỗi quan hệ một dòng**, tách khỏi `User` để đếm rẻ và document User không phình theo số người theo dõi. Chỉ mục **unique** `(followerId, followingId)` nên không thể trùng (kể cả khi hai request chạy song song; `followRepository.add` dùng upsert nên theo dõi lại là no-op), chỉ mục `followingId` cho việc đếm followers.
- `GET /user/:id/profile`: hồ sơ công khai `{ user: { id, fullname, image, backgroundImage, experience, isSelf, following, followersCount, followingCount } }`. **Không** trả email / số điện thoại / địa chỉ.
- `POST /user/:id/follow`: theo dõi `:id`, trả `{ message, following: true, followersCount, followingCount }`. Theo dõi lần nữa vẫn 200 và không tạo dòng mới.
- `DELETE /user/:id/follow`: bỏ theo dõi (idempotent), trả cùng dạng trên với `following: false`.
- **Validation:** `:id` sai định dạng, tài khoản không tồn tại / đã xóa / chưa kích hoạt -> **404**; tài khoản bị khóa (`suspended`) -> **403**; tự theo dõi chính mình -> **400**; chưa đăng nhập -> **401**.
- **Chỉ theo dõi bằng chính tài khoản đăng nhập**: người theo dõi luôn lấy từ token, bỏ qua `followerId` / `userId` do client gửi.
- **UX (web `UserProfilePage` ở `/user/:id`, mobile `UserProfile`):** bấm tên một người trong **Xếp hạng** để mở hồ sơ; có nút **Theo dõi** / **Bỏ theo dõi** (hiện khi đang theo dõi), số người theo dõi cập nhật ngay theo số mà server trả về; hồ sơ của chính mình không có nút; lỗi (khóa, không tồn tại, mất mạng) hiện thông báo và giữ nguyên trạng thái.

### Tìm người dùng (Search User)

Tìm người khác theo tên để mở hồ sơ và theo dõi. Giao diện kiểu Facebook: thanh trên cùng có nút quay lại và ô tìm bo tròn nền xám, hàng chip lọc (**Mọi người** đang chọn, **Bài viết** chuyển sang Khám phá kèm từ khóa), khi ô trống hiện **Tìm kiếm gần đây** (lưu trên máy: localStorage / AsyncStorage, tối đa 8, xóa từng mục hoặc tất cả; lưu khi nhấn Enter hoặc mở một người từ kết quả), kết quả là một thẻ trắng, mỗi dòng avatar lớn + tên + điểm + số người theo dõi, nút Theo dõi / Đang theo dõi bên phải.

- **API:** `GET /user/search?q=&page=&limit=` (role user|admin) → `{ items: [{ id, fullname, image, experience, followersCount, following }], page, limit, total }`. `limit` mặc định 10, tối đa 30.
- **Validation:** `q` bắt buộc, 2–100 ký tự sau khi bỏ khoảng trắng thừa, phải là chuỗi (không nhận mảng / object) → 400. Không có "liệt kê tất cả" nên không ai quét được danh sách tài khoản.
- **Khớp:** theo tên hiển thị (`fullname`), không phân biệt hoa thường và dấu tiếng Việt; từ khóa là văn bản thường (ký tự đặc biệt được escape, không phải regex). Xếp theo điểm kinh nghiệm giảm dần.
- **Riêng tư:** chỉ trả những gì một thẻ hồ sơ công khai hiển thị: không email, username, số điện thoại, địa chỉ. Không bao giờ có chính người tìm, admin, tài khoản bị khóa / đã xóa / chưa kích hoạt. `following` và `followersCount` lấy bằng 2 truy vấn gộp (không N+1).
- **UX:** web `PeopleSearchPage` ở `/people` (link "Tìm người dùng khác" ở trang Khám phá), tự tìm sau khi ngừng gõ 350 ms, phân trang, theo dõi / bỏ theo dõi ngay trong danh sách; mobile màn `People` (link ở tab Khám phá, "Xem thêm" để tải trang kế).
- **Admin:** không cần quản lý thêm: đây là thao tác chỉ đọc trên dữ liệu tài khoản đã có công cụ quản lý (khóa / xóa tài khoản ở trang admin; tài khoản bị khóa tự biến mất khỏi kết quả).
- **Test:** backend `unit/services/followService`, `unit/repositories` (`userRepository.searchPeople`, `followRepository`), `unit/controllers/followController`, `integration/userFollow.test.js`; web `__tests__/features/community/PeopleSearchPage.test.tsx`, `featureApis.test.ts`; mobile `__tests__/people.test.tsx`, `apiModule.test.ts`; automation `backend/.../follow.cy.ts`, `web/.../community/people.cy.ts`.

### Danh sách người theo dõi / đang theo dõi và bài viết trên hồ sơ

Trên hồ sơ (của mình và của người khác), bấm vào số liệu để xem danh sách: **người theo dõi**, **đang theo dõi**, **bài viết**; riêng số **chuyến đi** (chỉ chủ tài khoản thấy) mở danh sách chuyến đi của mình. Số địa điểm đã lưu không phải danh sách nên không bấm được.

- **API:** `GET /user/:id/followers` và `GET /user/:id/following` (`:id` hoặc `me`, role user|admin, `?page&limit`, tối đa 30, mặc định 10) → `{ items: [{ id, fullname, image, experience, followersCount, following }], page, limit, total }` (cùng dạng thẻ người với tìm người dùng nên theo dõi / bỏ theo dõi ngay trong danh sách), mới theo dõi xếp trước. `GET /user/:id/posts` (`:id` hoặc `me`) → cùng dạng `GET /public-trip` (thẻ bài viết có like, bình luận, đã lưu), chỉ **bài công khai chưa xóa** của người đó, mới nhất trước.
- **Riêng tư:** ai đăng nhập cũng xem được (số lượng đã công khai sẵn trên hồ sơ); không trả email, username, số điện thoại, địa chỉ; bài riêng tư không bao giờ xuất hiện. Tài khoản không tồn tại / id sai → 404, bị khóa → 403. Trong danh sách bỏ qua tài khoản không còn hoạt động (nên `total` là số quan hệ, trang cuối có thể ít dòng hơn). Danh sách bài viết không cache (`no-store`) để bài chuyển về riêng tư biến mất ngay.
- **UX:** web `FollowListPage` (`/user/:id/followers`, `/user/:id/following`, hai tab chuyển qua lại kèm số), `UserPostsPage` (`/user/:id/posts`); mobile màn `FollowList` và `UserPosts` (nút "Xem thêm"). `ProfileStats` biến các số thành liên kết / nút bấm.
- **Admin:** không cần quản lý thêm: chỉ đọc; bài viết đã có công cụ kiểm duyệt / gỡ ở trang admin (gỡ xong tự biến mất khỏi danh sách), tài khoản bị khóa không còn xem được danh sách.
- **Test:** backend `unit/services/followService`, `tripVisibilityService`, `unit/repositories` (`followRepository.listIds`, `userRepository.findPeopleByIds`, `tripPlanRepositoryPosts`), `unit/controllers/followController`, `integration/userFollow.test.js`; web `__tests__/features/community/FollowListPage.test.tsx`, `UserPostsPage.test.tsx`, `ProfileStats.test.tsx`; mobile `__tests__/followLists.test.tsx`, `profileStats.test.tsx`; automation `backend/.../follow.cy.ts`, `web/.../community/follow.cy.ts`.

### Bỏ theo dõi người dùng (Unfollow User, COMMUNITY-002)

Dùng lại model `Follow` và route `DELETE /user/:id/follow` của COMMUNITY-001 (ticket này bổ sung hành vi, test và giao diện).

- **Chỉ xóa quan hệ của chính mình:** `followerId` luôn lấy từ token, nên không thể xóa quan hệ Follow của tài khoản khác (kể cả khi client gửi `followerId` / `userId`). Các quan hệ khác của bạn và của người khác không bị ảnh hưởng.
- **Idempotent:** bỏ theo dõi người chưa theo dõi (hoặc bỏ lần nữa) vẫn 200, `following: false`, không đổi gì. Trả `{ message, following: false, followersCount, followingCount }` (số liệu của tài khoản đích).
- **Lỗi:** `:id` sai định dạng hoặc tài khoản không tồn tại -> **404** (quan hệ treo tới tài khoản đã mất vẫn được dọn); chưa đăng nhập -> **401**. Tài khoản bị khóa / đã xóa / chưa kích hoạt **vẫn bỏ theo dõi được** (không bị kẹt quan hệ).
- **UX:** nút **Bỏ theo dõi** hiện khi đang theo dõi (web `UserProfilePage`, mobile `UserProfile`); sau khi bấm nút đổi lại thành **Theo dõi**, số Followers lấy theo server, và số Following ở trang Tài khoản của bạn được tải lại. Lỗi giữ nguyên trạng thái và hiện thông báo.

### Thích bài viết (Like Post, COMMUNITY-003)

Trong cộng đồng, **bài viết = kế hoạch công khai** (`visibility: "public"`, xem ở Khám phá); app chưa có model Post riêng nên like gắn vào kế hoạch công khai. Ticket này **chưa có Comment / Share Post**.

- Dữ liệu: model `PostLike` = `{ tripId, userId, createdAt }`, **mỗi lượt thích một dòng**. Chỉ mục **unique** `(tripId, userId)` nên không thể có like trùng, kể cả khi nhiều request chạy song song (`postLikeRepository.add` dùng upsert và coi lỗi trùng khóa E11000 là "đã thích"). Chỉ mục `userId` cho tra cứu theo người dùng.
- **Số lượt Like được đếm từ các dòng `PostLike`** (không lưu bộ đếm trên kế hoạch) nên không bao giờ lệch; trang danh sách lấy số của cả trang bằng một truy vấn aggregate.
- `POST /public-trip/:id/like`: thích bài, trả `{ message, liked: true, likesCount }`. Thích lần nữa vẫn 200 và không tạo dòng mới.
- `DELETE /public-trip/:id/like`: bỏ thích (idempotent), trả `{ message, liked: false, likesCount }`. Chỉ xóa like của chính mình (`userId` luôn lấy từ token, bỏ qua `userId` do client gửi).
- `GET /public-trip` (mỗi thẻ) và `GET /public-trip/:id` có thêm `likesCount` và `liked`. Hai route này vẫn **công khai**: khách chưa đăng nhập (hoặc token sai / hết hạn, middleware `optionalAuth`) thấy `likesCount` và `liked: false`, không bao giờ bị lỗi.
- **Phân quyền / lỗi:** chỉ user / admin đã đăng nhập mới Like / Unlike (chưa đăng nhập hoặc tài khoản bị khóa -> **401**). Bài riêng tư, đã xóa, không tồn tại hoặc `:id` sai định dạng -> **404**, không ghi gì. Bỏ thích một bài đã bị xóa / chuyển riêng tư vẫn xóa dòng like (dọn dữ liệu) rồi trả 404.
- **UX (web `LikeButton` trong `ExplorePage` và `PublicTripPage`, mobile `LikeButton` trong `PublicTrips` và `PublicTripDetail`):** nút trái tim hiện trạng thái hiện tại (`aria-pressed`) và tổng lượt Like; sau khi bấm hiển thị đúng số server trả về; nút bị khóa trong lúc request chạy nên không gửi trùng; khách chưa đăng nhập thấy tổng và đường dẫn đăng nhập; lỗi (bài không còn, mất mạng) giữ nguyên trạng thái và hiện thông báo.

### Lưu bài viết (Save Post, COMMUNITY-004)

**Bài viết = kế hoạch công khai** như ở Like Post (chưa có model Post riêng). Lưu bài là "đánh dấu để xem lại sau", **riêng tư của từng tài khoản**, khác với "Lưu về kế hoạch của tôi" (`/copy`, tạo bản sao kế hoạch) và khác Favorite Trip (chỉ cho kế hoạch của chính mình). Ticket này **không** làm Like Post (đã có ở COMMUNITY-003).

- Dữ liệu: model `SavedPost` = `{ userId, tripId, createdAt }`, **mỗi bài đã lưu một dòng**. Chỉ mục **unique** `(userId, tripId)` nên không thể lưu trùng, kể cả khi nhiều request chạy song song (`savedPostRepository.add` dùng upsert và coi lỗi trùng khóa E11000 là "đã lưu"). Chỉ mục `(userId, createdAt)` cho danh sách "mới lưu trước".
- `POST /public-trip/:id/save`: lưu bài, trả `{ message, saved: true }`. Lưu lần nữa vẫn 200 và không tạo dòng mới.
- `DELETE /public-trip/:id/save`: bỏ lưu (idempotent), trả `{ message, saved: false }`. Chỉ xóa dòng của chính mình (`userId` luôn lấy từ token, bỏ qua `userId` do client gửi).
- `GET /user/saved-posts?page&limit` (mặc định 12, tối đa 50 mỗi trang): danh sách thẻ bài đã lưu **của chính người gọi**, bài mới lưu đứng đầu, mỗi thẻ có `saved: true`, kèm `{ page, limit, total }`. Route **không nhận user id** (query / params / body đều bị bỏ qua) nên không có cách xem danh sách của người khác; trả `Cache-Control: no-store`.
- **Bài bị xóa hoặc không còn công khai:** không hiện trong danh sách (không đếm vào `total`). Dòng đã lưu **không bị xóa**, nên bài hiện lại nếu chủ chuyển về công khai. Lưu một bài riêng tư / đã xóa / không tồn tại / `:id` sai định dạng -> **404**, không ghi gì. Bỏ lưu một bài đã bị xóa / chuyển riêng tư vẫn xóa dòng đã lưu (dọn dữ liệu) rồi trả 404.
- `GET /public-trip` (mỗi thẻ) và `GET /public-trip/:id` có thêm `saved` (chỉ đúng khi gửi token hợp lệ; khách chưa đăng nhập luôn thấy `saved: false`).
- **Phân quyền / lỗi:** chỉ user / admin đã đăng nhập mới Lưu / Bỏ lưu / xem danh sách (chưa đăng nhập, token sai hoặc tài khoản bị khóa -> **401**).
- **UX:** web `SaveButton` (nút dấu trang, `aria-pressed`) trong `ExplorePage` và `PublicTripPage`, khu vực **Bài viết đã lưu** là trang `/saved` (`SavedPostsPage`, mở từ trang Tài khoản); mobile `SaveButton` trong `PublicTrips` và `PublicTripDetail`, màn `SavedPosts` (mở từ Tài khoản). Nút hiển thị trạng thái server trả về và bị khóa trong lúc request chạy (không gửi trùng); khách chưa đăng nhập thấy đường dẫn đăng nhập; danh sách có **trạng thái trống** (kèm nút sang Khám phá) và **trạng thái lỗi** (web có nút Thử lại); bỏ lưu trong danh sách làm bài biến mất ngay; lỗi (bài không còn, mất mạng) giữ nguyên trạng thái và hiện thông báo.
- **Test:** backend unit (model, repository, service, controller) + `integration/savedPost.test.js` (CRUD, phân quyền, danh sách riêng tư, bài bị xóa / riêng tư, phân trang); web `SaveButton`, `SavedPostsPage`, `ExplorePage`, `PublicTripPage`, `featureApis`; mobile `savedPosts.test.tsx`, `publicTrips`, `apiModule`; Cypress `automation/backend/.../savedPost.cy.ts` và `automation/web/.../community/savedPosts.cy.ts`.

### Tìm kiếm bài viết (Search Posts, COMMUNITY-005)

**Bài viết = kế hoạch công khai** như ở Like Post. Ticket này **chỉ tìm bài viết** (không tìm người dùng hay địa điểm).

- Không có route mới: thêm tham số `q` cho `GET /public-trip?q&page&limit`, nên kết quả dùng đúng phân trang, `likesCount`, `liked`, `saved` của danh sách. Câu trả lời có thêm `q` (từ khóa đã làm sạch; `""` là danh sách bình thường).
- **Tìm ở phía database, không tải toàn bộ bài về frontend:** `tripPlanRepository.listPublic/countPublic(…, keyword)` lọc bằng regex `$or` trên `nameTrip`, `location` và `postContent` (lời giới thiệu của COMMUNITY-007). MongoDB không có text index phù hợp cho tiếng Việt / tìm theo chuỗi con, nên dùng regex. Phân trang bằng `skip / limit`, `total` đếm bằng cùng bộ lọc.
- **Không phân biệt hoa thường và dấu** (`utils/searchPattern.js`): "ha giang" tìm ra "Hà Giang", "đà nẵng" tìm ra "Da Nang". Từ khóa **không bao giờ là regex thô**: mọi ký tự đặc biệt (`. * ( [` ...) được escape nên là chữ thường, không thể gây ReDoS hay chèn truy vấn.
- **Kiểm tra từ khóa và giới hạn request:** cắt khoảng trắng đầu cuối, gộp khoảng trắng liên tiếp, bỏ ký tự điều khiển; từ khóa trống là danh sách bình thường; **tối đa 100 ký tự** và phải là chuỗi (`?q=a&q=b`, `?q[$ne]=x` -> **400**, không truy vấn gì). `limit` tối đa 50, route vẫn qua `apiLimiter` (giới hạn request theo IP).
- **Quyền truy cập:** bộ lọc `visibility: "public"` và chưa xóa luôn có trước, từ khóa chỉ thu hẹp thêm. Kế hoạch riêng tư, đã xóa hoặc đã chuyển lại riêng tư không bao giờ xuất hiện trong kết quả.
- **Trạng thái:** không có kết quả -> 200 với `items: []`, `total: 0` (không phải lỗi); trang sau trang cuối -> `items: []`.
- **UX:** web `ExplorePage` có ô tìm kiếm (`role="search"`), tự tìm sau 350 ms ngừng gõ hoặc khi nhấn Enter, nút **x** xóa từ khóa, từ khóa nằm trên địa chỉ (`/explore?q=…`, dùng được nút Back và chia sẻ link), hiển thị số kết quả, trạng thái **không tìm thấy** (có nút xóa từ khóa), lỗi có nút Thử lại; đổi từ khóa thì về trang 1. Mobile `PublicTrips` có ô tìm kiếm tương tự (gõ / Enter, nút xóa, "Xem thêm" giữ nguyên từ khóa). Thẻ bài hiển thị lời giới thiệu nếu có.
- **Test:** backend `utils/searchPattern`, `repositories/tripPlanRepositoryPosts`, `services/tripVisibilityService` (từ khóa), `integration/postSearch.test.js` (từ khóa, phân trang, trang trống, 400); web `ExplorePageSearch.test.tsx`, `featureApis`; mobile `postSearch.test.tsx`, `apiPostsReviews.test.ts`; Cypress `automation/backend/.../postSearch.cy.ts` (chạy với MongoDB thật: dấu, regex, riêng tư / đã xóa) và `automation/web/.../community/search.cy.ts`.

### Đánh giá địa điểm (Destination Review, COMMUNITY-006)

Ticket này **không có kiểm duyệt đánh giá** (Admin Moderation là ticket khác).

- **Địa điểm = tỉnh / thành của app** (cùng danh sách 63 tỉnh với form tạo kế hoạch của web và mobile, `backend/src/utils/provinces.js`). App chưa có model Destination riêng nên review gắn vào **tên tỉnh chính xác**. Địa điểm không có trong danh sách (thiếu, sai kiểu, sai chữ) -> **404** `Destination not found`.
- Dữ liệu: model `DestinationReview` = `{ destination, userId, rating, content, createdAt, updatedAt }`. **Quy tắc đánh giá:** điểm là **số sao nguyên từ 1 đến 5** (`"4"` từ form được chấp nhận; 0, 6, 4.5, `"abc"`, `null` -> 400), nhận xét **bắt buộc, tối đa 1000 ký tự**, và **mỗi người chỉ một review cho mỗi địa điểm** (muốn đổi thì sửa review cũ). Chỉ mục **unique** `(userId, destination)` chặn trùng kể cả khi hai request chạy song song (lỗi E11000 -> **409**); chỉ mục `(destination, createdAt)` cho danh sách mới nhất trước.
- **Điểm trung bình tính ở database** (`$group` / `$avg` trên **toàn bộ** review của địa điểm, không tính từ trang đang tải), làm tròn 1 chữ số (4,33 -> 4,3), `null` khi chưa có review. Mọi thao tác tạo / sửa / xóa trả luôn `summary: { average, count }` mới.
| Route | Quyền |
| --- | --- |
| `GET /destination-reviews?destination&page&limit` | **Công khai** (`optionalAuth`, `Cache-Control: no-store`). Trả `{ destination, summary, page, limit, total, items, myReview }`; `limit` mặc định 10, tối đa 50. `myReview` là review của người đang đăng nhập (null với khách); mỗi review có `mine` |
| `POST /destination-reviews` | user, admin: `{ destination, rating, content }`, 201; trùng -> 409 |
| `PUT /destination-reviews/:id` | user, admin **và là tác giả**: `{ rating?, content? }`. Chỉ đổi điểm / nhận xét, không bao giờ đổi `destination` hay tác giả |
| `DELETE /destination-reviews/:id` | user, admin **và là tác giả** |

- **Kiểm tra quyền sửa / xóa:** tác giả lấy từ token, không từ body. Review của người khác -> **403** và không đổi gì; `:id` sai định dạng hoặc không tồn tại -> **404** (không truy vấn với id sai). Chưa đăng nhập -> 401.
- **Bảo vệ dữ liệu tác giả:** mỗi review chỉ lộ `author: { _id, username, image }` (như trang cá nhân công khai), không có e-mail hay trường khác.
- **UX:** web trang công khai `/destination/:name` (`DestinationPage`): điểm trung bình + số sao + số review, danh sách phân trang, form (chọn sao bằng radio, ô nhận xét có đếm ký tự, lỗi từng ô), "Đánh giá của bạn" với nút **Sửa / Xóa** (xóa có hộp xác nhận, không dùng `window.confirm`), trang "không tìm thấy" cho địa điểm sai; mở từ nút **Đánh giá về …** ở trang bài viết công khai. Mobile màn `DestinationReviews` (mở từ `PublicTripDetail`) có cùng chức năng, "Xem thêm đánh giá" để tải trang tiếp.
- **Test:** backend model, repository, service, `integration/destinationReview.test.js`; web `DestinationPage`, `StarRating`, `reviewsApi`, `PublicTripPagePost`; mobile `destinationReviews.test.tsx`, `apiPostsReviews.test.ts`; Cypress `automation/backend/.../destinationReview.cy.ts` (trung bình, trùng, 403, 404 với MongoDB thật) và `automation/web/.../community/destinationReview.cy.ts`.

### Chia sẻ chuyến đi thành bài viết (Share Trip as Post, COMMUNITY-007)

**Bài viết là chính kế hoạch công khai**, nên "chia sẻ thành bài viết" = công khai kế hoạch **kèm lời giới thiệu của tác giả**. Ticket này **không** làm cộng tác chỉnh sửa chuyến đi (bài luôn chỉ đọc).

- **Liên kết Post - Trip:** không sao chép dữ liệu chuyến đi và không có model Post mới. `TripPlan` có thêm `postContent` (tối đa 1000 ký tự) và `postedAt`; bài viết mở ra luôn là kế hoạch hiện tại qua `GET /public-trip/:id`, nên mọi thay đổi của kế hoạch thể hiện ngay. Thẻ ở danh sách và trang chi tiết có thêm `postContent`, `postedAt`.
- **Không tự công khai kế hoạch riêng tư:** chỉ hành động **Chia sẻ** rõ ràng của chủ sở hữu (hộp thoại nói rõ "đăng bài sẽ đặt kế hoạch ở chế độ công khai, chỉ xem") mới đặt `visibility: "public"`. Người xem chỉ thấy phần kế hoạch (whitelist của `buildPublicTripView`): không thấy chủ sở hữu, tiến độ, ảnh check-in, ghi chú hay cài đặt chia sẻ.

| Route (chủ sở hữu, `ownTrip`) | Mô tả |
| --- | --- |
| `GET /trip-plan/:id/post` | `{ isPosted, visibility, content, postedAt, publicUrl }` |
| `POST /trip-plan/:id/post` | `{ content? }`: công khai kế hoạch kèm lời giới thiệu (cắt khoảng trắng; không phải chuỗi hoặc > 1000 ký tự -> 400). Kế hoạch **chưa có ngày nào** -> 400 (chưa có gì để xem). **Idempotent:** chia sẻ lại chỉ đổi lời giới thiệu, `postedAt` giữ ngày đầu |
| `DELETE /trip-plan/:id/post` | **Xóa bài viết theo quy tắc hiện tại:** kế hoạch về `private`, **thu hồi link chia sẻ** (giống `PUT /visibility` = private) và xóa lời giới thiệu; kế hoạch **không bị xóa**. Idempotent |

- Người không phải chủ sở hữu, kế hoạch đã xóa hoặc `:id` sai -> **404** (không ghi gì); chưa đăng nhập -> 401. Đưa kế hoạch về riêng tư bằng `PUT /visibility` cũng xóa lời giới thiệu (kế hoạch riêng tư không còn là bài viết), và xóa kế hoạch làm bài biến mất khỏi danh sách.
- **UX:** web nút **Đăng bài** ở trang chi tiết kế hoạch mở `SharePostDialog` (trạng thái hiện tại, ô lời giới thiệu có đếm ký tự, nút Đăng / Cập nhật, link mở bài, **Xóa bài viết** có hộp xác nhận); lời giới thiệu hiện ở thẻ Khám phá và đầu trang `/trip/:id`. Mobile: nút "Đăng thành bài viết" ở `TripDetail` mở `SharePostModal`; `PublicTripDetail` hiện lời giới thiệu.
- **Test:** backend `services/tripPostService`, `repositories/tripPlanRepositoryPosts`, `integration/tripPost.test.js` (chia sẻ, quyền, không lộ dữ liệu riêng tư, gỡ bài); web `SharePostDialog`, `PublicTripPagePost`, `TripDetailPage`; mobile `postShareReport.test.tsx`, `screensTrips`; Cypress `automation/backend/.../tripPost.cy.ts` và `automation/web/.../community/sharePost.cy.ts`.

### Báo cáo bài viết (Report Post, COMMUNITY-008)

Ticket này **không** làm Admin Moderation (duyệt / xử lý báo cáo).

- **Dùng lại hệ thống báo cáo có sẵn:** `ContentReport` (cùng collection mà Moderation của admin đang đọc). Thêm `post` vào `REPORT_TYPES`, thêm lý do `misinformation` và `other`, thêm `targetId` (id bài) và `details` (mô tả của người báo cáo, tối đa 500 ký tự). Admin thấy báo cáo trong trang Moderation hiện có (nhãn mới "Bài viết cộng đồng"). `POST /reports` chung **không nhận** loại `post` (bài viết có route riêng để kiểm tra bài).
- `POST /public-trip/:id/report` (user, admin): `{ reason, description? }`, trả **201** `{ message }` và **không có gì khác**.
  - **Lý do** thuộc `spam, inappropriate, wrongLocation, copyright, misinformation, other`; lý do khác -> 400. `description` phải là chuỗi, tối đa 500 ký tự; **bắt buộc khi lý do là `other`**.
  - **Kiểm tra bài và người dùng:** bài phải công khai và chưa xóa (riêng tư / đã xóa / không tồn tại / `:id` sai định dạng -> **404**, không ghi gì); người báo cáo là tài khoản đăng nhập (token, không từ body; chưa đăng nhập -> 401); **tác giả không báo cáo được bài của mình** (400).
  - **Chặn báo cáo trùng:** mỗi người **một báo cáo cho một bài** -> lần sau **409**. Có thêm chỉ mục unique (partial) `(type, targetId, reporterId)` để hai request song song không tạo hai dòng (E11000 -> 409). Người khác vẫn báo cáo được cùng bài.
  - Dòng báo cáo lưu `content` = tên bài - địa điểm lúc báo cáo, `authorName` = tên tác giả, `reporterId`, `targetId`, `reason`, `details`, `status: "pending"`.
- **Bảo vệ người báo cáo:** `reporterId` chỉ lưu cho admin (danh sách Moderation không trả trường này). Tác giả và mọi người khác không nhận được dấu hiệu nào về người báo cáo hay việc bài đã bị báo cáo (không có trường mới ở `GET /public-trip`, `GET /public-trip/:id` hay trong lỗi); hộp thoại báo cáo nói rõ điều này.
- **UX:** web nút **Báo cáo** ở trang `/trip/:id` (`ReportPostButton`; khách chưa đăng nhập thấy đường dẫn đăng nhập) mở hộp thoại: danh sách lý do (radio), mô tả (tối đa 500, bắt buộc khi "Lý do khác"), thông báo gửi thành công, thông báo riêng cho 409 / 404 / bài của mình / mất mạng. Mobile: `ReportPostModal` mở từ `PublicTripDetail`.
- **Test:** backend model `contentReportPost`, `services/postReportService`, `integration/postReport.test.js`, `contentService`; web `ReportPostButton`, `PublicTripPagePost`, `featureApis`, `adminUtils`; mobile `postShareReport.test.tsx`; Cypress `automation/backend/.../postReport.cy.ts` (kể cả việc admin thấy báo cáo, MongoDB thật) và `automation/web/.../community/report.cy.ts`.

### Hệ thống bình luận nâng cao (Advanced Comment System, COMMUNITY-009)

Nâng cấp bình luận bài viết (`PostComment`, đã có like / reaction / sửa / xóa). **Tương thích dữ liệu cũ:** mọi trường mới đều có mặc định (`mentions: []`, `hidden: false`, `moderation: []`), bình luận cũ đọc và hoạt động như trước, không cần migrate.

- **Reply (trả lời):** `parentId` đã có từ trước; ticket này giữ và ghi rõ **giới hạn độ sâu `MAX_REPLY_DEPTH = 2`** (bình luận -> trả lời). Trả lời một reply thì reply mới được **gắn vào bình luận gốc** (như Facebook), nên cây không bao giờ sâu hơn. `repliesCount` có trong mỗi bình luận gốc; web và mobile hiện "Xem N câu trả lời" / "Ẩn câu trả lời" (thu gọn / mở rộng), tải reply theo trang. Xóa bình luận gốc xóa luôn reply và thông báo liên quan. Không trả lời được bình luận của bài khác, bình luận không tồn tại hoặc `parentId` sai định dạng (404), bình luận đã bị ẩn (400).
- **Mention (`@username`):**
  - Khi tạo / sửa bình luận, server tách `@username` (`utils/mentions.js`, chung với thông báo), **chỉ giữ tài khoản hợp lệ**: tồn tại, đang `active` và đọc được bài (bài `followers` / `only_me` thì người ngoài không được nhắc). Tên không hợp lệ chỉ là chữ thường, không lưu, không thông báo. Tối đa 10 tên.
  - **Lưu** vào `PostComment.mentions = [{ userId, username }]`; API trả `mentions: [{ id, username }]` để client tô đậm và dẫn tới hồ sơ (`/user/:id`). Sửa bình luận cập nhật lại danh sách.
  - **Thông báo:** dùng lại `activityNotificationService` (COMMUNITY-010): loại `mention`, mỗi người tối đa một thông báo cho mỗi bình luận (mention > trả lời > bình luận bài), không tự thông báo, tôn trọng tùy chọn `mentions` của người nhận; sửa bình luận chỉ báo tên **mới**.
  - **Autocomplete:** `GET /public-trip/:id/mention-suggestions?q=` (user, admin; `q` là phần sau `@`, tối đa 30 ký tự `a-z 0-9 . _ -`, sai định dạng -> danh sách rỗng, không có regex injection). `q` có chữ: tài khoản active có username bắt đầu bằng `q`; `q` rỗng: chủ bài và những người vừa bình luận. Tối đa 8 gợi ý, bỏ chính người gõ và người không đọc được bài, chỉ trả `{ id, username, fullname, image }`.
- **Báo cáo bình luận (Moderation):** dùng lại `ContentReport` với loại mới `comment` (`targetId` = id bình luận), cùng danh sách lý do `spam, inappropriate, wrongLocation, copyright, misinformation, other` (`other` bắt buộc mô tả, tối đa 500 ký tự) như báo cáo bài viết.
  - `POST /public-trip/:id/comments/:commentId/report` (user, admin): `{ reason, description? }` -> **201** `{ message }`. Không báo cáo được bình luận của chính mình (400) hay bình luận đã ẩn (400); **mỗi người một báo cáo cho một bình luận** (409, thêm chỉ mục unique `(type, targetId, reporterId)`); bài / bình luận không tồn tại hoặc sai định dạng -> 404; chưa đăng nhập -> 401.
  - **Người báo cáo được giữ kín:** `reporterId` chỉ lưu cho admin, không có trong bất kỳ câu trả lời nào. Mỗi bình luận có `canReport` (đăng nhập, không phải người viết, chưa ẩn) để client biết có hiện mục **Báo cáo** không.
- **Admin kiểm duyệt bình luận (`/admin/comment-moderation`, mục "Kiểm duyệt bình luận"):**
  - `GET /admin/comments/reported?filter=all|pending|hidden`: các bình luận bị báo cáo, mỗi dòng có nội dung, bài, người viết, số báo cáo / đang chờ, số lượng theo lý do, ghi chú của người báo cáo (không có danh tính) và **lịch sử kiểm duyệt**.
  - `POST /admin/comments/:id/hide` và `POST /admin/comments/:id/restore` (`{ note? }`, ghi chú tối đa 300 ký tự; đã ở trạng thái đó -> 409, id sai -> 404). **Ẩn:** bình luận vẫn giữ chỗ và các reply trong cuộc trò chuyện nhưng nội dung **không còn trả cho ai ngoài admin** (`hidden: true`, `content: ""`; web / mobile hiện "Bình luận này đã bị quản trị viên ẩn."), không sửa / trả lời / báo cáo thêm được, số bình luận của bài **không tính** bình luận ẩn, các báo cáo đang chờ được đóng (`rejected`) và thông báo trích nội dung bị xóa. **Khôi phục** hiện lại cho mọi người.
  - **Lịch sử kiểm duyệt:** mỗi lần ẩn / khôi phục ghi vào `PostComment.moderation = [{ action, by, byName, note, at }]` (hiện trong trang admin), đồng thời ghi **nhật ký hoạt động** `hideComment` / `restoreComment` (thêm vào `LOG_ACTIONS` và nhãn web).
  - Trang Moderation chung (`/admin/moderation`) cũng thấy loại "Bình luận"; **Từ chối** báo cáo bình luận ở đó cũng ẩn bình luận (`commentHidden` trong câu trả lời), **Duyệt** giữ nguyên. Lịch sử kiểm duyệt chung (ADMIN-004) có cả quyết định về bình luận.
  - Danh sách xuất được **PDF** (`POST /admin/export/pdf`).
- **Quyền sửa / xóa (kiểm tra ở server):** chỉ **người viết** sửa; **người viết, chủ bài hoặc admin** xóa; admin ẩn / khôi phục. Client chỉ hiện nút theo `canEdit`, `canDelete`, `canReport` nhưng server luôn kiểm tra lại (403 / 404).
- **Web / mobile:** web `CommentSection` (thêm `MentionComposer` có gợi ý `@` bằng phím mũi tên / Enter / Tab / Esc hoặc click, `CommentText` tô mention, mục **Báo cáo** trong menu "..." mở lại `ReportPostDialog` với `commentId`, placeholder cho bình luận bị ẩn), trang admin `CommentModerationPage`; mobile `CommentSection` (hook `useMentions` + `MentionList`: danh sách gợi ý dưới ô viết **và ô sửa** bình luận, mention là liên kết tới `UserProfile`, nút **Báo cáo** mở `ReportPostModal` với `commentId`). Admin chỉ có trên web (mobile không có phần quản trị).
- **Test:** backend `unit/services/commentMentionService`, `commentModerationService`, `postCommentService` (mention, bình luận ẩn, báo cáo), `adminService` (từ chối báo cáo bình luận), `integration/commentModeration.test.js`; web `trips/components/CommentMentionsAndReports`, `admin/commentModeration`, `api/featureApis`, `api/adminApis`; mobile `commentMentionsReports.test.tsx`, `apiPostsReviews`; Cypress `automation/backend/.../commentSystem.cy.ts` (MongoDB thật) và `automation/web/.../community/commentMentionsReports.cy.ts`, `admin/comment-moderation.cy.ts`.

### Địa điểm đã xem gần đây (Recent Destinations, UX-001)

- **Địa điểm = tỉnh / thành của app** (như Destination Review, `backend/src/utils/provinces.js`; app chưa có model Destination riêng). "Mở chi tiết địa điểm" = mở trang địa điểm (web `/destination/:name`, mobile màn `DestinationReviews`).
- **Cách lưu lịch sử:** model `DestinationView` = `{ userId, destination, viewedAt }`, **một dòng cho mỗi (người dùng, địa điểm)**. Mở lại địa điểm đã xem **không tạo dòng mới**, chỉ đưa `viewedAt` về hiện tại (upsert; chỉ mục **unique** `(userId, destination)` chặn trùng kể cả khi hai request chạy song song, lỗi E11000 được bỏ qua). Chỉ mục `(userId, viewedAt)` cho danh sách mới xem trước. **Giới hạn 20 địa điểm** mỗi người: sau mỗi lần ghi, các dòng cũ hơn 20 dòng mới nhất bị xóa (`MAX_RECENT_DESTINATIONS`).
- **Không làm chậm trang chi tiết:** việc ghi nhận là request riêng, client chỉ gửi **sau khi trang đã tải xong** (web `useEffect` sau khi có dữ liệu, mobile tương tự), không chờ kết quả và **bỏ qua mọi lỗi** (mất mạng, 5xx không hiện gì). Không ghi cho khách chưa đăng nhập và không ghi cho địa điểm không tồn tại. `GET /destination-reviews` không đổi.

| Route | Quyền |
| --- | --- |
| `POST /recent-destinations` | user, admin: `{ destination }` tên tỉnh đúng chính xác, 200; địa điểm không có / sai kiểu / sai chữ -> **404**, không ghi gì |
| `GET /recent-destinations` | user, admin: danh sách **của chính mình**, mới xem nhất trước (`Cache-Control: no-store`), `{ limit, items: [{ id, destination, viewedAt }] }` |
| `DELETE /recent-destinations/:id` | user, admin: xóa **một** dòng của mình; id sai định dạng, không tồn tại hoặc **của người khác** -> **404** |
| `DELETE /recent-destinations` | user, admin: xóa **toàn bộ** lịch sử của mình (idempotent) |

- **Quyền truy cập dữ liệu:** người dùng luôn lấy từ token (không đọc `userId` từ body / query, thêm `?userId=` không có tác dụng); mọi truy vấn lọc theo `userId` nên **không thấy và không xóa được lịch sử của tài khoản khác**; chưa đăng nhập -> 401. Danh sách không trả `userId`.
- **Admin:** không cần quản lý. Lịch sử xem là dữ liệu **riêng tư của từng người**, không ai khác nhìn thấy nên không có gì để gỡ / kiểm duyệt, và chưa có số liệu nào đáng theo dõi riêng; người dùng tự xóa từng dòng hoặc cả lịch sử.
- **UX:** web trang `/recent-destinations` (`RecentDestinationsPage`, mở từ trang Tài khoản): thẻ từng địa điểm (mở lại trang địa điểm, ngày xem), nút **✕** xóa từng dòng, **Xóa lịch sử** có hộp xác nhận (không dùng `window.confirm`), trạng thái trống (nút sang Khám phá) và lỗi (nút Thử lại). Mobile màn `RecentDestinations` (mở từ Tài khoản) có cùng chức năng.
- **Test:** backend model `destinationView`, repository, `services/destinationViewService`, controller, `integration/recentDestinations.test.js` (ghi nhận, không trùng, thứ tự, giới hạn 20, 401, 404, không thấy / không xóa được của người khác); web `recentApi`, `RecentDestinationsPage`, `DestinationPage` (ghi nhận sau khi tải, không ghi cho khách / địa điểm sai, lỗi ghi không ảnh hưởng trang), `App`, `profile`; mobile `recentDestinations.test.tsx`, `destinationReviews`, `apiPostsReviews`, `rootNavigator`, `screensProfile`; Cypress `automation/backend/.../recentDestinations.cy.ts` (MongoDB thật) và `automation/web/.../community/recentDestinations.cy.ts`.

### Lịch sử tìm kiếm (Search History, UX-002)

- **Tìm kiếm nào được lưu:** ô tìm kiếm của trang **Khám phá** (web `/explore`, mobile tab Khám phá) - tìm kế hoạch công khai theo `?q=`. Đây là chỗ duy nhất trong app tìm bằng từ khóa tự gõ (các màn khác chọn từ danh sách). Từ khóa chỉ được ghi khi người dùng **chủ động chạy tìm** (nhấn **Enter** / nút tìm, hoặc bấm một từ khóa trong lịch sử), **không** ghi từng lần gõ dở (tìm tự động sau khi ngừng gõ không vào lịch sử, tránh các từ khóa "đà", "đà l"...).
- **Cách lưu:** model `SearchHistory` = `{ userId, keyword, key, searchedAt }`, **một dòng cho mỗi (người dùng, từ khóa)**. `key` là từ khóa viết thường, bỏ dấu (dùng lại `stripAccents` của `utils/searchPattern.js`) nên "Đà Lạt", "da lat", "DA LAT" là **cùng một dòng**; tìm lại chỉ cập nhật `keyword` (cách viết mới nhất) và đưa `searchedAt` về hiện tại (upsert; chỉ mục **unique** `(userId, key)` chặn trùng kể cả hai request song song, E11000 được bỏ qua). Chỉ mục `(userId, searchedAt)` cho danh sách mới nhất trước. **Giới hạn 20 từ khóa** mỗi người (`MAX_SEARCH_HISTORY`): sau mỗi lần ghi, các dòng cũ hơn 20 dòng mới nhất bị xóa.
- **Từ khóa không hợp lệ -> 400, không ghi gì:** rỗng / chỉ khoảng trắng hoặc ký tự điều khiển, **không có chữ cái hay chữ số** (ví dụ `@@@`, `!!!`), không phải chuỗi (số, object như `{"$ne":""}`), dài hơn 100 ký tự (cùng giới hạn của tìm kiếm bài). Khoảng trắng đầu / cuối / lặp được chuẩn hóa trước khi lưu. Client cũng không gửi các từ khóa này.
- **Người chưa đăng nhập:** trang Khám phá của app nằm sau đăng nhập, và mọi route lịch sử **yêu cầu đăng nhập (401)** - khách không có lịch sử, không có gì được lưu ở máy hay server. Nếu lịch sử không tải / ghi được (mất mạng, 5xx) thì **bỏ qua im lặng**: khối lịch sử ẩn đi, tìm kiếm vẫn chạy bình thường.

| Route | Quyền |
| --- | --- |
| `POST /search-history` | user, admin: `{ keyword }`, 200; rỗng / không hợp lệ / quá dài -> **400**, không ghi gì |
| `GET /search-history` | user, admin: danh sách **của chính mình**, mới tìm nhất trước (`Cache-Control: no-store`), `{ limit, items: [{ id, keyword, searchedAt }] }` |
| `DELETE /search-history/:id` | user, admin: xóa **một** từ khóa của mình; id sai định dạng, không tồn tại hoặc **của người khác** -> **404** |
| `DELETE /search-history` | user, admin: xóa **toàn bộ** lịch sử của mình (idempotent) |

- **Quyền truy cập dữ liệu:** người dùng luôn lấy từ token (không đọc `userId` từ body / query, thêm `?userId=` không có tác dụng); mọi truy vấn lọc theo `userId` nên **không thấy và không xóa được lịch sử của tài khoản khác**; chưa đăng nhập -> 401. Danh sách không trả `userId` / `key`.
- **Admin:** không cần quản lý. Lịch sử tìm kiếm là dữ liệu **riêng tư của từng người**, không ai khác nhìn thấy (không hiện ở đâu cho người khác) nên không có gì để gỡ / kiểm duyệt / thu hồi; admin không xem được từ khóa của người dùng (bảo vệ riêng tư), người dùng tự xóa từng từ khóa hoặc cả lịch sử.
- **UX:** web `SearchHistoryList` ngay dưới ô tìm kiếm ở trang Khám phá, mobile `RecentSearches` trong màn Khám phá (`PublicTrips`): các thẻ từ khóa mới nhất trước; bấm một thẻ -> điền vào ô, tìm ngay và đưa lên đầu; nút **✕** xóa từng từ khóa; **Xóa tất cả** có hộp xác nhận (không dùng `window.confirm`). Khối này ẩn khi chưa có lịch sử hoặc khi đang hiện kết quả tìm.
- **Test:** backend model `searchHistory`, repository, `services/searchHistoryService`, controller, `integration/searchHistory.test.js` (ghi nhận, chuẩn hóa, không trùng, thứ tự, giới hạn 20, từ khóa không hợp lệ, 401, 404, không thấy / không xóa được của người khác); web `searchHistoryApi`, `ExplorePageHistory` (ghi khi Enter, không ghi từ khóa rỗng / ký hiệu / lúc đang gõ, dùng lại, xóa từng dòng, xóa tất cả có xác nhận, lỗi), `ExplorePage` / `ExplorePageSearch`; mobile `searchHistory.test.tsx`; Cypress `automation/backend/.../searchHistory.cy.ts` (MongoDB thật) và `automation/web/.../community/searchHistory.cy.ts`.

### Tìm kiếm tổng hợp (Global Search, UX-006)

Một ô tìm kiếm duy nhất tìm **chuyến đi, bài viết cộng đồng, người dùng và địa điểm**. **Không tạo hệ thống lịch sử riêng**: dùng lại `/search-history` của UX-002 (ghi, xem, xóa từng từ khóa, xóa tất cả) và các hàm có sẵn `utils/searchPattern.js` (từ khóa luôn được escape, không bao giờ là regex thô, không phân biệt hoa thường và dấu: "ha giang" tìm "Hà Giang"), `postAccessService` (quyền đọc bài), `postAuthorService`, `followRepository`. Điểm khác với các tìm kiếm cũ (`GET /public-trip?q=`, `GET /user/search`): chúng vẫn nguyên vẹn, endpoint mới chỉ gom lại.

| Route (đều **yêu cầu đăng nhập**, user / admin, có rate limit) | Ý nghĩa |
| --- | --- |
| `GET /search?q=&type=&page=&limit=` | `q` 2-100 ký tự (thiếu / ngắn / dài / không phải chuỗi -> **400**), `type` = `all` (mặc định) / `trips` / `posts` / `users` / `places` (khác -> **400**). Trả `{ q, type, page, limit, counts, groups: { trips, posts, users, places } }`, mỗi nhóm `{ items, total }`. `type=all`: 5 kết quả đầu mỗi nhóm (không phân trang, `counts` cho từng tab); một `type`: phân trang `page` / `limit` (tối đa 30, mặc định 10). `Cache-Control: no-store` (kết quả phụ thuộc người hỏi) |
| `GET /search/suggest?q=` | Autocomplete: tối đa 8 dòng trộn (địa điểm, chuyến đi, người, bài viết) `{ type, id, label, subtitle }`; dưới 2 ký tự -> danh sách rỗng |
| `GET /search/popular` | Từ khóa phổ biến: các từ khóa **ít nhất 2 tài khoản khác nhau** đã tìm trong 30 ngày (`SearchHistory` gom theo `key`), bổ sung bằng danh sách điểm đến cố định (`CURATED_KEYWORDS`) để luôn có gợi ý. Chỉ trả chữ của từ khóa, **không** trả ai đã tìm |

**Bốn loại kết quả và quyền truy cập** (mỗi loại tự lọc quyền **trong truy vấn**, từ khóa chỉ có thể làm hẹp thêm bộ lọc đó nên không thể "đi vòng" để đọc nội dung riêng tư):

- **Trips:** tên chuyến đi, điểm đến, **mô tả chuyến đi** (trường `description` do chủ chuyến viết, xem dưới) và phần giới thiệu bài viết (`postContent`). Chỉ chuyến đi **của chính mình** và chuyến đi **được chia sẻ với mình** (là thành viên, `TripMember`), không bao gồm chuyến đã xóa. Chuyến riêng tư của người khác **không bao giờ** xuất hiện, kể cả gõ đúng tên. Mỗi dòng có `role` (`owner` / `edit` / `view`). `tripPlanRepository.searchAccessibleTrips`.
- **Posts:** nội dung bài, tên chuyến đi, điểm đến liên quan **và tên tác giả** (tên hiển thị / username, qua `userRepository.findIdsByName`). Tôn trọng chế độ hiển thị: chuyến phải `public`; `audience` = `public` ai cũng thấy, `followers` chỉ chủ bài và người **đang theo dõi** chủ bài, `only_me` chỉ chủ bài (cùng bộ lọc `audienceFilter` của bảng tin). Bài đã chuyển lại riêng tư hoặc đã xóa không tìm thấy; số đếm cũng không lộ bài ẩn. `tripPlanRepository.searchPosts`.
- **Users:** tên hiển thị và username (đó là toàn bộ "thông tin hồ sơ công khai" của app: hồ sơ công khai chỉ gồm tên, username, ảnh và điểm kinh nghiệm; thành phố, địa chỉ, điện thoại, email là dữ liệu riêng nên **cố ý không tìm theo**), **chỉ thẻ công khai** `{ id, fullname, username, image, experience, following }` (không email, điện thoại, địa chỉ). Loại trừ chính mình, admin và tài khoản chưa kích hoạt / bị khóa / đã xóa. `userRepository.searchProfiles`.
- **Places:** (1) **điểm đến của app** (danh sách tỉnh thành `PROVINCES`, quốc gia "Việt Nam"), luôn công khai; (2) **địa điểm nằm trong các chuyến đi mà người dùng được đọc** (chuyến của mình, chuyến được chia sẻ, bài công khai theo đúng quyền `audience`): tên địa điểm, địa chỉ / thành phố, quốc gia (Việt Nam hoặc điểm đến của chuyến đi nước ngoài), **thành phố / tỉnh và quốc gia của chính chuyến đi** (gõ "Đà Nẵng" ra cả địa điểm nằm trong chuyến đi Đà Nẵng, gõ "Việt Nam" ra mọi điểm đến trong nước và địa điểm của các chuyến trong nước; hằng số `COUNTRY`, `dayIdsByDestination` giới hạn 200 chuyến / 2000 ngày mỗi lần, quyền xem vẫn kiểm sau đó nên chỉ mở rộng từ khóa, không mở rộng người xem) và **loại địa điểm**. Địa điểm không có trường "loại" trong dữ liệu nên loại được suy ra từ chữ trong tên / mô tả (`utils/placeKinds.js`: bãi biển, núi, thác, đảo, vườn quốc gia, bảo tàng, đền / chùa, chợ, nhà hàng, quán cà phê, lưu trú, công viên, di tích) và gõ "beach" / "bãi biển" cũng tìm theo loại. Truy vấn `placeSearchRepository`: aggregate `Challenge` -> `TripDay` -> `Tripplan`, **khớp từ khóa trước rồi mới kiểm tra quyền xem chuyến đi cùng pipeline**, gộp địa điểm trùng tên (kèm số chuyến đi); phân trang trên danh sách (điểm đến trước, rồi địa điểm trong chuyến đi). Mỗi dòng có `tripAccess` (`own` / `member` -> mở trình lập kế hoạch, `public` -> mở trang đọc của bài).

**Mô tả chuyến đi (`TripPlan.description`):** tối đa 500 ký tự, do **chủ chuyến** viết; mọi người mở được chuyến đều đọc được, và nó được tìm bởi Trips (chỉ trong chuyến mình được xem). `PUT /trip-plan/:id/description` (user / admin **là chủ chuyến**) body `{ description }`: chuỗi bỏ khoảng trắng hai đầu, rỗng = xóa mô tả, không phải chuỗi hoặc dài hơn 500 -> **400**, không phải chủ chuyến -> 403 / 404, chưa đăng nhập -> 401. `POST /trip-plan/save-trip` cũng nhận `description`. Web: `TripDescription` trên trang chuyến đi (bộ đếm `n/500`, lưu có toast, lỗi giữ form mở); mobile: `components/TripDescription`.

**Hiệu năng / truy vấn:** mọi nhóm chạy song song (`Promise.all`), mỗi nhóm một truy vấn tìm + một `countDocuments` (hoặc `$facet` ở Places); chỉ chọn trường cần cho thẻ (`.select(...).lean()`); `limit` bị chặn ở 30; `type=all` chỉ lấy 5 dòng mỗi nhóm; danh sách tác giả khớp tên giới hạn 50 tài khoản; từ khóa dài tối đa 100 ký tự và luôn được escape. Truy vấn dùng regex không có neo nên là quét theo bộ lọc quyền, **nay có chỉ mục hỗ trợ bộ lọc đó**: `Tripplan {userId, status}` (chuyến của tôi), `Tripplan {visibility, status, _id:-1}` (bài công khai mới nhất), `TripDay {tripId, day}`, `Challenge {tripDayId}` (hai bước `$lookup` của Places), `User {isActive, role, experience:-1}` (tìm người). Mongoose tạo chỉ mục khi khởi động (`autoIndex`); với dữ liệu lớn nên tạo trước bằng `syncIndexes()`. Tìm theo từ khóa vẫn là regex không neo; xem phần đánh giá mở rộng bên dưới.

**Web** (`web/src/features/search/`): ô `GlobalSearchBox` trên thanh trên cùng (từ `md`) và trong ô tìm của Trang chủ (dòng "Tìm … trên Aloca"); **debounce 300 ms**, không gọi server dưới 2 ký tự; trống thì gợi ý **tìm gần đây** và **từ khóa phổ biến**; mũi tên + Enter chọn dòng, Esc đóng. Trang `/search?q=&type=&page=` (`SearchPage`): các tab lọc **Tất cả / Chuyến đi / Bài viết / Mọi người / Địa điểm** kèm số lượng, mỗi nhóm có "Xem tất cả N kết quả", phân trang (`Pager`), trạng thái loading / rỗng / lỗi (có Thử lại); khi chưa có từ khóa hiện **lịch sử tìm kiếm** (xóa từng từ khóa, **Xóa tất cả** có hộp xác nhận, không dùng `window.confirm`) và từ khóa phổ biến. Từ khóa được ghi vào lịch sử khi kết quả trả về thành công (một lần cho mỗi từ khóa). **Mobile** (`mobile/src/screens/Search.tsx`, route `Search`): cùng hành vi (ô tìm có debounce, gợi ý, chip lọc theo loại, "Xem thêm" để phân trang, `RecentSearches` dùng lại cho lịch sử, từ khóa phổ biến, empty / loading / error), mở từ dòng "Tìm … trên Aloca" của ô tìm ở Trang chủ **và từ nút tìm kiếm tròn `SearchFab` nổi trên mọi tab khác** (Trợ lý, Khám phá, Xếp hạng, Tài khoản). Chuỗi dịch trong nhóm `search.*`, `trips.description.*` và `home.searchGlobal*` đủ **6 ngôn ngữ** (vi, en, fr, ja, ko, zh) ở cả web (`locales/*.json`) và mobile (`i18n/*.json`).

**Admin:** không cần quản lý. Tính năng không tạo dữ liệu mới của người dùng: kết quả chỉ là **đọc lại** chuyến đi / bài viết / hồ sơ vốn đã có (bài vi phạm đã được gỡ qua màn kiểm duyệt bài viết và biến mất khỏi tìm kiếm ngay vì cùng bộ lọc), lịch sử tìm kiếm là riêng tư (xem UX-002) nên admin cũng không đọc được; từ khóa phổ biến chỉ công bố khi nhiều tài khoản cùng tìm và không kèm danh tính. Không có gì để gỡ, kiểm duyệt hay xuất PDF.

**Test:** backend `unit/services/tripDescription`, `unit/utils/placeKinds`, `unit/repositories/globalSearchRepositories` (bộ lọc quyền, escape, trường được chọn), `unit/services/globalSearchService` (kiểm tra tham số, từng nhóm, phân trang, gợi ý, phổ biến), `unit/controllers/globalSearchController`, `integration/globalSearch.test.js` (HTTP: 401, 400, từng loại kết quả, **chuyến đi riêng tư / bài `followers` / `only_me` / địa điểm của chuyến riêng tư không lộ**, phân trang, kết quả rỗng); web `features/search/TripDescription`, `features/search/searchApi`, `GlobalSearchBox` (debounce, gợi ý, bàn phím, recent / popular), `SearchPage` (từng loại, lọc, phân trang, loading / rỗng / lỗi, lịch sử, xóa có xác nhận), `home` (dòng tìm tổng hợp); mobile `globalSearch.test.tsx`, `apiGlobalSearch.test.ts`, `tripDescription.test.tsx` (mô tả chuyến đi và nút tìm nổi), `screensTrips` / `rootNavigator`; Cypress `automation/backend/cypress/e2e/globalSearch.cy.ts` (MongoDB thật: từng loại kết quả, quyền riêng tư giữa hai / ba tài khoản, audience, không có kết quả, ký tự đặc biệt, gợi ý, từ khóa phổ biến) (thêm: mô tả chuyến đi tìm được / bị xóa / 400 / không phải chủ chuyến / chuyến riêng tư không lộ, địa điểm tìm theo tỉnh và quốc gia), `automation/web/cypress/e2e/search/globalSearch.cy.ts` (kèm kiểm tra **thanh trên cùng vừa khít ở 768 / 1024 / 1280 / 1440 / 1920 px**, không cuộn ngang, không phần tử nào tràn ra ngoài) và `automation/web/cypress/e2e/trips/tripDescription.cy.ts`. **Mobile chưa có automation** vì repo chưa có công cụ chạy giao diện mobile (Detox / Maestro); thay bằng test Jest ở trên.

#### Đánh giá khả năng mở rộng tìm kiếm trong tương lai

Hiện trạng phù hợp quy mô hiện tại (hàng nghìn chuyến đi / bài viết): MongoDB + regex không phân biệt dấu, quyền được kiểm trong truy vấn. Các giới hạn và hướng nâng cấp, theo thứ tự nên làm khi dữ liệu lớn dần:

1. **Regex không dùng được chỉ mục văn bản** (các chỉ mục bộ lọc quyền ở trên đã có, phần còn lại là bước khớp từ khóa): `contains` không neo buộc quét toàn bộ tập đã lọc theo quyền; ổn với vài chục nghìn tài liệu, chậm hơn khi lên hàng trăm nghìn. Bước đầu: thêm trường chuẩn hóa không dấu viết thường (ví dụ `searchText`, cập nhật khi lưu) và tìm **prefix có neo** (`^`) trên đó để dùng được chỉ mục B-tree; hoặc **text index** của MongoDB cho tên / mô tả / nội dung (có `$text` + trọng số, hỗ trợ từ khóa nhiều từ, nhưng cần xử lý tiếng Việt không dấu bằng trường chuẩn hóa).
2. **Công cụ tìm kiếm chuyên dụng (MongoDB Atlas Search / OpenSearch / Meilisearch / Typesense):** cho xếp hạng theo độ liên quan, sửa lỗi gõ sai (fuzzy), từ đồng nghĩa ("Sài Gòn" = "TP.HCM"), làm nổi bật kết quả, facet. Giữ nguyên **hợp đồng API** hiện tại (`/search`, `groups`, `counts`): chỉ thay lớp repository; **quyền phải đẩy vào bộ lọc của chỉ mục** (ví dụ `ownerId` / `memberIds` / `audience` / `followerIds` là trường lọc), không lọc sau khi lấy kết quả, và đồng bộ khi đổi quyền (chuyển riêng tư, xóa, đổi `audience`, thêm / bớt thành viên) để chuyến riêng tư không nằm lại trong chỉ mục.
3. **Địa điểm:** hiện suy ra loại từ chữ và aggregate qua ba collection. Khi lớn nên có collection **`Place`** chuẩn hóa (tên, thành phố, quốc gia, loại, tọa độ, nguồn, `tripCount`) được đồng bộ khi thêm / sửa địa điểm trong chuyến đi (hoặc nạp từ nhà cung cấp địa điểm), tìm theo vị trí gần (`2dsphere`) và gợi ý "gần bạn".
4. **Gợi ý và từ khóa phổ biến:** đệm kết quả `suggest` / `popular` (Redis hoặc bộ nhớ, TTL ngắn), chạy `popular` bằng tác vụ định kỳ lưu sẵn thay vì tổng hợp mỗi lần; thêm gợi ý theo vị trí, theo sở thích (`travelPreferences`) và cá nhân hóa theo lịch sử.
5. **Xếp hạng và phân trang:** chuyển sang phân trang theo con trỏ (`searchAfter` / `_id`) cho danh sách rất dài; xếp hạng gộp giữa các loại cần điểm chung (hiện cố ý tách nhóm, mỗi nhóm sắp theo thời gian / kinh nghiệm / số chuyến đi).
6. **Vận hành:** chỉ số theo dõi (độ trễ p95 của `/search`, tỷ lệ không có kết quả, từ khóa không có kết quả để bổ sung dữ liệu), giới hạn tần suất riêng cho `/search/suggest` (gọi nhiều hơn do gõ phím) và log truy vấn chậm.

### Quy ước khi triển khai một ticket mới

Mỗi tính năng (ticket) làm đủ các lớp trong **cùng một lượt**, theo đúng các tính năng ở trên:

1. **Backend** (`routes` ghi rõ quyền ở từng dòng -> `controllers` mỏng -> `services` -> `repositories`; lỗi dùng `HttpError`, AI qua `utils/gemini.js`). Dữ liệu AI trả về luôn được kiểm tra, không tin; AI lỗi thì không ghi gì.
2. **Web** (`web/src/features/<tên>`: `api`, `types`, `validation`, `pages` / `components`) và **mobile** (`mobile/src`: `api/index.ts`, `lib`, `screens` / `components`, đăng ký trong `RootNavigator`). Dùng lại component sẵn có (`ProvinceField`, `BudgetField`, `DropdownInput`, `ConfirmModal`...), không dùng `<select>` mặc định hay `window.confirm`.
3. **Chuỗi giao diện** thêm vào cả `vi.json` và `en.json` (web và mobile); `usedKeys.test` kiểm tra thiếu key.
4. **Test** (đủ mọi lớp): backend `__tests__/unit` + `integration` (vitest), web `src/__tests__` (vitest), mobile `__tests__` (jest), `automation/backend` (Cypress API) và `automation/web` (Cypress UI). Luôn có test cho request hợp lệ, input sai và lỗi (400 / 401 / 404 / 502 / 503).
5. **Trước khi báo xong:** chạy `npx vitest run` (backend và web, web thêm `npx tsc -b` và `npx eslint src`), `npx jest` (mobile). Lỗi `tsc` / eslint có sẵn ở mobile `RootNavigator.tsx` và `TripDetail.tsx` không thuộc ticket.
6. **Quản trị (admin):** xem tính năng có cần admin quản lý không và làm luôn trong cùng lượt nếu cần: nội dung người khác thấy thì admin phải gỡ được; báo cáo thì xử lý phải có tác dụng thật; số liệu đáng theo dõi thì thêm vào Dashboard / Báo cáo / chi tiết người dùng; link hay quyền thì admin thu hồi được. Dữ liệu riêng tư của từng người dùng chỉ hiện số tổng. Route `/admin/*`, hành động ghi nhật ký (thêm vào `LOG_ACTIONS` và nhãn web), trang / cột / nút ở `web/src/features/admin`, i18n vi + en, test và Cypress; xuất dữ liệu dùng PDF (`POST /admin/export/pdf`). Nếu không cần thì ghi rõ lý do khi báo xong.
7. **Cập nhật README này:** thêm mục mô tả tính năng (endpoint, quyền, giới hạn, hành vi khi lỗi, nơi hiển thị trên web / mobile) và cập nhật danh sách model / bảng phân quyền.

Các tính năng đã làm: Duplicate Trip, Favorite Trip, Export PDF, Trip Sharing, Trip Visibility, Trip Notes, Expense Tracker & AI Budget (AI-007), AI Itinerary Editing, AI Destination Recommendation (AI-002, gồm tạo kế hoạch từ gợi ý, thêm gợi ý vào chuyến đi có sẵn, lịch sử gợi ý và tự lưu bản nháp), AI Travel Preferences (AI-006), Follow User (COMMUNITY-001), Unfollow User (COMMUNITY-002), Like Post (COMMUNITY-003), Save Post (COMMUNITY-004), Search Posts (COMMUNITY-005), Destination Review (COMMUNITY-006), Share Trip as Post (COMMUNITY-007), Report Post (COMMUNITY-008), Advanced Comment System (COMMUNITY-009), Recent Destinations (UX-001), Search History (UX-002), Global Search (UX-006), User Preferences (UX-003), Profile Statistics (UX-004), Notification Preferences (UX-005), Trip Schedule Reminders (NOTIFICATION-001), In-app Activity Notifications (COMMUNITY-010), Editable Trip Sharing (TRIP-001), AI Packing List & Travel Checklist (TRIP-004), Trip Weather Forecast (TRIP-005), Multi-Currency & Currency Converter (TRIP-006), Live Travel Copilot (AI-008), AI Travel Disruption Recovery (AI-009), AI Food & Menu Intelligence (AI-010), AI Language Roleplay Coach (AI-013), AI Landmark Recognition & Discovery (AI-014), Manage User Roles (ADMIN-001), Manage Permissions (ADMIN-002), Content Moderation History (ADMIN-004), Admin Analytics Dashboard (ADMIN-005), User Suspension & Account Moderation (ADMIN-006).

### Trợ lý du lịch tiếp cận bằng AI (AI Accessibility Travel Assistant, AI-011)

Người dùng chọn yêu cầu tiếp cận, ứng dụng đối chiếu với thông tin **đã ghi nhận** về địa điểm, giải thích bằng AI, chỉ ra thông tin còn thiếu, gợi ý địa điểm thay thế và so sánh. **Đây không phải chứng nhận**: không suy đoán tính năng khi không có dữ liệu, không hỏi chẩn đoán y tế.

- **Nguồn dữ liệu (chỉ hai):** (1) thông tin admin nhập, gắn với một **nguồn đã kiểm chứng** còn hiệu lực; (2) thẻ OpenStreetMap lấy qua Overpass API, luôn ghi là dữ liệu cộng đồng chưa kiểm chứng. Trạng thái từng yêu cầu (`met`, `partial`, `not_met`, `unknown`) do luật cố định quyết định; AI chỉ giải thích và xét yêu cầu tự nhập, phải dẫn mã dữ kiện. Câu khẳng định "đạt chứng nhận / đảm bảo" bị loại bỏ. Không có dữ kiện thì không gọi AI.
- **Model mới:** `AccessibilityPreference` { userId, requirements, customRequirements }; `AccessibilityAssessment` { userId, destinationId, preferenceSnapshot, assessment, confidence, sourceReferences, assessedAt, expiresAt }; `AccessibilityDestination`, `AccessibilitySource`, `AccessibilityCategory`, `AccessibilitySettings`, `AccessibilityUsage` (không có nội dung, tự xóa). Đánh giá được dùng lại tới khi nguồn hết hạn (tối đa `cacheDays`, mặc định 7).
- **Ghi rõ căn cứ:** mỗi trạng thái kèm `basis` (`verified`, `open_data`, `nearby`, `ai`; `null` khi không có thông tin), bảng so sánh trả `bases`. Ước đoán của AI có nhãn riêng, không dùng chữ "đã ghi nhận".
- **Riêng tư:** sở thích và đánh giá chỉ chủ sở hữu đọc được; địa điểm do người dùng tự gõ chỉ người đó thấy cho tới khi admin ghi nhận.

| API (user, admin + quyền `planTrips`) | Việc |
|---|---|
| `GET /accessibility/categories` | các yêu cầu đang bật |
| `GET\|PUT /accessibility/preferences` | `requirements`: `wheelchair`, `step_free`, `elevator`, `short_walking`, `public_transport`, `family_friendly`, `quiet`, `accessible_restroom` (và loại admin thêm); `customRequirements` (≤ 5, mỗi mục ≤ 120 ký tự) |
| `GET /accessibility/destinations?q=&province=&features=a,b` | địa điểm có thông tin, lọc theo tính năng đã ghi nhận |
| `GET /accessibility/destinations/:id` | tính năng, rào cản, khoảng cách, bậc thang / độ cao, giao thông, thông tin thiếu, nguồn |
| `POST /accessibility/assessments` | `{ destinationId }` hoặc `{ name, province? }`, tùy chọn `requirements`, `customRequirements` → 201 (mức phù hợp, giải thích, độ tin cậy, nguồn, địa điểm thay thế) |
| `GET /accessibility/assessments/:id` | chỉ của chính mình (người khác 404) |
| `POST /accessibility/compare` | `{ destinationIds }` (2–4) → `{ assessments, criteria, best }` |

Mã lỗi: `ACCESSIBILITY_DISABLED` (503), `ACCESSIBILITY_RATE_LIMITED` (429), `NO_REQUIREMENTS`, `INVALID_PLACE`, `INVALID_COMPARISON`, `INVALID_PREFERENCES`, `AI_*`.

- **Web:** `/accessibility` (kiểm tra địa điểm, tìm và lọc, chọn để so sánh), `/accessibility/preferences`, `/accessibility/places/:id`, `/accessibility/assessments/:id`, `/accessibility/compare?ids=`; lối vào ở trang chủ, chi tiết kế hoạch và trang địa điểm.
- **Mobile:** màn `Accessibility`, `AccessibilityPreferences`, `AccessibilityPlace`, `AccessibilityResult`, `AccessibilityCompare`.
- **Quản trị (admin):** trang `/admin/accessibility`: số liệu và lỗi đánh giá (kỳ 7 / 14 / 30, xuất PDF), bật / tắt, hạn mức theo giờ (mặc định 20) và ngày (60), timeout, số ngày lưu đệm, bật / tắt dữ liệu bản đồ, mô hình thử trước; quản lý loại đánh giá, nguồn đã kiểm chứng (thu hồi nguồn làm mất hiệu lực thông tin dẫn nó) và địa điểm. Admin **chỉ thấy số tổng**, không thấy yêu cầu của ai.
- **Cấu hình:** `OVERPASS_API_URL` (tùy chọn, mặc định `https://overpass-api.de/api/interpreter`, là máy chủ công cộng có giới hạn sử dụng); AI dùng chung cấu hình Gemini.
- **Test:** backend `integration/accessibility.test.js`, `unit/services/accessibilityRules.test.js`, `unit/repositories/accessibilityRepositories.test.js`; web `__tests__/features/accessibility/`, `features/admin/accessibility.test.tsx`; mobile `__tests__/accessibility.test.tsx`; automation `automation/backend/cypress/e2e/accessibility.cy.ts`, `automation/web/cypress/e2e/accessibility/`, `admin/accessibility.cy.ts`.

### Trợ lý văn hóa du lịch bằng AI (AI Cultural Intelligence, AI-012)

Cẩm nang văn hóa và hỏi đáp theo điểm đến: chào hỏi, ăn uống, tiền boa, trang phục, nơi thờ tự, hành xử nơi công cộng, chụp ảnh, kỳ vọng xã hội, cùng các tình huống (đến nhà người dân, ăn quán địa phương, đi chùa / đền, trò chuyện, phương tiện công cộng, chợ truyền thống).

- **Nguồn:** AI được cung cấp **ghi chú nguồn do admin duyệt** (không tự tìm trên web). Câu nào không dẫn nguồn được gắn nhãn là kiến thức chung của AI, chưa kiểm chứng. Chưa có nguồn nào được tạo sẵn: trước khi admin thêm, mọi nội dung đều mang nhãn này.
- **Quy định và tập quán:** mỗi mục có `type` (`law`, `custom`, `recommendation`). Mục chỉ được là `law` khi dẫn một nguồn `official` còn hiệu lực (nguồn `official` bắt buộc có `url`); nếu không sẽ hạ xuống `recommendation` kèm lời nhắc kiểm tra lại tại chỗ. Nhãn được tính lại mỗi lần đọc nên thu hồi nguồn có hiệu lực ngay.
- **Tránh rập khuôn:** prompt yêu cầu không khái quát hóa; thêm bộ lọc loại câu kiểu "tất cả người dân đều…" (chỉ tiếng Anh và tiếng Việt, ngôn ngữ khác dựa vào prompt).
- **Model mới:** `CulturalGuide` { userId, destinationId, countryCode, language, content, sourceReferences, saved, generatedAt, expiresAt, status, flags }; `CulturalQuery` { userId, tripPlanId, question, answer, destinationId, createdAt }; `CulturalSource`, `CulturalSettings`, `CulturalUsage` (không có nội dung).
- **Riêng tư:** cẩm nang và câu hỏi chỉ chủ sở hữu đọc được (người khác 404). Cẩm nang cùng yêu cầu được dùng lại tới khi hết hạn (mặc định 30 ngày).

| API (user, admin + quyền `planTrips`) | Việc |
|---|---|
| `GET /cultural-intelligence/options` | loại nội dung, tình huống, quốc gia, ngôn ngữ |
| `GET /cultural-intelligence/trips/:id/context` | điểm đến, ngày đi, địa điểm của chuyến đi được phép xem |
| `GET /cultural-intelligence/guides?saved=true` | cẩm nang của tôi |
| `GET /cultural-intelligence/guides/:id` | một cẩm nang |
| `POST /cultural-intelligence/guides/generate` | `{ destination, countryCode?, language?, tripPlanId?, startDate?, endDate?, activities?, pointsOfInterest? }` → 201 (`destination` 2–120 ký tự; mỗi danh sách ≤ 15 mục; `countryCode` mặc định `VN`) |
| `PATCH /cultural-intelligence/guides/:id` | `{ saved }` |
| `DELETE /cultural-intelligence/guides/:id` | xóa cẩm nang |
| `POST /cultural-intelligence/questions` | `{ question, destination, countryCode?, language?, tripPlanId? }` → 201 (`question` 3–500 ký tự) |
| `GET /cultural-intelligence/history?page=` | lịch sử hỏi đáp, 20 mỗi trang |
| `DELETE /cultural-intelligence/history/:id` | xóa một câu hỏi |

Mã lỗi: `CULTURAL_DISABLED` (503), `CULTURAL_RATE_LIMITED` (429), `INVALID_DESTINATION`, `INVALID_COUNTRY`, `INVALID_LANGUAGE`, `INVALID_DATES`, `INVALID_LIST`, `INVALID_QUESTION`, `INVALID_BODY`, `AI_*`.

- **Web:** `/culture` (tạo cẩm nang, danh sách đã lưu), `/culture/guides/:id` (thẻ theo loại và tình huống), `/culture/ask` (hỏi đáp, lịch sử); lối vào ở trang chủ, chi tiết kế hoạch và trang địa điểm.
- **Mobile:** màn `Culture`, `CultureGuide`, `CultureAsk`.
- **Quản trị (admin):** trang `/admin/cultural`: số liệu và lỗi nhà cung cấp (xuất PDF), bật / tắt, hạn mức giờ (20) và ngày (60), timeout, số ngày lưu đệm, ẩn nội dung không dẫn nguồn, từ chặn; quản lý nguồn đã duyệt (thêm, sửa, thu hồi, xóa); đọc, ẩn, xóa cẩm nang AI tạo và xóa câu trả lời bị gắn cờ. Admin không thấy ai tạo và họ đã nhập gì.
- **Cấu hình:** dùng chung cấu hình Gemini, không thêm biến môi trường.
- **Test:** backend `integration/cultural.test.js`, `unit/repositories/culturalRepositories.test.js`; web `__tests__/features/cultural/`, `features/admin/cultural.test.tsx`; mobile `__tests__/cultural.test.tsx`; automation `automation/backend/cypress/e2e/cultural.cy.ts`, `automation/web/cypress/e2e/cultural.cy.ts`, `admin/cultural.cy.ts`.

### Huấn luyện viên nhập vai ngôn ngữ bằng AI (AI Language Roleplay Coach, AI-013)

Luyện giao tiếp du lịch bằng hội thoại mô phỏng (khác công cụ dịch): AI đóng vai người đối thoại, người học trả lời bằng ngôn ngữ đích và nhận nhận xét sau mỗi câu. **Không có điểm số và không phải chứng chỉ ngoại ngữ** (giao diện luôn hiện lời nhắc; mọi trường điểm / trình độ AI tự thêm đều bị bỏ). Chỉ dùng văn bản, không cần dịch vụ giọng nói trả phí; hướng dẫn phát âm là phiên âm do AI ghi khi phù hợp.

- **8 tình huống có sẵn:** làm thủ tục sân bay, nhận phòng khách sạn, gọi món, mua sắm, hỏi đường, taxi và đi lại, khẩn cấp, trò chuyện với người bản địa. Được thêm tự động ở lần gọi đầu; admin sửa hoặc tắt được nhưng không xóa được. Tình huống khẩn cấp ghi rõ chỉ là luyện tập.
- **Lựa chọn:** ngôn ngữ của bạn, ngôn ngữ luyện (mặc định `en, vi, zh, ja, ko, fr, es, de, th, it`), mức `beginner` / `intermediate` / `advanced` (mỗi mức một chỉ dẫn riêng cho AI).
- **Buổi luyện:** AI mở lời; mỗi lượt trả về câu đáp, bản dịch, gợi ý (nút "Gợi ý" khi bí) và nhận xét: lỗi ngữ pháp, cách nói tự nhiên hơn, câu thay thế, từ vựng, phát âm. AI nhận tối đa 30 dòng gần nhất **của chính buổi đó** làm ngữ cảnh. Kết thúc cần ít nhất một câu trả lời; "Làm lại" mở buổi mới cùng thiết lập (buổi đang dở bị xóa, buổi đã xong được giữ).
- **Tiến độ:** số buổi hoàn thành, tình huống đã xong, số ngày luyện và chuỗi ngày trong 30 ngày (theo ngày UTC), từ vựng đã học (tối đa 300), lịch sử để xem lại hoặc luyện lại.
- **Model mới (5 collection):** `LanguageScenario` { key, name, nameVi, description, descriptionVi, category, difficulty, supportedLanguages (trống = tất cả), promptTemplate, isActive }; `LanguagePracticeSession` { userId, scenarioId, scenarioName, sourceLanguage, targetLanguage, proficiencyLevel, status `active` / `completed`, turnCount, vocabulary, startedAt, completedAt }; `LanguagePracticeMessage` { sessionId, userId, role, content, translation, hint, feedback, createdAt }; `LanguageCoachSettings`; `LanguageCoachUsage` (không có nội dung, tự xóa sau 90 ngày).
- **Riêng tư:** buổi luyện chỉ chủ sở hữu đọc và xóa được (người khác 404); xóa buổi xóa luôn tin nhắn. Admin không đọc được hội thoại.
- **Lỗi AI:** không lưu gì, người học gửi lại được câu đang gõ. Hai lần gửi cùng lúc trên một buổi bị chặn.

| API (user, admin + quyền `planTrips`) | Việc |
|---|---|
| `GET /language-coach/scenarios` | tình huống đang bật (không kèm prompt), ngôn ngữ, mức, giới hạn |
| `GET /language-coach/scenarios/:id` | một tình huống |
| `POST /language-coach/sessions` | `{ scenarioId, targetLanguage, sourceLanguage?, proficiencyLevel? }` → 201 (mặc định: ngôn ngữ app và độ khó của tình huống) |
| `GET /language-coach/sessions?page=&status=` | lịch sử, 20 mỗi trang |
| `GET /language-coach/sessions/:id` | một buổi kèm tin nhắn |
| `POST /language-coach/sessions/:id/messages` | `{ content }` (1–500 ký tự) → 201 |
| `POST /language-coach/sessions/:id/complete` | kết thúc buổi (gọi lại không đổi gì) |
| `DELETE /language-coach/sessions/:id` | xóa buổi và tin nhắn |
| `GET /language-coach/progress` | tiến độ và từ vựng |

Mã lỗi: `LANGUAGE_COACH_DISABLED` (503), `LANGUAGE_RATE_LIMITED` (429, kèm `scope`, `limit`, `retryAfterSeconds`), `INVALID_TARGET_LANGUAGE`, `INVALID_SOURCE_LANGUAGE`, `SAME_LANGUAGE`, `INVALID_LEVEL`, `INVALID_MESSAGE`, `INVALID_STATUS` (400), `SESSION_COMPLETED`, `SESSION_FULL`, `SESSION_BUSY`, `SCENARIO_UNAVAILABLE`, `NOTHING_TO_COMPLETE` (409), `AI_INVALID_RESPONSE` (502), `AI_*` (503).

- **Web:** `/language-coach` (chọn tình huống, ngôn ngữ, độ khó), `/language-coach/sessions/:id` (hội thoại và nhận xét), `/language-coach/progress`; lối vào ở trang chủ.
- **Mobile:** màn `LanguageCoach`, `LanguageSession`, `LanguageProgress`.
- **Quản trị (admin):** trang `/admin/language-coach`: số liệu và lỗi AI (xuất PDF); bật / tắt, ngôn ngữ luyện, mức độ và chỉ dẫn từng mức, hạn mức giờ (60) và ngày (200) mỗi người, timeout (60 s), số lượt mỗi buổi (20, từ 3 đến 50), mô hình ưu tiên; thêm / sửa / tắt / xóa tình huống và mẫu prompt.
- **Cấu hình:** dùng chung cấu hình Gemini, không thêm biến môi trường.
- **Test:** backend `integration/languageCoach.test.js`, `unit/repositories/languageCoachRepositories.test.js`; web `__tests__/features/language/`, `features/admin/languageCoach.test.tsx`; mobile `__tests__/languageCoach.test.tsx`; automation `automation/backend/cypress/e2e/languageCoach.cy.ts`, `automation/web/cypress/e2e/languageCoach.cy.ts`, `admin/languageCoach.cy.ts`.

### Nhận diện địa danh bằng AI (AI Landmark Recognition & Discovery, AI-014)

Chụp hoặc tải ảnh một địa danh, AI đề xuất nó có thể là đâu; ứng dụng kể lịch sử, văn hóa, kiến trúc, điều thú vị và thông tin tham quan **kèm nguồn**, cho hỏi thêm, xem lại và lưu vào bộ sưu tập.

- **Không khẳng định quá mức:** mỗi ứng viên có độ tin cậy (`high` ≥ 0,8, `medium` ≥ 0,5, còn lại `low`; dưới 0,2 bị bỏ). Chỉ coi là chắc (`certain`) khi ứng viên đầu ≥ 0,8 **và** hơn ứng viên thứ hai ≥ 0,2; nếu không, giao diện (cả trang lịch sử) chỉ nói "có thể là". Mô tả dấu hiệu trong ảnh được ghi rõ là quan sát của AI, không phải dữ kiện có nguồn. Không nhận ra thì trả trạng thái `unknown`, không bịa. AI được yêu cầu không nhận diện người.
- **Không bịa sự kiện:** dữ kiện chỉ lấy từ (1) **nguồn do admin duyệt** có ghi tên địa danh đó và (2) bài Wikipedia cùng tên (API công khai, không cần key; tiếng của người dùng nếu là `vi` / `en`, không thì tiếng Anh). Câu nào không dẫn đúng nguồn đã đưa cho AI bị loại; câu hỏi không có nguồn trả lời được lưu với `grounded: false` và hiện "không tìm thấy trong nguồn". "Gần đó" là các bài Wikipedia có tọa độ trong bán kính 5 km. Không có nguồn thì chỉ có phần nhận diện.
- **Ảnh riêng tư:** JPEG / PNG / WEBP (kiểm tra nội dung tệp, không tin phần mở rộng), tối đa `maxImageMb` (mặc định 5 MB), lưu GridFS bucket riêng `landmarkImages`, chỉ chủ ảnh tải được (`Cache-Control: private, no-store`), tự xóa sau `retentionDays` (mặc định 30; kết quả chữ vẫn giữ). Ảnh của lần phân tích lỗi bị xóa ngay. Ảnh được gửi tới Google Gemini để nhận diện.
- **Riêng tư:** lịch sử, câu hỏi và bộ sưu tập chỉ chủ sở hữu đọc / xóa được (người khác 404). Xóa một lần nhận diện xóa luôn ứng viên, câu hỏi và ảnh; địa danh đã lưu (tối đa 200) vẫn còn cho tới khi bỏ lưu.
- **Model mới:** `LandmarkRecognition` { userId, tripPlanId, imageReference, language, status `processing` / `completed` / `unknown` / `failed`, errorCode, createdAt }; `LandmarkCandidate` { recognitionId, landmarkName, location, confidence, description, sourceReferences, metadata }; `LandmarkConversation` { recognitionId, candidateId, userId, question, answer, grounded, sourceIds, createdAt }; `SavedLandmark`, `LandmarkSource`, `LandmarkSettings`, `LandmarkUsage` (không có nội dung, tự xóa sau 90 ngày).

| API (user, admin + quyền `planTrips`) | Việc |
|---|---|
| `POST /landmark-recognition/analyze` | multipart `image`, tùy chọn `tripPlanId` (kế hoạch được phép xem) → 201 `{ recognition, certain, candidates, conversation }` |
| `GET /landmark-recognition/history?page=` | lịch sử, 20 mỗi trang, kèm `limits` (`enabled`, `maxImageMb`, `retentionDays`) |
| `GET /landmark-recognition/:id` | ứng viên, chi tiết, nguồn, gợi ý gần đó, hội thoại |
| `GET /landmark-recognition/:id/image` | ảnh gốc (chỉ chủ ảnh; hết hạn trả 404) |
| `POST /landmark-recognition/:id/questions` | `{ question, candidateId? }` (1–300 ký tự; mặc định ứng viên đầu) → 201 `{ turn }` |
| `POST /landmark-recognition/:id/save` | `{ candidateId? }` → 201 `{ saved }` |
| `DELETE /landmark-recognition/:id` | xóa lần nhận diện |
| `GET /landmark-recognition/saved`, `GET\|DELETE /landmark-recognition/saved/:id` | bộ sưu tập |

Mã lỗi: `IMAGE_MISSING`, `IMAGE_TYPE`, `INVALID_QUESTION` (400), `IMAGE_TOO_LARGE` (413), `COLLECTION_FULL` (409), `LANDMARK_RATE_LIMITED` (429, kèm `scope`, `limit`, `retryAfterSeconds`), `LANDMARK_DISABLED` (503), `AI_INVALID_RESPONSE` (502), `AI_*`.

- **Web:** `/landmarks` (chụp / tải ảnh, xem trước, tiến độ, lịch sử), `/landmarks/:recognitionId` (các ứng viên), `/landmarks/:recognitionId/:candidateId` (chi tiết và hỏi đáp), `/landmarks/saved`; lối vào ở trang chủ và chi tiết kế hoạch.
- **Mobile:** màn `Landmarks`, `LandmarkResult`, `LandmarkDetail`, `LandmarkSaved`; chụp bằng camera hoặc chọn ảnh (`react-native-image-picker`); lối vào ở trang chủ và chi tiết kế hoạch.
- **Quản trị (admin):** trang `/admin/landmarks`: số liệu, yêu cầu lỗi (xuất PDF); bật / tắt, bật / tắt Wikipedia, hạn mức mỗi người theo giờ (mặc định 15) và ngày (50), timeout (60 s), dung lượng ảnh (1–10 MB), số ngày giữ ảnh, số ứng viên (1–5, mặc định 3), mô hình ưu tiên; thêm / sửa / thu hồi / xóa nguồn tin cậy (thu hồi có hiệu lực ngay với kết quả cũ). Nhà cung cấp AI duy nhất hiện nay là Google Gemini. Admin **chỉ thấy số liệu và mã lỗi**, không thấy ảnh, địa danh hay người hỏi.
- **Cấu hình:** dùng chung cấu hình Gemini; `WIKIPEDIA_API_URL` (tùy chọn, mặc định `https://{lang}.wikipedia.org`).
- **Test:** backend `integration/landmark.test.js`, `unit/services/landmarkRules.test.js`, `unit/repositories/landmarkRepositories.test.js`; web `__tests__/features/landmarks/`, `features/admin/landmarks.test.tsx`; mobile `__tests__/landmarks.test.tsx`; automation `automation/backend/cypress/e2e/landmark.cy.ts`, `automation/web/cypress/e2e/landmarks.cy.ts`, `admin/landmarks.cy.ts`.

### API quản trị — `/admin/*` (role admin)

| Nhóm | Endpoint |
| --- | --- |
| Trợ lý chuyến đi (AI-008) | `GET /travel-assistant?days=7\|14\|30` (quyền `viewReports`; cài đặt, nhà cung cấp, thống kê, lỗi, biểu đồ; không có nội dung), `PUT /travel-assistant/settings` (quyền `manageSettings`; `enabled`, `hourlyLimit`, `dailyLimit`, `timeoutSeconds`, `preferredModel`; ghi nhật ký `updateTravelAssistant`) |
| Sự cố chuyến đi (AI-009) | `GET /disruptions?days=7\|14\|30` (quyền `viewReports`; chỉ số tổng), `PUT /disruptions/settings` (quyền `manageSettings`; `enabled`, `hourlyLimit`, `dailyLimit`, `timeoutSeconds`; ghi nhật ký `updateDisruptionAssistant`) |
| Ẩm thực & thực đơn (AI-010) | `GET /food-intelligence?days=7\|14\|30` (quyền `viewReports`; chỉ số liệu), `PUT /food-intelligence/settings` (quyền `manageSettings`; `enabled`, `hourlyLimit`, `dailyLimit`, `timeoutSeconds`, `maxImageMb`, `retentionDays`, `preferredModel`; ghi nhật ký `updateFoodIntelligence`) |
| Trợ lý tiếp cận (AI-011) | `GET /accessibility?days=7\|14\|30` (quyền `viewReports`; chỉ số liệu); quyền `manageSettings`: `PUT /accessibility/settings`, `GET\|POST /accessibility/categories`, `PATCH\|DELETE /accessibility/categories/:key`, `GET\|POST /accessibility/sources`, `PATCH\|DELETE /accessibility/sources/:id`, `GET\|POST /accessibility/destinations`, `PUT /accessibility/destinations/:id/facts`, `DELETE /accessibility/destinations/:id`; ghi nhật ký `updateAccessibility` |
| Văn hóa du lịch (AI-012) | `GET /cultural?days=7\|14\|30` (quyền `viewReports`; chỉ số liệu); quyền `manageSettings`: `PUT /cultural/settings`, `GET\|POST /cultural/sources`, `PATCH\|DELETE /cultural/sources/:id`; quyền `moderate`: `GET /cultural/content?filter=all\|flagged\|hidden`, `GET\|PATCH\|DELETE /cultural/guides/:id` (`status`: `visible` / `hidden`), `DELETE /cultural/answers/:id`; ghi nhật ký `updateCultural` |
| Luyện giao tiếp (AI-013) | `GET /language-coach?days=7\|14\|30` (quyền `viewReports`; chỉ số liệu); quyền `manageSettings`: `PUT /language-coach/settings`, `GET\|POST /language-coach/scenarios`, `PATCH\|DELETE /language-coach/scenarios/:id`; ghi nhật ký `updateLanguageCoach` |
| Nhận diện địa danh (AI-014) | `GET /landmarks?days=7\|14\|30` (quyền `viewReports`; chỉ số liệu); quyền `manageSettings`: `PUT /landmarks/settings`, `GET\|POST /landmarks/sources`, `PATCH\|DELETE /landmarks/sources/:id`; ghi nhật ký `updateLandmarks` |
| Tổng quan | `GET /dashboard`, `GET /alerts`, `GET /analytics?from=&to=` (ADMIN-005), `GET /reports?period=7d\|30d\|90d`, `GET /ai`, `GET /logs`, `GET /roles`, `GET|PUT /roles/:role/permissions` |
| Người dùng | `GET /users`, `POST /users`, `GET /users/:id`, `PATCH /users/:id` (`fullname`, `email`, `phone`, `image`, `role`, `status`, `suspendReason`, `suspendDays`, `restoreNote`), `PATCH /users/:id/role` (`role`; không đổi được của chính mình), `POST /users/:id/suspend` (`reason`, `days?`), `POST /users/:id/restore` (`note?`), `GET /users/:id/suspensions` (lịch sử kiểm duyệt, ADMIN-006), `DELETE /users/:id` (xóa mềm), `POST /users/bulk-status` (`ids`, `status`, `suspendReason`, `suspendDays`) |
| Chuyến đi | `GET /trips` (kèm `visibility`, `likes`, `saves`), `GET /trips/:id`, `POST /trips/:id/unpublish` (gỡ bài viết), `DELETE /trips/:id` (xóa mềm) |
| Đánh giá | `GET /reviews`, `DELETE /reviews/:id` |
| Bình luận bị báo cáo | `GET /comments/reported?filter=all\|pending\|hidden`, `POST /comments/:id/hide`, `POST /comments/:id/restore` (`note?`) |
| Thử thách | `GET /challenges`, `PATCH /challenges/:id`, `DELETE /challenges/:id` |
| Kiểm duyệt | `GET /moderation` (kèm `details`, `targetId`), `PATCH /moderation/:id` (`approved` / `rejected`; từ chối báo cáo `post` gỡ bài, trả `postRemoved`) |; `GET /moderation/history` (`status`, `from`, `to`), `GET /moderation/history/:id` (lịch sử đã xử lý, ADMIN-004)
| Video | `GET /videos`, `POST /videos`, `PATCH /videos/:id`, `DELETE /videos/:id` |
| Trang chủ app | `GET /showcase`, `POST /showcase` (`kind`: `banner` hoặc `suggestion`, `imageUrl`, `title`, `location`, `status`, `sortOrder`), `PATCH /showcase/:id`, `DELETE /showcase/:id` |
| Thông báo | `GET /announcements`, `POST /announcements`, `PATCH /announcements/:id`, `DELETE /announcements/:id` |
| Cài đặt | `GET /settings`, `PUT /settings` (`appName`, `supportEmail`, `hotline`) |

Mỗi thao tác thay đổi dữ liệu đều được ghi vào nhật ký hoạt động (`ActivityLog`), cùng với đăng nhập, kích hoạt tài khoản, tạo kế hoạch, dùng AI, hoàn thành thử thách và cập nhật hồ sơ của người dùng.
Danh sách trả tối đa 1000 bản ghi mới nhất.

### Thay đổi hành vi so với code cũ

- `POST /trip-plan/` (sinh kế hoạch) và `/challenge/*` giờ **bắt buộc đăng nhập**. Web luôn gửi token nên không ảnh hưởng.
- Đặt lại mật khẩu bằng link một lần: `POST /auth/forgot-password` tạo token ngẫu nhiên 32 byte, chỉ lưu hash SHA-256 (`resetTokenHash`) kèm hạn 15 phút, rồi gửi email link `<WEB_URL>/new-password?token=…` (địa chỉ gốc lấy từ cấu hình `WEB_URL`, không bao giờ từ request). `POST /auth/reset-password` nhận `{ token, password, confirmPassword }`; token chỉ dùng được một lần, yêu cầu mới làm link cũ hết hiệu lực, đổi xong mọi phiên đăng nhập bị thu hồi. Trước đây ai biết email cũng đổi được mật khẩu.
- Thử thách chỉ cộng điểm **một lần**, kể cả khi chụp lại ảnh.
- Xem / xoá kế hoạch hoặc cuộc chat của người khác giờ trả 404 (trước đây xem được).
- Kiểm tra trùng ngày khi sinh kế hoạch chỉ so với kế hoạch của chính người dùng.
- Sửa lỗi:
  - Xoá chat không xoá tin nhắn.
  - Gửi lại mã xác thực cập nhật nhầm người dùng.
  - Token hết hạn làm server lỗi 500.
  - `POST /auth/refresh-token` không chạy.
  - Access token hết hạn luôn bị trả 401 "session expired" dù refresh token còn hạn (payload JWT có `exp` dạng số bị hiểu là "đã hết hạn"), nên tính năng tự cấp lại token không bao giờ chạy.
  - Không tìm được toạ độ địa điểm thì lưu kế hoạch bị lỗi.
- Tài khoản bị admin khóa (`suspended`) không đăng nhập hay quên mật khẩu được (403); phiên cũ bị thu hồi. `lastLoginAt` / `lastActiveAt` ghi lần hoạt động gần nhất.
- Giới hạn số request theo IP (`express-rate-limit`): mọi route 600 request / 15 phút, riêng `/auth/*` (đăng nhập, đăng ký, quên mật khẩu) 40 request / 15 phút; quá giới hạn trả 429 `{ message }` kèm header `RateLimit-*` / `Retry-After`. Chỉnh bằng `RATE_LIMIT_MAX`, `RATE_LIMIT_AUTH_MAX`; đặt `TRUST_PROXY=1` khi API chạy sau nginx / load balancer để đếm đúng IP thật. Tắt khi chạy test.
- Lỗi luôn trả JSON `{ message }`.
- Khoá HERE API được chuyển từ code vào `.env` (`HERE_API_KEY`).

## Web — `web/src`

```
app/          App.tsx (providers), router.tsx, routes.ts (đường dẫn), RequireAuth.tsx (guard theo đăng nhập / role)
features/     mỗi domain một thư mục: auth, home, assistant (chat), trips, ranking, profile, videos, about, admin
              bên trong: api/  hooks/  pages/  components/  store/  data/  types.ts
              admin/ (trang quản trị): api.ts, hooks/, pages/, components/ (+ layout/), users/ (quản lý người dùng), videos/, notifications/, challenges/
components/   layout/ (MainLayout, AssistantLayout, Page, BackHeader, LanguageSwitcher)
              ui/ (Spinner, Toast, ConfirmModal, Field, SectionHeader)
hooks/        useProfile (người dùng đang đăng nhập), useClickOutside
lib/          apiClient (axios + token + tự lưu token mới), i18n, firebase, storage, date, location, config
locales/      vi.json, en.json
```

- Mở web luôn vào trang giới thiệu (landing, `/`), kể cả khi đã đăng nhập; nút "Bắt đầu" vào trang chủ nếu đã đăng nhập, ngược lại vào trang đăng nhập. Đăng xuất, hoặc phiên đăng nhập hết hạn (backend trả 401), cũng quay về landing.
- Trang quản trị nằm dưới `/admin/*`, chỉ vào được với role `admin` (người dùng thường bị đưa về trang chủ).
- Dữ liệu từ API dùng React Query, không dùng Redux. Phiên đăng nhập lưu trong localStorage (`features/auth/store/session.ts`).
- Import dùng alias `@/` (ví dụ `@/features/trips/hooks/useTrips`).
- **Ngôn ngữ:** mặc định tiếng Việt. Người dùng đổi VI/EN ở header (desktop), trang Tài khoản, trang đăng nhập; lựa chọn được lưu lại.
  Thêm ngôn ngữ: tạo `locales/<mã>.json` cùng các key với `vi.json`, rồi khai báo trong `lib/i18n.ts`.
- Nếu deploy web lên HTTPS thì backend cũng phải có HTTPS (trình duyệt chặn mixed content).

## Bảng chuyển đổi từ mobile

| Mobile | Web |
| --- | --- |
| @react-navigation (stack, bottom tabs, tab-view) | react-router-dom; tab dưới trên điện thoại, thanh menu trên ở màn hình rộng |
| AsyncStorage | localStorage (giữ nguyên các key) |
| react-native-toast-message | `components/ui/Toast.tsx` |
| react-native-maps | Leaflet + OpenStreetMap |
| react-native-video / swiper / date-picker / image-picker | `<video>` / slider tự viết / `<input type="date">` / `<input type="file">` |
| @react-native-community/geolocation | `navigator.geolocation` |
| Push notification (FCM) | không có trên web |

### Đăng ký không còn bước xác thực email

Đăng ký xong tài khoản dùng được ngay và chuyển sang màn đăng nhập; không gửi mã, không còn màn Verify (web `/verify-account`, mobile `Verify`) và hai route `POST /auth/confirm-account`, `POST /auth/refresh-verification`. Tài khoản cũ còn ở trạng thái chưa xác thực (`notActive`) tự chuyển sang hoạt động ở lần đăng nhập đầu tiên (đúng mật khẩu). Email trùng luôn bị từ chối (không còn đăng ký lại đè lên tài khoản chưa xác thực). Toàn bộ hệ thống không còn mã OTP: quên mật khẩu (`/forgot-password`) gửi một link đặt lại qua email, mở link (`/new-password?token=…`) để nhập mật khẩu mới; mở link không có token hoặc link hết hạn / đã dùng thì báo lỗi và mời gửi link mới. Cần cấu hình `WEB_URL` ở backend (production) để link trỏ đúng web; trên mobile, người dùng mở link trong email bằng trình duyệt, màn Quên mật khẩu trên app chỉ gửi email và có nút gửi lại.
