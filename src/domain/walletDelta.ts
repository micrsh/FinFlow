import type {
  BankSaving,
  FinanceData,
  FlexibleSaving,
  GoldAsset,
  Transaction,
  Wallet,
  WalletType,
} from "../types/finance";
import { formatVnd } from "./format";

/**
 * Tính thay đổi (delta) số dư cho các ví liên quan đến 1 giao dịch.
 * Quy ước nhất quán:
 * - Ví thường (cash/bank/ewallet): balance = tiền hiện có (>= 0)
 * - Thẻ tín dụng (credit): balance = dư nợ hiện tại (>= 0)
 *
 * Quy tắc đối xứng:
 * - Tiền RA khỏi ví (expense / transfer nguồn): ví thường -amount, thẻ tín dụng +amount (tăng nợ)
 * - Tiền VÀO ví (income / transfer đích): ví thường +amount, thẻ tín dụng -amount (giảm nợ)
 */
export function computeWalletBalanceDeltas(
  tx: Pick<Transaction, "type" | "amount" | "walletId" | "toWalletId">,
  walletTypeMap: Map<string, WalletType>,
): Record<string, number> {
  const deltas: Record<string, number> = {};
  const amount = Math.round(tx.amount);
  if (amount <= 0) return deltas;

  const addDelta = (walletId: string, d: number) => {
    deltas[walletId] = (deltas[walletId] ?? 0) + d;
  };

  const outDelta = (type?: WalletType) => (type === "credit" ? amount : -amount);
  const inDelta = (type?: WalletType) => (type === "credit" ? -amount : amount);

  if (tx.type === "expense") {
    addDelta(tx.walletId, outDelta(walletTypeMap.get(tx.walletId)));
  } else if (tx.type === "income") {
    addDelta(tx.walletId, inDelta(walletTypeMap.get(tx.walletId)));
  } else if (tx.type === "transfer") {
    addDelta(tx.walletId, outDelta(walletTypeMap.get(tx.walletId)));
    if (tx.toWalletId) {
      addDelta(tx.toWalletId, inDelta(walletTypeMap.get(tx.toWalletId)));
    }
  }

  return deltas;
}

export function invertWalletDeltas(
  deltas: Record<string, number>,
): Record<string, number> {
  const res: Record<string, number> = {};
  for (const [id, val] of Object.entries(deltas)) {
    res[id] = -val;
  }
  return res;
}

export function mergeWalletDeltas(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const res: Record<string, number> = { ...a };
  for (const [id, val] of Object.entries(b)) {
    res[id] = (res[id] ?? 0) + val;
  }
  return res;
}

/**
 * Chặn tuyệt đối số dư ví thường (cash / bank / ewallet) xuống dưới 0 đ.
 */
export function assertNonNegativeNormalWallet(
  wallet: Pick<Wallet, "name" | "type">,
  nextBalance: number,
  currentBalance: number = 0,
): void {
  if (wallet.type !== "credit" && Math.round(nextBalance) < 0) {
    const avail = Math.max(0, Math.round(currentBalance));
    throw new Error(
      `Số dư ví "${wallet.name}" không đủ (hiện có ${formatVnd(avail)}). Vui lòng chọn ví khác hoặc nhập thêm số dư ban đầu.`,
    );
  }
}

/**
 * Tính phần tiền gốc ròng đã trích từ từng ví vào 1 quỹ sinh lời (deposit không phải có sẵn trừ đi withdraw gốc).
 * Dùng để hoàn lại đúng tiền gốc vào ví nguồn khi xóa quỹ sinh lời.
 */
export function computeFlexibleFundNetWalletDeductions(
  fund: Pick<FlexibleSaving, "entries">,
): Record<string, number> {
  const netByWallet: Record<string, number> = {};
  for (const entry of fund.entries ?? []) {
    if (!entry.linkedWalletId) continue;
    const amt = Math.max(0, Math.round(entry.amount));
    if (entry.type === "deposit" && !entry.isExisting) {
      netByWallet[entry.linkedWalletId] =
        (netByWallet[entry.linkedWalletId] ?? 0) + amt;
    } else if (entry.type === "withdraw") {
      netByWallet[entry.linkedWalletId] =
        (netByWallet[entry.linkedWalletId] ?? 0) - amt;
    }
  }
  const positiveOnly: Record<string, number> = {};
  for (const [wid, amt] of Object.entries(netByWallet)) {
    if (amt > 0) positiveOnly[wid] = amt;
  }
  return positiveOnly;
}

