import {
  Banknote,
  Bell,
  BellOff,
  Building2,
  CheckCircle2,
  CreditCard,
  Pencil,
  Plus,
  Scale,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AmountInput } from "../components/common/AmountInput";
import { Modal } from "../components/common/Modal";
import { useAuth } from "../context/AuthContext";
import { useFinance } from "../context/FinanceContext";
import { getCreditCardSummary } from "../domain/creditCardEngine";
import {
  formatCommaDigits,
  formatDateVi,
  formatVnd,
  parseCommaDigits,
} from "../domain/format";
import { useTodayString } from "../hooks/useTodayString";
import {
  disableWebPush,
  enableWebPush,
  getSavedDeviceToken,
  isVapidConfigured,
  sendLocalTestNotification,
} from "../services/pushService";
import type { Wallet, WalletType } from "../types/finance";

const WALLET_TYPE_META: Record<
  WalletType,
  { label: string; icon: typeof Banknote; defaultColor: string }
> = {
  cash: { label: "Tiền mặt", icon: Banknote, defaultColor: "#10b981" },
  bank: { label: "Ngân hàng", icon: Building2, defaultColor: "#0ea5e9" },
  ewallet: { label: "Ví điện tử", icon: Smartphone, defaultColor: "#8b5cf6" },
  credit: { label: "Thẻ tín dụng", icon: CreditCard, defaultColor: "#f43f5e" },
};

const COLOR_PALETTE = [
  "#10b981",
  "#0ea5e9",
  "#8b5cf6",
  "#f59e0b",
  "#f43f5e",
  "#06b6d4",
  "#475569",
];

