---
description: Quy tắc phân việc local subagent, đặc tả kiến trúc và quy tắc nghiệp vụ cốt lõi của dự án FinFlow.
---

# FinFlow Workspace Rules & Architecture Guide

## 1. Phân việc cho Subagent Local (`qwen2.5-coder:1.5b`)
- Ưu tiên lệnh terminal 0 token trước (`rg`, `grep`, `head`, `tail`, `find`).
- Gọi `<input> | node local-subagent.mjs <task>` (input <= 2.500 ký tự, trả về JSON `{"summary": string, "confident": boolean}`) cho 5 nhóm việc lặp lại, phạm vi hẹp:
  - `extract_errors`: lọc dòng lỗi, file và số dòng từ log build/test (`<cmd> 2>&1 | tail -n 100 | node local-subagent.mjs extract_errors`).
  - `format_data`: chuyển text/output thô sang JSON, CSV hoặc Markdown chuẩn; đổi key camelCase/snake_case.
  - `classify`: gắn nhãn nhanh 1 đoạn lỗi/log ngắn (`syntax` | `network` | `auth` | `dependency` | `other`).
  - `snippet`: sinh regex, lệnh `curl` mẫu, hàm helper <= 15 dòng hoặc JSDoc/comment cho 1 hàm đơn lẻ.
  - `commit_msg`: gợi ý tiêu đề commit ngắn từ `git diff --staged` (khi repo đã có git).
- **Không** giao cho `1.5b`: suy luận đa bước, debug bug khó, đọc nhiều file cùng lúc, hoặc refactor/viết code production phức tạp.
- Chỉ gọi subagent **tối đa 1 lần** cho mỗi tác vụ. Nếu JSON lỗi, timeout, hoặc `"confident": false` thì tự xử lý trực tiếp.

## 2. An toàn & Kiểm chứng
- `local-subagent.mjs` chỉ trả kết quả tham khảo (read-only), không tự ý ghi đè hay sửa file.
- Với `snippet` do subagent sinh ra, luôn kiểm tra lại cú pháp/logic trước khi chèn vào code thật.
- Luôn chạy lệnh test/build thực tế (`npm test && npm run build`) sau khi sửa code để xác nhận kết quả.

---

## 3. Kiến trúc & Quy tắc nghiệp vụ FinFlow (v1.0.3)

### Tech Stack & Nền tảng
- **Frontend:** Vite + React + TypeScript + Tailwind CSS (PWA mobile-first + desktop responsive với icon PNG 192/512, nút Cài app và Tour hướng dẫn tương tác 6 bước cho người dùng mới + nút `?` xem lại bất cứ lúc nào; hỗ trợ Light/Dark mode chuẩn `color-scheme`, bảng màu sRGB HEX tương thích cả trình duyệt Android cũ không hỗ trợ `oklch`, chuẩn hóa `button { align-items: stretch }` + `w-full` cho thẻ `<button>` flex-column và tách dòng/giữ `gap` rõ ràng giữa nhãn với số tiền trên Android).
- **Định dạng nhập liệu:** Ô nhập tiền chỉ nhận chữ số và phân tách dấu phẩy (`50,000`, `100,000`), không dùng biểu thức toán học; ngày hiển thị chuẩn `DD/MM/YYYY`.
- **Backend / Lưu trữ:** Firebase (Firebase Auth: Google Sign-In + Email/Password; Cloud Firestore với offline persistence `persistentLocalCache`; Firebase Hosting; Firebase Cloud Messaging + Cloud Functions v2 `onSchedule` chạy 08:30 giờ VN gửi Web Push PWA nhắc hạn thẻ tín dụng).
- **Multi-tenant Ready:** Mọi dữ liệu người dùng cô lập theo đường dẫn `users/{uid}/...` và bảo vệ bằng `firestore.rules` (`request.auth != null && request.auth.uid == userId`).
- **Local Fallback:** Khi chưa cấu hình biến môi trường `VITE_FIREBASE_*`, ứng dụng cung cấp `LocalRepository` (lưu tại `localStorage`) dùng chung interface `FinanceRepository` để chạy thử đầy đủ tính năng.
- **Đơn vị tiền tệ:** Chỉ dùng VNĐ số nguyên (`Math.round`/`Math.floor`, không dùng số thực trôi nổi cho tiền).