export interface WalletReconciliationPlan {
  hasChanges: boolean;
  walletBalanceUpdates: Record<string, number>;
  bankSavingIdsToMarkExisting: string[];
  flexibleEntriesToMarkExisting: Record<string, string[]>; // fundId -> entryIds
  goldAssetIdsToMarkExisting: string[];
}

type AssetOutflow =
  | {
      kind: "bank_saving";
      id: string;
      walletId: string;
      amount: number;
      createdAt: string;
    }
  | {
      kind: "flexible_entry";
      fundId: string;
      entryId: string;
      walletId: string;
      amount: number;
      createdAt: string;
    }
  | {
      kind: "gold_asset";
      id: string;
      walletId: string;
      amount: number;
      createdAt: string;
    };

/**
 * Tự động đối soát số dư chuẩn của toàn bộ Ví thường dựa trên:
 *   initialBalance + luồng giao dịch (Thu / Chi / Chuyển khoản) + luồng gốc Tiết kiệm / Túi Thần Tài / Vàng.
 * - Nếu có dữ liệu cũ bị lệch (ví dụ xóa/sửa tiết kiệm hoặc vàng chưa hoàn ví) -> tự khớp lại số dư chuẩn.
 * - Nếu có khoản Tiết kiệm / Túi Thần Tài / Vàng cũ lỡ lưu isExisting=false vượt quá số dư ví làm ví âm ->
 *   tự chuyển khoản đó sang isExisting=true (tài sản có sẵn, không trừ ví) và giữ số dư ví >= 0.
 */
export function computeWalletReconciliationPlan(
  data: Pick<
    FinanceData,
    "wallets" | "transactions" | "bankSavings" | "flexibleSavings" | "goldAssets"
  >,
): WalletReconciliationPlan {
  const walletTypeMap = new Map<string, WalletType>(
    data.wallets.map((w) => [w.id, w.type]),
  );

  const baseBalance: Record<string, number> = {};
  for (const w of data.wallets) {
    if (w.type !== "credit") {
      baseBalance[w.id] = Math.max(0, Math.round(w.initialBalance ?? 0));
    }
  }

  // 1. Cộng/trừ toàn bộ giao dịch trong Sổ giao dịch
  for (const tx of data.transactions) {
    const deltas = computeWalletBalanceDeltas(tx, walletTypeMap);
    for (const [wid, delta] of Object.entries(deltas)) {
      if (wid in baseBalance) {
        baseBalance[wid] += delta;
      }
    }
  }

  // 2. Cộng tiền gốc hoàn về ví từ Sổ tiết kiệm đã tất toán & Rút gốc quỹ sinh lời
  for (const s of data.bankSavings) {
    if (s.status === "settled") {
      const settledTx = data.transactions.find(
        (t) => t.sourceRef?.kind === "bank_saving" && t.sourceRef?.id === s.id,
      );
      const targetWid =
        s.settledWalletId ?? settledTx?.walletId ?? s.sourceWalletId ?? null;
      if (targetWid && targetWid in baseBalance) {
        baseBalance[targetWid] += Math.max(0, Math.round(s.principal));
      }
    }
  }

  for (const f of data.flexibleSavings) {
    for (const entry of f.entries ?? []) {
      if (
        entry.type === "withdraw" &&
        entry.linkedWalletId &&
        entry.linkedWalletId in baseBalance
      ) {
        baseBalance[entry.linkedWalletId] += Math.max(
          0,
          Math.round(entry.amount),
        );
      }
    }
  }

  // 3. Gom các khoản trích tiền từ ví thường sang Tiết kiệm / Túi Thần Tài / Vàng (!isExisting)
  const outflowsByWallet: Record<string, AssetOutflow[]> = {};
  const pushOutflow = (o: AssetOutflow) => {
    if (o.amount <= 0 || !(o.walletId in baseBalance)) return;
    if (!outflowsByWallet[o.walletId]) outflowsByWallet[o.walletId] = [];
    outflowsByWallet[o.walletId].push(o);
  };

  for (const s of data.bankSavings) {
    if (!s.isExisting && s.sourceWalletId) {
      pushOutflow({
        kind: "bank_saving",
        id: s.id,
        walletId: s.sourceWalletId,
        amount: Math.max(0, Math.round(s.principal)),
        createdAt: s.createdAt,
      });
    }
  }

  for (const f of data.flexibleSavings) {
    for (const entry of f.entries ?? []) {
      if (
        entry.type === "deposit" &&
        !entry.isExisting &&
        entry.linkedWalletId
      ) {
        pushOutflow({
          kind: "flexible_entry",
          fundId: f.id,
          entryId: entry.id,
          walletId: entry.linkedWalletId,
          amount: Math.max(0, Math.round(entry.amount)),
          createdAt: entry.createdAt,
        });
      }
    }
  }

  for (const g of data.goldAssets) {
    if (!g.isExisting && g.sourceWalletId && (g.costBasis ?? 0) > 0) {
      pushOutflow({
        kind: "gold_asset",
        id: g.id,
        walletId: g.sourceWalletId,
        amount: Math.max(0, Math.round(g.costBasis!)),
        createdAt: g.createdAt,
      });
    }
  }

  const walletBalanceUpdates: Record<string, number> = {};
  const bankSavingIdsToMarkExisting: string[] = [];
  const flexibleEntriesToMarkExisting: Record<string, string[]> = {};
  const goldAssetIdsToMarkExisting: string[] = [];

  for (const w of data.wallets) {
    if (w.type === "credit") continue;
    let running = baseBalance[w.id] ?? 0;
    const outflows = (outflowsByWallet[w.id] ?? [])
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    for (const o of outflows) {
      if (running >= o.amount) {
        running -= o.amount;
      } else {
        // Khoản trích vượt quá số dư ví thường -> chuyển thành tài sản có sẵn (không trừ ví)
        if (o.kind === "bank_saving") {
          bankSavingIdsToMarkExisting.push(o.id);
        } else if (o.kind === "flexible_entry") {
          if (!flexibleEntriesToMarkExisting[o.fundId]) {
            flexibleEntriesToMarkExisting[o.fundId] = [];
          }
          flexibleEntriesToMarkExisting[o.fundId].push(o.entryId);
        } else if (o.kind === "gold_asset") {
          goldAssetIdsToMarkExisting.push(o.id);
        }
      }
    }

    const canonical = Math.max(0, Math.round(running));
    if (Math.round(w.balance) !== canonical) {
      walletBalanceUpdates[w.id] = canonical;
    }
  }

  const hasChanges =
    Object.keys(walletBalanceUpdates).length > 0 ||
    bankSavingIdsToMarkExisting.length > 0 ||
    Object.keys(flexibleEntriesToMarkExisting).length > 0 ||
    goldAssetIdsToMarkExisting.length > 0;

  return {
    hasChanges,
    walletBalanceUpdates,
    bankSavingIdsToMarkExisting,
    flexibleEntriesToMarkExisting,
    goldAssetIdsToMarkExisting,
  };
}

