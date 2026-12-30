import type {
  BankSaving,
  Category,
  FlexibleSaving,
  GoldAsset,
  GoldMarketPrices,
  Transaction,
  TransactionFilters,
  Wallet,
} from "../types/finance";
import { addMonths, formatMonthLabelVi, toLocalDateString } from "./format";
import { computeGoldPortfolioSummary } from "./goldEngine";
import { calculateBankSavingStatus, simulateFlexibleSaving } from "./savingsEngine";

export interface NetWorthSummary {
  normalWalletsTotal: number;
  creditCardDebtTotal: number;
  bankSavingsTotal: number;
  bankSavingsAccruedInterest: number;
  flexibleSavingsTotal: number;
  flexibleSavingsAccruedInterest: number;
  goldAssetsTotal: number;
  totalSavingsAccruedInterest: number;
  netWorth: number;
}

export function computeNetWorth(
  wallets: Wallet[],
  bankSavings: BankSaving[],
  flexibleSavings: FlexibleSaving[],
  todayStr: string = toLocalDateString(),
  goldAssets: GoldAsset[] = [],
  goldMarketPrices?: Partial<GoldMarketPrices>,
): NetWorthSummary {
  let normalWalletsTotal = 0;
  let creditCardDebtTotal = 0;

  for (const w of wallets) {
    if (w.isArchived) continue;
    if (w.type === "credit") {
      creditCardDebtTotal += Math.max(0, w.balance);
    } else {
      normalWalletsTotal += Math.max(0, w.balance);
    }
  }

  let bankSavingsTotal = 0;
  let bankSavingsAccruedInterest = 0;
  for (const s of bankSavings) {
    if (s.status !== "active") continue;
    const status = calculateBankSavingStatus(s, todayStr);
    bankSavingsTotal += status.currentTotalValue;
    bankSavingsAccruedInterest += status.accruedInterest;
  }

  let flexibleSavingsTotal = 0;
  let flexibleSavingsAccruedInterest = 0;
  for (const f of flexibleSavings) {
    const sim = simulateFlexibleSaving(f, todayStr);
    flexibleSavingsTotal += sim.currentBalance;
    flexibleSavingsAccruedInterest += sim.totalAccruedInterest;
  }

  const goldSummary = computeGoldPortfolioSummary(goldAssets, goldMarketPrices);
  const goldAssetsTotal = goldSummary.totalNetWorthValue;

  const totalSavingsAccruedInterest =
    bankSavingsAccruedInterest + flexibleSavingsAccruedInterest;
  const netWorth =
    normalWalletsTotal +
    bankSavingsTotal +
    flexibleSavingsTotal +
    goldAssetsTotal -
    creditCardDebtTotal;

  return {
    normalWalletsTotal,
    creditCardDebtTotal,
    bankSavingsTotal,
    bankSavingsAccruedInterest,
    flexibleSavingsTotal,
    flexibleSavingsAccruedInterest,
    goldAssetsTotal,
    totalSavingsAccruedInterest,
    netWorth,
  };
}

export interface CategoryBreakdownChild {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percentOfParent: number;
  count: number;
}

