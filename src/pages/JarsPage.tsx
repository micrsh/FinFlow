import { PiggyBank } from "lucide-react";
import { useMemo, useState } from "react";
import { TransactionList } from "../components/transactions/TransactionList";
import { JARS_CONFIG, JARS_ORDER } from "../constants/jars";
import { useFinance } from "../context/FinanceContext";
import { formatVnd } from "../domain/format";
import { sumJarBalances } from "../domain/jarsEngine";
import { useTodayString } from "../hooks/useTodayString";
import type { JarId } from "../types/finance";

export function JarsPage() {
  const { data } = useFinance();
  const [selectedJar, setSelectedJar] = useState<JarId | "all">("all");
  const todayStr = useTodayString();
  const currentMonthKey = todayStr.slice(0, 7);
  const currentMonthNum = Number(currentMonthKey.slice(5));

  const totalJars = useMemo(
    () => sumJarBalances(data.profile.jarBalances),
    [data.profile.jarBalances],
  );

  // Thống kê vào / chi tháng này theo từng hũ
  const jarStats = useMemo(() => {
    const stats: Record<
      JarId,
      { monthSpent: number; monthAdded: number; allSpent: number }
    > = {
      NEC: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
      LTSS: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
      EDU: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
      PLAY: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
      FFA: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
      GIVE: { monthSpent: 0, monthAdded: 0, allSpent: 0 },
    };

    for (const tx of data.transactions) {
      if (tx.type === "expense" && tx.jarId) {
        stats[tx.jarId].allSpent += tx.amount;
        if (tx.monthKey === currentMonthKey) {
          stats[tx.jarId].monthSpent += tx.amount;
        }
      } else if (
        tx.type === "income" &&
        tx.jarSplit &&
        tx.monthKey === currentMonthKey
      ) {
        for (const id of JARS_ORDER) {
          stats[id].monthAdded += tx.jarSplit[id] ?? 0;
        }
      }
    }
    return stats;
  }, [data.transactions, currentMonthKey]);

  const jarTransactions = useMemo(() => {
    return data.transactions
      .filter((tx) => {
        if (tx.type === "transfer") return false;
        if (selectedJar === "all") return true;
        if (tx.type === "expense") return tx.jarId === selectedJar;
        return tx.type === "income";
      })
      .slice(0, 30);
  }, [data.transactions, selectedJar]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            6 Chiếc Hũ
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tỷ lệ 55/10/10/10/10/5 — cộng dồn theo thu chi
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <PiggyBank className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              Tổng số dư 6 hũ
            </p>
            <p className="text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
              {formatVnd(totalJars)}
            </p>
          </div>
        </div>
      </div>

      {/* 6 thẻ chi tiết */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {JARS_ORDER.map((id) => {
          const jar = JARS_CONFIG[id];
          const balance = data.profile.jarBalances[id] ?? 0;
          const st = jarStats[id];
          // Ban đầu / kỳ trước + Vào tháng - Chi tháng = Số dư hiện tại
          const openingBeforeMonth = balance - st.monthAdded + st.monthSpent;
          const isSelected = selectedJar === id;
          const shareOfTotal =
            totalJars > 0
              ? Math.max(0, Math.min(100, Math.round((balance / totalJars) * 100)))
              : 0;

          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedJar(isSelected ? "all" : id)}
              className={`flex h-full w-full flex-col items-stretch justify-between rounded-2xl border bg-white p-5 text-left shadow-2xs transition dark:bg-slate-900 ${
                isSelected
                  ? "border-emerald-500 ring-2 ring-emerald-500/20"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
              }`}
            >
              <div className="w-full">
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-bold ${jar.bgClass} ${jar.textClass}`}
                    >
                      {jar.shortName}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {jar.name}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {jar.ratio}%
                  </span>
                </div>

                <p className="mt-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
                  {jar.description}
                </p>

                <p className="mt-3.5 text-[11px] font-medium text-slate-400 dark:text-slate-400">
                  Số dư hiện tại
                </p>
                <p
                  className={`mt-0.5 text-2xl font-extrabold whitespace-nowrap tabular-nums ${
                    balance < 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-900 dark:text-white"
                  }`}
                >
                  {formatVnd(balance)}
                </p>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(balance > 0 ? 4 : 0, shareOfTotal)}%`,
                      backgroundColor: balance < 0 ? "#f43f5e" : jar.color,
                    }}
                  />
                </div>
              </div>

              {/* Diễn giải 3 dòng rõ ràng: Ban đầu/kỳ trước + Vào tháng - Chi tháng = Số dư hiện tại */}
              <div className="mt-3.5 w-full space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    Ban đầu / kỳ trước
                  </span>
                  <span
                    className={`font-semibold whitespace-nowrap tabular-nums ${
                      openingBeforeMonth < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {openingBeforeMonth === 0
                      ? "0 đ"
                      : formatVnd(openingBeforeMonth, true)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    Vào tháng {currentMonthNum}
                  </span>
                  <span className="font-semibold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
                    +{formatVnd(st.monthAdded)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    Chi tháng {currentMonthNum}
                  </span>
                  <span className="font-semibold whitespace-nowrap text-rose-600 tabular-nums dark:text-rose-400">
                    -{formatVnd(st.monthSpent)}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Lịch sử giao dịch ảnh hưởng đến hũ */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {selectedJar === "all"
              ? "Giao dịch tác động đến 6 chiếc hũ"
              : `Giao dịch hũ ${JARS_CONFIG[selectedJar].shortName} — ${JARS_CONFIG[selectedJar].name}`}
          </h2>
          {selectedJar !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedJar("all")}
              className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Xem tất cả 6 hũ
            </button>
          )}
        </div>
        <TransactionList
          transactions={jarTransactions}
          emptyMessage="Chưa có giao dịch nào tác động đến hũ này."
        />
      </section>
    </div>
  );
}