export function applyWalletReconciliationPlan<
  T extends Pick<
    FinanceData,
    "wallets" | "bankSavings" | "flexibleSavings" | "goldAssets"
  >,
>(data: T, plan: WalletReconciliationPlan): T {
  if (!plan.hasChanges) return data;

  const bankExistingSet = new Set(plan.bankSavingIdsToMarkExisting);
  const goldExistingSet = new Set(plan.goldAssetIdsToMarkExisting);

  const wallets: Wallet[] = data.wallets.map((w) =>
    w.id in plan.walletBalanceUpdates
      ? { ...w, balance: plan.walletBalanceUpdates[w.id] }
      : w,
  );

  const bankSavings: BankSaving[] = data.bankSavings.map((s) =>
    bankExistingSet.has(s.id)
      ? { ...s, isExisting: true, sourceWalletId: null }
      : s,
  );

  const flexibleSavings: FlexibleSaving[] = data.flexibleSavings.map((f) => {
    const entryIds = plan.flexibleEntriesToMarkExisting[f.id];
    if (!entryIds || entryIds.length === 0) return f;
    const entrySet = new Set(entryIds);
    return {
      ...f,
      entries: (f.entries ?? []).map((e) =>
        entrySet.has(e.id)
          ? { ...e, isExisting: true, linkedWalletId: null }
          : e,
      ),
    };
  });

  const goldAssets: GoldAsset[] = data.goldAssets.map((g) =>
    goldExistingSet.has(g.id)
      ? { ...g, isExisting: true, sourceWalletId: null }
      : g,
  );

  return {
    ...data,
    wallets,
    bankSavings,
    flexibleSavings,
    goldAssets,
  };
}
