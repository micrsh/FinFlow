import { JARS_CONFIG, JARS_ORDER } from "../constants/jars";
import type { JarBalances, JarId, Transaction } from "../types/finance";

export function createEmptyJarBalances(): JarBalances {
  return {
    NEC: 0,
    LTSS: 0,
    EDU: 0,
    PLAY: 0,
    FFA: 0,
    GIVE: 0,
  };
}

/**
 * Chia 1 số tiền nguyên dương (VNĐ) vào 6 chiếc hũ theo tỷ lệ chuẩn 55/10/10/10/10/5.
 * Phần dư làm tròn VNĐ cộng vào hũ NEC để tổng 6 hũ khớp chính xác 100%.
 */
export function splitAmountIntoJars(amount: number): JarBalances {
  const intAmount = Math.round(amount);
  const result = createEmptyJarBalances();
  if (intAmount <= 0) return result;

  let distributed = 0;
  for (const jarId of JARS_ORDER) {
    const share = Math.floor((intAmount * JARS_CONFIG[jarId].ratio) / 100);
    result[jarId] = share;
    distributed += share;
  }

  const remainder = intAmount - distributed;
  result.NEC += remainder;
  return result;
}

export function computeTransactionJarDelta(
  tx: Pick<Transaction, "type" | "amount" | "jarId" | "jarSplit">,
): JarBalances {
  const delta = createEmptyJarBalances();
  if (tx.type === "income") {
    const split = tx.jarSplit ?? splitAmountIntoJars(tx.amount);
    for (const jarId of JARS_ORDER) {
      delta[jarId] = split[jarId] ?? 0;
    }
  } else if (tx.type === "expense" && tx.jarId) {
    delta[tx.jarId] = -Math.round(tx.amount);
  }
  return delta;
}

export function invertJarDelta(delta: JarBalances): JarBalances {
  const inverted = createEmptyJarBalances();
  for (const jarId of JARS_ORDER) {
    inverted[jarId] = -(delta[jarId] ?? 0);
  }
  return inverted;
}

export function applyJarDelta(
  current: JarBalances,
  delta: Partial<JarBalances>,
): JarBalances {
  const next = createEmptyJarBalances();
  for (const jarId of JARS_ORDER) {
    next[jarId] = Math.round((current[jarId] ?? 0) + (delta[jarId] ?? 0));
  }
  return next;
}

export function sumJarBalances(balances: JarBalances): number {
  return JARS_ORDER.reduce((sum, id: JarId) => sum + (balances[id] ?? 0), 0);
}

/**
 * Tính chênh lệch 6 hũ khi người dùng cập nhật Số dư ban đầu của ví thường
 * (hoàn tác phần chia của oldInitial rồi áp dụng phần chia của newInitial để không lệch 1 đồng làm tròn).
 */
export function computeInitialBalanceJarDelta(
  oldInitial: number,
  newInitial: number,
): JarBalances {
  const oldSplit =
    oldInitial > 0 ? splitAmountIntoJars(oldInitial) : createEmptyJarBalances();
  const newSplit =
    newInitial > 0 ? splitAmountIntoJars(newInitial) : createEmptyJarBalances();
  return applyJarDelta(invertJarDelta(oldSplit), newSplit);
}
