import { describe, expect, it } from "vitest";
import {
  formatCommaDigits,
  formatVnd,
  parseCommaDigits,
} from "../format";
import {
  applyJarDelta,
  computeInitialBalanceJarDelta,
  computeTransactionJarDelta,
  createEmptyJarBalances,
  invertJarDelta,
  splitAmountIntoJars,
  sumJarBalances,
} from "../jarsEngine";
import { getCreditCardSummary } from "../creditCardEngine";
import {
  computeGoldPortfolioSummary,
  parseVangTodayResponse,
} from "../goldEngine";
import {
  calculateBankSavingStatus,
  calculateEarlyWithdrawalInterest,
  simulateFlexibleSaving,
} from "../savingsEngine";
import { computeWalletBalanceDeltas } from "../walletDelta";
import {
  computeCategoryBreakdown,
  computeMonthlyComparison,
  computeNetWorth,
  computeYearlySalaryReport,
  filterTransactions,
} from "../reportsEngine";
import type {
  BankSaving,
  Category,
  FlexibleSaving,
  GoldAsset,
  GoldMarketPrices,
  Transaction,
  Wallet,
  WalletType,
} from "../../types/finance";

describe("format & numeric comma input helpers", () => {
  it("formats VND cleanly", () => {
    expect(formatVnd(1500000)).toBe("1.500.000 đ");
    expect(formatVnd(-45000)).toBe("-45.000 đ");
    expect(formatVnd(200000, true)).toBe("+200.000 đ");
  });

  it("strips letters and formats thousands with commas", () => {
    expect(formatCommaDigits("50000")).toBe("50,000");
    expect(formatCommaDigits("abc100,000xyz")).toBe("100,000");
    expect(formatCommaDigits("001500000")).toBe("1,500,000");
    expect(parseCommaDigits("1,500,000")).toBe(1500000);
    expect(parseCommaDigits("abc")).toBe(0);
  });
});

describe("6 Jars Engine (55/10/10/10/10/5)", () => {
  it("splits exact integer VND with rounding remainder going to NEC", () => {
    const split = splitAmountIntoJars(10_000_000);
    expect(split).toEqual({
      NEC: 5_500_000,
      LTSS: 1_000_000,
      EDU: 1_000_000,
      PLAY: 1_000_000,
      FFA: 1_000_000,
      GIVE: 500_000,
    });
    expect(sumJarBalances(split)).toBe(10_000_000);

    const oddSplit = splitAmountIntoJars(123_457);
    expect(sumJarBalances(oddSplit)).toBe(123_457);
    expect(oddSplit.NEC).toBeGreaterThanOrEqual(Math.floor(123_457 * 0.55));
  });

  it("reverses income & expense deltas cleanly on edit/delete", () => {
    const incDelta = computeTransactionJarDelta({
      type: "income",
      amount: 10_000_000,
      jarSplit: splitAmountIntoJars(10_000_000),
    });
    const expDelta = computeTransactionJarDelta({
      type: "expense",
      amount: 150_000,
      jarId: "PLAY",
    });

    let jars = createEmptyJarBalances();
    jars = applyJarDelta(jars, incDelta);
    jars = applyJarDelta(jars, expDelta);
    expect(jars.PLAY).toBe(850_000);

    jars = applyJarDelta(jars, invertJarDelta(expDelta));
    expect(jars.PLAY).toBe(1_000_000);
  });

  it("recalculates 6 jars without rounding drift when editing wallet initialBalance", () => {
    let jars = createEmptyJarBalances();
    // Nhập số dư ban đầu lần 1: 123.457 đ
    jars = applyJarDelta(jars, computeInitialBalanceJarDelta(0, 123_457));
    expect(sumJarBalances(jars)).toBe(123_457);

    // Sửa số dư ban đầu lên 5.000.000 đ
    jars = applyJarDelta(jars, computeInitialBalanceJarDelta(123_457, 5_000_000));
    expect(jars).toEqual(splitAmountIntoJars(5_000_000));
    expect(sumJarBalances(jars)).toBe(5_000_000);

    // Đưa về 0 đ
    jars = applyJarDelta(jars, computeInitialBalanceJarDelta(5_000_000, 0));
    expect(jars).toEqual(createEmptyJarBalances());
  });
});

