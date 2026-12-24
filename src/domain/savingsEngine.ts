import type { BankSaving, FlexibleSaving } from "../types/finance";
import { addDays, diffDays, toLocalDateString } from "./format";

export interface BankSavingComputed {
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  dailyInterest: number;
  accruedInterest: number;
  expectedMaturityInterest: number;
  currentTotalValue: number;
  progressPercent: number;
  isMatured: boolean;
}

/**
 * Tính tiến độ lãi theo ngày chuẩn ngân hàng Việt Nam (365 ngày/năm).
 */
export function calculateBankSavingStatus(
  saving: BankSaving,
  todayStr: string = toLocalDateString(),
): BankSavingComputed {
  const totalDays = Math.max(1, diffDays(saving.startDate, saving.maturityDate));
  const rawElapsed = diffDays(saving.startDate, todayStr);
  const elapsedDays = Math.min(totalDays, Math.max(0, rawElapsed));
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  const dailyInterest = Math.floor(
    (saving.principal * (saving.annualRate / 100)) / 365,
  );
  const accruedInterest = Math.floor(
    (saving.principal * (saving.annualRate / 100) * elapsedDays) / 365,
  );
  const expectedMaturityInterest = Math.floor(
    (saving.principal * (saving.annualRate / 100) * totalDays) / 365,
  );

  const currentTotalValue =
    saving.status === "settled" ? 0 : saving.principal + accruedInterest;
  const progressPercent = Math.min(
    100,
    Math.round((elapsedDays / totalDays) * 100),
  );
  const isMatured =
    saving.status === "active" && todayStr >= saving.maturityDate;

  return {
    totalDays,
    elapsedDays,
    remainingDays,
    dailyInterest,
    accruedInterest,
    expectedMaturityInterest,
    currentTotalValue,
    progressPercent,
    isMatured,
  };
}

/**
 * Tính lãi tất toán trước hạn theo lãi suất không kỳ hạn (%/năm).
 */
export function calculateEarlyWithdrawalInterest(
  principal: number,
  nonTermAnnualRate: number,
  startDate: string,
  settleDate: string,
): number {
  const elapsed = Math.max(0, diffDays(startDate, settleDate));
  return Math.floor((principal * (nonTermAnnualRate / 100) * elapsed) / 365);
}

export interface FlexibleDailyPoint {
  date: string;
  balance: number;
  dailyInterest: number;
  cumulativeInterest: number;
}

export interface FlexibleSavingComputed {
  currentBalance: number;
  earningBalance: number;
  pendingBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalInterestWithdrawn: number;
  netPrincipal: number;
  totalAccruedInterest: number;
  totalBonusInterest: number;
  todayInterest: number;
  todayBonus: number;
  /** Lãi dự kiến/ngày trên toàn bộ số dư hiện tại (kể cả phần đang chờ T+delay) */
  estimatedDailyInterest: number;
  currentRate: number;
  lastReconcileDiff: number;
  recentPoints: FlexibleDailyPoint[];
}

function getRateForDate(
  sortedRates: { effectiveDate: string; annualRate: number }[],
  dateStr: string,
): number {
  if (sortedRates.length === 0) return 0;
  let rate = sortedRates[0].annualRate;
  for (const item of sortedRates) {
    if (item.effectiveDate <= dateStr) {
      rate = item.annualRate;
    } else {
      break;
    }
  }
  return rate;
}

/**
 * Mô phỏng lãi kép nhập gốc từng ngày cho Túi Thần Tài (MoMo) và các quỹ sinh lời ngày.
 * - Hỗ trợ lịch sử thay đổi lãi suất theo giai đoạn (rateHistory)
 * - Hỗ trợ hạn mức tối đa hưởng lãi (interestCap)
 * - Hỗ trợ độ trễ tính lãi tiền mới nạp (interestDelayDays, mặc định T+1).
 *   Riêng khoản nạp có sẵn (isExisting = true) sẽ tính lãi ngay không chờ trễ.
 * - Hỗ trợ đối soát số dư thực tế (reconcile) để khớp từng đồng với app thực tế.
 */