### Mô hình dữ liệu Firestore (`users/{uid}/...`)
- `users/{uid}/meta/profile`: thông tin khởi tạo (`initialized`, `onboardingCompleted?: boolean` — `false` khi tạo tài khoản mới từ v1.0.2 để tự bật Tour hướng dẫn 1 lần và chuyển thành `true` khi hoàn tất/bỏ qua, `lastUsedWalletId`, `jarBalances` — lưu map 6 hũ `{ NEC, LTSS, EDU, PLAY, FFA, GIVE }`, `goldMarketPrices` — giá mua vào hiện tại VNĐ/chỉ cho `ring_9999` và `sjc_bar`).
- `users/{uid}/wallets/{walletId}`:
  - `type`: `'cash' | 'bank' | 'ewallet' | 'credit'`
  - Quy ước `balance`:
    - Với `cash`, `bank`, `ewallet`: `balance` là số tiền hiện có (`>= 0`, **không bao giờ được phép âm**; mọi thao tác chi tiêu, chuyển khoản hoặc trích ví sang Tiết kiệm/Túi Thần Tài/Vàng vượt quá số dư hiện có của ví thường đều bị chặn và báo lỗi, đồng thời hệ thống tự động đối soát `initialBalance + luồng giao dịch` để chữa lành số dư ví chuẩn nếu dữ liệu cũ bị lệch âm).
    - Với `credit` (Thẻ tín dụng): `balance` là **dư nợ hiện tại** (`>= 0`, đóng góp vào Tổng tài sản là `-balance`); `creditLimit` là hạn mức thẻ; `statementDay` (`1..31`); `dueDay` (`1..31`, tự quy về ngày cuối tháng với tháng ngắn hơn); `statementOverrides?: Record<string, number>` (khớp số chốt sao kê theo `closedCycleEnd` `YYYY-MM-DD`); hạn mức khả dụng = `creditLimit - balance`.
- `users/{uid}/fcmTokens/{tokenId}`: danh sách FCM Web Push token theo từng thiết bị (`token`, `platform`, `updatedAt`) phục vụ gửi thông báo nền đa thiết bị.
- `users/{uid}/categories/{categoryId}`: cây 2 cấp (`parentId: string | null`), `type: 'expense' | 'income'`, `jarId: JarId | null`, `isHidden: boolean`. Ẩn danh mục không xóa lịch sử giao dịch.
- `users/{uid}/transactions/{txId}`:
  - `type`: `'expense' | 'income' | 'transfer'`
  - `amount` (số nguyên dương VNĐ), `date` (`YYYY-MM-DD`), `monthKey` (`YYYY-MM`), `walletId`, `toWalletId` (khi `transfer`), `categoryId` (khi `expense`/`income`), `jarId` (snapshot hũ bị trừ khi `expense`), `jarSplit` (snapshot phân bổ 6 hũ khi `income`), `note`, `sourceRef` (liên kết tùy chọn tới sổ tiết kiệm/quỹ sinh lời).
- `users/{uid}/bankSavings/{savingId}`: sổ tiết kiệm ngân hàng (gốc, ngày gửi, kỳ hạn, ngày đáo hạn, lãi suất %/năm, tùy chọn đáo hạn `settle | renew_principal | renew_all`, trạng thái `active | settled`, `isExisting`).
- `users/{uid}/flexibleSavings/{fundId}`: Túi Thần Tài (MoMo) và các quỹ sinh lời theo ngày (`provider`, `rateHistory`, `interestCap`, `interestDelayDays`, `entries`: `deposit | withdraw | interest_withdraw | bonus | reconcile`).
- `users/{uid}/goldAssets/{goldId}`: danh mục tài sản vàng (`goldType`: `'ring_9999' | 'sjc_bar'`, `quantityChi` số chỉ lẻ, `purchaseDate?: string | null`, `buyPricePerChi?: number | null`, `costBasis?: number | null`, `isExisting: boolean`, `sourceWalletId?: string | null`, `note?: string`).

### Quy tắc kế toán & Tính toán bắt buộc
1. **Giao dịch nguyên tử (ACID):** Tạo/sửa/xóa giao dịch phải cập nhật đồng bộ `transactions`, số dư `wallets` liên quan và `jarBalances` trong 1 Firestore Transaction (hoặc 1 cập nhật nguyên tử ở LocalRepository).
2. **Thẻ tín dụng & Nhắc hạn Web Push:**
   - Chi tiêu bằng thẻ tín dụng → tăng `creditWallet.balance` (dư nợ) và ghi nhận Chi tiêu ngay tại ngày giao dịch + trừ hũ tương ứng.
   - Chuyển khoản nội bộ từ Ví thường → Thẻ tín dụng → giảm `sourceWallet.balance` và giảm `creditWallet.balance` (dư nợ); không tính vào Chi tiêu và không ảnh hưởng 6 hũ.
   - Kỳ sao kê vừa chốt (`closedCycleStart → closedCycleEnd`) có ngày đến hạn cùng tháng nếu `dueDay > statementDay`, hoặc tháng kế tiếp nếu `dueDay <= statementDay`. Số tiền còn cần thanh toán kỳ sao kê = `max(0, statementAmount - paidAfterStatement)` (kẹp theo `currentDebt` nếu không có `statementOverrides`).
   - Cloud Function `notifyCreditCardDue` chạy `30 8 * * *` (`Asia/Ho_Chi_Minh`) gửi FCM Push khi `remainingStatementDue > 0` và `daysUntilDue ∈ {5, 3, 1, 0}`, tự xóa các token FCM không còn hợp lệ.