describe("Wallet & Credit Card accounting", () => {
  const typeMap = new Map<string, WalletType>([
    ["w_bank", "bank"],
    ["w_cash", "cash"],
    ["w_cc", "credit"],
  ]);

  it("handles credit card spending and repayment without double counting", () => {
    expect(
      computeWalletBalanceDeltas(
        { type: "expense", amount: 500_000, walletId: "w_cc" },
        typeMap,
      ),
    ).toEqual({ w_cc: 500_000 });

    expect(
      computeWalletBalanceDeltas(
        {
          type: "transfer",
          amount: 500_000,
          walletId: "w_bank",
          toWalletId: "w_cc",
        },
        typeMap,
      ),
    ).toEqual({ w_bank: -500_000, w_cc: -500_000 });
  });

  it("calculates credit card statement closing, due day up to 31, overrides & reminders", () => {
    const cc: Wallet = {
      id: "w_cc",
      name: "VIB Online Plus",
      type: "credit",
      balance: 4_000_000,
      initialBalance: 0,
      creditLimit: 30_000_000,
      statementDay: 5,
      dueDay: 31,
      color: "#0ea5e9",
      createdAt: "2026-01-01T00:00:00Z",
    };

    const txs: Transaction[] = [
      {
        id: "t_closed",
        type: "expense",
        amount: 2_500_000,
        date: "2026-11-28",
        monthKey: "2026-11",
        walletId: "w_cc",
        note: "Mua sắm kỳ trước",
        createdAt: "2026-11-28T10:00:00Z",
        updatedAt: "2026-11-28T10:00:00Z",
      },
      {
        id: "t_paid",
        type: "transfer",
        amount: 1_000_000,
        date: "2026-12-10",
        monthKey: "2026-12",
        walletId: "w_bank",
        toWalletId: "w_cc",
        note: "Trả trước 1 phần",
        createdAt: "2026-12-10T10:00:00Z",
        updatedAt: "2026-12-10T10:00:00Z",
      },
      {
        id: "t_unbilled",
        type: "expense",
        amount: 1_200_000,
        date: "2026-12-22",
        monthKey: "2026-12",
        walletId: "w_cc",
        note: "Siêu thị",
        createdAt: "2026-12-22T10:00:00Z",
        updatedAt: "2026-12-22T10:00:00Z",
      },
    ];

    const summary = getCreditCardSummary(cc, txs, "2026-12-26");
    expect(summary.availableLimit).toBe(26_000_000);
    expect(summary.closedCycleStart).toBe("2026-11-06");
    expect(summary.closedCycleEnd).toBe("2026-12-05");
    expect(summary.closedDueDate).toBe("2026-12-31");
    expect(summary.daysUntilDue).toBe(5);
    expect(summary.statementAmount).toBe(2_500_000);
    expect(summary.paidAfterStatement).toBe(1_000_000);
    expect(summary.remainingStatementDue).toBe(1_500_000);
    expect(summary.unbilledSpending).toBe(1_200_000);
    expect(summary.isDueSoon).toBe(true);
    expect(summary.shouldPushNotify).toBe(true);

    // Tháng 2 (28 ngày): hạn ngày 31 tự quy về 28/02
    const febSummary = getCreditCardSummary(cc, txs, "2027-02-20");
    expect(febSummary.closedCycleEnd).toBe("2027-02-05");
    expect(febSummary.closedDueDate).toBe("2027-02-28");

    // Khớp số sao kê thủ công & đã trả đủ -> ngừng nhắc
    const ccOverridden: Wallet = {
      ...cc,
      statementOverrides: { "2026-12-05": 1_000_000 },
    };
    const paidSummary = getCreditCardSummary(ccOverridden, txs, "2026-12-28");
    expect(paidSummary.isStatementOverridden).toBe(true);
    expect(paidSummary.remainingStatementDue).toBe(0);
    expect(paidSummary.isPaidInFull).toBe(true);
    expect(paidSummary.shouldPushNotify).toBe(false);
  });
});

