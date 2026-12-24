import { ArrowRightLeft, Check, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { JARS_CONFIG, JARS_ORDER } from "../../constants/jars";
import { useFinance } from "../../context/FinanceContext";
import {
  addDays,
  formatCommaDigits,
  formatVnd,
  parseCommaDigits,
  toLocalDateString,
} from "../../domain/format";
import { splitAmountIntoJars } from "../../domain/jarsEngine";
import type { Category, TransactionType } from "../../types/finance";
import { AmountInput } from "../common/AmountInput";
import { DateInputVi } from "../common/DateInputVi";
import { Modal } from "../common/Modal";

const QUICK_PRESETS = [
  { label: "25,000", value: "25,000" },
  { label: "50,000", value: "50,000" },
  { label: "100,000", value: "100,000" },
  { label: "200,000", value: "200,000" },
  { label: "500,000", value: "500,000" },
];

export function QuickTransactionModal() {
  const {
    data,
    quickModalOpen,
    editingTransaction,
    quickModalPrefill,
    closeQuickModal,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  } = useFinance();

  const activeWallets = useMemo(
    () => data.wallets.filter((w) => !w.isArchived),
    [data.wallets],
  );

  const [type, setType] = useState<TransactionType>("expense");
  const [amountText, setAmountText] = useState("");
  const [walletId, setWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [date, setDate] = useState(toLocalDateString());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleCategories = useMemo(
    () =>
      data.categories.filter(
        (c) =>
          !c.isHidden && c.type === (type === "income" ? "income" : "expense"),
      ),
    [data.categories, type],
  );

  const parentCategories = useMemo(
    () => visibleCategories.filter((c) => c.parentId === null),
    [visibleCategories],
  );

  const childCategoriesByParent = useMemo(() => {
    const map = new Map<string, Category[]>();
    for (const c of visibleCategories) {
      if (c.parentId) {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }
    return map;
  }, [visibleCategories]);

  const frequentCategories = useMemo(() => {
    if (type === "transfer") return [];
    const counts = new Map<string, number>();
    for (const tx of data.transactions.slice(0, 120)) {
      if (tx.type === type && tx.categoryId) {
        counts.set(tx.categoryId, (counts.get(tx.categoryId) ?? 0) + 1);
      }
    }
    const visibleMap = new Map(visibleCategories.map((c) => [c.id, c]));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => visibleMap.get(id))
      .filter((c): c is Category => Boolean(c))
      .slice(0, 6);
  }, [data.transactions, type, visibleCategories]);

  useEffect(() => {
    if (!quickModalOpen) return;
    setError(null);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountText(formatCommaDigits(editingTransaction.amount));
      setWalletId(editingTransaction.walletId);
      setToWalletId(editingTransaction.toWalletId ?? "");
      setCategoryId(editingTransaction.categoryId ?? "");
      const cat = data.categories.find(
        (c) => c.id === editingTransaction.categoryId,
      );
      setSelectedParentId(cat ? cat.parentId ?? cat.id : null);
      setDate(editingTransaction.date);
      setNote(editingTransaction.note ?? "");
    } else if (quickModalPrefill) {
      const prefillType = quickModalPrefill.type ?? "expense";
      setType(prefillType);
      setAmountText(
        quickModalPrefill.amount && quickModalPrefill.amount > 0
          ? formatCommaDigits(quickModalPrefill.amount)
          : "",
      );
      const normalFirst =
        activeWallets.find(
          (w) => w.type !== "credit" && w.id !== quickModalPrefill.toWalletId,
        )?.id ??
        activeWallets.find((w) => w.id !== quickModalPrefill.toWalletId)?.id ??
        "";
      setWalletId(quickModalPrefill.walletId ?? normalFirst);
      setToWalletId(quickModalPrefill.toWalletId ?? "");
      setCategoryId("");
      setSelectedParentId(null);
      setDate(toLocalDateString());
      setNote(quickModalPrefill.note ?? "");
    } else {
      setType("expense");
      setAmountText("");
      const defaultWallet =
        activeWallets.find((w) => w.id === data.profile.lastUsedWalletId)?.id ??
        activeWallets[0]?.id ??
        "";
      setWalletId(defaultWallet);
      const secondWallet =
        activeWallets.find((w) => w.id !== defaultWallet)?.id ?? "";
      setToWalletId(secondWallet);
      setCategoryId("");
      setSelectedParentId(null);
      setDate(toLocalDateString());
      setNote("");
    }
  }, [
    quickModalOpen,
    editingTransaction,
    quickModalPrefill,
    activeWallets,
    data.profile.lastUsedWalletId,
    data.categories,
  ]);

  const handleSwitchType = (next: TransactionType) => {
    setType(next);
    setError(null);
    if (next === "transfer") {
      setCategoryId("");
      setSelectedParentId(null);
      if (!toWalletId || toWalletId === walletId) {
        const other = activeWallets.find((w) => w.id !== walletId);
        setToWalletId(other?.id ?? "");
      }
    } else {
      setCategoryId("");
      setSelectedParentId(null);
    }
  };

  const parsedAmount = useMemo(() => parseCommaDigits(amountText), [amountText]);

  const selectedCategory = useMemo(
    () => data.categories.find((c) => c.id === categoryId) ?? null,
    [data.categories, categoryId],
  );

  const resolvedJarId = useMemo(() => {
    if (type !== "expense" || !selectedCategory) return null;
    if (selectedCategory.jarId) return selectedCategory.jarId;
    if (selectedCategory.parentId) {
      return (
        data.categories.find((c) => c.id === selectedCategory.parentId)?.jarId ??
        "NEC"
      );
    }
    return "NEC";
  }, [type, selectedCategory, data.categories]);

  const incomeJarPreview = useMemo(() => {
    if (type !== "income" || parsedAmount <= 0) return null;
    return splitAmountIntoJars(parsedAmount);
  }, [type, parsedAmount]);

  const destWallet = activeWallets.find((w) => w.id === toWalletId);
  const isCreditCardPayment =
    type === "transfer" && destWallet?.type === "credit";

  const handleAppendZeros = () => {
    const rawDigits = amountText.replace(/\D/g, "");
    if (!rawDigits) return;
    setAmountText(formatCommaDigits(`${rawDigits}000`));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedAmount <= 0) {
      setError("Vui lòng nhập số tiền lớn hơn 0.");
      return;
    }
    if (!walletId) {
      setError("Vui lòng chọn ví.");
      return;
    }
    if (type === "transfer") {
      if (!toWalletId || toWalletId === walletId) {
        setError("Ví đích phải khác ví nguồn.");
        return;
      }
    } else if (!categoryId) {
      setError("Vui lòng chọn danh mục.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type,
        amount: parsedAmount,
        date,
        walletId,
        toWalletId: type === "transfer" ? toWalletId : null,
        categoryId: type === "transfer" ? null : categoryId,
        jarId: type === "expense" ? resolvedJarId : null,
        note: note.trim(),
        sourceRef: editingTransaction?.sourceRef ?? null,
      };

      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, payload);
      } else {
        await createTransaction(payload);
      }
      closeQuickModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu giao dịch.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction) return;
    if (
      !window.confirm("Xóa giao dịch này và tự động hoàn tác số dư ví + 6 hũ?")
    ) {
      return;
    }
    setSaving(true);
    try {
      await deleteTransaction(editingTransaction.id);
      closeQuickModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xóa giao dịch.");
    } finally {
      setSaving(false);
    }
  };

  const todayStr = toLocalDateString();
  const yesterdayStr = addDays(todayStr, -1);

  return (
    <Modal
      open={quickModalOpen}
      onClose={closeQuickModal}
      title={editingTransaction ? "Chỉnh sửa giao dịch" : "Ghi giao dịch nhanh"}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Loại giao dịch */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              {
                id: "expense",
                label: "Chi tiêu",
                active: "bg-rose-600 text-white shadow-xs",
              },
              {
                id: "income",
                label: "Thu nhập",
                active: "bg-emerald-600 text-white shadow-xs",
              },
              {
                id: "transfer",
                label: "Chuyển khoản",
                active: "bg-sky-600 text-white shadow-xs",
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSwitchType(t.id)}
              className={`h-10 rounded-xl text-xs font-semibold transition sm:text-sm ${
                type === t.id
                  ? t.active
                  : "text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-slate-700/70"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 2. Số tiền (chỉ nhập số, tự tách dấu phẩy, không placeholder) */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Số tiền (VNĐ)
          </label>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 focus-within:border-emerald-500 dark:border-slate-700 dark:bg-slate-800/80">
            <AmountInput
              autoFocus
              value={amountText}
              onChange={setAmountText}
              ariaLabel="Số tiền VNĐ"
              className={`h-10 w-full bg-transparent text-2xl font-bold tracking-tight tabular-nums outline-none ${
                type === "expense"
                  ? "text-rose-600 dark:text-rose-400"
                  : type === "income"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-sky-600 dark:text-sky-400"
              }`}
            />
            <span className="text-sm font-bold text-slate-400 dark:text-slate-400">
              đ
            </span>
            <button
              type="button"
              onClick={handleAppendZeros}
              className="h-9 shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
            >
              000
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setAmountText(p.value)}
                className="h-8 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 tabular-nums transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Ví thanh toán / Chuyển khoản */}
        <div
          className={
            type === "transfer"
              ? "grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end"
              : ""
          }
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {type === "transfer"
                ? "Từ ví"
                : type === "income"
                  ? "Nhận vào ví"
                  : "Ví thanh toán"}
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}{" "}
                  {w.type === "credit"
                    ? `(Nợ: ${formatVnd(w.balance)})`
                    : `(${formatVnd(w.balance)})`}
                </option>
              ))}
            </select>
          </div>

          {type === "transfer" && (
            <>
              <button
                type="button"
                onClick={() => {
                  const tmp = walletId;
                  setWalletId(toWalletId);
                  setToWalletId(tmp);
                }}
                className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Đảo chiều ví"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Đến ví
                </label>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}{" "}
                      {w.type === "credit"
                        ? `(Nợ: ${formatVnd(w.balance)})`
                        : `(${formatVnd(w.balance)})`}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        {isCreditCardPayment && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200">
            <strong>Trả nợ thẻ tín dụng:</strong> Giảm dư nợ{" "}
            <strong>{destWallet?.name}</strong>, không tính chi tiêu 2 lần.
          </div>
        )}

        {/* 4. Danh mục 2 cấp */}
        {type !== "transfer" && (
          <div className="space-y-2.5">
            {frequentCategories.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Hay dùng gần đây
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {frequentCategories.map((cat) => {
                    const active = categoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCategoryId(cat.id);
                          setSelectedParentId(cat.parentId ?? cat.id);
                        }}
                        className={`flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium whitespace-nowrap transition ${
                          active
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        }`}
                      >
                        <span>{cat.icon}</span>
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex h-5 items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Danh mục
                </span>
                {resolvedJarId && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${JARS_CONFIG[resolvedJarId].bgClass} ${JARS_CONFIG[resolvedJarId].textClass}`}
                  >
                    Hũ {JARS_CONFIG[resolvedJarId].shortName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {parentCategories.map((p) => {
                  const isSelected =
                    selectedParentId === p.id || categoryId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedParentId(p.id);
                        setCategoryId(p.id);
                      }}
                      className={`flex min-h-10 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium leading-snug transition ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      <span className="shrink-0 text-base">{p.icon}</span>
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>

              {selectedParentId &&
                (childCategoriesByParent.get(selectedParentId)?.length ?? 0) >
                  0 && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 sm:grid-cols-3 dark:border-slate-700 dark:bg-slate-800/60">
                    {childCategoriesByParent.get(selectedParentId)!.map(
                      (child) => {
                        const active = categoryId === child.id;
                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => setCategoryId(child.id)}
                            className={`flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium leading-snug transition ${
                              active
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            <span className="shrink-0">{child.icon}</span>
                            <span>{child.name}</span>
                          </button>
                        );
                      },
                    )}
                  </div>
                )}
            </div>
          </div>
        )}

        {/* Xem trước chia 6 hũ khi Thu nhập */}
        {incomeJarPreview && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/40">
            <p className="mb-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
              Phân bổ tự động vào 6 chiếc hũ:
            </p>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
              {JARS_ORDER.map((jid) => (
                <div
                  key={jid}
                  className="flex items-center justify-between rounded-lg bg-white px-2 py-1 dark:bg-slate-900"
                >
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {jid}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {formatVnd(incomeJarPreview[jid])}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Ngày giao dịch (DD/MM/YYYY) & Ghi chú — căn đều tuyệt đối */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex h-5 items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ngày giao dịch
              </label>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDate(todayStr)}
                  className={`font-semibold ${
                    date === todayStr
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setDate(yesterdayStr)}
                  className={`font-semibold ${
                    date === yesterdayStr
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  Hôm qua
                </button>
              </div>
            </div>
            <DateInputVi
              value={date}
              onChange={setDate}
              required
              ariaLabel="Ngày giao dịch"
            />
          </div>

          <div>
            <div className="mb-1.5 flex h-5 items-center">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ghi chú
              </label>
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú ngắn..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {editingTransaction && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              <Trash2 className="h-4 w-4" />
              Xóa
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {saving
              ? "Đang lưu..."
              : editingTransaction
                ? "Cập nhật"
                : "Lưu giao dịch"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
