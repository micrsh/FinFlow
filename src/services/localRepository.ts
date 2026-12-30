import { DEFAULT_CATEGORIES } from "../constants/defaultCategories";
import { addMonths, generateId, getMonthKey } from "../domain/format";
import {
  applyJarDelta,
  computeInitialBalanceJarDelta,
  computeTransactionJarDelta,
  createEmptyJarBalances,
  invertJarDelta,
  splitAmountIntoJars,
} from "../domain/jarsEngine";
import {
  applyWalletReconciliationPlan,
  assertNonNegativeNormalWallet,
  computeFlexibleFundNetWalletDeductions,
  computeWalletBalanceDeltas,
  computeWalletReconciliationPlan,
  invertWalletDeltas,
  mergeWalletDeltas,
} from "../domain/walletDelta";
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
  WalletType,
} from "../types/finance";
import type {
  FinanceRepository,
  NewBankSavingInput,
  NewCategoryInput,
  NewFlexibleSavingInput,
  NewGoldAssetInput,
  NewTransactionInput,
  NewWalletInput,
  SettleBankSavingInput,
  UpdateCategoryInput,
  UpdateGoldAssetInput,
  UpdateWalletInput,
} from "./repository";

const STORAGE_PREFIX = "finflow_local_v1_";

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function emptyData(): FinanceData {
  return {
    profile: {
      initialized: false,
      lastUsedWalletId: null,
      jarBalances: createEmptyJarBalances(),
      updatedAt: new Date().toISOString(),
    },
    wallets: [],
    categories: [],
    transactions: [],
    bankSavings: [],
    flexibleSavings: [],
    goldAssets: [],
  };
}

/**
 * LocalRepository dùng chung interface FinanceRepository, lưu ở localStorage.
 * Cho phép dùng thử trọn bộ tính năng ngay khi chưa cấu hình Firebase .env.
 */
export class LocalFinanceRepository implements FinanceRepository {
  private listeners = new Map<string, Set<(data: FinanceData) => void>>();

  private read(userId: string): FinanceData {
    try {
      const raw = localStorage.getItem(storageKey(userId));
      if (!raw) return emptyData();
      const parsed = JSON.parse(raw) as FinanceData;
      return {
        ...emptyData(),
        ...parsed,
        profile: {
          ...emptyData().profile,
          ...(parsed.profile ?? {}),
          jarBalances: {
            ...createEmptyJarBalances(),
            ...(parsed.profile?.jarBalances ?? {}),
          },
        },
      };
    } catch {
      return emptyData();
    }
  }

  private write(userId: string, data: FinanceData): void {
    localStorage.setItem(storageKey(userId), JSON.stringify(data));
    const set = this.listeners.get(userId);
    if (set) {
      for (const cb of set) cb(structuredClone(data));
    }
  }

  subscribe(
    userId: string,
    onData: (data: FinanceData) => void,
    _onError: (err: Error) => void,
  ): () => void {
    let set = this.listeners.get(userId);
    if (!set) {
      set = new Set();
      this.listeners.set(userId, set);
    }
    set.add(onData);
    const current = this.read(userId);
    const plan = computeWalletReconciliationPlan(current);
    if (plan.hasChanges) {
      const healed = applyWalletReconciliationPlan(current, plan);
      localStorage.setItem(storageKey(userId), JSON.stringify(healed));
      onData(structuredClone(healed));
    } else {
      onData(structuredClone(current));
    }
    return () => {
      set?.delete(onData);
    };
  }

  async ensureInitialized(userId: string): Promise<void> {
    const data = this.read(userId);
    if (data.profile.initialized) return;

    const now = new Date().toISOString();
    data.wallets = [
      {
        id: "w_cash_default",
        name: "Tiền mặt",
        type: "cash",
        balance: 0,
        initialBalance: 0,
        color: "#10b981",
        createdAt: now,
      },
      {
        id: "w_bank_default",
        name: "Tài khoản ngân hàng",
        type: "bank",
        balance: 0,
        initialBalance: 0,
        color: "#0ea5e9",
        createdAt: now,
      },
    ];
    data.categories = structuredClone(DEFAULT_CATEGORIES);
    data.profile = {
      initialized: true,
      onboardingCompleted: false,
      lastUsedWalletId: "w_cash_default",
      jarBalances: createEmptyJarBalances(),
      updatedAt: now,
    };
    this.write(userId, data);
  }