describe("Bank Savings & MoMo Túi Thần Tài daily interest engines", () => {
  it("calculates bank term deposit daily accrued interest (365-day convention)", () => {
    const saving: BankSaving = {
      id: "bs_1",
      bankName: "Vietcombank",
      name: "Tiết kiệm 6 tháng",
      principal: 100_000_000,
      annualRate: 5.5,
      startDate: "2026-06-01",
      termMonths: 6,
      maturityDate: "2026-12-01",
      maturityAction: "settle",
      status: "active",
      isExisting: false,
      createdAt: "2026-06-01T00:00:00Z",
    };

    const status = calculateBankSavingStatus(saving, "2026-09-09");
    expect(status.elapsedDays).toBe(100);
    expect(status.accruedInterest).toBe(
      Math.floor((100_000_000 * 0.055 * 100) / 365),
    );
    expect(status.isMatured).toBe(false);

    const matured = calculateBankSavingStatus(saving, "2026-12-01");
    expect(matured.isMatured).toBe(true);
    expect(matured.progressPercent).toBe(100);

    expect(
      calculateEarlyWithdrawalInterest(100_000_000, 0.2, "2026-06-01", "2026-07-01"),
    ).toBe(Math.floor((100_000_000 * 0.002 * 30) / 365));
  });

  it("simulates MoMo Túi Thần Tài daily compounding with T+1 delay, cap & reconciliation", () => {
    const momo: FlexibleSaving = {
      id: "fs_momo",
      name: "Túi Thần Tài",
      provider: "MoMo",
      rateHistory: [
        { effectiveDate: "2026-12-01", annualRate: 4.0 },
        { effectiveDate: "2026-12-04", annualRate: 4.5 },
      ],
      interestCap: 100_000_000,
      interestDelayDays: 1,
      entries: [
        {
          id: "e1",
          type: "deposit",
          date: "2026-12-01",
          amount: 120_000_000,
          isExisting: false,
          createdAt: "2026-12-01T08:00:00Z",
        },
        {
          id: "e2",
          type: "reconcile",
          date: "2026-12-05",
          amount: 120_050_000,
          createdAt: "2026-12-05T18:00:00Z",
        },
      ],
      createdAt: "2026-12-01T08:00:00Z",
    };

    const day1 = simulateFlexibleSaving(momo, "2026-12-01");
    expect(day1.pendingBalance).toBe(120_000_000);
    expect(day1.todayInterest).toBe(0);
    expect(day1.estimatedDailyInterest).toBe(
      Math.floor((100_000_000 * 0.04) / 365),
    );

    const day2 = simulateFlexibleSaving(momo, "2026-12-02");
    const expectedDay2Int = Math.floor((100_000_000 * 0.04) / 365);
    expect(day2.todayInterest).toBe(expectedDay2Int);
    expect(day2.currentBalance).toBe(120_000_000 + expectedDay2Int);

    const day5 = simulateFlexibleSaving(momo, "2026-12-05");
    expect(day5.currentBalance).toBe(120_050_000);
    expect(day5.totalAccruedInterest).toBe(50_000);
  });

  it("accrues daily interest immediately for existing MoMo balance without T+1 wait", () => {
    const existingMomo: FlexibleSaving = {
      id: "fs_existing",
      name: "Túi Thần Tài",
      provider: "MoMo",
      rateHistory: [{ effectiveDate: "2026-12-24", annualRate: 4.0 }],
      interestCap: 100_000_000,
      interestDelayDays: 1,
      entries: [
        {
          id: "e1",
          type: "deposit",
          date: "2026-12-24",
          amount: 20_000_000,
          isExisting: true,
          createdAt: "2026-12-24T08:00:00Z",
        },
      ],
      createdAt: "2026-12-24T08:00:00Z",
    };

    const sim = simulateFlexibleSaving(existingMomo, "2026-12-24");
    const expectedInt = Math.floor((20_000_000 * 0.04) / 365);
    expect(sim.pendingBalance).toBe(0);
    expect(sim.todayInterest).toBe(expectedInt);
    expect(sim.totalAccruedInterest).toBe(expectedInt);
    expect(sim.currentBalance).toBe(20_000_000 + expectedInt);
  });

  it("compounds MoMo daily x2 bonus reward into balance and total accrued interest", () => {
    const momo: FlexibleSaving = {
      id: "fs_bonus",
      name: "Túi Thần Tài",
      provider: "MoMo",
      rateHistory: [{ effectiveDate: "2026-12-23", annualRate: 4.0 }],
      interestCap: 100_000_000,
      interestDelayDays: 1,
      entries: [
        {
          id: "e1",
          type: "deposit",
          date: "2026-12-23",
          amount: 20_000_000,
          isExisting: true,
          createdAt: "2026-12-23T08:00:00Z",
        },
        {
          id: "e2",
          type: "bonus",
          date: "2026-12-24",
          amount: 2_191,
          note: "Thưởng x2 tiền lời MoMo",
          createdAt: "2026-12-24T09:00:00Z",
        },
      ],
      createdAt: "2026-12-23T08:00:00Z",
    };

    const sim = simulateFlexibleSaving(momo, "2026-12-24");
    expect(sim.totalBonusInterest).toBe(2_191);
    expect(sim.todayBonus).toBe(2_191);
    expect(sim.netPrincipal).toBe(20_000_000);
    expect(sim.totalAccruedInterest).toBeGreaterThan(2_191);
    expect(sim.currentBalance).toBe(20_000_000 + sim.totalAccruedInterest);
  });
});

