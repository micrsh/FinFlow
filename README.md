# FinFlow — Quản lý Chi tiêu, 6 Chiếc Hũ & Tiết kiệm Sinh lời

**FinFlow** là ứng dụng web quản lý tài chính cá nhân (PWA, tối ưu mobile-first để nhập giao dịch siêu nhanh và desktop để xem báo cáo trực quan, tương thích đầy đủ Light/Dark mode & bố cục thẻ trên cả iOS Safari và Android Chrome), xây dựng bằng **Vite + React + TypeScript + Tailwind CSS + Firebase (Firestore & Auth)**.

---

## Tính năng cốt lõi (v1.0.3)

### 0. Hướng dẫn người dùng mới (Interactive Onboarding Tour — 6 bước)
- **Tự động khởi chạy cho tài khoản mới:** Khi người dùng tạo tài khoản mới và vào màn hình chính lần đầu, ứng dụng tự bật Tour tương tác 6 bước đi qua các màn hình thực tế (**Tổng quan → Ví & Thẻ → Nút `+` Ghi giao dịch nhanh → 6 Chiếc Hũ → Tiết kiệm & Vàng → Báo cáo & Danh mục**).
- **Không che khuất giao diện thật:** Thẻ hướng dẫn nổi gọn ở cạnh dưới màn hình kèm thanh tiến độ `1/6 → 6/6`, nút `Quay lại / Tiếp theo / Bỏ qua`, và làm nổi bật viền sáng ở nút `+` khi tới bước Ghi giao dịch nhanh.
- **Đồng bộ đám mây & Xem lại bất cứ lúc nào:** Lưu trạng thái `onboardingCompleted` vào `users/{uid}/meta/profile` trên Firestore (đăng nhập thiết bị khác không bị bật lại). Cung cấp nút **`?` (Hướng dẫn)** trên thanh Header mobile và Sidebar desktop để mở lại Tour khi cần, cùng nút **"Nhập số dư ví ban đầu"** ở bước cuối để mở thẳng ô nhập số dư ví mặc định.

### 1. Ghi nhận giao dịch siêu nhanh, Đa ví & Cây danh mục
- **3 loại giao dịch:** **Chi tiêu**, **Thu nhập**, và **Chuyển khoản nội bộ** giữa các ví (không bị tính nhầm thành thu/chi hay chia 6 hũ).
- **Trải nghiệm nhập nhanh:**
  - Nút `+` nổi cố định ở mọi màn hình (phím tắt `N` trên desktop) và nút **Cài app** (PWA) cho điện thoại Android/iOS.
  - Ô nhập số tiền chỉ nhận chữ số, tự động phân tách hàng nghìn bằng dấu phẩy (`50,000`, `100,000`), kèm nút `000` và mệnh giá gợi ý; ngày giao dịch hiển thị thống nhất theo định dạng `DD/MM/YYYY`.
  - Tự nhớ ví dùng gần nhất, ưu tiên danh mục hay dùng lên đầu; sửa hoặc xóa giao dịch cũ tự động hoàn tác và cập nhật lại số dư ví & 6 chiếc hũ bằng Firestore Transaction.
- **Đa ví & Tài khoản:** Tiền mặt, Tài khoản ngân hàng, Ví điện tử (ràng buộc số dư luôn `>= 0 đ`, tự động chặn khi chi/chuyển vượt số dư khả dụng và tự động đối soát số dư chuẩn theo luồng giao dịch) và **Thẻ tín dụng**.
  - **Thẻ tín dụng:** Hỗ trợ chọn **Ngày sao kê** & **Ngày đến hạn từ 1 đến 31** (tự động quy về ngày cuối tháng với tháng 2/4/6/9/11). Tách rõ **Kỳ sao kê vừa chốt** (số chốt sao kê, đã thanh toán, còn cần thanh toán, nút **Khớp số sao kê** thủ công, nút **Trả nợ sao kê** điền sẵn thông tin chuyển khoản) và **Chi tiêu kỳ mới (chưa lên sao kê)**.
  - **Thông báo Web Push PWA tự động (FCM + Cloud Functions):** Tự động gửi thông báo lúc **08:30 sáng hằng ngày (giờ VN)** vào các mốc **trước 5 ngày, 3 ngày, 1 ngày và đúng ngày đến hạn** khi còn dư nợ sao kê (tự ngừng nhắc khi đã trả đủ), hỗ trợ đa thiết bị (Android, iOS PWA, Desktop) kèm banner cảnh báo ngay trong app.