3. **6 chiếc hũ (tỷ lệ cố định 55/10/10/10/10/5):**
   - `NEC: 55%`, `LTSS: 10%`, `EDU: 10%`, `PLAY: 10%`, `FFA: 10%`, `GIVE: 5%`. Phần dư làm tròn VNĐ cộng vào `NEC`.
   - Mọi giao dịch **Thu nhập** và **số dư ban đầu dương khi tạo hoặc chỉnh sửa `initialBalance` ví thường** đều tự động chia/điều chỉnh vào 6 hũ theo tỷ lệ chuẩn trong 1 Firestore Transaction nguyên tử (hoàn tác phần chia `oldInitial` rồi chia `newInitial` để không lệch làm tròn VNĐ).
   - Mọi giao dịch **Chi tiêu** trừ vào hũ tương ứng của danh mục.
   - Mỗi thẻ hũ hiển thị nhãn `Số dư hiện tại` kèm diễn giải 3 dòng (`Ban đầu / kỳ trước`, `Vào tháng N`, `Chi tháng N`) thỏa `Ban đầu / kỳ trước + Vào tháng − Chi tháng = Số dư hiện tại`.
4. **Sổ tiết kiệm ngân hàng & Túi Thần Tài:**
   - Tiền lãi sổ ngân hàng: `Math.floor(principal * (annualRate / 100) / 365 * elapsedDays)`.
   - Tiền lãi Túi Thần Tài: mô phỏng lãi kép nhập gốc từng ngày theo `rateHistory`, `interestCap`, `interestDelayDays` (mặc định `T+1`, riêng khoản nạp có sẵn `isExisting = true` tính lãi ngay không chờ trễ), hỗ trợ khoản thưởng ngày `bonus` (chương trình x2 tiền lời MoMo, nhập gốc trực tiếp không trừ ví) và mốc `reconcile` để khớp số dư thực tế từng đồng. Mọi payload ghi Firestore phải loại bỏ trường `undefined`.
   - Gửi/nạp/rút gốc giữa Ví và Tiết kiệm là **Chuyển khoản nội bộ** (không tính là Chi tiêu). Khoản gửi có sẵn (`isExisting = true`, mặc định bật sẵn khi mở form thêm mới) không trừ ví; khi xóa sổ tiết kiệm đang gửi hoặc quỹ sinh lời có trích từ ví, phần tiền gốc đã trích tự động hoàn lại ví nguồn.
   - Tiền lãi phát sinh hiển thị ở Tiến độ lãi & cộng vào **Tổng tài sản ròng**; chỉ tạo giao dịch **Thu nhập** (tự chia 6 hũ) khi tất toán sổ hoặc rút lãi về ví.
5. **Tài sản Vàng (Nhẫn trơn 9999 & Vàng miếng SJC):**
   - `costBasis = buyPricePerChi != null ? Math.round(quantityChi * buyPricePerChi) : null` (cố định).
   - `marketValue = Math.round(quantityChi * currentMarketBuyPricePerChi)`.
   - Vàng có sẵn chưa rõ giá vốn (`costBasis == null`) vẫn cộng vào tổng số chỉ, tổng giá trị thị trường và Net Worth, nhưng không đưa vào mẫu số tính % Lãi/Lỗ của phần có giá vốn rõ ràng.
   - Mua vàng mới (`isExisting = false`) trừ đúng `costBasis` từ ví nguồn (chuyển đổi tài sản, không tính Chi tiêu, không trừ 6 hũ); khi xóa lô vàng hoặc chuyển sang `isExisting = true` (mặc định bật sẵn khi mở form thêm mới), hệ thống tự động hoàn lại `costBasis` về ví nguồn.
   - Cập nhật giá mua vào hiện tại online từ `https://www.vang.today/api/prices` (`SJ9999` → `ring_9999`, `SJL1L10` → `sjc_bar`, chia 10 nếu đơn vị là lượng) kèm cập nhật thủ công dự phòng.
6. **Tổng tài sản ròng (Net Worth):**
   - `Net Worth = Tổng số dư ví thường + Tổng giá trị sổ tiết kiệm đang gửi (gốc + lãi tạm tính) + Tổng số dư hiện tại các quỹ sinh lời ngày (đã gồm lãi kép) + Tổng giá trị thị trường Vàng − Tổng dư nợ thẻ tín dụng`.