export interface CategoryBreakdownItem {
  parentId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percent: number;
  count: number;
  children: CategoryBreakdownChild[];
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  monthKey: string,
  txType: "expense" | "income" = "expense",
): { total: number; items: CategoryBreakdownItem[] } {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const filtered = transactions.filter(
    (tx) => tx.type === txType && tx.monthKey === monthKey,
  );

  const parentAgg = new Map<
    string,
    {
      parent: Category | null;
      amount: number;
      count: number;
      childrenMap: Map<string, { cat: Category | null; amount: number; count: number }>;
    }
  >();

  let total = 0;

  for (const tx of filtered) {
    total += tx.amount;
    const cat = tx.categoryId ? catMap.get(tx.categoryId) ?? null : null;
    const parentCat = cat?.parentId ? catMap.get(cat.parentId) ?? cat : cat;
    const parentKey = parentCat?.id ?? "uncategorized";

    let group = parentAgg.get(parentKey);
    if (!group) {
      group = {
        parent: parentCat,
        amount: 0,
        count: 0,
        childrenMap: new Map(),
      };
      parentAgg.set(parentKey, group);
    }
    group.amount += tx.amount;
    group.count += 1;

    const childKey = cat?.id ?? "uncategorized";
    const existingChild = group.childrenMap.get(childKey);
    if (existingChild) {
      existingChild.amount += tx.amount;
      existingChild.count += 1;
    } else {
      group.childrenMap.set(childKey, { cat, amount: tx.amount, count: 1 });
    }
  }

  const items: CategoryBreakdownItem[] = Array.from(parentAgg.entries())
    .map(([parentId, group]) => {
      const children: CategoryBreakdownChild[] = Array.from(
        group.childrenMap.entries(),
      )
        .map(([childId, c]) => ({
          categoryId: childId,
          name: c.cat?.name ?? "Chưa phân loại",
          icon: c.cat?.icon ?? "📌",
          color: c.cat?.color ?? "#64748b",
          amount: c.amount,
          percentOfParent:
            group.amount > 0 ? Math.round((c.amount / group.amount) * 100) : 0,
          count: c.count,
        }))
        .sort((a, b) => b.amount - a.amount);

      return {
        parentId,
        name: group.parent?.name ?? "Chưa phân loại",
        icon: group.parent?.icon ?? "📌",
        color: group.parent?.color ?? "#64748b",
        amount: group.amount,
        percent: total > 0 ? Math.round((group.amount / total) * 1000) / 10 : 0,
        count: group.count,
        children,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return { total, items };
}

export interface MonthlyComparisonPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function computeMonthlyComparison(
  transactions: Transaction[],
  endMonthKey: string,
  monthsCount: 6 | 12 = 6,
): MonthlyComparisonPoint[] {
  const keys: string[] = [];
  const endDateStr = `${endMonthKey}-01`;
  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    keys.push(addMonths(endDateStr, -i).slice(0, 7));
  }

  const buckets = new Map<string, { income: number; expense: number }>();
  for (const k of keys) {
    buckets.set(k, { income: 0, expense: 0 });
  }

  for (const tx of transactions) {
    const bucket = buckets.get(tx.monthKey);
    if (!bucket) continue;
    if (tx.type === "income") bucket.income += tx.amount;
    else if (tx.type === "expense") bucket.expense += tx.amount;
  }

  return keys.map((monthKey) => {
    const b = buckets.get(monthKey)!;
    return {
      monthKey,
      label: formatMonthLabelVi(monthKey),
      income: b.income,
      expense: b.expense,
      net: b.income - b.expense,
    };
  });
}

function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export function filterTransactions(
  transactions: Transaction[],
  categories: Category[],
  wallets: Wallet[],
  filters: TransactionFilters,
): Transaction[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  // Nếu chọn danh mục Cha, tự động bao gồm mọi danh mục Con
  let allowedCategoryIds: Set<string> | null = null;
  if (filters.categoryId && filters.categoryId !== "all") {
    allowedCategoryIds = new Set([filters.categoryId]);
    for (const c of categories) {
      if (c.parentId === filters.categoryId) {
        allowedCategoryIds.add(c.id);
      }
    }
  }

  const kw = filters.keyword?.trim() ? normalizeSearch(filters.keyword.trim()) : "";

  return transactions
    .filter((tx) => {
      if (filters.startDate && tx.date < filters.startDate) return false;
      if (filters.endDate && tx.date > filters.endDate) return false;
      if (filters.type && filters.type !== "all" && tx.type !== filters.type) {
        return false;
      }
      if (filters.walletId && filters.walletId !== "all") {
        if (tx.walletId !== filters.walletId && tx.toWalletId !== filters.walletId) {
          return false;
        }
      }
      if (allowedCategoryIds) {
        if (!tx.categoryId || !allowedCategoryIds.has(tx.categoryId)) return false;
      }
      if (kw) {
        const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name ?? "" : "";
        const wName = walletMap.get(tx.walletId)?.name ?? "";
        const toWName = tx.toWalletId ? walletMap.get(tx.toWalletId)?.name ?? "" : "";
        const haystack = normalizeSearch(`${tx.note} ${catName} ${wName} ${toWName}`);
        if (!haystack.includes(kw)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date);
      if (byDate !== 0) return byDate;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export interface YearlySalaryMonthPoint {
  month: number;
  monthKey: string;
  label: string;
  salary: number;
  otherIncome: number;
  totalIncome: number;
}

export interface YearlySalaryReport {
  year: number;
  totalSalary: number;
  totalOtherIncome: number;
  totalIncome: number;
  activeMonthsCount: number;
  averageMonthlyIncome: number;
  averageMonthlySalary: number;
  highestMonth: YearlySalaryMonthPoint | null;
  months: YearlySalaryMonthPoint[];
}

/**
 * Tổng kết tiền lương & tổng thu nhập 12 tháng (T1 -> T12) trong một năm.
 */
export function computeYearlySalaryReport(
  transactions: Transaction[],
  categories: Category[],
  year: number,
): YearlySalaryReport {
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const isSalaryCategory = (catId?: string | null): boolean => {
    if (!catId) return false;
    const cat = catMap.get(catId);
    if (!cat) return false;
    if (cat.id === "cat_inc_salary" || cat.parentId === "cat_inc_salary") {
      return true;
    }
    const parent = cat.parentId ? catMap.get(cat.parentId) : null;
    const combined = normalizeSearch(`${cat.name} ${parent?.name ?? ""}`);
    return combined.includes("luong") || combined.includes("thuong");
  };

  const months: YearlySalaryMonthPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    return {
      month,
      monthKey,
      label: `T${month}`,
      salary: 0,
      otherIncome: 0,
      totalIncome: 0,
    };
  });

  const yearPrefix = `${year}-`;
  for (const tx of transactions) {
    if (tx.type !== "income" || !tx.monthKey.startsWith(yearPrefix)) continue;
    const mIdx = Number(tx.monthKey.slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;
    const bucket = months[mIdx];
    if (isSalaryCategory(tx.categoryId)) {
      bucket.salary += tx.amount;
    } else {
      bucket.otherIncome += tx.amount;
    }
    bucket.totalIncome += tx.amount;
  }

  let totalSalary = 0;
  let totalOtherIncome = 0;
  let activeMonthsCount = 0;
  let highestMonth: YearlySalaryMonthPoint | null = null;

  for (const m of months) {
    totalSalary += m.salary;
    totalOtherIncome += m.otherIncome;
    if (m.totalIncome > 0) {
      activeMonthsCount += 1;
      if (!highestMonth || m.totalIncome > highestMonth.totalIncome) {
        highestMonth = m;
      }
    }
  }

  const totalIncome = totalSalary + totalOtherIncome;
  const divisor = activeMonthsCount > 0 ? activeMonthsCount : 1;

  return {
    year,
    totalSalary,
    totalOtherIncome,
    totalIncome,
    activeMonthsCount,
    averageMonthlyIncome: Math.round(totalIncome / divisor),
    averageMonthlySalary: Math.round(totalSalary / divisor),
    highestMonth,
    months,
  };
}