- **Cây danh mục 2 cấp (Cha → Con):** Khởi tạo sẵn bộ danh mục tiếng Việt gắn sẵn với 6 hũ; hỗ trợ thêm, sửa và ẩn/hiện (ẩn danh mục không làm mất lịch sử giao dịch cũ).

### 2. Báo cáo trực quan & Lọc giao dịch
- **Chu kỳ tháng dương lịch** (ngày 1 → cuối tháng).
- **Dashboard tổng quan:** Tổng tài sản ròng (`Tổng ví + Tổng tiết kiệm/Túi Thần Tài + Giá trị thị trường Vàng − Dư nợ thẻ tín dụng`), Thu–Chi tháng & **Tổng số dư ví hiện có**, **báo cáo Tiền lương & Thu nhập 12 tháng trong năm** (tổng kết thu nhập năm, lương/thưởng theo từng tháng), số dư 6 chiếc hũ, tổng tiến độ lãi tiết kiệm.
- **Biểu đồ:**
  - Biểu đồ Donut cơ cấu chi tiêu theo danh mục Cha (nhấn vào danh mục Cha để xem chi tiết danh mục Con).
  - Biểu đồ cột so sánh Thu – Chi 6 / 12 tháng gần nhất.
- **Lọc giao dịch:** Theo khoảng thời gian, ví/thẻ, loại giao dịch, danh mục và từ khóa ghi chú.
- **Sao lưu dữ liệu:** Xuất danh sách giao dịch ra **CSV** hoặc toàn bộ dữ liệu ra **JSON**.

### 3. Tiết kiệm theo phương pháp 6 chiếc hũ
- Mô hình **lớp phân bổ ảo song song với Ví** (cộng dồn số dư liên tục qua các tháng, không cần tách ví vật lý); từng thẻ hũ hiển thị rõ **Số dư hiện tại** kèm diễn giải **Ban đầu / kỳ trước**, **Vào tháng** và **Chi tháng**.
- Tỷ lệ chuẩn cố định:
  - **NEC — Thiết yếu (55%)**
  - **LTSS — Tiết kiệm dài hạn (10%)**
  - **EDU — Giáo dục (10%)**
  - **PLAY — Hưởng thụ (10%)**
  - **FFA — Tự do tài chính (10%)**
  - **GIVE — Cho đi (5%)**
- Phần dư làm tròn VNĐ khi chia được cộng vào hũ **NEC** để tổng 6 hũ khớp tuyệt đối từng đồng.
- Mọi giao dịch **Thu nhập** và **số dư ban đầu dương khi khởi tạo hoặc cập nhật số dư ban đầu ví thường** đều tự động chia/điều chỉnh đồng bộ vào 6 hũ. Mọi giao dịch **Chi tiêu** tự động trừ vào hũ gắn với danh mục đã chọn.