describe("Reports, Net Worth & Filtering", () => {
  const categories: Category[] = [
    { id: "p_food", name: "Ăn uống", type: "expense", parentId: null, jarId: "NEC", icon: "🍜", color: "#10b981", isHidden: false, sortOrder: 1 },
    { id: "c_coffee", name: "Cà phê", type: "expense", parentId: "p_food", jarId: "PLAY", icon: "☕", color: "#f59e0b", isHidden: false, sortOrder: 2 },
  ];
  const wallets: Wallet[] = [
    { id: "w_bank", name: "VCB", type: "bank", balance: 10_000_000, initialBalance: 10_000_000, color: "#10b981", createdAt: "2026-01-01T00:00:00Z" },
    { id: "w_cc", name: "Thẻ VIB", type: "credit", balance: 2_000_000, initialBalance: 0, creditLimit: 20_000_000, statementDay: 20, dueDay: 5, color: "#0ea5e9", createdAt: "2026-01-01T00:00:00Z" },
  ];
  const txs: Transaction[] = [
    { id: "tx1", type: "expense", amount: 55_000, date: "2026-12-10", monthKey: "2026-12", walletId: "w_bank", categoryId: "c_coffee", jarId: "PLAY", note: "Highlands sáng", createdAt: "2026-12-10T08:00:00Z", updatedAt: "2026-12-10T08:00:00Z" },
    { id: "tx2", type: "income", amount: 20_000_000, date: "2026-12-05", monthKey: "2026-12", walletId: "w_bank", note: "Lương tháng 12", createdAt: "2026-12-05T08:00:00Z", updatedAt: "2026-12-05T08:00:00Z" },
  ];

  it("computes Net Worth subtracting credit card debt", () => {
    const nw = computeNetWorth(wallets, [], [], "2026-12-23");
    expect(nw.netWorth).toBe(8_000_000);
  });

  it("groups child category expenses under parent for Donut drill-down", () => {
    const bd = computeCategoryBreakdown(txs, categories, "2026-12");
    expect(bd.total).toBe(55_000);
    expect(bd.items[0].parentId).toBe("p_food");
    expect(bd.items[0].children[0].categoryId).toBe("c_coffee");
  });

  it("filters by parent category (including children) and accent-insensitive keyword", () => {
    const res = filterTransactions(txs, categories, wallets, {
      categoryId: "p_food",
      keyword: "ca phe",
    });
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe("tx1");

    const monthly = computeMonthlyComparison(txs, "2026-12", 6);
    expect(monthly).toHaveLength(6);
    expect(monthly[5].income).toBe(20_000_000);
    expect(monthly[5].expense).toBe(55_000);
  });

  it("summarizes yearly salary and other income across 12 months", () => {
    const incCategories: Category[] = [
      { id: "cat_inc_salary", name: "Lương & Thưởng", type: "income", parentId: null, jarId: null, icon: "💰", color: "#10b981", isHidden: false, sortOrder: 1 },
      { id: "cat_inc_salary_main", name: "Lương chính", type: "income", parentId: "cat_inc_salary", jarId: null, icon: "🏦", color: "#10b981", isHidden: false, sortOrder: 2 },
      { id: "cat_inc_freelance", name: "Freelance", type: "income", parentId: null, jarId: null, icon: "💼", color: "#0ea5e9", isHidden: false, sortOrder: 3 },
    ];
    const incTxs: Transaction[] = [
      { id: "i1", type: "income", amount: 25_000_000, date: "2026-01-05", monthKey: "2026-01", walletId: "w_bank", categoryId: "cat_inc_salary_main", note: "Lương T1", createdAt: "2026-01-05T08:00:00Z", updatedAt: "2026-01-05T08:00:00Z" },
      { id: "i2", type: "income", amount: 28_000_000, date: "2026-02-05", monthKey: "2026-02", walletId: "w_bank", categoryId: "cat_inc_salary_main", note: "Lương T2", createdAt: "2026-02-05T08:00:00Z", updatedAt: "2026-02-05T08:00:00Z" },
      { id: "i3", type: "income", amount: 5_000_000, date: "2026-02-20", monthKey: "2026-02", walletId: "w_bank", categoryId: "cat_inc_freelance", note: "Dự án ngoài", createdAt: "2026-02-20T08:00:00Z", updatedAt: "2026-02-20T08:00:00Z" },
    ];

    const report = computeYearlySalaryReport(incTxs, incCategories, 2026);
    expect(report.totalSalary).toBe(53_000_000);
    expect(report.totalOtherIncome).toBe(5_000_000);
    expect(report.totalIncome).toBe(58_000_000);
    expect(report.activeMonthsCount).toBe(2);
    expect(report.averageMonthlyIncome).toBe(29_000_000);
    expect(report.highestMonth?.month).toBe(2);
    expect(report.months).toHaveLength(12);
  });
});

