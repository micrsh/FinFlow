import type { Transaction, Wallet } from "../types/finance";
import { addDays, diffDays, toLocalDateString } from "./format";

export const CREDIT_CARD_REMINDER_DAYS = [5, 3, 1, 0] as const;

export interface CreditCardSummary {
  creditLimit: number;
  currentDebt: number;
  availableLimit: number;
  utilizationPercent: number;

  // Kỳ sao kê vừa chốt (đang chờ thanh toán)
  closedCycleStart: string;
  closedCycleEnd: string;
  closedDueDate: string;
  daysUntilDue: number;
  autoStatementAmount: number;
  statementAmount: number;
  isStatementOverridden: boolean;
  paidAfterStatement: number;
  remainingStatementDue: number;
  isPaidInFull: boolean;
  isDueSoon: boolean; // remainingStatementDue > 0 && 0 <= daysUntilDue <= 5
  isOverdue: boolean; // remainingStatementDue > 0 && daysUntilDue < 0
  shouldPushNotify: boolean; // remainingStatementDue > 0 && daysUntilDue in [5, 3, 1, 0]

  // Kỳ sao kê mới (chưa lên sao kê)
  unbilledCycleStart: string;
  unbilledCycleEnd: string;
  unbilledSpending: number;
}

function makeSafeDate(year: number, monthIndex: number, day: number): string {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const clamped = Math.min(Math.max(1, day), daysInMonth);
  return toLocalDateString(new Date(year, monthIndex, clamped, 12, 0, 0));
}

/**
 * Tính đầy đủ:
 * 1) Kỳ sao kê vừa chốt (ngày 1..31, tự quy về cuối tháng với tháng 2/4/6/9/11),
 *    số chốt sao kê (tự động hoặc khớp tay), đã thanh toán, còn cần thanh toán & trạng thái nhắc hạn.
 * 2) Kỳ chi tiêu mới chưa lên sao kê.
 */
export function getCreditCardSummary(
  wallet: Wallet,
  transactions: Transaction[],
  todayStr: string = toLocalDateString(),
): CreditCardSummary {
  const creditLimit = Math.max(0, wallet.creditLimit ?? 0);
  const currentDebt = Math.max(0, wallet.balance);
  const availableLimit = Math.max(0, creditLimit - currentDebt);
  const utilizationPercent =
    creditLimit > 0
      ? Math.min(100, Math.round((currentDebt / creditLimit) * 100))
      : 0;

  const statementDay = Math.min(31, Math.max(1, Math.round(wallet.statementDay ?? 20)));
  const dueDay = Math.min(31, Math.max(1, Math.round(wallet.dueDay ?? 5)));

  const [year, month] = todayStr.split("-").map(Number);
  const monthIdx = month - 1;

  const statementDateThisMonth = makeSafeDate(year, monthIdx, statementDay);

  let closedCycleEnd: string;
  let prevStatementBeforeClosed: string;
  let unbilledCycleEnd: string;

  if (todayStr >= statementDateThisMonth) {
    closedCycleEnd = statementDateThisMonth;
    prevStatementBeforeClosed = makeSafeDate(year, monthIdx - 1, statementDay);
    unbilledCycleEnd = makeSafeDate(year, monthIdx + 1, statementDay);
  } else {
    closedCycleEnd = makeSafeDate(year, monthIdx - 1, statementDay);
    prevStatementBeforeClosed = makeSafeDate(year, monthIdx - 2, statementDay);
    unbilledCycleEnd = statementDateThisMonth;
  }

  const closedCycleStart = addDays(prevStatementBeforeClosed, 1);
  const unbilledCycleStart = addDays(closedCycleEnd, 1);

  // Ngày đến hạn của kỳ sao kê vừa chốt:
  // - dueDay > statementDay -> cùng tháng với ngày chốt (vd chốt ngày 5 -> hạn ngày 31 cùng tháng)
  // - dueDay <= statementDay -> tháng kế tiếp (vd chốt ngày 20 -> hạn ngày 5 tháng sau)
  const [cY, cM] = closedCycleEnd.split("-").map(Number);
  const cMonthIdx = cM - 1;
  const dueMonthIdx = dueDay > statementDay ? cMonthIdx : cMonthIdx + 1;
  const closedDueDate = makeSafeDate(cY, dueMonthIdx, dueDay);
  const daysUntilDue = diffDays(todayStr, closedDueDate);

  let closedExpenses = 0;
  let closedRefunds = 0;
  let paidAfterStatement = 0;
  let unbilledSpending = 0;

  for (const tx of transactions) {
    if (tx.type === "expense" && tx.walletId === wallet.id) {
      if (tx.date >= closedCycleStart && tx.date <= closedCycleEnd) {
        closedExpenses += tx.amount;
      } else if (tx.date >= unbilledCycleStart && tx.date <= unbilledCycleEnd) {
        unbilledSpending += tx.amount;
      }
    } else if (tx.type === "income" && tx.walletId === wallet.id) {
      if (tx.date >= closedCycleStart && tx.date <= closedCycleEnd) {
        closedRefunds += tx.amount;
      }
    } else if (tx.type === "transfer" && tx.toWalletId === wallet.id) {
      if (tx.date > closedCycleEnd && tx.date <= todayStr) {
        paidAfterStatement += tx.amount;
      }
    }
  }

  const autoStatementAmount = Math.max(0, closedExpenses - closedRefunds);
  const manualOverride = wallet.statementOverrides?.[closedCycleEnd];
  const isStatementOverridden =
    manualOverride != null && Number.isFinite(manualOverride);
  const statementAmount = isStatementOverridden
    ? Math.max(0, Math.round(manualOverride))
    : autoStatementAmount;

  const rawRemaining = Math.max(0, statementAmount - paidAfterStatement);
  const remainingStatementDue = isStatementOverridden
    ? rawRemaining
    : Math.max(0, Math.min(currentDebt, rawRemaining));

  const isPaidInFull = statementAmount > 0 && remainingStatementDue === 0;
  const isDueSoon =
    remainingStatementDue > 0 && daysUntilDue >= 0 && daysUntilDue <= 5;
  const isOverdue = remainingStatementDue > 0 && daysUntilDue < 0;
  const shouldPushNotify =
    remainingStatementDue > 0 &&
    (CREDIT_CARD_REMINDER_DAYS as readonly number[]).includes(daysUntilDue);

  return {
    creditLimit,
    currentDebt,
    availableLimit,
    utilizationPercent,
    closedCycleStart,
    closedCycleEnd,
    closedDueDate,
    daysUntilDue,
    autoStatementAmount,
    statementAmount,
    isStatementOverridden,
    paidAfterStatement,
    remainingStatementDue,
    isPaidInFull,
    isDueSoon,
    isOverdue,
    shouldPushNotify,
    unbilledCycleStart,
    unbilledCycleEnd,
    unbilledSpending,
  };
}