### 4. Tiết kiệm ngân hàng & Túi Thần Tài (MoMo)
- **Sổ tiết kiệm ngân hàng:** Quản lý nhiều sổ (ngân hàng, tiền gốc, ngày gửi, kỳ hạn/ngày đáo hạn, lãi suất %/năm). Tự động tính tiến độ lãi theo ngày chuẩn `365 ngày/năm`. Hỗ trợ xử lý đáo hạn (**Tất toán về ví**, **Tái tục gốc — nhận lãi về ví**, **Tái tục gốc + lãi**) và **Tất toán trước hạn** (nhập lãi không kỳ hạn hoặc số tiền thực nhận).
- **Túi Thần Tài (MoMo) & Quỹ sinh lời theo ngày:** Hỗ trợ Túi Thần Tài và tạo thêm nhiều quỹ sinh lời theo ngày tương tự. Nạp/rút linh hoạt gắn với ví, tính **lãi kép nhập gốc hàng ngày** theo lịch sử lãi suất từng giai đoạn, hỗ trợ hạn mức tối đa hưởng lãi, độ trễ tính lãi (`T+1`, `T+0`, `T+2`... — riêng số dư có sẵn ban đầu tính lãi ngay không chờ `T+1`), nút **Thưởng x2** để ghi nhận tiền thưởng thêm mỗi ngày trên MoMo, và nút **Đối soát số dư thực tế** để khớp từng đồng với app thực tế.
- **Quản lý tài sản Vàng (Nhẫn trơn 9999 & Vàng miếng SJC):**
  - Lưu theo đơn vị gốc (**chỉ**, hỗ trợ số lẻ `0.5`, `1.5`...), gồm Ngày mua, Loại vàng, Số chỉ, Đơn giá mua/chỉ.
  - Hiển thị song song **Giá vốn (Cost basis)** cố định (`Số chỉ × Giá mua/chỉ`) và **Giá trị thị trường (Market value)** (`Số chỉ × Giá mua vào hiện tại của tiệm vàng`) kèm **Lãi / Lỗ tạm tính (`đ`, `%`)**.
  - Hỗ trợ **Vàng có sẵn (chưa rõ giá vốn)**: cho phép bỏ trống ngày mua & giá mua vào (không trừ ví), vẫn cộng đủ số chỉ & giá trị thị trường vào Tổng tài sản ròng nhưng tách riêng khỏi phép tính % Lãi/Lỗ để không làm méo hiệu suất; có thể sửa bổ sung giá vốn sau.
  - Tự động cập nhật giá mua vào hiện tại từ API công khai `vang.today/api/prices` (`SJ9999`, `SJL1L10`, quy đổi lượng `/ 10` ra VNĐ/chỉ) kèm nút **Sửa giá thủ công** dự phòng lưu trên Firestore.
  - Mua vàng mới từ ví là chuyển đổi tài sản (trừ tiền ví nguồn, không tính Chi tiêu và không trừ 6 hũ).
- **Liên kết kế toán:**
  - Gửi/nạp/rút gốc giữa Ví và Tiết kiệm được tính là Chuyển khoản nội bộ (không tính là Chi tiêu, giữ nguyên Tổng tài sản).
  - Hỗ trợ nhập khoản gửi/vàng có sẵn từ trước khi dùng app (mặc định bật sẵn khi thêm mới để tránh trừ nhầm vào ví); khi xóa hoặc đổi sang *"Khoản có sẵn"*, tiền gốc đã trích tự động hoàn lại ví nguồn.
  - Tiền lãi phát sinh cập nhật liên tục ở Tiến độ lãi & Tổng tài sản; chỉ ghi nhận thành giao dịch **Thu nhập** (và tự chia 6 hũ) khi tất toán sổ hoặc rút lãi về ví.

---

## Kiến trúc & Cấu trúc thư mục

```text
FinFlow/
├── README.md                 # Tài liệu dự án & hướng dẫn chạy/deploy
├── GEMINI.md                 # Quy tắc workspace & đặc tả nghiệp vụ/dữ liệu
├── .env.example              # Mẫu biến môi trường Firebase
├── firebase.json             # Cấu hình Firebase Hosting, Firestore Rules & Cloud Functions
├── firestore.rules           # Quy tắc bảo mật multi-tenant users/{uid}/...
├── firestore.indexes.json    # Chỉ mục truy vấn Firestore
├── functions/                # Firebase Cloud Functions v2 (Cron 08:30 sáng gửi Web Push FCM nhắc hạn thẻ TD)
├── public/
│   ├── icons/                # Icon PWA (192x192, 512x512, SVG)
│   └── firebase-messaging-sw.js # Service Worker nhận Web Push nền FCM
├── src/
│   ├── types/finance.ts      # Kiểu dữ liệu cốt lõi
│   ├── constants/            # 6 chiếc hũ & bộ danh mục mặc định tiếng Việt
│   ├── domain/               # Nghiệp vụ thuần (6 hũ, thẻ tín dụng, lãi ngày, báo cáo, xuất file) + unit tests
│   ├── services/             # Firebase init, FirestoreRepository (ACID) & LocalRepository (chạy thử cục bộ)
│   ├── context/              # AuthContext, ThemeContext, FinanceContext
│   ├── components/           # Layout, OnboardingTour, AuthScreen, QuickTransactionModal, TransactionList, Modal
│   └── pages/                # Dashboard, Transactions, Wallets, Categories, Jars, Savings, Reports
```