describe("Gold Asset Management Engine", () => {
  it("parses vang.today API prices and converts per-luong to per-chi", () => {
    const parsedArray = parseVangTodayResponse({
      success: true,
      data: [
        { type_code: "SJL1L10", buy: 85_500_000, sell: 88_000_000 },
        { type_code: "SJ9999", buy: 84_200_000, sell: 86_500_000 },
      ],
    });
    expect(parsedArray.sjc_bar).toBe(8_550_000);
    expect(parsedArray.ring_9999).toBe(8_420_000);

    const parsedObj = parseVangTodayResponse({
      prices: {
        SJL1L10: { buy: 86_000_000 },
        SJ9999: { buy: 8_450_000 }, // đã là giá theo chỉ
      },
    });
    expect(parsedObj.sjc_bar).toBe(8_600_000);
    expect(parsedObj.ring_9999).toBe(8_450_000);
  });

  it("computes Cost Basis, Market Value & P/L while separating unknown-cost existing gold", () => {
    const marketPrices: GoldMarketPrices = {
      ring_9999: {
        buyPricePerChi: 9_000_000,
        updatedAt: "2026-12-24T09:00:00Z",
        source: "auto",
      },
      sjc_bar: {
        buyPricePerChi: 9_200_000,
        updatedAt: "2026-12-24T09:00:00Z",
        source: "auto",
      },
    };

    const lots: GoldAsset[] = [
      {
        id: "g1",
        goldType: "ring_9999",
        quantityChi: 2,
        purchaseDate: "2026-01-10",
        buyPricePerChi: 8_000_000,
        costBasis: 16_000_000,
        isExisting: false,
        createdAt: "2026-01-10T08:00:00Z",
        updatedAt: "2026-01-10T08:00:00Z",
      },
      {
        id: "g2",
        goldType: "sjc_bar",
        quantityChi: 1.5,
        purchaseDate: null,
        buyPricePerChi: null,
        costBasis: null, // Vàng có sẵn không nhớ giá gốc
        isExisting: true,
        createdAt: "2026-12-24T08:00:00Z",
        updatedAt: "2026-12-24T08:00:00Z",
      },
    ];

    const summary = computeGoldPortfolioSummary(lots, marketPrices);
    expect(summary.totalChi).toBe(3.5);
    expect(summary.ring9999Chi).toBe(2);
    expect(summary.sjcBarChi).toBe(1.5);
    expect(summary.knownCostChi).toBe(2);
    expect(summary.unknownCostChi).toBe(1.5);

    // Giá vốn chỉ tính phần rõ giá gốc (16tr)
    expect(summary.totalCostBasis).toBe(16_000_000);
    // Giá trị thị trường tính toàn bộ: 2*9tr + 1.5*9.2tr = 18tr + 13.8tr = 31.8tr
    expect(summary.totalMarketValue).toBe(31_800_000);
    // Lãi/Lỗ chỉ tính trên phần có giá gốc: 18tr - 16tr = +2tr (+12.5%)
    expect(summary.unrealizedProfitLoss).toBe(2_000_000);
    expect(summary.unrealizedProfitLossPercent).toBe(12.5);

    // Net Worth cộng đủ giá trị thị trường vàng (31.8tr)
    const nw = computeNetWorth([], [], [], "2026-12-24", lots, marketPrices);
    expect(nw.goldAssetsTotal).toBe(31_800_000);
    expect(nw.netWorth).toBe(31_800_000);
  });
});

