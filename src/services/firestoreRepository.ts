import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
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
  UserProfile,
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

function userProfileRef(db: Firestore, uid: string) {
  return doc(db, "users", uid, "meta", "profile");
}

function userCol(db: Firestore, uid: string, name: string) {
  return collection(db, "users", uid, name);
}

function userDoc(db: Firestore, uid: string, colName: string, id: string) {
  return doc(db, "users", uid, colName, id);
}

/**
 * Firestore từ chối mọi giá trị `undefined` trong document/array.
 * Helper này loại bỏ đệ quy mọi key có giá trị `undefined` trước khi ghi Firestore.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export class FirestoreFinanceRepository implements FinanceRepository {
  private db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  subscribe(
    userId: string,
    onData: (data: FinanceData) => void,
    onError: (err: Error) => void,
  ): () => void {
    const state: FinanceData = {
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

    let loaded = 0;
    let disposed = false;
    let healing = false;
    let healTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleAutoHeal = () => {
      if (disposed || healing) return;
      if (healTimer) clearTimeout(healTimer);
      healTimer = setTimeout(() => {
        healTimer = null;
        if (disposed || healing) return;
        healing = true;
        this.healWalletsInFirestore(userId)
          .catch(() => {
            // Bỏ qua lỗi mạng tạm thời, lần đồng bộ sau sẽ tự đối soát lại
          })
          .finally(() => {
            healing = false;
          });
      }, 350);
    };

    const emit = () => {
      if (loaded >= 7) {
        const plan = computeWalletReconciliationPlan(state);
        const reconciled = applyWalletReconciliationPlan(state, plan);
        if (plan.hasChanges) {
          scheduleAutoHeal();
        }
        onData({
          profile: {
            ...state.profile,
            jarBalances: { ...state.profile.jarBalances },
            goldMarketPrices: state.profile.goldMarketPrices
              ? { ...state.profile.goldMarketPrices }
              : undefined,
          },
          wallets: [...reconciled.wallets],
          categories: [...state.categories],
          transactions: [...state.transactions],
          bankSavings: [...reconciled.bankSavings],
          flexibleSavings: [...reconciled.flexibleSavings],
          goldAssets: [...reconciled.goldAssets],
        });
      }
    };

    const flags = new Set<string>();
    const markLoaded = (key: string) => {
      if (!flags.has(key)) {
        flags.add(key);
        loaded = flags.size;
      }
      emit();
    };

    const unsubs = [
      onSnapshot(
        userProfileRef(this.db, userId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as UserProfile;
            state.profile = {
              initialized: Boolean(d.initialized),
              onboardingCompleted: d.onboardingCompleted,
              lastUsedWalletId: d.lastUsedWalletId ?? null,
              jarBalances: { ...createEmptyJarBalances(), ...(d.jarBalances ?? {}) },
              goldMarketPrices: d.goldMarketPrices,
              updatedAt: d.updatedAt ?? new Date().toISOString(),
            };
          }
          markLoaded("profile");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "wallets"),
        (snap) => {
          state.wallets = snap.docs
            .map((d) => ({ ...(d.data() as Wallet), id: d.id }))
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          markLoaded("wallets");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "categories"),
        (snap) => {
          state.categories = snap.docs
            .map((d) => ({ ...(d.data() as Category), id: d.id }))
            .sort((a, b) => a.sortOrder - b.sortOrder);
          markLoaded("categories");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "transactions"),
        (snap) => {
          state.transactions = snap.docs
            .map((d) => ({ ...(d.data() as Transaction), id: d.id }))
            .sort((a, b) => {
              const byDate = b.date.localeCompare(a.date);
              return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt);
            });
          markLoaded("transactions");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "bankSavings"),
        (snap) => {
          state.bankSavings = snap.docs
            .map((d) => ({ ...(d.data() as BankSaving), id: d.id }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          markLoaded("bankSavings");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "flexibleSavings"),
        (snap) => {
          state.flexibleSavings = snap.docs
            .map((d) => ({ ...(d.data() as FlexibleSaving), id: d.id }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          markLoaded("flexibleSavings");
        },
        (e) => onError(e),
      ),
      onSnapshot(
        userCol(this.db, userId, "goldAssets"),
        (snap) => {
          state.goldAssets = snap.docs
            .map((d) => ({ ...(d.data() as GoldAsset), id: d.id }))
            .sort((a, b) => {
              const dateA = a.purchaseDate ?? "";
              const dateB = b.purchaseDate ?? "";
              if (dateB !== dateA) return dateB.localeCompare(dateA);
              return b.createdAt.localeCompare(a.createdAt);
            });
          markLoaded("goldAssets");
        },
        (e) => onError(e),
      ),
    ];

    return () => {
      disposed = true;
      if (healTimer) clearTimeout(healTimer);
      for (const unsub of unsubs) unsub();
    };
  }

  /**
   * Đọc lại bản chụp đầy đủ từ Firestore và tự động chữa lành nếu số dư ví thường bị lệch âm
   * hoặc có khoản Tiết kiệm / Túi Thần Tài / Vàng cũ lỡ trừ vượt số dư ví.
   */
  private async healWalletsInFirestore(userId: string): Promise<void> {
    const [wSnap, txSnap, bsSnap, fsSnap, goldSnap] = await Promise.all([
      getDocs(userCol(this.db, userId, "wallets")),
      getDocs(userCol(this.db, userId, "transactions")),
      getDocs(userCol(this.db, userId, "bankSavings")),
      getDocs(userCol(this.db, userId, "flexibleSavings")),
      getDocs(userCol(this.db, userId, "goldAssets")),
    ]);

    const wallets = wSnap.docs.map((d) => ({ ...(d.data() as Wallet), id: d.id }));
    const transactions = txSnap.docs.map((d) => ({
      ...(d.data() as Transaction),
      id: d.id,
    }));
    const bankSavings = bsSnap.docs.map((d) => ({
      ...(d.data() as BankSaving),
      id: d.id,
    }));
    const flexibleSavings = fsSnap.docs.map((d) => ({
      ...(d.data() as FlexibleSaving),
      id: d.id,
    }));
    const goldAssets = goldSnap.docs.map((d) => ({
      ...(d.data() as GoldAsset),
      id: d.id,
    }));

    const plan = computeWalletReconciliationPlan({
      wallets,
      transactions,
      bankSavings,
      flexibleSavings,
      goldAssets,
    });
    if (!plan.hasChanges) return;

    const batch = writeBatch(this.db);
    for (const [wid, nextBal] of Object.entries(plan.walletBalanceUpdates)) {
      batch.update(userDoc(this.db, userId, "wallets", wid), {
        balance: nextBal,
      });
    }
    for (const sid of plan.bankSavingIdsToMarkExisting) {
      batch.update(userDoc(this.db, userId, "bankSavings", sid), {
        isExisting: true,
        sourceWalletId: null,
      });
    }
    for (const [fid, entryIds] of Object.entries(
      plan.flexibleEntriesToMarkExisting,
    )) {
      const fund = flexibleSavings.find((f) => f.id === fid);
      if (fund && entryIds.length > 0) {
        const set = new Set(entryIds);
        const nextEntries = (fund.entries ?? []).map((e) =>
          set.has(e.id) ? { ...e, isExisting: true, linkedWalletId: null } : e,
        );
        batch.update(userDoc(this.db, userId, "flexibleSavings", fid), {
          entries: stripUndefined(nextEntries),
        });
      }
    }
    for (const gid of plan.goldAssetIdsToMarkExisting) {
      batch.update(userDoc(this.db, userId, "goldAssets", gid), {
        isExisting: true,
        sourceWalletId: null,
      });
    }
    await batch.commit();
  }

  async ensureInitialized(userId: string): Promise<void> {
    const profileRef = userProfileRef(this.db, userId);
    const snap = await getDoc(profileRef);
    if (snap.exists() && snap.data()?.initialized) return;

    const now = new Date().toISOString();
    const batch = writeBatch(this.db);

    const starterWallets: Wallet[] = [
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

    for (const w of starterWallets) {
      batch.set(userDoc(this.db, userId, "wallets", w.id), w);
    }

    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(userDoc(this.db, userId, "categories", cat.id), cat);
    }

    const profile: UserProfile = {
      initialized: true,
      onboardingCompleted: false,
      lastUsedWalletId: starterWallets[0].id,
      jarBalances: createEmptyJarBalances(),
      updatedAt: now,
    };
    batch.set(profileRef, profile);

    await batch.commit();
  }

  async createWallet(userId: string, input: NewWalletInput): Promise<Wallet> {
    const id = generateId("w");
    const now = new Date().toISOString();
    const wallet: Wallet = {
      ...input,
      id,
      balance: Math.max(0, Math.round(input.balance)),
      initialBalance: Math.max(0, Math.round(input.initialBalance)),
      createdAt: now,
    };

    const walletRef = userDoc(this.db, userId, "wallets", id);
    const profileRef = userProfileRef(this.db, userId);

    await runTransaction(this.db, async (tx) => {
      const profileSnap = await tx.get(profileRef);
      const profile = (profileSnap.data() as UserProfile | undefined) ?? {
        initialized: true,
        lastUsedWalletId: id,
        jarBalances: createEmptyJarBalances(),
        updatedAt: now,
      };

      let nextJars = { ...createEmptyJarBalances(), ...profile.jarBalances };
      // Quy tắc đã chốt: toàn bộ số dư ban đầu dương của ví thường tự chia vào 6 hũ
      if (wallet.type !== "credit" && wallet.balance > 0) {
        nextJars = applyJarDelta(nextJars, splitAmountIntoJars(wallet.balance));
      }

      tx.set(walletRef, stripUndefined(wallet));
      tx.set(
        profileRef,
        {
          ...profile,
          jarBalances: nextJars,
          updatedAt: now,
        },
        { merge: true },
      );
    });

    return wallet;
  }

  async updateWallet(
    userId: string,
    walletId: string,
    patch: UpdateWalletInput,
  ): Promise<void> {
    const walletRef = userDoc(this.db, userId, "wallets", walletId);

    if (patch.initialBalance === undefined) {
      await updateDoc(walletRef, stripUndefined(patch));
      return;
    }

    const now = new Date().toISOString();
    const profileRef = userProfileRef(this.db, userId);

    await runTransaction(this.db, async (trx) => {
      const wSnap = await trx.get(walletRef);
      if (!wSnap.exists()) throw new Error("Ví không tồn tại.");
      const prev = wSnap.data() as Wallet;

      const oldInitial = Math.round(prev.initialBalance ?? 0);
      const newInitial = Math.max(0, Math.round(patch.initialBalance ?? 0));
      const delta = newInitial - oldInitial;
      const nextBalance = Math.round(prev.balance + delta);
      if (delta < 0) {
        assertNonNegativeNormalWallet(prev, nextBalance, prev.balance);
      }

      const profileSnap =
        prev.type !== "credit" && delta !== 0 ? await trx.get(profileRef) : null;

      trx.update(
        walletRef,
        stripUndefined({
          ...patch,
          initialBalance: newInitial,
          balance: nextBalance,
        }),
      );

      if (prev.type !== "credit" && delta !== 0) {
        const profile = (profileSnap?.data() as UserProfile | undefined) ?? {
          initialized: true,
          lastUsedWalletId: walletId,
          jarBalances: createEmptyJarBalances(),
          updatedAt: now,
        };
        const jarDelta = computeInitialBalanceJarDelta(oldInitial, newInitial);
        trx.set(
          profileRef,
          {
            ...profile,
            jarBalances: applyJarDelta(profile.jarBalances, jarDelta),
            updatedAt: now,
          },
          { merge: true },
        );
      }
    });
  }

  async deleteWallet(userId: string, walletId: string): Promise<void> {
    await deleteDoc(userDoc(this.db, userId, "wallets", walletId));
  }

  async createCategory(userId: string, input: NewCategoryInput): Promise<Category> {
    const id = generateId("cat");
    const category: Category = { ...input, id };
    await setDoc(userDoc(this.db, userId, "categories", id), category);
    return category;
  }

  async updateCategory(
    userId: string,
    categoryId: string,
    patch: UpdateCategoryInput,
  ): Promise<void> {
    await updateDoc(userDoc(this.db, userId, "categories", categoryId), stripUndefined(patch));
  }

  async createTransaction(
    userId: string,
    input: NewTransactionInput,
  ): Promise<Transaction> {
    const id = generateId("tx");
    const now = new Date().toISOString();
    const amount = Math.round(input.amount);
    const jarSplit = input.type === "income" ? splitAmountIntoJars(amount) : null;

    const newTx: Transaction = {
      ...input,
      id,
      amount,
      monthKey: getMonthKey(input.date),
      toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
      categoryId: input.type === "transfer" ? null : input.categoryId ?? null,
      jarId: input.type === "expense" ? input.jarId ?? null : null,
      jarSplit,
      createdAt: now,
      updatedAt: now,
    };

    const profileRef = userProfileRef(this.db, userId);
    const txRef = userDoc(this.db, userId, "transactions", id);

    await runTransaction(this.db, async (trx) => {
      const walletIds = Array.from(
        new Set([newTx.walletId, newTx.toWalletId].filter(Boolean) as string[]),
      );
      const walletSnaps = await Promise.all(
        walletIds.map((wid) => trx.get(userDoc(this.db, userId, "wallets", wid))),
      );
      const profileSnap = await trx.get(profileRef);

      const walletMap = new Map<string, Wallet>();
      const typeMap = new Map<string, WalletType>();
      for (const s of walletSnaps) {
        if (s.exists()) {
          const w = { ...(s.data() as Wallet), id: s.id };
          walletMap.set(w.id, w);
          typeMap.set(w.id, w.type);
        }
      }

      const deltas = computeWalletBalanceDeltas(newTx, typeMap);
      for (const [wid, delta] of Object.entries(deltas)) {
        const w = walletMap.get(wid);
        if (w) {
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(userDoc(this.db, userId, "wallets", wid), {
            balance: nextBalance,
          });
        }
      }

      const profile = (profileSnap.data() as UserProfile | undefined) ?? {
        initialized: true,
        lastUsedWalletId: newTx.walletId,
        jarBalances: createEmptyJarBalances(),
        updatedAt: now,
      };
      const jarDelta = computeTransactionJarDelta(newTx);
      const nextJars = applyJarDelta(profile.jarBalances, jarDelta);

      trx.set(txRef, stripUndefined(newTx));
      trx.set(
        profileRef,
        {
          ...profile,
          lastUsedWalletId: newTx.walletId,
          jarBalances: nextJars,
          updatedAt: now,
        },
        { merge: true },
      );
    });

    return newTx;
  }

  async updateTransaction(
    userId: string,
    txId: string,
    input: NewTransactionInput,
  ): Promise<Transaction> {
    const now = new Date().toISOString();
    const amount = Math.round(input.amount);
    const profileRef = userProfileRef(this.db, userId);
    const txRef = userDoc(this.db, userId, "transactions", txId);

    let updatedTx!: Transaction;

    await runTransaction(this.db, async (trx) => {
      const oldSnap = await trx.get(txRef);
      if (!oldSnap.exists()) throw new Error("Giao dịch không tồn tại.");
      const oldTx = { ...(oldSnap.data() as Transaction), id: oldSnap.id };

      const jarSplit = input.type === "income" ? splitAmountIntoJars(amount) : null;
      updatedTx = {
        ...oldTx,
        ...input,
        id: txId,
        amount,
        monthKey: getMonthKey(input.date),
        toWalletId: input.type === "transfer" ? input.toWalletId ?? null : null,
        categoryId: input.type === "transfer" ? null : input.categoryId ?? null,
        jarId: input.type === "expense" ? input.jarId ?? null : null,
        jarSplit,
        updatedAt: now,
      };

      const walletIds = Array.from(
        new Set(
          [
            oldTx.walletId,
            oldTx.toWalletId,
            updatedTx.walletId,
            updatedTx.toWalletId,
          ].filter(Boolean) as string[],
        ),
      );
      const walletSnaps = await Promise.all(
        walletIds.map((wid) => trx.get(userDoc(this.db, userId, "wallets", wid))),
      );
      const profileSnap = await trx.get(profileRef);

      const walletMap = new Map<string, Wallet>();
      const typeMap = new Map<string, WalletType>();
      for (const s of walletSnaps) {
        if (s.exists()) {
          const w = { ...(s.data() as Wallet), id: s.id };
          walletMap.set(w.id, w);
          typeMap.set(w.id, w.type);
        }
      }

      const oldWalletDeltas = computeWalletBalanceDeltas(oldTx, typeMap);
      const newWalletDeltas = computeWalletBalanceDeltas(updatedTx, typeMap);
      const netWalletDeltas = mergeWalletDeltas(
        invertWalletDeltas(oldWalletDeltas),
        newWalletDeltas,
      );

      for (const [wid, delta] of Object.entries(netWalletDeltas)) {
        const w = walletMap.get(wid);
        if (w && delta !== 0) {
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(userDoc(this.db, userId, "wallets", wid), {
            balance: nextBalance,
          });
        }
      }

      const profile = (profileSnap.data() as UserProfile | undefined) ?? {
        initialized: true,
        lastUsedWalletId: updatedTx.walletId,
        jarBalances: createEmptyJarBalances(),
        updatedAt: now,
      };
      const rollbackJar = invertJarDelta(computeTransactionJarDelta(oldTx));
      const newJar = computeTransactionJarDelta(updatedTx);
      const nextJars = applyJarDelta(applyJarDelta(profile.jarBalances, rollbackJar), newJar);

      trx.set(txRef, stripUndefined(updatedTx));
      trx.set(
        profileRef,
        {
          ...profile,
          jarBalances: nextJars,
          updatedAt: now,
        },
        { merge: true },
      );
    });

    return updatedTx;
  }

  async deleteTransaction(userId: string, txId: string): Promise<void> {
    const now = new Date().toISOString();
    const profileRef = userProfileRef(this.db, userId);
    const txRef = userDoc(this.db, userId, "transactions", txId);

    await runTransaction(this.db, async (trx) => {
      const oldSnap = await trx.get(txRef);
      if (!oldSnap.exists()) return;
      const oldTx = { ...(oldSnap.data() as Transaction), id: oldSnap.id };

      const walletIds = Array.from(
        new Set([oldTx.walletId, oldTx.toWalletId].filter(Boolean) as string[]),
      );
      const walletSnaps = await Promise.all(
        walletIds.map((wid) => trx.get(userDoc(this.db, userId, "wallets", wid))),
      );
      const profileSnap = await trx.get(profileRef);

      const walletMap = new Map<string, Wallet>();
      const typeMap = new Map<string, WalletType>();
      for (const s of walletSnaps) {
        if (s.exists()) {
          const w = { ...(s.data() as Wallet), id: s.id };
          walletMap.set(w.id, w);
          typeMap.set(w.id, w.type);
        }
      }

      const rollbackDeltas = invertWalletDeltas(
        computeWalletBalanceDeltas(oldTx, typeMap),
      );
      for (const [wid, delta] of Object.entries(rollbackDeltas)) {
        const w = walletMap.get(wid);
        if (w && delta !== 0) {
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(userDoc(this.db, userId, "wallets", wid), {
            balance: nextBalance,
          });
        }
      }

      if (profileSnap.exists()) {
        const profile = profileSnap.data() as UserProfile;
        const rollbackJar = invertJarDelta(computeTransactionJarDelta(oldTx));
        trx.set(
          profileRef,
          {
            ...profile,
            jarBalances: applyJarDelta(profile.jarBalances, rollbackJar),
            updatedAt: now,
          },
          { merge: true },
        );
      }

      trx.delete(txRef);
    });
  }

  async createBankSaving(
    userId: string,
    input: NewBankSavingInput,
  ): Promise<BankSaving> {
    const id = generateId("bs");
    const now = new Date().toISOString();
    const principal = Math.round(input.principal);
    const saving: BankSaving = {
      ...input,
      id,
      principal,
      status: "active",
      settledWalletId: null,
      settledDate: null,
      settledInterest: null,
      createdAt: now,
    };

    const savingRef = userDoc(this.db, userId, "bankSavings", id);

    await runTransaction(this.db, async (trx) => {
      if (!saving.isExisting && saving.sourceWalletId) {
        const wRef = userDoc(this.db, userId, "wallets", saving.sourceWalletId);
        const wSnap = await trx.get(wRef);
        if (wSnap.exists()) {
          const w = wSnap.data() as Wallet;
          const delta = w.type === "credit" ? principal : -principal;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(wRef, { balance: nextBalance });
        }
      }
      trx.set(savingRef, stripUndefined(saving));
    });

    return saving;
  }

  async settleBankSaving(
    userId: string,
    input: SettleBankSavingInput,
  ): Promise<void> {
    const now = new Date().toISOString();
    const interest = Math.max(0, Math.round(input.actualInterest));
    const savingRef = userDoc(this.db, userId, "bankSavings", input.savingId);
    const walletRef = userDoc(this.db, userId, "wallets", input.targetWalletId);
    const profileRef = userProfileRef(this.db, userId);

    await runTransaction(this.db, async (trx) => {
      const sSnap = await trx.get(savingRef);
      if (!sSnap.exists()) throw new Error("Sổ tiết kiệm không tồn tại.");
      const saving = { ...(sSnap.data() as BankSaving), id: sSnap.id };

      const wSnap = await trx.get(walletRef);
      const profileSnap = await trx.get(profileRef);
      const wallet = wSnap.exists() ? (wSnap.data() as Wallet) : null;
      const profile = (profileSnap.data() as UserProfile | undefined) ?? {
        initialized: true,
        lastUsedWalletId: input.targetWalletId,
        jarBalances: createEmptyJarBalances(),
        updatedAt: now,
      };

      const term = input.newTermMonths ?? saving.termMonths;
      const rate = input.newAnnualRate ?? saving.annualRate;

      if (input.mode === "settle") {
        // Hoàn gốc về ví (chuyển nội bộ) + ghi nhận lãi là Thu nhập (chia 6 hũ)
        if (wallet) {
          const principalDelta =
            wallet.type === "credit" ? -saving.principal : saving.principal;
          const interestDelta =
            wallet.type === "credit" ? -interest : interest;
          trx.update(walletRef, {
            balance: Math.round(wallet.balance + principalDelta + interestDelta),
          });
        }
        trx.update(savingRef, {
          status: "settled",
          settledWalletId: input.targetWalletId,
          settledDate: input.settleDate,
          settledInterest: interest,
        });
      } else if (input.mode === "renew_principal") {
        // Tái tục gốc, nhận lãi về ví (Thu nhập + chia 6 hũ)
        if (wallet && interest > 0) {
          const interestDelta = wallet.type === "credit" ? -interest : interest;
          trx.update(walletRef, {
            balance: Math.round(wallet.balance + interestDelta),
          });
        }
        trx.update(savingRef, {
          startDate: input.settleDate,
          termMonths: term,
          maturityDate: addMonths(input.settleDate, term),
          annualRate: rate,
        });
      } else if (input.mode === "renew_all") {
        // Tái tục gốc + lãi (nhập gốc lãi kép, chưa rút về ví)
        trx.update(savingRef, {
          principal: saving.principal + interest,
          startDate: input.settleDate,
          termMonths: term,
          maturityDate: addMonths(input.settleDate, term),
          annualRate: rate,
        });
      }

      if (
        (input.mode === "settle" || input.mode === "renew_principal") &&
        interest > 0
      ) {
        const txId = generateId("tx");
        const jarSplit = splitAmountIntoJars(interest);
        const incomeTx: Transaction = {
          id: txId,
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
        };
        trx.set(userDoc(this.db, userId, "transactions", txId), incomeTx);
        trx.set(
          profileRef,
          {
            ...profile,
            jarBalances: applyJarDelta(profile.jarBalances, jarSplit),
            updatedAt: now,
          },
          { merge: true },
        );
      }
    });
  }

  async deleteBankSaving(userId: string, savingId: string): Promise<void> {
    const savingRef = userDoc(this.db, userId, "bankSavings", savingId);
    await runTransaction(this.db, async (trx) => {
      const sSnap = await trx.get(savingRef);
      if (!sSnap.exists()) return;
      const saving = sSnap.data() as BankSaving;

      if (
        saving.status === "active" &&
        !saving.isExisting &&
        saving.sourceWalletId
      ) {
        const wRef = userDoc(this.db, userId, "wallets", saving.sourceWalletId);
        const wSnap = await trx.get(wRef);
        if (wSnap.exists()) {
          const w = wSnap.data() as Wallet;
          const refundDelta =
            w.type === "credit" ? -saving.principal : saving.principal;
          const nextBal = Math.round(w.balance + refundDelta);
          trx.update(wRef, {
            balance: w.type === "credit" ? Math.max(0, nextBal) : Math.max(0, nextBal),
          });
        }
      }

      trx.delete(savingRef);
    });
  }

  async createFlexibleSaving(
    userId: string,
    input: NewFlexibleSavingInput,
  ): Promise<FlexibleSaving> {
    const id = generateId("fs");
    const now = new Date().toISOString();
    const entries: FlexibleEntry[] = [];
    const initAmount = Math.max(0, Math.round(input.initialDeposit ?? 0));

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
    }

    const fund: FlexibleSaving = {
      id,
      name: input.name,
      provider: input.provider,
      rateHistory: input.rateHistory,
      interestCap: input.interestCap ?? null,
      interestDelayDays: input.interestDelayDays,
      entries,
      createdAt: now,
    };

    const fundRef = userDoc(this.db, userId, "flexibleSavings", id);

    await runTransaction(this.db, async (trx) => {
      if (initAmount > 0 && !input.isExisting && input.sourceWalletId) {
        const wRef = userDoc(this.db, userId, "wallets", input.sourceWalletId);
        const wSnap = await trx.get(wRef);
        if (wSnap.exists()) {
          const w = wSnap.data() as Wallet;
          const delta = w.type === "credit" ? initAmount : -initAmount;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(wRef, { balance: nextBalance });
        }
      }
      trx.set(fundRef, stripUndefined(fund));
    });

    return fund;
  }

  async addFlexibleEntry(
    userId: string,
    fundId: string,
    entryInput: Omit<FlexibleEntry, "id" | "createdAt">,
  ): Promise<void> {
    const now = new Date().toISOString();
    const amount = Math.max(0, Math.round(entryInput.amount));
    const entry: FlexibleEntry = stripUndefined({
      ...entryInput,
      id: generateId("fe"),
      amount,
      note: entryInput.note ?? "",
      linkedWalletId: entryInput.linkedWalletId ?? null,
      createdAt: now,
    });

    const fundRef = userDoc(this.db, userId, "flexibleSavings", fundId);
    const profileRef = userProfileRef(this.db, userId);

    await runTransaction(this.db, async (trx) => {
      const fSnap = await trx.get(fundRef);
      if (!fSnap.exists()) throw new Error("Quỹ sinh lời không tồn tại.");
      const fund = { ...(fSnap.data() as FlexibleSaving), id: fSnap.id };

      const walletRef = entry.linkedWalletId
        ? userDoc(this.db, userId, "wallets", entry.linkedWalletId)
        : null;
      const wSnap = walletRef ? await trx.get(walletRef) : null;
      const profileSnap =
        entry.type === "interest_withdraw" ? await trx.get(profileRef) : null;

      if (walletRef && wSnap?.exists()) {
        const w = wSnap.data() as Wallet;
        if (entry.type === "deposit" && !entry.isExisting) {
          const delta = w.type === "credit" ? amount : -amount;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(walletRef, { balance: nextBalance });
        } else if (
          entry.type === "withdraw" ||
          entry.type === "interest_withdraw"
        ) {
          const delta = w.type === "credit" ? -amount : amount;
          trx.update(walletRef, { balance: Math.round(w.balance + delta) });
        }
      }

      if (entry.type === "interest_withdraw" && entry.linkedWalletId && amount > 0) {
        const txId = generateId("tx");
        const jarSplit = splitAmountIntoJars(amount);
        const incomeTx: Transaction = {
          id: txId,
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
        };
        trx.set(userDoc(this.db, userId, "transactions", txId), incomeTx);

        const profile = (profileSnap?.data() as UserProfile | undefined) ?? {
          initialized: true,
          lastUsedWalletId: entry.linkedWalletId,
          jarBalances: createEmptyJarBalances(),
          updatedAt: now,
        };
        trx.set(
          profileRef,
          {
            ...profile,
            jarBalances: applyJarDelta(profile.jarBalances, jarSplit),
            updatedAt: now,
          },
          { merge: true },
        );
      }

      trx.update(fundRef, {
        entries: stripUndefined([...(fund.entries ?? []), entry]),
      });
    });
  }

  async updateFlexibleRates(
    userId: string,
    fundId: string,
    effectiveDate: string,
    annualRate: number,
    interestCap?: number | null,
    interestDelayDays?: number,
  ): Promise<void> {
    const fundRef = userDoc(this.db, userId, "flexibleSavings", fundId);
    await runTransaction(this.db, async (trx) => {
      const snap = await trx.get(fundRef);
      if (!snap.exists()) throw new Error("Quỹ sinh lời không tồn tại.");
      const fund = snap.data() as FlexibleSaving;
      const filtered = fund.rateHistory.filter(
        (r) => r.effectiveDate !== effectiveDate,
      );
      const nextHistory = [
        ...filtered,
        { effectiveDate, annualRate },
      ].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

      const patch: Partial<FlexibleSaving> = { rateHistory: nextHistory };
      if (interestCap !== undefined) patch.interestCap = interestCap;
      if (interestDelayDays !== undefined) patch.interestDelayDays = interestDelayDays;

      trx.update(fundRef, stripUndefined(patch));
    });
  }

  async deleteFlexibleSaving(userId: string, fundId: string): Promise<void> {
    const fundRef = userDoc(this.db, userId, "flexibleSavings", fundId);
    await runTransaction(this.db, async (trx) => {
      const fSnap = await trx.get(fundRef);
      if (!fSnap.exists()) return;
      const fund = fSnap.data() as FlexibleSaving;
      const netDeductions = computeFlexibleFundNetWalletDeductions(fund);
      const walletIds = Object.keys(netDeductions);
      const wSnaps = await Promise.all(
        walletIds.map((wid) => trx.get(userDoc(this.db, userId, "wallets", wid))),
      );

      for (const wSnap of wSnaps) {
        if (!wSnap.exists()) continue;
        const w = wSnap.data() as Wallet;
        const amt = netDeductions[wSnap.id] ?? 0;
        if (amt > 0) {
          const refundDelta = w.type === "credit" ? -amt : amt;
          trx.update(userDoc(this.db, userId, "wallets", wSnap.id), {
            balance: Math.max(0, Math.round(w.balance + refundDelta)),
          });
        }
      }

      trx.delete(fundRef);
    });
  }

  async createGoldAsset(
    userId: string,
    input: NewGoldAssetInput,
  ): Promise<GoldAsset> {
    const id = generateId("gold");
    const now = new Date().toISOString();
    const qty = Math.round((Number(input.quantityChi) || 0) * 1000) / 1000;
    const buyPrice =
      input.buyPricePerChi != null && input.buyPricePerChi > 0
        ? Math.round(input.buyPricePerChi)
        : null;
    const costBasis = buyPrice != null ? Math.round(qty * buyPrice) : null;

    const lot: GoldAsset = stripUndefined({
      id,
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
    });

    const goldRef = userDoc(this.db, userId, "goldAssets", id);

    await runTransaction(this.db, async (trx) => {
      if (!lot.isExisting && lot.sourceWalletId && costBasis != null && costBasis > 0) {
        const wRef = userDoc(this.db, userId, "wallets", lot.sourceWalletId);
        const wSnap = await trx.get(wRef);
        if (wSnap.exists()) {
          const w = wSnap.data() as Wallet;
          const delta = w.type === "credit" ? costBasis : -costBasis;
          const nextBalance = Math.round(w.balance + delta);
          if (delta < 0) {
            assertNonNegativeNormalWallet(w, nextBalance, w.balance);
          }
          trx.update(wRef, { balance: nextBalance });
        }
      }
      trx.set(goldRef, lot);
    });

    return lot;
  }

  async updateGoldAsset(
    userId: string,
    goldId: string,
    patch: UpdateGoldAssetInput,
  ): Promise<void> {
    const goldRef = userDoc(this.db, userId, "goldAssets", goldId);
    const now = new Date().toISOString();
    await runTransaction(this.db, async (trx) => {
      const snap = await trx.get(goldRef);
      if (!snap.exists()) throw new Error("Lô vàng không tồn tại.");
      const prev = snap.data() as GoldAsset;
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

      // Tính chênh lệch hoàn trả / trừ thêm trên ví nguồn
      const walletNetChange: Record<string, number> = {};
      if (!prev.isExisting && prev.sourceWalletId && (prev.costBasis ?? 0) > 0) {
        walletNetChange[prev.sourceWalletId] =
          (walletNetChange[prev.sourceWalletId] ?? 0) + Math.round(prev.costBasis!);
      }
      if (!nextIsExisting && nextSourceWalletId && (nextCostBasis ?? 0) > 0) {
        walletNetChange[nextSourceWalletId] =
          (walletNetChange[nextSourceWalletId] ?? 0) - Math.round(nextCostBasis!);
      }

      const affectedWalletIds = Object.keys(walletNetChange).filter(
        (wid) => walletNetChange[wid] !== 0,
      );
      const wSnaps = await Promise.all(
        affectedWalletIds.map((wid) =>
          trx.get(userDoc(this.db, userId, "wallets", wid)),
        ),
      );

      for (const wSnap of wSnaps) {
        if (!wSnap.exists()) continue;
        const w = wSnap.data() as Wallet;
        const cashFlow = walletNetChange[wSnap.id]; // + là hoàn tiền vào ví, - là trừ tiền ví
        const delta = w.type === "credit" ? -cashFlow : cashFlow;
        const nextBalance = Math.round(w.balance + delta);
        if (delta < 0) {
          assertNonNegativeNormalWallet(w, nextBalance, w.balance);
        }
        trx.update(userDoc(this.db, userId, "wallets", wSnap.id), {
          balance: Math.max(0, nextBalance),
        });
      }

      trx.update(
        goldRef,
        stripUndefined({
          ...patch,
          isExisting: nextIsExisting,
          sourceWalletId: nextSourceWalletId,
          quantityChi: nextQty,
          buyPricePerChi: nextBuyPrice,
          costBasis: nextCostBasis,
          purchaseDate:
            patch.purchaseDate !== undefined
              ? patch.purchaseDate || null
              : prev.purchaseDate ?? null,
          note: patch.note !== undefined ? patch.note : prev.note ?? "",
          updatedAt: now,
        }),
      );
    });
  }

  async deleteGoldAsset(userId: string, goldId: string): Promise<void> {
    const goldRef = userDoc(this.db, userId, "goldAssets", goldId);
    await runTransaction(this.db, async (trx) => {
      const snap = await trx.get(goldRef);
      if (!snap.exists()) return;
      const lot = snap.data() as GoldAsset;

      if (!lot.isExisting && lot.sourceWalletId && (lot.costBasis ?? 0) > 0) {
        const wRef = userDoc(this.db, userId, "wallets", lot.sourceWalletId);
        const wSnap = await trx.get(wRef);
        if (wSnap.exists()) {
          const w = wSnap.data() as Wallet;
          const cost = Math.round(lot.costBasis!);
          const refundDelta = w.type === "credit" ? -cost : cost;
          trx.update(wRef, {
            balance: Math.max(0, Math.round(w.balance + refundDelta)),
          });
        }
      }

      trx.delete(goldRef);
    });
  }

  async updateGoldMarketPrices(
    userId: string,
    prices: Partial<GoldMarketPrices>,
  ): Promise<void> {
    const profileRef = userProfileRef(this.db, userId);
    const now = new Date().toISOString();
    await runTransaction(this.db, async (trx) => {
      const snap = await trx.get(profileRef);
      const prev = (snap.data() as UserProfile | undefined)?.goldMarketPrices ?? {};
      const merged = stripUndefined({
        ...prev,
        ...prices,
      });
      trx.set(
        profileRef,
        {
          goldMarketPrices: merged,
          updatedAt: now,
        },
        { merge: true },
      );
    });
  }

  async completeOnboarding(userId: string): Promise<void> {
    await setDoc(
      userProfileRef(this.db, userId),
      {
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  }

  async saveFcmToken(
    userId: string,
    token: string,
    platform: string,
  ): Promise<void> {
    const tokenId = hashTokenId(token);
    await setDoc(
      userDoc(this.db, userId, "fcmTokens", tokenId),
      {
        token,
        platform,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  }

  async deleteFcmToken(userId: string, token: string): Promise<void> {
    const tokenId = hashTokenId(token);
    await deleteDoc(userDoc(this.db, userId, "fcmTokens", tokenId));
  }
}

function hashTokenId(token: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `tok_${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}
