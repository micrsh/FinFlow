import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createEmptyJarBalances } from "../domain/jarsEngine";
import { db } from "../services/firebase";
import { FirestoreFinanceRepository } from "../services/firestoreRepository";
import { LocalFinanceRepository } from "../services/localRepository";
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
} from "../services/repository";
import type {
  FinanceData,
  FlexibleEntry,
  GoldMarketPrices,
  QuickTransactionPrefill,
  Transaction,
} from "../types/finance";
import { useAuth } from "./AuthContext";

const localRepo = new LocalFinanceRepository();

interface FinanceContextValue {
  data: FinanceData;
  loading: boolean;
  error: string | null;
  quickModalOpen: boolean;
  editingTransaction: Transaction | null;
  quickModalPrefill: QuickTransactionPrefill | null;
  openQuickModal: (
    tx?: Transaction | null,
    prefill?: QuickTransactionPrefill | null,
  ) => void;
  closeQuickModal: () => void;
  pendingEditWalletId: string | null;
  requestEditWallet: (walletId: string | null) => void;
  completeOnboarding: () => Promise<void>;

  createWallet: (input: NewWalletInput) => Promise<void>;
  updateWallet: (walletId: string, patch: UpdateWalletInput) => Promise<void>;
  deleteWallet: (walletId: string) => Promise<void>;

  createCategory: (input: NewCategoryInput) => Promise<void>;
  updateCategory: (categoryId: string, patch: UpdateCategoryInput) => Promise<void>;

  createTransaction: (input: NewTransactionInput) => Promise<void>;
  updateTransaction: (txId: string, input: NewTransactionInput) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;

  createBankSaving: (input: NewBankSavingInput) => Promise<void>;
  settleBankSaving: (input: SettleBankSavingInput) => Promise<void>;
  deleteBankSaving: (savingId: string) => Promise<void>;

  createFlexibleSaving: (input: NewFlexibleSavingInput) => Promise<void>;
  addFlexibleEntry: (
    fundId: string,
    entry: Omit<FlexibleEntry, "id" | "createdAt">,
  ) => Promise<void>;
  updateFlexibleRates: (
    fundId: string,
    effectiveDate: string,
    annualRate: number,
    interestCap?: number | null,
    interestDelayDays?: number,
  ) => Promise<void>;
  deleteFlexibleSaving: (fundId: string) => Promise<void>;

  createGoldAsset: (input: NewGoldAssetInput) => Promise<void>;
  updateGoldAsset: (
    goldId: string,
    patch: UpdateGoldAssetInput,
  ) => Promise<void>;
  deleteGoldAsset: (goldId: string) => Promise<void>;
  updateGoldMarketPrices: (prices: Partial<GoldMarketPrices>) => Promise<void>;
  saveFcmToken: (token: string, platform: string) => Promise<void>;
  deleteFcmToken: (token: string) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const INITIAL_DATA: FinanceData = {
  profile: {
    initialized: false,
    lastUsedWalletId: null,
    jarBalances: createEmptyJarBalances(),
    updatedAt: "",
  },
  wallets: [],
  categories: [],
  transactions: [],
  bankSavings: [],
  flexibleSavings: [],
  goldAssets: [],
};

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [data, setData] = useState<FinanceData>(INITIAL_DATA);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);
  const [quickModalPrefill, setQuickModalPrefill] =
    useState<QuickTransactionPrefill | null>(null);
  const [pendingEditWalletId, setPendingEditWalletId] = useState<string | null>(
    null,
  );

  const repo: FinanceRepository = useMemo(() => {
    if (user?.mode === "firebase" && db) {
      return new FirestoreFinanceRepository(db);
    }
    return localRepo;
  }, [user?.mode]);

  useEffect(() => {
    if (!user) {
      setData(INITIAL_DATA);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    let unsub: (() => void) | null = null;

    repo
      .ensureInitialized(user.uid)
      .then(() => {
        if (cancelled) return;
        unsub = repo.subscribe(
          user.uid,
          (next) => {
            setData(next);
            setLoading(false);
          },
          (err) => {
            setError(err.message);
            setLoading(false);
          },
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Không thể tải dữ liệu.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [user, repo]);

  // Phím tắt 'N' trên desktop mở khung nhập giao dịch siêu nhanh
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!user) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setEditingTransaction(null);
        setQuickModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const uid = user?.uid ?? "";

  const value: FinanceContextValue = {
    data,
    loading,
    error,
    quickModalOpen,
    editingTransaction,
    quickModalPrefill,
    openQuickModal: (tx = null, prefill = null) => {
      setEditingTransaction(tx);
      setQuickModalPrefill(prefill);
      setQuickModalOpen(true);
    },
    closeQuickModal: () => {
      setQuickModalOpen(false);
      setEditingTransaction(null);
      setQuickModalPrefill(null);
    },
    pendingEditWalletId,
    requestEditWallet: (walletId) => {
      setPendingEditWalletId(walletId);
    },
    completeOnboarding: async () => {
      await repo.completeOnboarding(uid);
    },
    createWallet: async (input) => {
      await repo.createWallet(uid, input);
    },
    updateWallet: async (walletId, patch) => {
      await repo.updateWallet(uid, walletId, patch);
    },
    deleteWallet: async (walletId) => {
      await repo.deleteWallet(uid, walletId);
    },
    createCategory: async (input) => {
      await repo.createCategory(uid, input);
    },
    updateCategory: async (categoryId, patch) => {
      await repo.updateCategory(uid, categoryId, patch);
    },
    createTransaction: async (input) => {
      await repo.createTransaction(uid, input);
    },
    updateTransaction: async (txId, input) => {
      await repo.updateTransaction(uid, txId, input);
    },
    deleteTransaction: async (txId) => {
      await repo.deleteTransaction(uid, txId);
    },
    createBankSaving: async (input) => {
      await repo.createBankSaving(uid, input);
    },
    settleBankSaving: async (input) => {
      await repo.settleBankSaving(uid, input);
    },
    deleteBankSaving: async (savingId) => {
      await repo.deleteBankSaving(uid, savingId);
    },
    createFlexibleSaving: async (input) => {
      await repo.createFlexibleSaving(uid, input);
    },
    addFlexibleEntry: async (fundId, entry) => {
      await repo.addFlexibleEntry(uid, fundId, entry);
    },
    updateFlexibleRates: async (
      fundId,
      effectiveDate,
      annualRate,
      interestCap,
      interestDelayDays,
    ) => {
      await repo.updateFlexibleRates(
        uid,
        fundId,
        effectiveDate,
        annualRate,
        interestCap,
        interestDelayDays,
      );
    },
    deleteFlexibleSaving: async (fundId) => {
      await repo.deleteFlexibleSaving(uid, fundId);
    },
    createGoldAsset: async (input) => {
      await repo.createGoldAsset(uid, input);
    },
    updateGoldAsset: async (goldId, patch) => {
      await repo.updateGoldAsset(uid, goldId, patch);
    },
    deleteGoldAsset: async (goldId) => {
      await repo.deleteGoldAsset(uid, goldId);
    },
    updateGoldMarketPrices: async (prices) => {
      await repo.updateGoldMarketPrices(uid, prices);
    },
    saveFcmToken: async (token, platform) => {
      await repo.saveFcmToken(uid, token, platform);
    },
    deleteFcmToken: async (token) => {
      await repo.deleteFcmToken(uid, token);
    },
  };

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  );
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used inside FinanceProvider");
  return ctx;
}