describe("Onboarding lifecycle (v1.0.2)", () => {
  it("marks new accounts onboardingCompleted=false, transitions to true, and leaves pre-v1.0.2 accounts untouched", async () => {
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    try {
      const { LocalFinanceRepository } = await import(
        "../../services/localRepository"
      );
      const repo = new LocalFinanceRepository();

      // 1. Tài khoản mới tạo từ v1.0.2 -> onboardingCompleted === false
      await repo.ensureInitialized("new_user_102");
      let latestOnboarding: boolean | undefined;
      let unsub = repo.subscribe(
        "new_user_102",
        (d) => {
          latestOnboarding = d.profile.onboardingCompleted;
        },
        () => {},
      );
      expect(latestOnboarding).toBe(false);

      // 2. Hoàn tất / bỏ qua Tour -> onboardingCompleted === true và không bị reset
      await repo.completeOnboarding("new_user_102");
      expect(latestOnboarding).toBe(true);
      await repo.ensureInitialized("new_user_102");
      expect(latestOnboarding).toBe(true);
      unsub();

      // 3. Tài khoản cũ trước v1.0.2 (initialized: true, chưa có key onboardingCompleted) -> giữ undefined
      store.set(
        "finflow_local_v1_legacy_user_101",
        JSON.stringify({
          profile: {
            initialized: true,
            lastUsedWalletId: "w_cash_default",
            jarBalances: { NEC: 0, LTSS: 0, EDU: 0, PLAY: 0, FFA: 0, GIVE: 0 },
            updatedAt: "2026-12-24T00:00:00Z",
          },
          wallets: [],
          categories: [],
          transactions: [],
          bankSavings: [],
          flexibleSavings: [],
          goldAssets: [],
        }),
      );
      await repo.ensureInitialized("legacy_user_101");
      let legacyOnboarding: boolean | undefined = true;
      unsub = repo.subscribe(
        "legacy_user_101",
        (d) => {
          legacyOnboarding = d.profile.onboardingCompleted;
        },
        () => {},
      );
      expect(legacyOnboarding).toBeUndefined();
      unsub();
    } finally {
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});

describe("Non-negative normal wallet protection & auto-reconciliation", () => {
  it("blocks overspending on normal wallets, refunds on saving/gold delete or edit, and auto-heals legacy negative balances", async () => {
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    try {
      const { LocalFinanceRepository } = await import(
        "../../services/localRepository"
      );
      const repo = new LocalFinanceRepository();
      const uid = "wallet_guard_user";
      await repo.ensureInitialized(uid);

      // 1. Chặn chi tiêu khi ví Tiền mặt đang 0 đ
      await expect(
        repo.createTransaction(uid, {
          type: "expense",
          amount: 50_000,
          date: "2026-12-30",
          walletId: "w_cash_default",
          categoryId: "cat_exp_food",
          jarId: "NEC",
          note: "Chi quá số dư",
        }),
      ).rejects.toThrow(/không đủ/);

      // 2. Nạp lương 30tr vào Tài khoản ngân hàng -> trích mua vàng 8.5tr -> sửa thành Vàng có sẵn -> hoàn đủ 30tr
      await repo.createTransaction(uid, {
        type: "income",
        amount: 30_000_000,
        date: "2026-12-25",
        walletId: "w_bank_default",
        categoryId: "cat_inc_salary",
        note: "Lương",
      });

      const lot = await repo.createGoldAsset(uid, {
        goldType: "ring_9999",
        quantityChi: 1,
        purchaseDate: "2026-12-26",
        buyPricePerChi: 8_500_000,
        isExisting: false,
        sourceWalletId: "w_bank_default",
        note: "Mua 1 chỉ",
      });

      let snapBalance = 0;
      let unsub = repo.subscribe(
        uid,
        (d) => {
          snapBalance =
            d.wallets.find((w) => w.id === "w_bank_default")?.balance ?? -1;
        },
        () => {},
      );
      expect(snapBalance).toBe(21_500_000);

      await repo.updateGoldAsset(uid, lot.id, { isExisting: true });
      expect(snapBalance).toBe(30_000_000);

      // 3. Mở sổ tiết kiệm 10tr trích từ ví -> xóa sổ -> hoàn đủ 30tr
      const saving = await repo.createBankSaving(uid, {
        bankName: "VCB",
        name: "Sổ 6T",
        principal: 10_000_000,
        annualRate: 5.5,
        startDate: "2026-12-26",
        termMonths: 6,
        maturityDate: "2027-06-26",
        maturityAction: "settle",
        isExisting: false,
        sourceWalletId: "w_bank_default",
      });
      expect(snapBalance).toBe(20_000_000);
      await repo.deleteBankSaving(uid, saving.id);
      expect(snapBalance).toBe(30_000_000);
      unsub();

      // 4. Dữ liệu cũ bị lệch âm (-20,736,458 đ) do khoản gửi 50tr lỡ đặt isExisting=false -> tự động chữa lành không cần bấm nút
      const legacyUid = "legacy_negative_user";
      store.set(
        `finflow_local_v1_${legacyUid}`,
        JSON.stringify({
          profile: {
            initialized: true,
            lastUsedWalletId: "w_bank_default",
            jarBalances: { NEC: 0, LTSS: 0, EDU: 0, PLAY: 0, FFA: 0, GIVE: 0 },
            updatedAt: "2026-12-30T00:00:00Z",
          },
          wallets: [
            {
              id: "w_bank_default",
              name: "Tài khoản ngân hàng",
              type: "bank",
              balance: -20_736_458,
              initialBalance: 0,
              color: "#0ea5e9",
              createdAt: "2026-12-24T00:00:00Z",
            },
          ],
          categories: [],
          transactions: [
            {
              id: "tx_inc",
              type: "income",
              amount: 30_763_542,
              date: "2026-12-25",
              monthKey: "2026-12",
              walletId: "w_bank_default",
              note: "Thu nhập",
              createdAt: "2026-12-25T00:00:00Z",
              updatedAt: "2026-12-25T00:00:00Z",
            },
            {
              id: "tx_exp",
              type: "expense",
              amount: 1_500_000,
              date: "2026-12-28",
              monthKey: "2026-12",
              walletId: "w_bank_default",
              note: "Đám cưới",
              createdAt: "2026-12-28T00:00:00Z",
              updatedAt: "2026-12-28T00:00:00Z",
            },
          ],
          bankSavings: [
            {
              id: "bs_legacy",
              bankName: "VCB",
              name: "Sổ cũ",
              principal: 50_000_000,
              annualRate: 5.5,
              startDate: "2026-12-01",
              termMonths: 6,
              maturityDate: "2027-06-01",
              maturityAction: "settle",
              status: "active",
              isExisting: false,
              sourceWalletId: "w_bank_default",
              createdAt: "2026-12-26T00:00:00Z",
            },
          ],
          flexibleSavings: [],
          goldAssets: [],
        }),
      );

      let healedWalletBal = -1;
      let healedSavingExisting = false;
      unsub = repo.subscribe(
        legacyUid,
        (d) => {
          healedWalletBal = d.wallets[0].balance;
          healedSavingExisting = d.bankSavings[0].isExisting;
        },
        () => {},
      );
      expect(healedWalletBal).toBe(29_263_542);
      expect(healedSavingExisting).toBe(true);
      unsub();
    } finally {
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
