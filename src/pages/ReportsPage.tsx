import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFinance } from "../context/FinanceContext";
import {
  addMonths,
  formatCompactVnd,
  formatVnd,
  toLocalDateString,
} from "../domain/format";
import {
  computeCategoryBreakdown,
  computeMonthlyComparison,
} from "../domain/reportsEngine";

export function ReportsPage() {
  const { data } = useFinance();
  const [monthKey, setMonthKey] = useState(toLocalDateString().slice(0, 7));
  const [donutType, setDonutType] = useState<"expense" | "income">("expense");
  const [drillParentId, setDrillParentId] = useState<string | null>(null);
  const [monthsRange, setMonthsRange] = useState<6 | 12>(6);

  const shiftMonth = (delta: number) => {
    const next = addMonths(`${monthKey}-01`, delta).slice(0, 7);
    setMonthKey(next);
    setDrillParentId(null);
  };

  const breakdown = useMemo(
    () =>
      computeCategoryBreakdown(
        data.transactions,
        data.categories,
        monthKey,
        donutType,
      ),
    [data.transactions, data.categories, monthKey, donutType],
  );

  const activeParent = useMemo(
    () => breakdown.items.find((i) => i.parentId === drillParentId) ?? null,
    [breakdown.items, drillParentId],
  );

  const pieData = useMemo(() => {
    if (activeParent) {
      return activeParent.children.map((c) => ({
        id: c.categoryId,
        name: `${c.icon} ${c.name}`,
        value: c.amount,
        color: c.color,
        percent: c.percentOfParent,
        count: c.count,
      }));
    }
    return breakdown.items.map((i) => ({
      id: i.parentId,
      name: `${i.icon} ${i.name}`,
      value: i.amount,
      color: i.color,
      percent: i.percent,
      count: i.count,
    }));
  }, [breakdown.items, activeParent]);

  const monthlyData = useMemo(
    () => computeMonthlyComparison(data.transactions, monthKey, monthsRange),
    [data.transactions, monthKey, monthsRange],
  );

  const monthTitle = `Tháng ${Number(monthKey.slice(5))}/${monthKey.slice(0, 4)}`;

  return (
    <div className="space-y-6">
      {/* Header + Chọn tháng */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Báo cáo
        </h1>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-28 text-center text-xs font-bold text-slate-800 dark:text-slate-100">
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Section 1: Donut cơ cấu theo danh mục */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {activeParent && (
              <button
                type="button"
                onClick={() => setDrillParentId(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay lại
              </button>
            )}
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {activeParent
                  ? `Chi tiết: ${activeParent.icon} ${activeParent.name}`
                  : `Cơ cấu ${donutType === "expense" ? "chi tiêu" : "thu nhập"} — ${monthTitle}`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng:{" "}
                <strong className="text-slate-800 tabular-nums dark:text-white">
                  {formatVnd(activeParent ? activeParent.amount : breakdown.total)}
                </strong>
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setDonutType("expense");
                setDrillParentId(null);
              }}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                donutType === "expense"
                  ? "bg-white text-rose-600 shadow-2xs dark:bg-slate-900 dark:text-rose-400"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Chi tiêu
            </button>
            <button
              type="button"
              onClick={() => {
                setDonutType("income");
                setDrillParentId(null);
              }}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                donutType === "income"
                  ? "bg-white text-emerald-600 shadow-2xs dark:bg-slate-900 dark:text-emerald-400"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Thu nhập
            </button>
          </div>
        </div>

        {pieData.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Không có dữ liệu {donutType === "expense" ? "chi tiêu" : "thu nhập"} trong{" "}
            {monthTitle}.
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-2">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={104}
                    paddingAngle={2}
                    onClick={(entry) => {
                      if (!activeParent && entry?.id) {
                        setDrillParentId(String(entry.id));
                      }
                    }}
                    className={!activeParent ? "cursor-pointer" : ""}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => formatVnd(val)}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2">
              {pieData.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  disabled={Boolean(activeParent)}
                  onClick={() => {
                    if (!activeParent) setDrillParentId(row.id);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left transition dark:border-slate-800 dark:bg-slate-800/40 ${
                    !activeParent
                      ? "hover:border-emerald-300 hover:bg-emerald-50/40 dark:hover:border-emerald-700"
                      : ""
                  }`}
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="text-xs font-semibold leading-snug text-slate-800 dark:text-slate-100">
                      {row.name}
                    </span>
                    <span className="text-[11px] whitespace-nowrap text-slate-400">
                      ({row.count} GD)
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-right tabular-nums">
                    <span className="text-xs font-bold whitespace-nowrap text-slate-900 dark:text-white">
                      {formatVnd(row.value)}
                    </span>
                    <span className="inline-block w-12 rounded-md bg-slate-200 px-1.5 py-0.5 text-center text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {row.percent}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Biểu đồ cột Thu - Chi 6/12 tháng */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Thu – Chi {monthsRange} tháng gần nhất
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Không gồm chuyển khoản nội bộ
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {([6, 12] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setMonthsRange(cnt)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  monthsRange === cnt
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {cnt} tháng
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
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
                width={62}
              />
              <Tooltip
                formatter={(val: number, name: string) => [
                  formatVnd(val),
                  name === "income" ? "Thu nhập" : "Chi tiêu",
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "none",
                  boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
                  fontSize: "12px",
                }}
              />
              <Legend
                formatter={(val: string) =>
                  val === "income" ? "Thu nhập" : "Chi tiêu"
                }
                wrapperStyle={{ fontSize: "12px" }}
              />
              <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
