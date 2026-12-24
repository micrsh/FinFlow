import { Download, FileJson, RotateCcw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { DateInputVi } from "../components/common/DateInputVi";
import { TransactionList } from "../components/transactions/TransactionList";
import { useFinance } from "../context/FinanceContext";
import {
  exportFinanceDataToJson,
  exportTransactionsToCsv,
  triggerFileDownload,
} from "../domain/exportEngine";
import { addMonths, formatVnd, toLocalDateString } from "../domain/format";
import { filterTransactions } from "../domain/reportsEngine";
import type { TransactionType } from "../types/finance";

export function TransactionsPage() {
  const { data } = useFinance();
  const today = toLocalDateString();
  const firstOfMonth = `${today.slice(0, 7)}-01`;

  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [walletId, setWalletId] = useState("all");
  const [type, setType] = useState<TransactionType | "all">("all");
  const [categoryId, setCategoryId] = useState("all");
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(
    () =>
      filterTransactions(data.transactions, data.categories, data.wallets, {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        walletId,
        type,
        categoryId,
        keyword,
      }),
    [
      data.transactions,
      data.categories,
      data.wallets,
      startDate,
      endDate,
      walletId,
      type,
      categoryId,
      keyword,
    ],
  );

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const parentCategories = useMemo(
    () => data.categories.filter((c) => c.parentId === null),
    [data.categories],
  );

  const applyRangePreset = (
    preset: "this_month" | "last_month" | "3_months" | "all",
  ) => {
    if (preset === "this_month") {
      setStartDate(firstOfMonth);
      setEndDate(today);
    } else if (preset === "last_month") {
      const prevStart = addMonths(firstOfMonth, -1);
      const [y, m] = prevStart.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      setStartDate(prevStart);
      setEndDate(`${prevStart.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`);
    } else if (preset === "3_months") {
      setStartDate(addMonths(firstOfMonth, -2));
      setEndDate(today);
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  const resetFilters = () => {
    setStartDate(firstOfMonth);
    setEndDate(today);
    setWalletId("all");
    setType("all");
    setCategoryId("all");
    setKeyword("");
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(filtered, data.wallets, data.categories);
    triggerFileDownload(
      csv,
      `finflow-giaodich-${today}.csv`,
      "text/csv;charset=utf-8",
    );
  };

  const handleExportJson = () => {
    const json = exportFinanceDataToJson(data);
    triggerFileDownload(
      json,
      `finflow-backup-${today}.json`,
      "application/json;charset=utf-8",
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sổ giao dịch
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} giao dịch
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FileJson className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            Sao lưu JSON
          </button>
        </div>
      </div>

      {/* Bộ lọc — lưới 6 ô đồng kích thước h-11 đối xứng 3x2 (desktop) / 2x3 (tablet) / 1x6 (mobile) */}
      <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
            {(
              [
                { id: "this_month", label: "Tháng này" },
                { id: "last_month", label: "Tháng trước" },
                { id: "3_months", label: "3 tháng" },
                { id: "all", label: "Tất cả" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyRangePreset(p.id)}
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium whitespace-nowrap text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-emerald-950 dark:hover:text-emerald-300"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex h-8 shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Đặt lại
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* Ô 1: Từ khóa */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Từ khóa
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Ghi chú, danh mục, ví..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Ô 2: Từ ngày */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Từ ngày
            </label>
            <DateInputVi
              value={startDate}
              onChange={setStartDate}
              emptyLabel="DD/MM/YYYY"
              ariaLabel="Từ ngày"
            />
          </div>

          {/* Ô 3: Đến ngày */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Đến ngày
            </label>
            <DateInputVi
              value={endDate}
              onChange={setEndDate}
              emptyLabel="DD/MM/YYYY"
              ariaLabel="Đến ngày"
            />
          </div>

          {/* Ô 4: Ví / thẻ */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Ví / Thẻ
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">Tất cả ví / thẻ</option>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {/* Ô 5: Loại giao dịch */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Loại giao dịch
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType | "all")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">Mọi loại giao dịch</option>
              <option value="expense">Chi tiêu</option>
              <option value="income">Thu nhập</option>
              <option value="transfer">Chuyển khoản nội bộ</option>
            </select>
          </div>

          {/* Ô 6: Danh mục */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Danh mục
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">Tất cả danh mục</option>
              {parentCategories.map((p) => (
                <optgroup key={p.id} label={`${p.icon} ${p.name}`}>
                  <option value={p.id}>
                    {p.icon} {p.name} (Tất cả mục con)
                  </option>
                  {data.categories
                    .filter((c) => c.parentId === p.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        ↳ {c.icon} {c.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tổng hợp bộ lọc — 3 thẻ cùng chiều cao, giá tiền thẳng hàng tuyệt đối */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:flex-col sm:items-start sm:justify-between dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng thu
          </p>
          <p className="text-base font-bold whitespace-nowrap text-emerald-600 tabular-nums sm:mt-1 sm:text-lg dark:text-emerald-400">
            +{formatVnd(totals.income)}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:flex-col sm:items-start sm:justify-between dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng chi
          </p>
          <p className="text-base font-bold whitespace-nowrap text-rose-600 tabular-nums sm:mt-1 sm:text-lg dark:text-rose-400">
            -{formatVnd(totals.expense)}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:flex-col sm:items-start sm:justify-between dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Chênh lệch
          </p>
          <p className="text-base font-bold whitespace-nowrap text-slate-900 tabular-nums sm:mt-1 sm:text-lg dark:text-white">
            {formatVnd(totals.net, true)}
          </p>
        </div>
      </div>

      <TransactionList transactions={filtered} />
    </div>
  );
}
