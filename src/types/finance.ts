export type JarId = "NEC" | "LTSS" | "EDU" | "PLAY" | "FFA" | "GIVE";

export type JarBalances = Record<JarId, number>;

export type WalletType = "cash" | "bank" | "ewallet" | "credit";

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  /**
   * Với cash/bank/ewallet: số dư hiện có (+).
   * Với credit (Thẻ tín dụng): dư nợ hiện tại (>= 0).
   */
  balance: number;
  initialBalance: number;
  creditLimit?: number;
  statementDay?: number; // 1..31
  dueDay?: number; // 1..31
  /** Map { [closedCycleEnd YYYY-MM-DD]: số tiền chốt sao kê thực tế } */
  statementOverrides?: Record<string, number>;
  color: string;
  isArchived?: boolean;
  createdAt: string;
}

export interface QuickTransactionPrefill {
  type?: TransactionType;
  amount?: number;
  walletId?: string;
  toWalletId?: string;
  note?: string;
}

export type CategoryType = "expense" | "income";

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  parentId: string | null;
  jarId: JarId | null;
  icon: string;
  color: string;
  isHidden: boolean;
  sortOrder: number;
}

export type TransactionType = "expense" | "income" | "transfer";

export interface TransactionSourceRef {
  kind: "bank_saving" | "flexible_saving";
  id: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // VNĐ số nguyên dương
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  jarId?: JarId | null;
  jarSplit?: JarBalances | null;
  note: string;
  sourceRef?: TransactionSourceRef | null;
  createdAt: string;
  updatedAt: string;
}

export type MaturityAction = "settle" | "renew_principal" | "renew_all";

export interface BankSaving {
  id: string;
  bankName: string;
  name: string;
  principal: number;
  annualRate: number; // % / năm, vd 5.5
  startDate: string; // YYYY-MM-DD
  termMonths: number;
  maturityDate: string; // YYYY-MM-DD
  maturityAction: MaturityAction;
  status: "active" | "settled";
  isExisting: boolean;
  sourceWalletId?: string | null;
  settledWalletId?: string | null;
  settledDate?: string | null;
  settledInterest?: number | null;
  note?: string;
  createdAt: string;
}

export interface FlexibleRateChange {
  effectiveDate: string; // YYYY-MM-DD
  annualRate: number; // % / năm
}

export type FlexibleEntryType =
  | "deposit"
  | "withdraw"
  | "reconcile"
  | "interest_withdraw"
  | "bonus";

export interface FlexibleEntry {
  id: string;
  type: FlexibleEntryType;
  date: string; // YYYY-MM-DD
  /**
   * Với deposit/withdraw/interest_withdraw: số tiền giao dịch.
   * Với reconcile: số dư thực tế quan sát được trên app (vd MoMo) tại ngày date.
   */
  amount: number;
  linkedWalletId?: string | null;
  isExisting?: boolean;
  note?: string;
  createdAt: string;
}

export interface FlexibleSaving {
  id: string;
  name: string;
  provider: string;
  rateHistory: FlexibleRateChange[];
  interestCap?: number | null;
  interestDelayDays: number; // Mặc định 1 (T+1)
  entries: FlexibleEntry[];
  createdAt: string;
}

export type GoldType = "ring_9999" | "sjc_bar";

export interface GoldMarketPrice {
  buyPricePerChi: number; // VNĐ / 1 chỉ (giá mua vào của tiệm vàng)
  updatedAt: string;
  source: "auto" | "manual";
}

export type GoldMarketPrices = Record<GoldType, GoldMarketPrice>;

export interface GoldAsset {
  id: string;
  goldType: GoldType;
  quantityChi: number; // Số lượng tính theo chỉ (hỗ trợ số lẻ vd 0.5, 1.5)
  purchaseDate?: string | null; // YYYY-MM-DD hoặc null nếu vàng có sẵn không nhớ ngày
  buyPricePerChi?: number | null; // Đơn giá mua/chỉ (VNĐ) hoặc null nếu chưa rõ giá vốn
  costBasis?: number | null; // Tổng giá vốn cố định = round(quantityChi * buyPricePerChi)
  isExisting: boolean; // true = vàng có sẵn từ trước (không trừ ví)
  sourceWalletId?: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  initialized: boolean;
  /**
   * false khi vừa khởi tạo tài khoản mới từ v1.0.2 (tự bật Tour 1 lần);
   * true sau khi hoàn tất hoặc bỏ qua Tour; undefined với tài khoản cũ trước v1.0.2.
   */
  onboardingCompleted?: boolean;
  lastUsedWalletId?: string | null;
  jarBalances: JarBalances;
  goldMarketPrices?: Partial<GoldMarketPrices>;
  updatedAt: string;
}

export interface FinanceData {
  profile: UserProfile;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  bankSavings: BankSaving[];
  flexibleSavings: FlexibleSaving[];
  goldAssets: GoldAsset[];
}

export interface TransactionFilters {
  startDate?: string;
  endDate?: string;
  walletId?: string;
  type?: TransactionType | "all";
  categoryId?: string;
  keyword?: string;
}