export function WalletsPage() {
  const { user } = useAuth();
  const {
    data,
    createWallet,
    updateWallet,
    deleteWallet,
    openQuickModal,
    pendingEditWalletId,
    requestEditWallet,
    saveFcmToken,
    deleteFcmToken,
  } = useFinance();
  const todayStr = useTodayString();

  // Modal tạo / sửa ví
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Wallet | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<WalletType>("bank");
  const [initialBalance, setInitialBalance] = useState("");
  const [creditLimit, setCreditLimit] = useState("30,000,000");
  const [statementDay, setStatementDay] = useState("5");
  const [dueDay, setDueDay] = useState("31");
  const [color, setColor] = useState("#0ea5e9");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal khớp số chốt sao kê
  const [reconcileCard, setReconcileCard] = useState<{
    wallet: Wallet;
    closedCycleEnd: string;
    autoAmount: number;
  } | null>(null);
  const [reconcileAmountStr, setReconcileAmountStr] = useState("");

  // Trạng thái Web Push PWA
  const [pushToken, setPushToken] = useState<string | null>(() =>
    getSavedDeviceToken(),
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  const normalWallets = useMemo(
    () => data.wallets.filter((w) => !w.isArchived && w.type !== "credit"),
    [data.wallets],
  );
  const creditCards = useMemo(
    () => data.wallets.filter((w) => !w.isArchived && w.type === "credit"),
    [data.wallets],
  );

  const openCreate = (presetType: WalletType = "bank") => {
    setEditing(null);
    setName("");
    setType(presetType);
    setInitialBalance("");
    setCreditLimit("30,000,000");
    setStatementDay("5");
    setDueDay("31");
    setColor(WALLET_TYPE_META[presetType].defaultColor);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (w: Wallet) => {
    setEditing(w);
    setName(w.name);
    setType(w.type);
    const initVal = w.initialBalance ?? 0;
    setInitialBalance(initVal > 0 ? formatCommaDigits(initVal) : "");
    setCreditLimit(formatCommaDigits(w.creditLimit ?? 30_000_000));
    setStatementDay(String(w.statementDay ?? 20));
    setDueDay(String(w.dueDay ?? 5));
    setColor(w.color || "#0ea5e9");
    setError(null);
    setModalOpen(true);
  };

  // Khi bấm "Nhập số dư ví ban đầu" từ bước cuối của Tour hướng dẫn, tự bật popup sửa ví
  useEffect(() => {
    if (!pendingEditWalletId) return;
    const target =
      normalWallets.find((w) => w.id === pendingEditWalletId) ??
      normalWallets[0];
    if (target) {
      openEdit(target);
      requestEditWallet(null);
    }
  }, [pendingEditWalletId, normalWallets, requestEditWallet]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Vui lòng nhập tên ví / tài khoản.");
      return;
    }

    setBusy(true);
    try {
      const parsedLimit = parseCommaDigits(creditLimit);
      const stmtDay = Math.min(31, Math.max(1, Number(statementDay) || 20));
      const dDay = Math.min(31, Math.max(1, Number(dueDay) || 5));

      if (editing) {
        const parsedInit = parseCommaDigits(initialBalance);
        await updateWallet(editing.id, {
          name: name.trim(),
          initialBalance: parsedInit,
          color,
          ...(editing.type === "credit"
            ? { creditLimit: parsedLimit, statementDay: stmtDay, dueDay: dDay }
            : {}),
        });
      } else {
        const parsedBalance = parseCommaDigits(initialBalance);
        await createWallet({
          name: name.trim(),
          type,
          balance: parsedBalance,
          initialBalance: parsedBalance,
          color,
          ...(type === "credit"
            ? { creditLimit: parsedLimit, statementDay: stmtDay, dueDay: dDay }
            : {}),
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu ví.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (w: Wallet) => {
    const usedCount = data.transactions.filter(
      (t) => t.walletId === w.id || t.toWalletId === w.id,
    ).length;
    if (usedCount > 0) {
      if (
        window.confirm(
          `Ví "${w.name}" đang có ${usedCount} giao dịch. Ẩn ví này thay vì xóa hẳn?`,
        )
      ) {
        await updateWallet(w.id, { isArchived: true });
      }
      return;
    }
    if (window.confirm(`Xóa vĩnh viễn ví "${w.name}"?`)) {
      await deleteWallet(w.id);
    }
  };

  const openReconcileModal = (
    wallet: Wallet,
    closedCycleEnd: string,
    currentStatementAmount: number,
    autoAmount: number,
  ) => {
    setReconcileCard({ wallet, closedCycleEnd, autoAmount });
    setReconcileAmountStr(
      currentStatementAmount > 0 ? formatCommaDigits(currentStatementAmount) : "",
    );
  };

  const handleSaveReconcile = async (e: FormEvent) => {
    e.preventDefault();
    if (!reconcileCard) return;
    setBusy(true);
    try {
      const amount = parseCommaDigits(reconcileAmountStr);
      const nextOverrides = {
        ...(reconcileCard.wallet.statementOverrides ?? {}),
        [reconcileCard.closedCycleEnd]: amount,
      };
      await updateWallet(reconcileCard.wallet.id, {
        statementOverrides: nextOverrides,
      });
      setReconcileCard(null);
    } finally {
      setBusy(false);
    }
  };

  const handleResetReconcile = async () => {
    if (!reconcileCard) return;
    setBusy(true);
    try {
      const nextOverrides = { ...(reconcileCard.wallet.statementOverrides ?? {}) };
      delete nextOverrides[reconcileCard.closedCycleEnd];
      await updateWallet(reconcileCard.wallet.id, {
        statementOverrides: nextOverrides,
      });
      setReconcileCard(null);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePush = async () => {
    setPushMessage(null);
    setPushBusy(true);
    try {
      if (pushToken) {
        const old = await disableWebPush();
        if (old) await deleteFcmToken(old);
        setPushToken(null);
        setPushMessage("Đã tắt thông báo hạn thẻ trên thiết bị này.");
      } else {
        const { token, platform } = await enableWebPush();
        await saveFcmToken(token, platform);
        setPushToken(token);
        setPushMessage(
          "Đã bật thông báo tự động (08:30 sáng trước hạn 5, 3, 1 & 0 ngày).",
        );
      }
    } catch (err) {
      setPushMessage(
        err instanceof Error ? err.message : "Không thể bật thông báo.",
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestNotification = async () => {
    setPushMessage(null);
    try {
      await sendLocalTestNotification(
        "FinFlow — Kiểm tra thông báo",
        "Thiết bị đã sẵn sàng nhận nhắc hạn thanh toán thẻ tín dụng!",
      );
      setPushMessage("Đã gửi thông báo thử trên thiết bị này.");
    } catch (err) {
      setPushMessage(
        err instanceof Error ? err.message : "Không thể gửi thông báo thử.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Ví & Thẻ
        </h1>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => openCreate("credit")}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <CreditCard className="h-4 w-4 shrink-0 text-rose-500" />
            Thêm thẻ
          </button>
          <button
            type="button"
            onClick={() => openCreate("bank")}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Thêm ví
          </button>
        </div>
      </div>

      {/* Ví thanh toán */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Ví thanh toán ({normalWallets.length})
          </h2>
          <span className="text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            Tổng: {formatVnd(normalWallets.reduce((s, w) => s + w.balance, 0))}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {normalWallets.map((w) => {
            const MetaIcon = WALLET_TYPE_META[w.type].icon;
            return (
              <div
                key={w.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: w.color }}
                    >
                      <MetaIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {w.name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {WALLET_TYPE_META[w.type].label}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(w)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                      {formatVnd(w.balance)}
                    </p>
                    {(w.initialBalance ?? 0) > 0 && (
                      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        Ban đầu: {formatVnd(w.initialBalance)}
                      </p>
                    )}
                  </div>
                  {(w.initialBalance ?? 0) === 0 && (
                    <button
                      type="button"
                      onClick={() => openEdit(w)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900"
                    >
                      Nhập số dư ban đầu
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Thẻ tín dụng + Thanh bật Web Push */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Thẻ tín dụng ({creditCards.length})
          </h2>
          <span className="text-sm font-bold text-rose-600 tabular-nums dark:text-rose-400">
            Tổng dư nợ:{" "}
            {formatVnd(creditCards.reduce((s, w) => s + w.balance, 0))}
          </span>
        </div>

        {/* Thanh cài đặt Web Push PWA nhắc hạn thanh toán */}
        {creditCards.length > 0 && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
                  {pushToken ? (
                    <Bell className="h-4.5 w-4.5" />
                  ) : (
                    <BellOff className="h-4.5 w-4.5" />
                  )}
                </span>
                <div>
                  <p className="text-xs font-bold text-sky-950 dark:text-sky-100">
                    Nhắc hạn thẻ tín dụng (Web Push PWA)
                  </p>
                  <p className="text-[11px] text-sky-800 dark:text-sky-300">
                    {pushToken
                      ? "Đang bật trên thiết bị này • 08:30 sáng trước hạn 5, 3, 1 & 0 ngày"
                      : user?.mode === "local"
                        ? "Đăng nhập Firebase để bật thông báo nền"
                        : isVapidConfigured()
                          ? "Tự báo lúc 08:30 sáng khi sắp đến hạn thanh toán"
                          : "Cần thêm VITE_FIREBASE_VAPID_KEY vào .env"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={pushBusy || user?.mode === "local"}
                  onClick={() => void handleTogglePush()}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition disabled:opacity-50 ${
                    pushToken
                      ? "border border-sky-300 bg-white text-sky-900 hover:bg-sky-100 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-200"
                      : "bg-sky-600 text-white hover:bg-sky-700"
                  }`}
                >
                  {pushToken ? (
                    <>
                      <BellOff className="h-3.5 w-3.5" />
                      Tắt thông báo
                    </>
                  ) : (
                    <>
                      <Bell className="h-3.5 w-3.5" />
                      {pushBusy ? "Đang bật..." : "Bật thông báo"}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestNotification()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Send className="h-3.5 w-3.5" />
                  Thử báo
                </button>
              </div>
            </div>
            {pushMessage && (
              <p className="mt-2.5 text-xs font-medium text-sky-900 dark:text-sky-200">
                {pushMessage}
              </p>
            )}
          </div>
        )}

        {creditCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
            Chưa có thẻ tín dụng nào. Nhấn <strong>"Thêm thẻ"</strong> để theo dõi hạn mức, chốt sao kê & nhắc hạn thanh toán.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {creditCards.map((cc) => {
              const s = getCreditCardSummary(cc, data.transactions, todayStr);
              const stmtMonthLabel = `${s.closedCycleEnd.slice(5, 7)}/${s.closedCycleEnd.slice(0, 4)}`;
              return (
                <div
                  key={cc.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    {/* Header thẻ */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cc.color }}
                        >
                          <CreditCard className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {cc.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Sao kê ngày {cc.statementDay ?? 20} • Hạn ngày{" "}
                            {cc.dueDay ?? 5}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(cc)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(cc)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Hạn mức & Tổng dư nợ */}
                    <div className="mt-4">
                      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          Tổng dư nợ:{" "}
                          <strong className="text-base whitespace-nowrap text-rose-600 tabular-nums dark:text-rose-400">
                            {formatVnd(s.currentDebt)}
                          </strong>
                        </span>
                        <span className="whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                          Hạn mức: {formatVnd(s.creditLimit)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${
                            s.utilizationPercent >= 80
                              ? "bg-rose-500"
                              : s.utilizationPercent >= 50
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${s.utilizationPercent}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Khả dụng: {formatVnd(s.availableLimit)}</span>
                        <span>Đã dùng {s.utilizationPercent}%</span>
                      </div>
                    </div>

                    {/* Tầng 1: Kỳ sao kê vừa chốt (cần thanh toán) */}
                    <div
                      className={`mt-4 rounded-xl border p-3.5 text-xs ${
                        s.isOverdue
                          ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40"
                          : s.isDueSoon
                            ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40"
                            : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            Kỳ sao kê {stmtMonthLabel}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDateVi(s.closedCycleStart)} →{" "}
                            {formatDateVi(s.closedCycleEnd)}
                          </p>
                        </div>
                        {s.isPaidInFull ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Đã thanh toán đủ
                          </span>
                        ) : s.remainingStatementDue > 0 ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                              s.isOverdue
                                ? "bg-rose-600 text-white"
                                : s.isDueSoon
                                  ? "bg-amber-500 text-slate-950"
                                  : "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100"
                            }`}
                          >
                            {s.daysUntilDue < 0
                              ? `Quá hạn ${Math.abs(s.daysUntilDue)} ngày`
                              : s.daysUntilDue === 0
                                ? "Hôm nay đến hạn!"
                                : `Còn ${s.daysUntilDue} ngày (${formatDateVi(s.closedDueDate)})`}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hạn: {formatDateVi(s.closedDueDate)}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Chốt sao kê{" "}
                            {s.isStatementOverridden && (
                              <strong className="text-sky-600 dark:text-sky-400">
                                (khớp tay)
                              </strong>
                            )}
                          </span>
                          <span className="font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                            {formatVnd(s.statementAmount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Đã thanh toán
                          </span>
                          <span className="font-bold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
                            {formatVnd(s.paidAfterStatement)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Còn cần trả
                          </span>
                          <span
                            className={`text-sm font-extrabold whitespace-nowrap tabular-nums ${
                              s.remainingStatementDue > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {formatVnd(s.remainingStatementDue)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Tầng 2: Kỳ mới chưa lên sao kê */}
                    <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-600 dark:text-slate-300">
                          Chi kỳ mới (chưa sao kê)
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateVi(s.unbilledCycleStart)} →{" "}
                          {formatDateVi(s.unbilledCycleEnd)}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                        {formatVnd(s.unbilledSpending)}
                      </span>
                    </div>
                  </div>

                  {/* 2 nút hành động đều nhau */}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openReconcileModal(
                          cc,
                          s.closedCycleEnd,
                          s.statementAmount,
                          s.autoStatementAmount,
                        )
                      }
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold whitespace-nowrap text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Scale className="h-3.5 w-3.5 shrink-0" />
                      Khớp sao kê
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openQuickModal(null, {
                          type: "transfer",
                          toWalletId: cc.id,
                          amount:
                            s.remainingStatementDue > 0
                              ? s.remainingStatementDue
                              : s.currentDebt,
                          note: `Thanh toán sao kê kỳ ${stmtMonthLabel}`,
                        })
                      }
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-sky-700"
                    >
                      Trả nợ sao kê
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal tạo / sửa ví */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Chỉnh sửa ví / thẻ" : "Thêm ví / tài khoản mới"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Loại tài khoản
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(WALLET_TYPE_META) as WalletType[]).map((t) => {
                  const Icon = WALLET_TYPE_META[t].icon;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setType(t);
                        setColor(WALLET_TYPE_META[t].defaultColor);
                      }}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-semibold transition ${
                        type === t
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-400 dark:bg-emerald-950 dark:text-emerald-200"
                          : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{WALLET_TYPE_META[t].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Tên ví / thẻ
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                type === "credit"
                  ? "VD: Thẻ VIB Cash Back"
                  : "VD: Vietcombank, Ví MoMo..."
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {type === "credit"
                ? "Dư nợ ban đầu (VNĐ)"
                : "Số dư ban đầu (VNĐ)"}
            </label>
            <AmountInput
              value={initialBalance}
              onChange={setInitialBalance}
              ariaLabel={
                type === "credit" ? "Dư nợ ban đầu" : "Số dư ban đầu"
              }
            />
            {type !== "credit" && (
              <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                {editing
                  ? "Tự động cập nhật chênh lệch vào số dư ví & 6 chiếc hũ."
                  : "Tự động chia vào 6 chiếc hũ."}
              </p>
            )}
          </div>

          {type === "credit" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Hạn mức thẻ (VNĐ)
                </label>
                <AmountInput
                  value={creditLimit}
                  onChange={setCreditLimit}
                  ariaLabel="Hạn mức thẻ"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ngày sao kê (1-31)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={statementDay}
                  onChange={(e) => setStatementDay(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ngày đến hạn (1-31)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Màu nhận diện
            </label>
            <div className="flex gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c
                      ? "ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900"
                      : ""
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Đang lưu..." : editing ? "Cập nhật" : "Tạo tài khoản"}
          </button>
        </form>
      </Modal>

      {/* Modal Khớp số chốt sao kê */}
      <Modal
        open={Boolean(reconcileCard)}
        onClose={() => setReconcileCard(null)}
        title="Khớp số tiền chốt sao kê"
        subtitle={
          reconcileCard
            ? `${reconcileCard.wallet.name} • Chốt ngày ${formatDateVi(reconcileCard.closedCycleEnd)}`
            : undefined
        }
      >
        {reconcileCard && (
          <form onSubmit={handleSaveReconcile} className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/60">
              <span className="text-slate-600 dark:text-slate-300">
                Số app tự tính theo giao dịch
              </span>
              <span className="font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                {formatVnd(reconcileCard.autoAmount)}
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Số chốt sao kê thực tế từ ngân hàng (VNĐ)
              </label>
              <AmountInput
                required
                autoFocus
                value={reconcileAmountStr}
                onChange={setReconcileAmountStr}
                ariaLabel="Số chốt sao kê thực tế"
              />
            </div>

            <div className="flex items-center gap-2">
              {reconcileCard.wallet.statementOverrides?.[
                reconcileCard.closedCycleEnd
              ] != null && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetReconcile()}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Dùng số tự động
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="h-11 flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? "Đang lưu..." : "Lưu số chốt sao kê"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
