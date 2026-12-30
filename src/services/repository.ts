import type {
  BankSaving,
  Category,
  FinanceData,
  FlexibleEntry,
  FlexibleSaving,
  GoldAsset,
  GoldMarketPrices,
  Transaction,
  Wallet,
} from "../types/finance";

export type NewWalletInput = Omit<Wallet, "id" | "createdAt">;
export type UpdateWalletInput = Partial<
  Pick<
    Wallet,
    | "name"
    | "initialBalance"
    | "creditLimit"
    | "statementDay"
    | "dueDay"
    | "statementOverrides"
    | "color"
    | "isArchived"
  >
>;

export type NewCategoryInput = Omit<Category, "id">;
export type UpdateCategoryInput = Partial<
  Pick<Category, "name" | "jarId" | "icon" | "color" | "isHidden" | "sortOrder">
>;

export type NewTransactionInput = Omit<
  Transaction,
  "id" | "monthKey" | "jarSplit" | "createdAt" | "updatedAt"
>;

export type NewBankSavingInput = Omit<
  BankSaving,
  "id" | "status" | "settledWalletId" | "settledDate" | "settledInterest" | "createdAt"
>;

export type NewFlexibleSavingInput = Omit<
  FlexibleSaving,
  "id" | "entries" | "createdAt"
> & {
  initialDeposit?: number;
  initialDate?: string;
  isExisting?: boolean;
  sourceWalletId?: string | null;
};

export interface SettleBankSavingInput {
  savingId: string;
  settleDate: string;
  actualInterest: number;
  targetWalletId: string;
  mode: "settle" | "renew_principal" | "renew_all";
  newAnnualRate?: number;
  newTermMonths?: number;
}

export type NewGoldAssetInput = Omit<
  GoldAsset,
  "id" | "costBasis" | "createdAt" | "updatedAt"
>;

export type UpdateGoldAssetInput = Partial<
  Pick<
    GoldAsset,
    | "goldType"
    | "quantityChi"
    | "purchaseDate"
    | "buyPricePerChi"
    | "isExisting"
    | "sourceWalletId"
    | "note"
  >
>;

export interface FinanceRepository {
  subscribe(userId: string, onData: (data: FinanceData) => void, onError: (err: Error) => void): () => void;
  ensureInitialized(userId: string): Promise<void>;
  completeOnboarding(userId: string): Promise<void>;

  createWallet(userId: string, input: NewWalletInput): Promise<Wallet>;
  updateWallet(userId: string, walletId: string, patch: UpdateWalletInput): Promise<void>;
  deleteWallet(userId: string, walletId: string): Promise<void>;

  createCategory(userId: string, input: NewCategoryInput): Promise<Category>;
  updateCategory(userId: string, categoryId: string, patch: UpdateCategoryInput): Promise<void>;

  createTransaction(userId: string, input: NewTransactionInput): Promise<Transaction>;
  updateTransaction(userId: string, txId: string, input: NewTransactionInput): Promise<Transaction>;
  deleteTransaction(userId: string, txId: string): Promise<void>;

  createBankSaving(userId: string, input: NewBankSavingInput): Promise<BankSaving>;
  settleBankSaving(userId: string, input: SettleBankSavingInput): Promise<void>;
  deleteBankSaving(userId: string, savingId: string): Promise<void>;

  createFlexibleSaving(userId: string, input: NewFlexibleSavingInput): Promise<FlexibleSaving>;
  addFlexibleEntry(
    userId: string,
    fundId: string,
    entry: Omit<FlexibleEntry, "id" | "createdAt">,
  ): Promise<void>;
  updateFlexibleRates(
    userId: string,
    fundId: string,
    effectiveDate: string,
    annualRate: number,
    interestCap?: number | null,
    interestDelayDays?: number,
  ): Promise<void>;
  deleteFlexibleSaving(userId: string, fundId: string): Promise<void>;

  createGoldAsset(userId: string, input: NewGoldAssetInput): Promise<GoldAsset>;
  updateGoldAsset(
    userId: string,
    goldId: string,
    patch: UpdateGoldAssetInput,
  ): Promise<void>;
  deleteGoldAsset(userId: string, goldId: string): Promise<void>;
  updateGoldMarketPrices(
    userId: string,
    prices: Partial<GoldMarketPrices>,
  ): Promise<void>;

  saveFcmToken(userId: string, token: string, platform: string): Promise<void>;
  deleteFcmToken(userId: string, token: string): Promise<void>;
}