export function simulateFlexibleSaving(
  fund: FlexibleSaving,
  todayStr: string = toLocalDateString(),
): FlexibleSavingComputed {
  const sortedRates = [...(fund.rateHistory ?? [])].sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate),
  );
  const currentRate = getRateForDate(sortedRates, todayStr);
  const entries = fund.entries ?? [];

  if (entries.length === 0) {
    return {
      currentBalance: 0,
      earningBalance: 0,
      pendingBalance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      totalInterestWithdrawn: 0,
      netPrincipal: 0,
      totalAccruedInterest: 0,
      totalBonusInterest: 0,
      todayInterest: 0,
      todayBonus: 0,
      estimatedDailyInterest: 0,
      currentRate,
      lastReconcileDiff: 0,
      recentPoints: [],
    };
  }

  const sortedEntries = [...entries].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const startDate = sortedEntries[0].date;
  const endDate = todayStr >= startDate ? todayStr : startDate;

  const entriesByDate = new Map<string, typeof sortedEntries>();
  for (const e of sortedEntries) {
    const list = entriesByDate.get(e.date) ?? [];
    list.push(e);
    entriesByDate.set(e.date, list);
  }

  let earningBalance = 0;
  let pendingTranches: { readyDate: string; amount: number }[] = [];
  let totalDeposited = 0;
  let totalWithdrawn = 0;
  let totalInterestWithdrawn = 0;
  let totalAccruedInterest = 0;
  let totalBonusInterest = 0;
  let todayInterest = 0;
  let todayBonus = 0;
  let lastReconcileDiff = 0;

  const delayDays = Math.max(0, Math.round(fund.interestDelayDays ?? 1));
  const cap =
    fund.interestCap != null && fund.interestCap > 0 ? fund.interestCap : null;
  const allPoints: FlexibleDailyPoint[] = [];

  const totalSimDays = diffDays(startDate, endDate);

  for (let step = 0; step <= totalSimDays; step += 1) {
    const dayStr = addDays(startDate, step);

    // 1. Chuyển các khoản nạp đã hết thời gian chờ T+delay sang số dư sinh lời
    const stillPending: { readyDate: string; amount: number }[] = [];
    for (const tranche of pendingTranches) {
      if (tranche.readyDate <= dayStr) {
        earningBalance += tranche.amount;
      } else {
        stillPending.push(tranche);
      }
    }
    pendingTranches = stillPending;

    // 2. Xử lý các giao dịch nạp / rút trong ngày
    const dayEntries = entriesByDate.get(dayStr) ?? [];
    for (const entry of dayEntries) {
      if (entry.type === "deposit") {
        const amt = Math.max(0, Math.round(entry.amount));
        totalDeposited += amt;
        // Số dư có sẵn từ trước (isExisting) bắt đầu sinh lời ngay, không chờ T+delay
        if (delayDays === 0 || entry.isExisting) {
          earningBalance += amt;
        } else {
          pendingTranches.push({
            readyDate: addDays(dayStr, delayDays),
            amount: amt,
          });
        }
      } else if (
        entry.type === "withdraw" ||
        entry.type === "interest_withdraw"
      ) {
        let toDeduct = Math.max(0, Math.round(entry.amount));
        if (entry.type === "withdraw") {
          totalWithdrawn += toDeduct;
        } else {
          totalInterestWithdrawn += toDeduct;
        }
        const fromEarning = Math.min(earningBalance, toDeduct);
        earningBalance -= fromEarning;
        toDeduct -= fromEarning;
        while (toDeduct > 0 && pendingTranches.length > 0) {
          const head = pendingTranches[0];
          const take = Math.min(head.amount, toDeduct);
          head.amount -= take;
          toDeduct -= take;
          if (head.amount === 0) pendingTranches.shift();
        }
      }
    }

    // 3. Tính lãi ngày & nhập gốc (lãi kép theo ngày)
    const rate = getRateForDate(sortedRates, dayStr);
    const eligible =
      cap != null ? Math.min(earningBalance, cap) : earningBalance;
    const dailyInterest =
      eligible > 0 && rate > 0
        ? Math.floor((eligible * (rate / 100)) / 365)
        : 0;

    earningBalance += dailyInterest;
    totalAccruedInterest += dailyInterest;
    if (dayStr === todayStr) {
      todayInterest = dailyInterest;
    }

    // 4. Xử lý tiền thưởng ngày (vd x2 tiền lời MoMo) & đối soát số dư thực tế
    for (const entry of dayEntries) {
      if (entry.type === "bonus") {
        const bonusAmt = Math.max(0, Math.round(entry.amount));
        earningBalance += bonusAmt;
        totalBonusInterest += bonusAmt;
        totalAccruedInterest += bonusAmt;
        if (dayStr === todayStr) {
          todayBonus += bonusAmt;
        }
      } else if (entry.type === "reconcile") {
        const pendingSum = pendingTranches.reduce((s, t) => s + t.amount, 0);
        const simulatedTotal = earningBalance + pendingSum;
        const target = Math.max(0, Math.round(entry.amount));
        const diff = target - simulatedTotal;
        lastReconcileDiff = diff;
        totalAccruedInterest += diff;
        if (target >= pendingSum) {
          earningBalance = target - pendingSum;
        } else {
          earningBalance = target;
          pendingTranches = [];
        }
      }
    }

    const pendingSumEnd = pendingTranches.reduce((s, t) => s + t.amount, 0);
    allPoints.push({
      date: dayStr,
      balance: earningBalance + pendingSumEnd,
      dailyInterest,
      cumulativeInterest: totalAccruedInterest,
    });
  }

  const pendingBalance = pendingTranches.reduce((s, t) => s + t.amount, 0);
  const currentBalance = earningBalance + pendingBalance;
  const netPrincipal = Math.max(0, totalDeposited - totalWithdrawn);
  const eligibleFull =
    cap != null ? Math.min(currentBalance, cap) : currentBalance;
  const estimatedDailyInterest =
    eligibleFull > 0 && currentRate > 0
      ? Math.floor((eligibleFull * (currentRate / 100)) / 365)
      : 0;

  return {
    currentBalance,
    earningBalance,
    pendingBalance,
    totalDeposited,
    totalWithdrawn,
    totalInterestWithdrawn,
    netPrincipal,
    totalAccruedInterest,
    totalBonusInterest,
    todayInterest,
    todayBonus,
    estimatedDailyInterest,
    currentRate,
    lastReconcileDiff,
    recentPoints: allPoints.slice(-30),
  };
}
