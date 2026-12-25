import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  PiggyBank,
  Plus,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NavTab } from "../components/layout/AppShell";
import { TransactionList } from "../components/transactions/TransactionList";
import { JARS_CONFIG, JARS_ORDER } from "../constants/jars";
import { useFinance } from "../context/FinanceContext";
import { getCreditCardSummary } from "../domain/creditCardEngine";
import { formatCompactVnd, formatDateVi, formatVnd } from "../domain/format";
import {
  computeNetWorth,
  computeYearlySalaryReport,
} from "../domain/reportsEngine";
import {
  calculateBankSavingStatus,
  simulateFlexibleSaving,
} from "../domain/savingsEngine";
import { useTodayString } from "../hooks/useTodayString";

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { data, openQuickModal } = useFinance();
  const todayStr = useTodayString();
  const currentMonthKey = todayStr.slice(0, 7);
  const currentYear = Number(todayStr.slice(0, 4));
  const [reportYear, setReportYear] = useState(currentYear);

  const netWorth = useMemo(
    () =>
      computeNetWorth(
        data.wallets,
        data.bankSavings,
        data.flexibleSavings,
        todayStr,
        data.goldAssets,
        data.profile.goldMarketPrices,
      ),
    [
      data.wallets,
      data.bankSavings,
      data.flexibleSavings,
      data.goldAssets,
      data.profile.goldMarketPrices,
      todayStr,
    ],
  );

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of data.transactions) {
      if (tx.monthKey !== currentMonthKey) continue;
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [data.transactions, currentMonthKey]);

  const dailyInterestToday = useMemo(() => {
    let total = 0;
    for (const s of data.bankSavings) {
      if (s.status === "active") {
        total += calculateBankSavingStatus(s, todayStr).dailyInterest;
      }
    }
    for (const f of data.flexibleSavings) {
      const sim = simulateFlexibleSaving(f, todayStr);
      total += sim.todayInterest + sim.todayBonus;
    }
    return total;
  }, [data.bankSavings, data.flexibleSavings, todayStr]);

  const yearlyReport = useMemo(
    () =>
      computeYearlySalaryReport(data.transactions, data.categories, reportYear),
    [data.transactions, data.categories, reportYear],
  );

  const recentTxs = useMemo(
    () => data.transactions.slice(0, 8),
    [data.transactions],
  );

  const dueCreditCards = useMemo(() => {
    return data.wallets
      .filter((w) => !w.isArchived && w.type === "credit")
      .map((wallet) => ({
        wallet,
        summary: getCreditCardSummary(wallet, data.transactions, todayStr),
      }))
      .filter((item) => item.summary.isDueSoon || item.summary.isOverdue)
      .sort((a, b) => a.summary.daysUntilDue - b.summary.daysUntilDue);
  }, [data.wallets, data.transactions, todayStr]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Tổng quan tài chính
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tháng {Number(currentMonthKey.slice(5))}/{currentMonthKey.slice(0, 4)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openQuickModal(null)}
          className="hidden items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 lg:inline-flex"
        >
          <Plus className="h-4 w-4" />
          Ghi nhanh
        </button>
      </div>

      {/* Banner cảnh báo thẻ tín dụng sắp đến hạn / quá hạn thanh toán */}
      {dueCreditCards.length > 0 && (
        <div className="space-y-2">
          {dueCreditCards.map(({ wallet, summary }) => {
            const stmtMonth = `${summary.closedCycleEnd.slice(5, 7)}/${summary.closedCycleEnd.slice(0, 4)}`;
            return (
              <div
                key={wallet.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                  summary.isOverdue
                    ? "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100"
                    : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle
                    className={`h-5 w-5 shrink-0 ${
                      summary.isOverdue
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  />
                  <div className="text-xs">
                    <p className="font-bold">
                      {wallet.name} —{" "}
                      {summary.daysUntilDue < 0
                        ? `Quá hạn ${Math.abs(summary.daysUntilDue)} ngày`
                        : summary.daysUntilDue === 0
                          ? "Hôm nay đến hạn thanh toán!"
                          : `Còn ${summary.daysUntilDue} ngày đến hạn (${formatDateVi(summary.closedDueDate)})`}
                    </p>
                    <p className="mt-0.5 opacity-90">
                      Còn cần trả kỳ {stmtMonth}:{" "}
                      <strong className="tabular-nums">
                        {formatVnd(summary.remainingStatementDue)}
                      </strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openQuickModal(null, {
                      type: "transfer",
                      toWalletId: wallet.id,
                      amount: summary.remainingStatementDue,
                      note: `Thanh toán sao kê kỳ ${stmtMonth}`,
                    })
                  }
                  className="h-9 shrink-0 rounded-xl bg-rose-600 px-3.5 text-xs font-bold whitespace-nowrap text-white shadow-xs transition hover:bg-rose-700"
                >
                  Trả ngay
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Hero Net Worth Card */}
      <div className="finflow-hero-card relative overflow-hidden rounded-3xl p-6 text-white shadow-lg">
        <div className="relative z-10">
          <p className="text-xs font-medium text-emerald-100">
            Tổng tài sản ròng (Net Worth)
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
            {formatVnd(netWorth.netWorth)}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavigate("wallets")}
              className="flex w-full flex-col items-stretch justify-between rounded-2xl border border-white/20 bg-white/15 p-3 text-left transition hover:bg-white/20"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-50">
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>Ví tiền</span>
              </div>
              <p className="mt-1.5 text-sm font-bold whitespace-nowrap text-white tabular-nums">
                {formatCompactVnd(netWorth.normalWalletsTotal)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("savings")}
              className="flex w-full flex-col items-stretch justify-between rounded-2xl border border-white/20 bg-white/15 p-3 text-left transition hover:bg-white/20"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-50">
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                <span>Tiết kiệm</span>
              </div>
              <p className="mt-1.5 text-sm font-bold whitespace-nowrap text-white tabular-nums">
                {formatCompactVnd(
                  netWorth.bankSavingsTotal +
                    netWorth.flexibleSavingsTotal +
                    netWorth.goldAssetsTotal,
                )}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("wallets")}
              className="flex w-full flex-col items-stretch justify-between rounded-2xl border border-rose-400/60 bg-rose-700 p-3 text-left shadow-sm transition hover:bg-rose-600"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-100">
                <CreditCard className="h-3.5 w-3.5 shrink-0 text-white" />
                <span>Nợ thẻ TD</span>
              </div>
              <p className="mt-1.5 text-sm font-extrabold whitespace-nowrap text-white tabular-nums">
                {netWorth.creditCardDebtTotal > 0
                  ? `-${formatCompactVnd(netWorth.creditCardDebtTotal)}`
                  : "0 đ"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("savings")}
              className="flex w-full flex-col items-stretch justify-between rounded-2xl border border-amber-200 bg-amber-400 p-3 text-left shadow-sm transition hover:bg-amber-300"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                <PiggyBank className="h-3.5 w-3.5 shrink-0 text-slate-900" />
                <span>Lãi hôm nay</span>
              </div>
              <p className="mt-1.5 text-sm font-extrabold whitespace-nowrap text-slate-950 tabular-nums">
                +{formatVnd(dailyInterestToday)}
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Thu - Chi tháng này — 3 thẻ đối xứng hoàn toàn */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-7 items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
            <span>Thu tháng này</span>
          </div>
          <p className="mt-2.5 text-xl font-bold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
            +{formatVnd(monthStats.income)}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-7 items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400">
              <ArrowUpRight className="h-4 w-4" />
            </span>
            <span>Chi tháng này</span>
          </div>
          <p className="mt-2.5 text-xl font-bold whitespace-nowrap text-rose-600 tabular-nums dark:text-rose-400">
            -{formatVnd(monthStats.expense)}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-7 items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400">
              <Banknote className="h-4 w-4" />
            </span>
            <span>Số dư ví hiện có</span>
          </div>
          <p
            className={`mt-2.5 text-xl font-bold whitespace-nowrap tabular-nums ${
              netWorth.normalWalletsTotal >= 0
                ? "text-slate-900 dark:text-white"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatVnd(netWorth.normalWalletsTotal)}
          </p>
        </div>
      </div>

      {/* Báo cáo Tiền lương & Tổng thu nhập 12 tháng trong năm */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Lương & Thu nhập {reportYear}
          </h2>
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setReportYear((y) => y - 1)}
              className="rounded-lg p-1.5 text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              aria-label="Năm trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-16 text-center text-xs font-bold text-slate-900 tabular-nums dark:text-white">
              {reportYear}
            </span>
            <button
              type="button"
              onClick={() => setReportYear((y) => y + 1)}
              className="rounded-lg p-1.5 text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
              aria-label="Năm sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 4 thẻ KPI năm đối xứng */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tổng thu nhập
            </p>
            <p className="mt-1 text-base font-extrabold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
              {formatVnd(yearlyReport.totalIncome)}
            </p>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Lương & thưởng
            </p>
            <p className="mt-1 text-base font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
              {formatVnd(yearlyReport.totalSalary)}
            </p>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Thu nhập khác
            </p>
            <p className="mt-1 text-base font-extrabold whitespace-nowrap text-sky-600 tabular-nums dark:text-sky-400">
              {formatVnd(yearlyReport.totalOtherIncome)}
            </p>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              TB / tháng
            </p>
            <p className="mt-1 text-base font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
              {formatVnd(yearlyReport.averageMonthlyIncome)}
            </p>
          </div>
        </div>

        {/* Biểu đồ cột 12 tháng */}
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={yearlyReport.months}
              margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#94a3b833"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatCompactVnd(v)}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                width={58}
              />
              <Tooltip
                formatter={(val: number, name: string) => [
                  formatVnd(val),
                  name === "salary" ? "Lương & thưởng" : "Thu nhập khác",
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "none",
                  boxShadow: "0 10px 25px rgba(0,0,0,0.18)",
                  fontSize: "12px",
                }}
              />
              <Legend
                formatter={(val: string) =>
                  val === "salary" ? "Lương & thưởng" : "Thu nhập khác"
                }
                wrapperStyle={{ fontSize: "12px" }}
              />
              <Bar
                dataKey="salary"
                stackId="income"
                fill="#059669"
                radius={[0, 0, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="otherIncome"
                stackId="income"
                fill="#0ea5e9"
                radius={[5, 5, 0, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Bảng tóm tắt 12 tháng gọn gàng */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {yearlyReport.months.map((m) => (
            <div
              key={m.monthKey}
              className={`flex flex-col justify-between rounded-xl border p-2.5 ${
                m.monthKey === currentMonthKey
                  ? "border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/60"
                  : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
              }`}
            >
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Tháng {m.month}
              </span>
              <span
                className={`mt-1 text-xs font-bold whitespace-nowrap tabular-nums ${
                  m.totalIncome > 0
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {m.totalIncome > 0 ? formatCompactVnd(m.totalIncome) : "—"}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 6 Chiếc Hũ Tóm tắt */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            6 Chiếc Hũ
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("jars")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Xem chi tiết
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {JARS_ORDER.map((id) => {
            const jar = JARS_CONFIG[id];
            const balance = data.profile.jarBalances[id] ?? 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate("jars")}
                className="flex w-full flex-col items-stretch justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${jar.bgClass} ${jar.textClass}`}
                  >
                    {jar.shortName}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {jar.ratio}%
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium leading-snug text-slate-600 dark:text-slate-300">
                  {jar.name}
                </p>
                <p
                  className={`mt-1 text-sm font-bold whitespace-nowrap tabular-nums ${
                    balance < 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-900 dark:text-white"
                  }`}
                >
                  {formatCompactVnd(balance)}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Giao dịch gần đây */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Giao dịch gần đây
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("transactions")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Xem tất cả ({data.transactions.length})
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <TransactionList
          transactions={recentTxs}
          emptyMessage="Chưa có giao dịch nào. Nhấn nút '+' hoặc phím 'N' để ghi nhận giao dịch đầu tiên!"
        />
      </section>
    </div>
  );
}