---

## Cài đặt & Chạy cục bộ

### Yêu cầu
- Node.js >= 20 (`npm` đi kèm)

### 1. Cài đặt dependencies
```bash
npm install
```

### 2. Cấu hình Firebase (tùy chọn khi chạy thử)
Sao chép file mẫu biến môi trường và điền thông tin từ Firebase Console (**Project Settings → Your apps → Web app**):
```bash
cp .env.example .env
```
> **Lưu ý:** Nếu chưa điền `.env`, FinFlow vẫn cho phép nhấn **"Dùng thử cục bộ (Local Mode)"** ngay trên màn hình đăng nhập để trải nghiệm đầy đủ toàn bộ tính năng bằng bộ nhớ trình duyệt.

### 3. Khởi chạy server phát triển
```bash
npm run dev
```

### 4. Chạy kiểm thử & Build production
```bash
npm test
npm run build
```

---

## Thiết lập Firebase (Auth, Firestore & Hosting)

1. Tạo dự án trên [Firebase Console](https://console.firebase.google.com/).
2. Bật **Authentication**: kích hoạt **Google** và **Email/Password**.
3. Tạo **Cloud Firestore** (chọn region gần Việt Nam như `asia-southeast1`).
4. Bật **Cloud Messaging (Web Push)** nếu dùng thông báo nhắc hạn thẻ tín dụng:
   - Vào **Project Settings → Cloud Messaging → Web configuration → Web Push certificates** → nhấn **Generate key pair** và dán chuỗi khóa vào `VITE_FIREBASE_VAPID_KEY` trong `.env`.
   - Đảm bảo dự án đã bật gói **Blaze** (dùng cá nhân vẫn trong hạn mức miễn phí) để triển khai Cloud Functions.
5. Triển khai Security Rules, Cloud Functions & Hosting (khi đã cài `firebase-tools`):
   ```bash
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,firestore:indexes
   npm run build
   firebase deploy --only hosting,functions
   ```

---

## Biến môi trường

Xem chi tiết tại [`.env.example`](.env.example). Tất cả biến đều dùng tiền tố `VITE_FIREBASE_*` của Vite client SDK (tuyệt đối không commit file `.env` chứa thông tin dự án thật nếu không muốn lộ cấu hình).

---

## Lịch sử phiên bản (Changelog)

### `v1.0.3`
- **Bảo vệ số dư ví thường `>= 0`:** Chặn mọi thao tác Chi tiêu, Chuyển khoản, sửa/xóa giao dịch hoặc trích ví mở Tiết kiệm / nạp Túi Thần Tài / mua Vàng vượt quá số dư khả dụng của ví thường (`Tiền mặt`, `Tài khoản ngân hàng`, `Ví điện tử`) và thông báo rõ số dư hiện có.
- **Tự động đối soát & chữa lành số dư ví chuẩn:** Tự động đối chiếu `Số dư ban đầu + Luồng giao dịch thực tế` ngay khi tải dữ liệu để khôi phục số dư dương chuẩn trên Firestore nếu dữ liệu cũ từng bị lệch âm (không cần nút bấm thủ công).
- **Hoàn tiền gốc khi xóa/sửa & Mặc định bật *"Khoản có sẵn"*:** Mặc định bật sẵn **"Khoản có sẵn (không trừ ví)"** (và ưu tiên chọn ví có số dư cao nhất khi bỏ chọn) khi thêm Sổ tiết kiệm, Túi Thần Tài hoặc Vàng; tự động hoàn trả đúng tiền gốc / giá vốn về ví nguồn khi xóa hoặc chuyển sang *"Khoản có sẵn"*.

### `v1.0.2`
- **Tour hướng dẫn người dùng mới (Interactive Onboarding Tour — 6 bước):** Tự động bật 1 lần cho tài khoản mới tạo (lưu đồng bộ `onboardingCompleted` trên Firestore `users/{uid}/meta/profile`), tự chuyển qua các màn hình thực tế với thẻ hướng dẫn nổi gọn ở cạnh dưới, làm nổi bật nút `+` Ghi nhanh, kèm nút **"Nhập số dư ví ban đầu"** mở thẳng popup cập nhật ví ở bước cuối và nút **`?` (Hướng dẫn)** trên Header/Sidebar để xem lại bất cứ lúc nào.
- **Sửa lỗi giao diện Android trên Thẻ tín dụng:** Tách khoảng ngày `DD/MM/YYYY → DD/MM/YYYY` xuống dòng phụ và bổ sung khoảng cách cố định (`gap-3`) ở mục **Chi kỳ mới (chưa sao kê)** và kỳ sao kê để nhãn và số tiền không bị dính sát nhau trên điện thoại Android.
- **Tài liệu:** Bổ sung mục Lịch sử phiên bản (Changelog) theo từng version vào `README.md`.

### `v1.0.1`
- **Sửa hiển thị Chuyển khoản nội bộ:** Chuyển bố cục dòng giao dịch chuyển khoản sang 2 hàng để số tiền không đè lên tên ví nguồn → ví đích trên màn hình hẹp.
- **Chuẩn hóa chỉ số Tổng quan:** Thay thẻ *"Còn lại tháng"* bằng **"Số dư ví hiện có"** phản ánh đúng tổng tiền mặt/ngân hàng/ví điện tử thực tế.
- **Số dư ban đầu ví mặc định:** Cho phép nhập và chỉnh sửa **Số dư ban đầu** cho cả 2 ví mặc định (*Tiền mặt*, *Tài khoản ngân hàng*) kèm nút *"Nhập số dư ban đầu"*, tự động cân đối lại 6 chiếc hũ nguyên tử không lệch làm tròn VNĐ.
- **Diễn giải 6 Chiếc Hũ & Tương thích thẻ `<button>` Android:** Bổ sung nhãn **Số dư hiện tại** kèm 3 dòng diễn giải (*Ban đầu / kỳ trước*, *Vào tháng*, *Chi tháng*) cho từng hũ; chuẩn hóa `button { align-items: stretch }` + `w-full` để khắc phục lỗi co cụm thẻ về bên trái trên Chrome Android.

### `v1.0.0`
- **Phiên bản nền tảng ban đầu:**
  - Ghi giao dịch siêu nhanh (*Chi tiêu*, *Thu nhập*, *Chuyển khoản nội bộ*) với ô tiền chỉ nhận chữ số có dấu phẩy hàng nghìn (`50,000`) và định dạng ngày `DD/MM/YYYY`.
  - Đa ví & Thẻ tín dụng (chọn ngày sao kê & ngày đến hạn `1..31`, tách 2 tầng *Kỳ sao kê vừa chốt* & *Chi kỳ mới*, khớp sao kê tay, nhắc hạn tự động qua **Web Push PWA + Firebase Cloud Functions** lúc `08:30` sáng giờ VN).
  - Cây danh mục 2 cấp (*Cha → Con*), phương pháp **6 Chiếc Hũ** (`55/10/10/10/10/5`).
  - Sổ tiết kiệm ngân hàng (`365 ngày/năm`), **Túi Thần Tài MoMo** (lãi kép ngày, thưởng x2 mỗi ngày, đối soát số dư) và danh mục **Tài sản Vàng** (*Nhẫn trơn 9999*, *Vàng miếng SJC* tự cập nhật giá mua vào từ `vang.today`).
  - Báo cáo trực quan (Donut cha–con, cột Thu–Chi 6/12 tháng, báo cáo Lương & Thu nhập 12 tháng, xuất CSV/JSON) và giao diện PWA Light/Dark bảng màu sRGB HEX tương thích cả iOS lẫn Android cũ.
