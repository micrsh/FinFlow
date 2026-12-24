import type { Transaction, WalletType } from "../types/finance";

/**
 * Tính thay đổi (delta) số dư cho các ví liên quan đến 1 giao dịch.
 * Quy ước nhất quán:
 * - Ví thường (cash/bank/ewallet): balance = tiền hiện có (+)
 * - Thẻ tín dụng (credit): balance = dư nợ hiện tại (+)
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
