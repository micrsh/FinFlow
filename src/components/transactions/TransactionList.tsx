import { ArrowRight, ArrowRightLeft, Pencil } from "lucide-react";
import { useMemo } from "react";
import { JARS_CONFIG } from "../../constants/jars";
import { useFinance } from "../../context/FinanceContext";
import { formatDateVi, formatVnd } from "../../domain/format";
import type { Transaction } from "../../types/finance";

interface TransactionListProps {
  transactions: Transaction[];
  emptyMessage?: string;
}

export function TransactionList({
  transactions,
  emptyMessage = "Chưa có giao dịch nào phù hợp.",
}: TransactionListProps) {
  const { data, openQuickModal } = useFinance();

  const walletMap = useMemo(
    () => new Map(data.wallets.map((w) => [w.id, w])),
    [data.wallets],
  );
  const categoryMap = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );

  const grouped = useMemo(() => {
    const groups: { date: string; items: Transaction[]; dayNet: number }[] = [];
    for (const tx of transactions) {
      let group = groups[groups.length - 1];
      if (!group || group.date !== tx.date) {
        group = { date: tx.date, items: [], dayNet: 0 };
        groups.push(group);
      }
      group.items.push(tx);
      if (tx.type === "income") group.dayNet += tx.amount;
      else if (tx.type === "expense") group.dayNet -= tx.amount;
    }
    return groups;
  }, [transactions]);

  if (transactions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {grouped.map((g) => (
        <div
          key={g.date}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
            <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
              {formatDateVi(g.date)}
            </span>
            <span
              className={`font-bold whitespace-nowrap tabular-nums ${
                g.dayNet > 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : g.dayNet < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-400"
              }`}
            >
              {g.dayNet === 0 ? "0 đ" : formatVnd(g.dayNet, true)}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {g.items.map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
              const parent = cat?.parentId ? categoryMap.get(cat.parentId) : null;
              const fromW = walletMap.get(tx.walletId);
              const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openQuickModal(tx)}
                  className="group flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${
                      tx.type === "transfer"
                        ? "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                        : "bg-slate-100 dark:bg-slate-800"
                    }`}
                  >
                    {tx.type === "transfer" ? (
                      <ArrowRightLeft className="h-4.5 w-4.5" />
                    ) : (
                      <span>{cat?.icon ?? "💸"}</span>
                    )}
                  </div>

                  {/* Nội dung 2 hàng tách bạch: hàng 1 = tiêu đề + số tiền; hàng 2 = ví + ghi chú rộng toàn chiều ngang */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                          {tx.type === "transfer"
                            ? "Chuyển khoản"
                            : cat?.name ?? "Chưa phân loại"}
                        </p>
                        {parent && (
                          <span className="hidden text-[11px] text-slate-400 sm:inline">
                            ({parent.name})
                          </span>
                        )}
                        {tx.jarId && (
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${JARS_CONFIG[tx.jarId].bgClass} ${JARS_CONFIG[tx.jarId].textClass}`}
                          >
                            {tx.jarId}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-right">
                        <span
                          className={`text-sm font-bold whitespace-nowrap tabular-nums ${
                            tx.type === "income"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : tx.type === "expense"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          {tx.type === "income"
                            ? `+${formatVnd(tx.amount)}`
                            : tx.type === "expense"
                              ? `-${formatVnd(tx.amount)}`
                              : formatVnd(tx.amount)}
                        </span>
                        <Pencil className="hidden h-3.5 w-3.5 text-slate-300 opacity-0 transition group-hover:opacity-100 sm:block dark:text-slate-600" />
                      </div>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <span>{fromW?.name ?? "Ví"}</span>
                        {tx.type === "transfer" && toW && (
                          <>
                            <ArrowRight className="h-3 w-3 shrink-0" />
                            <span>{toW.name}</span>
                          </>
                        )}
                      </span>
                      {tx.note && (
                        <span className="break-words text-slate-400 dark:text-slate-500">
                          • {tx.note}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