  async createWallet(userId: string, input: NewWalletInput): Promise<Wallet> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    const wallet: Wallet = {
      ...input,
      id: generateId("w"),
      balance: Math.max(0, Math.round(input.balance)),
      initialBalance: Math.max(0, Math.round(input.initialBalance)),
      createdAt: now,
    };
    data.wallets.push(wallet);
    if (wallet.type !== "credit" && wallet.balance > 0) {
      data.profile.jarBalances = applyJarDelta(
        data.profile.jarBalances,
        splitAmountIntoJars(wallet.balance),
      );
    }
    data.profile.updatedAt = now;
    this.write(userId, data);
    return wallet;
  }

  async updateWallet(
    userId: string,
    walletId: string,
    patch: UpdateWalletInput,
  ): Promise<void> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    data.wallets = data.wallets.map((w) => {
      if (w.id !== walletId) return w;
      if (patch.initialBalance === undefined) {
        return { ...w, ...patch };
      }
      const oldInitial = Math.round(w.initialBalance ?? 0);
      const newInitial = Math.max(0, Math.round(patch.initialBalance));
      const delta = newInitial - oldInitial;
      const nextBalance = Math.round(w.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(w, nextBalance, w.balance);
      }
      if (w.type !== "credit" && delta !== 0) {
        const jarDelta = computeInitialBalanceJarDelta(oldInitial, newInitial);
        data.profile.jarBalances = applyJarDelta(
          data.profile.jarBalances,
          jarDelta,
        );
        data.profile.updatedAt = now;
      }
      return {
        ...w,
        ...patch,
        initialBalance: newInitial,
        balance: nextBalance,
      };
    });
    this.write(userId, data);
  }

  async deleteWallet(userId: string, walletId: string): Promise<void> {
    const data = this.read(userId);
    data.wallets = data.wallets.filter((w) => w.id !== walletId);
    this.write(userId, data);
  }

  async createCategory(userId: string, input: NewCategoryInput): Promise<Category> {
    const data = this.read(userId);
    const cat: Category = { ...input, id: generateId("cat") };
    data.categories.push(cat);
    data.categories.sort((a, b) => a.sortOrder - b.sortOrder);
    this.write(userId, data);
    return cat;
  }

  async updateCategory(
    userId: string,
    categoryId: string,
    patch: UpdateCategoryInput,
  ): Promise<void> {
    const data = this.read(userId);
    data.categories = data.categories.map((c) =>
      c.id === categoryId ? { ...c, ...patch } : c,
    );
    this.write(userId, data);
  }

  async createTransaction(
    userId: string,
    input: NewTransactionInput,
  ): Promise<Transaction> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    const amount = Math.round(input.amount);
    const tx: Transaction = {
      ...input,
      id: generateId("tx"),
      amount,
      monthKey: getMonthKey(input.date),
      toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
      categoryId: input.type === "transfer" ? null : input.categoryId ?? null,
      jarId: input.type === "expense" ? input.jarId ?? null : null,
      jarSplit: input.type === "income" ? splitAmountIntoJars(amount) : null,
      createdAt: now,
      updatedAt: now,
    };

    const typeMap = new Map<string, WalletType>(
      data.wallets.map((w) => [w.id, w.type]),
    );
    const deltas = computeWalletBalanceDeltas(tx, typeMap);
    data.wallets = data.wallets.map((w) => {
      const delta = deltas[w.id];
      if (!delta) return w;
      const nextBalance = Math.round(w.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(w, nextBalance, w.balance);
      }
      return { ...w, balance: nextBalance };
    });

    data.profile.jarBalances = applyJarDelta(
      data.profile.jarBalances,
      computeTransactionJarDelta(tx),
    );
    data.profile.lastUsedWalletId = tx.walletId;
    data.profile.updatedAt = now;
    data.transactions.unshift(tx);
    this.write(userId, data);
    return tx;
  }

  async updateTransaction(
    userId: string,
    txId: string,
    input: NewTransactionInput,
  ): Promise<Transaction> {
    const data = this.read(userId);
    const oldTx = data.transactions.find((t) => t.id === txId);
    if (!oldTx) throw new Error("Giao dịch không tồn tại.");

    const now = new Date().toISOString();
    const amount = Math.round(input.amount);
    const updatedTx: Transaction = {
      ...oldTx,
      ...input,
      id: txId,
      amount,
      monthKey: getMonthKey(input.date),
      toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
      categoryId: input.type === "transfer" ? null : input.categoryId ?? null,
      jarId: input.type === "expense" ? input.jarId ?? null : null,
      jarSplit: input.type === "income" ? splitAmountIntoJars(amount) : null,
      updatedAt: now,
    };

    const typeMap = new Map<string, WalletType>(
      data.wallets.map((w) => [w.id, w.type]),
    );
    const netDeltas = mergeWalletDeltas(
      invertWalletDeltas(computeWalletBalanceDeltas(oldTx, typeMap)),
      computeWalletBalanceDeltas(updatedTx, typeMap),
    );
    data.wallets = data.wallets.map((w) => {
      const delta = netDeltas[w.id];
      if (!delta) return w;
      const nextBalance = Math.round(w.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(w, nextBalance, w.balance);
      }
      return { ...w, balance: nextBalance };
    });

    const rollbackJar = invertJarDelta(computeTransactionJarDelta(oldTx));
    const nextJar = computeTransactionJarDelta(updatedTx);
    data.profile.jarBalances = applyJarDelta(
      applyJarDelta(data.profile.jarBalances, rollbackJar),
      nextJar,
    );
    data.profile.updatedAt = now;
    data.transactions = data.transactions.map((t) =>
      t.id === txId ? updatedTx : t,
    );
    this.write(userId, data);
    return updatedTx;
  }

  async deleteTransaction(userId: string, txId: string): Promise<void> {
    const data = this.read(userId);
    const oldTx = data.transactions.find((t) => t.id === txId);
    if (!oldTx) return;

    const typeMap = new Map<string, WalletType>(
      data.wallets.map((w) => [w.id, w.type]),
    );
    const rollbackDeltas = invertWalletDeltas(
      computeWalletBalanceDeltas(oldTx, typeMap),
    );
    data.wallets = data.wallets.map((w) => {
      const delta = rollbackDeltas[w.id];
      if (!delta) return w;
      const nextBalance = Math.round(w.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(w, nextBalance, w.balance);
      }
      return { ...w, balance: nextBalance };
    });
    data.profile.jarBalances = applyJarDelta(
      data.profile.jarBalances,
      invertJarDelta(computeTransactionJarDelta(oldTx)),
    );
    data.profile.updatedAt = new Date().toISOString();
    data.transactions = data.transactions.filter((t) => t.id !== txId);
    this.write(userId, data);
  }

  async createBankSaving(
    userId: string,
    input: NewBankSavingInput,
  ): Promise<BankSaving> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    const principal = Math.round(input.principal);
    const saving: BankSaving = {
      ...input,
      id: generateId("bs"),
      principal,
      status: "active",
      settledWalletId: null,
      settledDate: null,
      settledInterest: null,
      createdAt: now,
    };

    if (!saving.isExisting && saving.sourceWalletId) {
      data.wallets = data.wallets.map((w) => {
        if (w.id !== saving.sourceWalletId) return w;
        const delta = w.type === "credit" ? principal : -principal;
        const nextBalance = Math.round(w.balance + delta);
        if (delta < 0) {
          assertNonNegativeNormalWallet(w, nextBalance, w.balance);
        }
        return { ...w, balance: nextBalance };
      });
    }

    data.bankSavings.unshift(saving);
    this.write(userId, data);
    return saving;
  }

  async settleBankSaving(
    userId: string,
    input: SettleBankSavingInput,
  ): Promise<void> {
    const data = this.read(userId);
    const saving = data.bankSavings.find((s) => s.id === input.savingId);
    if (!saving) throw new Error("Sổ tiết kiệm không tồn tại.");

    const now = new Date().toISOString();
    const interest = Math.max(0, Math.round(input.actualInterest));
    const term = input.newTermMonths ?? saving.termMonths;
    const rate = input.newAnnualRate ?? saving.annualRate;

    if (input.mode === "settle") {
      data.wallets = data.wallets.map((w) => {
        if (w.id !== input.targetWalletId) return w;
        const delta =
          w.type === "credit"
            ? -(saving.principal + interest)
            : saving.principal + interest;
        return { ...w, balance: Math.round(w.balance + delta) };
      });
      saving.status = "settled";
      saving.settledWalletId = input.targetWalletId;
      saving.settledDate = input.settleDate;
      saving.settledInterest = interest;
    } else if (input.mode === "renew_principal") {
      if (interest > 0) {
        data.wallets = data.wallets.map((w) => {
          if (w.id !== input.targetWalletId) return w;
          const delta = w.type === "credit" ? -interest : interest;
          return { ...w, balance: Math.round(w.balance + delta) };
        });
      }
      saving.startDate = input.settleDate;
      saving.termMonths = term;
      saving.maturityDate = addMonths(input.settleDate, term);
      saving.annualRate = rate;
    } else if (input.mode === "renew_all") {
      saving.principal += interest;
      saving.startDate = input.settleDate;
      saving.termMonths = term;
      saving.maturityDate = addMonths(input.settleDate, term);
      saving.annualRate = rate;
    }

    if (
      (input.mode === "settle" || input.mode === "renew_principal") &&
      interest > 0
    ) {
      const jarSplit = splitAmountIntoJars(interest);
      data.transactions.unshift({
        id: generateId("tx"),
        type: "income",
        amount: interest,
        date: input.settleDate,
        monthKey: getMonthKey(input.settleDate),
        walletId: input.targetWalletId,
        toWalletId: null,
        categoryId: "cat_inc_bank_int",
        jarId: null,
        jarSplit,
        note: `Lãi tiết kiệm: ${saving.bankName} - ${saving.name}`,
        sourceRef: { kind: "bank_saving", id: saving.id },
        createdAt: now,
        updatedAt: now,
      });
      data.profile.jarBalances = applyJarDelta(data.profile.jarBalances, jarSplit);
      data.profile.updatedAt = now;
    }

    this.write(userId, data);
  }

  async deleteBankSaving(userId: string, savingId: string): Promise<void> {
    const data = this.read(userId);
    const saving = data.bankSavings.find((s) => s.id === savingId);
    if (
      saving &&
      saving.status === "active" &&
      !saving.isExisting &&
      saving.sourceWalletId
    ) {
      data.wallets = data.wallets.map((w) => {
        if (w.id !== saving.sourceWalletId) return w;
        const refundDelta =
          w.type === "credit" ? -saving.principal : saving.principal;
        return {
          ...w,
          balance: Math.max(0, Math.round(w.balance + refundDelta)),
        };
      });
    }
    data.bankSavings = data.bankSavings.filter((s) => s.id !== savingId);
    this.write(userId, data);
  }

  async createFlexibleSaving(
    userId: string,
    input: NewFlexibleSavingInput,
  ): Promise<FlexibleSaving> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    const initAmount = Math.max(0, Math.round(input.initialDeposit ?? 0));
    const entries: FlexibleEntry[] = [];

    if (initAmount > 0) {
      entries.push({
        id: generateId("fe"),
        type: "deposit",
        date: input.initialDate ?? now.slice(0, 10),
        amount: initAmount,
        linkedWalletId: input.isExisting ? null : input.sourceWalletId ?? null,
        isExisting: Boolean(input.isExisting),
        note: input.isExisting ? "Số dư ban đầu có sẵn" : "Nạp khởi tạo",
        createdAt: now,
      });
      if (!input.isExisting && input.sourceWalletId) {
        data.wallets = data.wallets.map((w) => {
          if (w.id !== input.sourceWalletId) return w;
          const delta = w.type === "credit" ? initAmount : -initAmount;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          return { ...w, balance: nextBalance };
        });
      }
    }

    const fund: FlexibleSaving = {
      id: generateId("fs"),
      name: input.name,
      provider: input.provider,
      rateHistory: input.rateHistory,
      interestCap: input.interestCap ?? null,
      interestDelayDays: input.interestDelayDays,
      entries,
      createdAt: now,
    };
    data.flexibleSavings.unshift(fund);
    this.write(userId, data);
    return fund;
  }

  async addFlexibleEntry(
    userId: string,
    fundId: string,
    entryInput: Omit<FlexibleEntry, "id" | "createdAt">,
  ): Promise<void> {
    const data = this.read(userId);
    const fund = data.flexibleSavings.find((f) => f.id === fundId);
    if (!fund) throw new Error("Quỹ sinh lời không tồn tại.");

    const now = new Date().toISOString();
    const amount = Math.max(0, Math.round(entryInput.amount));
    const entry: FlexibleEntry = {
      ...entryInput,
      id: generateId("fe"),
      amount,
      createdAt: now,
    };

    if (entry.linkedWalletId) {
      data.wallets = data.wallets.map((w) => {
        if (w.id !== entry.linkedWalletId) return w;
        if (entry.type === "deposit" && !entry.isExisting) {
          const delta = w.type === "credit" ? amount : -amount;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          return { ...w, balance: nextBalance };
        }
        if (entry.type === "withdraw" || entry.type === "interest_withdraw") {
          const delta = w.type === "credit" ? -amount : amount;
          return { ...w, balance: Math.round(w.balance + delta) };
        }
        return w;
      });
    }

    if (entry.type === "interest_withdraw" && entry.linkedWalletId && amount > 0) {
      const jarSplit = splitAmountIntoJars(amount);
      data.transactions.unshift({
        id: generateId("tx"),
        type: "income",
        amount,
        date: entry.date,
        monthKey: getMonthKey(entry.date),
        walletId: entry.linkedWalletId,
        toWalletId: null,
        categoryId: "cat_inc_momo_int",
        jarId: null,
        jarSplit,
        note: entry.note || `Rút lãi ${fund.name}`,
        sourceRef: { kind: "flexible_saving", id: fund.id },
        createdAt: now,
        updatedAt: now,
      });
      data.profile.jarBalances = applyJarDelta(data.profile.jarBalances, jarSplit);
      data.profile.updatedAt = now;
    }

    fund.entries.push(entry);
    this.write(userId, data);
  }

  async updateFlexibleRates(
    userId: string,
    fundId: string,
    effectiveDate: string,
    annualRate: number,
    interestCap?: number | null,
    interestDelayDays?: number,
  ): Promise<void> {
    const data = this.read(userId);
    const fund = data.flexibleSavings.find((f) => f.id === fundId);
    if (!fund) throw new Error("Quỹ sinh lời không tồn tại.");

    fund.rateHistory = [
      ...fund.rateHistory.filter((r) => r.effectiveDate !== effectiveDate),
      { effectiveDate, annualRate },
    ].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

    if (interestCap !== undefined) fund.interestCap = interestCap;
    if (interestDelayDays !== undefined) fund.interestDelayDays = interestDelayDays;
    this.write(userId, data);
  }

  async deleteFlexibleSaving(userId: string, fundId: string): Promise<void> {
    const data = this.read(userId);
    const fund = data.flexibleSavings.find((f) => f.id === fundId);
    if (fund) {
      const netDeductions = computeFlexibleFundNetWalletDeductions(fund);
      data.wallets = data.wallets.map((w) => {
        const amt = netDeductions[w.id] ?? 0;
        if (amt <= 0) return w;
        const refundDelta = w.type === "credit" ? -amt : amt;
        return {
          ...w,
          balance: Math.max(0, Math.round(w.balance + refundDelta)),
        };
      });
    }
    data.flexibleSavings = data.flexibleSavings.filter((f) => f.id !== fundId);
    this.write(userId, data);
  }

  async createGoldAsset(
    userId: string,
    input: NewGoldAssetInput,
  ): Promise<GoldAsset> {
    const data = this.read(userId);
    const now = new Date().toISOString();
    const qty = Math.round((Number(input.quantityChi) || 0) * 1000) / 1000;
    const buyPrice =
      input.buyPricePerChi != null && input.buyPricePerChi > 0
        ? Math.round(input.buyPricePerChi)
        : null;
    const costBasis = buyPrice != null ? Math.round(qty * buyPrice) : null;

    const lot: GoldAsset = {
      id: generateId("gold"),
      goldType: input.goldType,
      quantityChi: qty,
      purchaseDate: input.purchaseDate || null,
      buyPricePerChi: buyPrice,
      costBasis,
      isExisting: Boolean(input.isExisting),
      sourceWalletId: input.isExisting ? null : input.sourceWalletId ?? null,
      note: input.note ?? "",
      createdAt: now,
      updatedAt: now,
    };

    if (!lot.isExisting && lot.sourceWalletId && costBasis != null && costBasis > 0) {
      data.wallets = data.wallets.map((w) => {
        if (w.id !== lot.sourceWalletId) return w;
        const delta = w.type === "credit" ? costBasis : -costBasis;
        const nextBalance = Math.round(w.balance + delta);
        if (delta < 0) {
          assertNonNegativeNormalWallet(w, nextBalance, w.balance);
        }
        return { ...w, balance: nextBalance };
      });
    }

    data.goldAssets.unshift(lot);
    this.write(userId, data);
    return lot;
  }

  async updateGoldAsset(
    userId: string,
    goldId: string,
    patch: UpdateGoldAssetInput,
  ): Promise<void> {
    const data = this.read(userId);
    const prev = data.goldAssets.find((g) => g.id === goldId);
    if (!prev) throw new Error("Lô vàng không tồn tại.");

    const now = new Date().toISOString();
    const nextQty =
      patch.quantityChi !== undefined
        ? Math.round((Number(patch.quantityChi) || 0) * 1000) / 1000
        : prev.quantityChi;
    const nextBuyPrice =
      patch.buyPricePerChi !== undefined
        ? patch.buyPricePerChi != null && patch.buyPricePerChi > 0
          ? Math.round(patch.buyPricePerChi)
          : null
        : prev.buyPricePerChi ?? null;
    const nextCostBasis =
      nextBuyPrice != null ? Math.round(nextQty * nextBuyPrice) : null;
    const nextIsExisting =
      patch.isExisting !== undefined ? Boolean(patch.isExisting) : prev.isExisting;
    const nextSourceWalletId = nextIsExisting
      ? null
      : patch.sourceWalletId !== undefined
        ? patch.sourceWalletId
        : prev.sourceWalletId ?? null;

    const walletNetChange: Record<string, number> = {};
    if (!prev.isExisting && prev.sourceWalletId && (prev.costBasis ?? 0) > 0) {
      walletNetChange[prev.sourceWalletId] =
        (walletNetChange[prev.sourceWalletId] ?? 0) + Math.round(prev.costBasis!);
    }
    if (!nextIsExisting && nextSourceWalletId && (nextCostBasis ?? 0) > 0) {
      walletNetChange[nextSourceWalletId] =
        (walletNetChange[nextSourceWalletId] ?? 0) - Math.round(nextCostBasis!);
    }

    data.wallets = data.wallets.map((w) => {
      const cashFlow = walletNetChange[w.id];
      if (!cashFlow) return w;
      const delta = w.type === "credit" ? -cashFlow : cashFlow;
      const nextBalance = Math.round(w.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(w, nextBalance, w.balance);
      }
      return { ...w, balance: Math.max(0, nextBalance) };
    });

    data.goldAssets = data.goldAssets.map((g) =>
      g.id === goldId
        ? {
            ...g,
            ...patch,
            isExisting: nextIsExisting,
            sourceWalletId: nextSourceWalletId,
            quantityChi: nextQty,
            buyPricePerChi: nextBuyPrice,
            costBasis: nextCostBasis,
            purchaseDate:
              patch.purchaseDate !== undefined
                ? patch.purchaseDate || null
                : g.purchaseDate ?? null,
            note: patch.note !== undefined ? patch.note : g.note ?? "",
            updatedAt: now,
          }
        : g,
    );
    this.write(userId, data);
  }

  async deleteGoldAsset(userId: string, goldId: string): Promise<void> {
    const data = this.read(userId);
    const lot = data.goldAssets.find((g) => g.id === goldId);
    if (lot && !lot.isExisting && lot.sourceWalletId && (lot.costBasis ?? 0) > 0) {
      const cost = Math.round(lot.costBasis!);
      data.wallets = data.wallets.map((w) => {
        if (w.id !== lot.sourceWalletId) return w;
        const refundDelta = w.type === "credit" ? -cost : cost;
        return {
          ...w,
          balance: Math.max(0, Math.round(w.balance + refundDelta)),
        };
      });
    }
    data.goldAssets = data.goldAssets.filter((g) => g.id !== goldId);
    this.write(userId, data);
  }

  async updateGoldMarketPrices(
    userId: string,
    prices: Partial<GoldMarketPrices>,
  ): Promise<void> {
    const data = this.read(userId);
    data.profile.goldMarketPrices = {
      ...(data.profile.goldMarketPrices ?? {}),
      ...prices,
    };
    data.profile.updatedAt = new Date().toISOString();
    this.write(userId, data);
  }

  async completeOnboarding(userId: string): Promise<void> {
    const data = this.read(userId);
    data.profile.onboardingCompleted = true;
    data.profile.updatedAt = new Date().toISOString();
    this.write(userId, data);
  }

  async saveFcmToken(
    _userId: string,
    _token: string,
    _platform: string,
  ): Promise<void> {
    // Chế độ Local không gửi push cloud
  }

  async deleteFcmToken(_userId: string, _token: string): Promise<void> {
    // Chế độ Local không gửi push cloud
  }
}
