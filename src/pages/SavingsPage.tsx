import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  CheckCircle2,
  Coins,
  Gift,
  Plus,
  RefreshCw,
  Scale,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { AmountInput } from "../components/common/AmountInput";
import { DateInputVi } from "../components/common/DateInputVi";
import { Modal } from "../components/common/Modal";
import { GoldAssetsSection } from "../components/savings/GoldAssetsSection";
import { useFinance } from "../context/FinanceContext";
import {
  addMonths,
  formatCommaDigits,
  formatDateVi,
  formatVnd,
  parseCommaDigits,
} from "../domain/format";
import { computeGoldPortfolioSummary } from "../domain/goldEngine";
import {
  calculateBankSavingStatus,
  calculateEarlyWithdrawalInterest,
  simulateFlexibleSaving,
} from "../domain/savingsEngine";
import { useTodayString } from "../hooks/useTodayString";
import type {
  BankSaving,
  FlexibleSaving,
  MaturityAction,
} from "../types/finance";

type FlexActionKind =
  | "deposit"
  | "withdraw"
  | "interest_withdraw"
  | "bonus"
  | "reconcile"
  | "rate";

export function SavingsPage() {
  const {
    data,
    createBankSaving,
    settleBankSaving,
    deleteBankSaving,
    createFlexibleSaving,
    addFlexibleEntry,
    updateFlexibleRates,
    deleteFlexibleSaving,
  } = useFinance();

  const todayStr = useTodayString();
  const normalWallets = useMemo(
    () => data.wallets.filter((w) => !w.isArchived && w.type !== "credit"),
    [data.wallets],
  );

  // ========= BANK SAVING CREATE MODAL =========
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankName, setBankName] = useState("Vietcombank");
  const [savingName, setSavingName] = useState("Tiết kiệm 6 tháng");
  const [principalStr, setPrincipalStr] = useState("");
  const [annualRateStr, setAnnualRateStr] = useState("5.5");
  const [startDate, setStartDate] = useState(todayStr);
  const [termMonths, setTermMonths] = useState("6");
  const [maturityAction, setMaturityAction] = useState<MaturityAction>("settle");
  const [isExistingBank, setIsExistingBank] = useState(false);
  const [sourceWalletId, setSourceWalletId] = useState("");

  // ========= BANK SETTLE / RENEW MODAL =========
  const [settlingSaving, setSettlingSaving] = useState<BankSaving | null>(null);
  const [settleMode, setSettleMode] = useState<MaturityAction>("settle");
  const [settleDate, setSettleDate] = useState(todayStr);
  const [actualInterestStr, setActualInterestStr] = useState("");
  const [nonTermRateStr, setNonTermRateStr] = useState("0.2");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [renewRateStr, setRenewRateStr] = useState("5.5");
  const [renewTermStr, setRenewTermStr] = useState("6");

  // ========= FLEXIBLE (MOMO) CREATE MODAL =========
  const [flexModalOpen, setFlexModalOpen] = useState(false);
  const [flexName, setFlexName] = useState("Túi Thần Tài");
  const [flexProvider, setFlexProvider] = useState("MoMo");
  const [flexRateStr, setFlexRateStr] = useState("4.0");
  const [flexCapStr, setFlexCapStr] = useState("100,000,000");
  const [flexDelayStr, setFlexDelayStr] = useState("1");
  const [flexInitAmountStr, setFlexInitAmountStr] = useState("");
  const [flexInitDate, setFlexInitDate] = useState(todayStr);
  const [flexIsExisting, setFlexIsExisting] = useState(false);
  const [flexSourceWalletId, setFlexSourceWalletId] = useState("");

  // ========= FLEXIBLE ACTION MODAL =========
  const [flexActionFund, setFlexActionFund] = useState<FlexibleSaving | null>(
    null,
  );
  const [flexActionType, setFlexActionType] =
    useState<FlexActionKind>("deposit");
  const [flexActionAmount, setFlexActionAmount] = useState("");
  const [flexActionDate, setFlexActionDate] = useState(todayStr);
  const [flexActionWalletId, setFlexActionWalletId] = useState("");
  const [flexActionNote, setFlexActionNote] = useState("");
  const [flexActionRate, setFlexActionRate] = useState("4.0");
  const [flexActionCap, setFlexActionCap] = useState("");
  const [flexActionDelay, setFlexActionDelay] = useState("1");

  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const activeBankSavings = useMemo(
    () => data.bankSavings.filter((s) => s.status === "active"),
    [data.bankSavings],
  );
  const settledBankSavings = useMemo(
    () => data.bankSavings.filter((s) => s.status === "settled"),
    [data.bankSavings],
  );

  const overview = useMemo(() => {
    let bankPrincipal = 0;
    let bankAccrued = 0;
    let bankDaily = 0;
    for (const s of activeBankSavings) {
      const st = calculateBankSavingStatus(s, todayStr);
      bankPrincipal += s.principal;
      bankAccrued += st.accruedInterest;
      bankDaily += st.dailyInterest;
    }

    let flexBalance = 0;
    let flexAccrued = 0;
    let flexDaily = 0;
    for (const f of data.flexibleSavings) {
      const sim = simulateFlexibleSaving(f, todayStr);
      flexBalance += sim.currentBalance;
      flexAccrued += sim.totalAccruedInterest;
      flexDaily += sim.todayInterest + sim.todayBonus;
    }

    const goldSummary = computeGoldPortfolioSummary(
      data.goldAssets,
      data.profile.goldMarketPrices,
    );

    return {
      totalAsset:
        bankPrincipal +
        bankAccrued +
        flexBalance +
        goldSummary.totalNetWorthValue,
      totalAccrued: bankAccrued + flexAccrued,
      totalDaily: bankDaily + flexDaily,
    };
  }, [
    activeBankSavings,
    data.flexibleSavings,
    data.goldAssets,
    data.profile.goldMarketPrices,
    todayStr,
  ]);

  const activeFundSim = useMemo(
    () => (flexActionFund ? simulateFlexibleSaving(flexActionFund, todayStr) : null),
    [flexActionFund, todayStr],
  );

  const pickDefaultWalletId = () =>
    normalWallets.slice().sort((a, b) => b.balance - a.balance)[0]?.id ??
    normalWallets[0]?.id ??
    "";

  const openBankCreate = () => {
    setModalError(null);
    setBankName("Vietcombank");
    setSavingName("Tiết kiệm 6 tháng");
    setPrincipalStr("");
    setAnnualRateStr("5.5");
    setStartDate(todayStr);
    setTermMonths("6");
    setMaturityAction("settle");
    setIsExistingBank(true);
    setSourceWalletId(pickDefaultWalletId());
    setBankModalOpen(true);
  };

  const handleBankCreate = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const principal = parseCommaDigits(principalStr);
    const rate = Number(annualRateStr);
    const term = Math.max(1, Math.round(Number(termMonths) || 6));
    if (principal <= 0) {
      setModalError("Vui lòng nhập số tiền gốc lớn hơn 0.");
      return;
    }
    if (!Number.isFinite(rate) || rate < 0) {
      setModalError("Lãi suất không hợp lệ.");
      return;
    }

    setBusy(true);
    try {
      await createBankSaving({
        bankName: bankName.trim() || "Ngân hàng",
        name: savingName.trim() || `Tiết kiệm ${term} tháng`,
        principal,
        annualRate: rate,
        startDate,
        termMonths: term,
        maturityDate: addMonths(startDate, term),
        maturityAction,
        isExisting: isExistingBank,
        sourceWalletId: isExistingBank ? null : sourceWalletId || null,
      });
      setBankModalOpen(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Không thể lưu sổ tiết kiệm.",
      );
    } finally {
      setBusy(false);
    }
  };

  const openSettleModal = (s: BankSaving) => {
    setModalError(null);
    const st = calculateBankSavingStatus(s, todayStr);
    setSettlingSaving(s);
    setSettleMode(s.maturityAction);
    setSettleDate(todayStr);
    setActualInterestStr(
      formatCommaDigits(
        st.isMatured ? st.expectedMaturityInterest : st.accruedInterest,
      ),
    );
    setNonTermRateStr("0.2");
    setTargetWalletId(s.sourceWalletId || normalWallets[0]?.id || "");
    setRenewRateStr(String(s.annualRate));
    setRenewTermStr(String(s.termMonths));
  };

  const handleSettleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!settlingSaving) return;
    setModalError(null);
    const actualInterest = parseCommaDigits(actualInterestStr);
    setBusy(true);
    try {
      await settleBankSaving({
        savingId: settlingSaving.id,
        settleDate,
        actualInterest,
        targetWalletId: targetWalletId || normalWallets[0]?.id || "",
        mode: settleMode,
        newAnnualRate: Number(renewRateStr) || settlingSaving.annualRate,
        newTermMonths: Math.max(
          1,
          Number(renewTermStr) || settlingSaving.termMonths,
        ),
      });
      setSettlingSaving(null);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Không thể xử lý tất toán.",
      );
    } finally {
      setBusy(false);
    }
  };

  const openFlexCreate = () => {
    setModalError(null);
    setFlexName("Túi Thần Tài");
    setFlexProvider("MoMo");
    setFlexRateStr("4.0");
    setFlexCapStr("100,000,000");
    setFlexDelayStr("1");
    setFlexInitAmountStr("");
    setFlexInitDate(todayStr);
    setFlexIsExisting(true);
    setFlexSourceWalletId(pickDefaultWalletId());
    setFlexModalOpen(true);
  };

  const handleFlexCreate = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const rate = Number(flexRateStr);
    const initAmt = parseCommaDigits(flexInitAmountStr);
    const capVal = parseCommaDigits(flexCapStr);
    if (!flexName.trim() || !Number.isFinite(rate)) {
      setModalError("Vui lòng nhập đầy đủ tên quỹ và lãi suất.");
      return;
    }

    setBusy(true);
    try {
      await createFlexibleSaving({
        name: flexName.trim(),
        provider: flexProvider.trim() || "MoMo",
        rateHistory: [{ effectiveDate: flexInitDate, annualRate: rate }],
        interestCap: capVal > 0 ? capVal : null,
        interestDelayDays: Math.max(0, Math.round(Number(flexDelayStr) || 0)),
        initialDeposit: initAmt,
        initialDate: flexInitDate,
        isExisting: flexIsExisting,
        sourceWalletId: flexIsExisting ? null : flexSourceWalletId || null,
      });
      setFlexModalOpen(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Không thể tạo quỹ sinh lời.",
      );
    } finally {
      setBusy(false);
    }
  };

  const openFlexAction = (fund: FlexibleSaving, action: FlexActionKind) => {
    setModalError(null);
    const sim = simulateFlexibleSaving(fund, todayStr);
    setFlexActionFund(fund);
    setFlexActionType(action);
    setFlexActionDate(todayStr);
    setFlexActionWalletId(pickDefaultWalletId());
    setFlexActionNote(action === "bonus" ? "Thưởng x2 tiền lời MoMo" : "");
    if (action === "reconcile") {
      setFlexActionAmount(formatCommaDigits(sim.currentBalance));
    } else if (action === "bonus") {
      const suggestedBonus =
        sim.todayInterest > 0 ? sim.todayInterest : sim.estimatedDailyInterest;
      setFlexActionAmount(
        suggestedBonus > 0 ? formatCommaDigits(suggestedBonus) : "",
      );
    } else if (action === "interest_withdraw") {
      const withdrawable = Math.max(
        0,
        sim.totalAccruedInterest - sim.totalInterestWithdrawn,
      );
      setFlexActionAmount(
        withdrawable > 0 ? formatCommaDigits(withdrawable) : "",
      );
    } else {
      setFlexActionAmount("");
    }
    setFlexActionRate(String(sim.currentRate));
    setFlexActionCap(fund.interestCap ? formatCommaDigits(fund.interestCap) : "");
    setFlexActionDelay(String(fund.interestDelayDays));
  };

  const handleFlexActionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!flexActionFund) return;
    setModalError(null);
    setBusy(true);
    try {
      if (flexActionType === "rate") {
        const nextRate = Number(flexActionRate);
        if (!Number.isFinite(nextRate) || nextRate < 0) {
          setModalError("Lãi suất không hợp lệ.");
          setBusy(false);
          return;
        }
        const capVal = parseCommaDigits(flexActionCap);
        await updateFlexibleRates(
          flexActionFund.id,
          flexActionDate,
          nextRate,
          capVal > 0 ? capVal : null,
          Math.max(0, Math.round(Number(flexActionDelay) || 0)),
        );
      } else {
        const amt = parseCommaDigits(flexActionAmount);
        if (amt <= 0 && flexActionType !== "reconcile") {
          setModalError("Vui lòng nhập số tiền lớn hơn 0.");
          setBusy(false);
          return;
        }
        const noWalletLink =
          flexActionType === "reconcile" || flexActionType === "bonus";
        await addFlexibleEntry(flexActionFund.id, {
          type: flexActionType,
          date: flexActionDate,
          amount: Math.max(0, amt),
          linkedWalletId: noWalletLink ? null : flexActionWalletId || null,
          note: flexActionNote.trim(),
        });
      }
      setFlexActionFund(null);
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : "Không thể lưu cập nhật. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Tiết kiệm & MoMo
        </h1>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={openFlexCreate}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-pink-200 bg-pink-50 px-3.5 text-xs font-semibold whitespace-nowrap text-pink-700 transition hover:bg-pink-100 dark:border-pink-800 dark:bg-pink-950 dark:text-pink-200 dark:hover:bg-pink-900"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            Thêm quỹ ngày
          </button>
          <button
            type="button"
            onClick={openBankCreate}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Mở sổ
          </button>
        </div>
      </div>

      {/* Tổng quan tiết kiệm sinh lời — 3 thẻ đối xứng */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng tiết kiệm
          </p>
          <p className="mt-1.5 text-2xl font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
            {formatVnd(overview.totalAsset)}
          </p>
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng lãi tích lũy
          </p>
          <p className="mt-1.5 text-2xl font-extrabold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
            +{formatVnd(overview.totalAccrued)}
          </p>
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Lãi hôm nay
          </p>
          <p className="mt-1.5 text-2xl font-extrabold whitespace-nowrap text-amber-600 tabular-nums dark:text-amber-400">
            +{formatVnd(overview.totalDaily)} / ngày
          </p>
        </div>
      </div>

      {/* Section 1: Túi Thần Tài (MoMo) & Quỹ sinh lời theo ngày */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Sparkles className="h-4.5 w-4.5 text-pink-500" />
          Túi Thần Tài (MoMo) & Quỹ sinh lời theo ngày
        </h2>

        {data.flexibleSavings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
            Chưa có quỹ sinh lời theo ngày nào. Nhấn{" "}
            <strong>"Thêm Túi Thần Tài / Quỹ ngày"</strong> để tự động tính lãi kép hằng ngày.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.flexibleSavings.map((fund) => {
              const sim = simulateFlexibleSaving(fund, todayStr);
              const todayTotalYield = sim.todayInterest + sim.todayBonus;
              return (
                <div
                  key={fund.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-pink-100 px-2 py-0.5 text-[11px] font-bold text-pink-700 dark:bg-pink-950 dark:text-pink-300">
                            {fund.provider}
                          </span>
                          <h3 className="font-bold text-slate-900 dark:text-white">
                            {fund.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Lãi suất: <strong>{sim.currentRate}%/năm</strong> • Độ trễ:{" "}
                          <strong>T+{fund.interestDelayDays}</strong>
                          {fund.interestCap
                            ? ` • Hạn mức: ${formatVnd(fund.interestCap)}`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa quỹ "${fund.name}"?`)) {
                            void deleteFlexibleSaving(fund.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Số dư hiện tại (đã gồm lãi kép & thưởng)
                        </p>
                        <p className="text-2xl font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                          {formatVnd(sim.currentBalance)}
                        </p>
                      </div>
                      <div className="text-right">
                        {todayTotalYield > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-emerald-800 tabular-nums dark:bg-emerald-950 dark:text-emerald-300">
                            +{formatVnd(todayTotalYield)} hôm nay
                          </span>
                        ) : sim.pendingBalance > 0 &&
                          sim.estimatedDailyInterest > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-amber-800 tabular-nums dark:bg-amber-950 dark:text-amber-300">
                            Chờ T+{fund.interestDelayDays} • Dự kiến +
                            {formatVnd(sim.estimatedDailyInterest)}/ngày
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            +0 đ hôm nay
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Lưới 2x2 đều đặn trên mọi kích thước màn hình */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                      <div className="flex flex-col justify-between">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Gốc ròng
                        </p>
                        <p className="mt-0.5 font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                          {formatVnd(sim.netPrincipal)}
                        </p>
                      </div>
                      <div className="flex flex-col justify-between">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Lãi tích lũy
                        </p>
                        <p className="mt-0.5 font-bold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
                          {sim.totalAccruedInterest >= 0 ? "+" : ""}
                          {formatVnd(sim.totalAccruedInterest)}
                        </p>
                      </div>
                      <div className="flex flex-col justify-between">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Thưởng x2
                        </p>
                        <p className="mt-0.5 font-bold whitespace-nowrap text-pink-600 tabular-nums dark:text-pink-400">
                          +{formatVnd(sim.totalBonusInterest)}
                        </p>
                      </div>
                      <div className="flex flex-col justify-between">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Chờ T+{fund.interestDelayDays}
                        </p>
                        <p className="mt-0.5 font-bold whitespace-nowrap text-amber-600 tabular-nums dark:text-amber-400">
                          {formatVnd(sim.pendingBalance)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Các thao tác nhanh — lưới nút đều đặn 2x3 / 3x2 */}
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "bonus")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-pink-600 px-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-pink-700"
                    >
                      <Gift className="h-3.5 w-3.5 shrink-0" />
                      Thưởng x2
                    </button>
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "deposit")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold whitespace-nowrap text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5 shrink-0" />
                      Nạp thêm
                    </button>
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "withdraw")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 text-xs font-semibold whitespace-nowrap text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200 dark:hover:bg-sky-900"
                    >
                      <ArrowUpFromLine className="h-3.5 w-3.5 shrink-0" />
                      Rút gốc
                    </button>
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "interest_withdraw")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold whitespace-nowrap text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
                    >
                      <Coins className="h-3.5 w-3.5 shrink-0" />
                      Rút lãi
                    </button>
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "reconcile")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-2.5 text-xs font-semibold whitespace-nowrap text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Scale className="h-3.5 w-3.5 shrink-0" />
                      Đối soát
                    </button>
                    <button
                      type="button"
                      onClick={() => openFlexAction(fund, "rate")}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-2.5 text-xs font-semibold whitespace-nowrap text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Settings2 className="h-3.5 w-3.5 shrink-0" />
                      Lãi suất
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Sổ tiết kiệm ngân hàng */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Building2 className="h-4.5 w-4.5 text-emerald-600" />
          Sổ tiết kiệm ngân hàng ({activeBankSavings.length} đang gửi)
        </h2>

        {activeBankSavings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
            Chưa có sổ tiết kiệm ngân hàng nào đang gửi. Nhấn{" "}
            <strong>"Mở sổ tiết kiệm"</strong> để theo dõi tiến độ lãi hằng ngày.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {activeBankSavings.map((s) => {
              const st = calculateBankSavingStatus(s, todayStr);
              return (
                <div
                  key={s.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {s.bankName}
                          </span>
                          <h3 className="font-bold text-slate-900 dark:text-white">
                            {s.name}
                          </h3>
                          {st.isMatured && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Đã đáo hạn!
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Kỳ hạn {s.termMonths} tháng • Lãi suất{" "}
                          <strong>{s.annualRate}%/năm</strong> •{" "}
                          {formatDateVi(s.startDate)} → {formatDateVi(s.maturityDate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa sổ "${s.name}"?`)) {
                            void deleteBankSaving(s.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          Đã gửi{" "}
                          <strong>
                            {st.elapsedDays}/{st.totalDays}
                          </strong>{" "}
                          ngày ({st.progressPercent}%)
                        </span>
                        <span className="font-semibold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
                          +{formatVnd(st.dailyInterest)} / ngày
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${st.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:bg-slate-800/60">
                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tiền gốc
                        </p>
                        <p className="font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                          {formatVnd(s.principal)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Lãi tạm tính
                        </p>
                        <p className="font-bold whitespace-nowrap text-emerald-600 tabular-nums dark:text-emerald-400">
                          +{formatVnd(st.accruedInterest)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Dự kiến cuối kỳ
                        </p>
                        <p className="font-bold whitespace-nowrap text-sky-600 tabular-nums dark:text-sky-400">
                          +{formatVnd(st.expectedMaturityInterest)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {st.remainingDays > 0
                        ? `Còn ${st.remainingDays} ngày tới đáo hạn`
                        : "Sẵn sàng tất toán / tái tục"}
                    </span>
                    <button
                      type="button"
                      onClick={() => openSettleModal(s)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Tất toán / Tái tục
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {settledBankSavings.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Sổ đã tất toán ({settledBankSavings.length})
            </h3>
            <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {settledBankSavings.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {s.bankName} — {s.name}
                    </span>
                    <span className="ml-2 text-slate-400">
                      ({s.settledDate ? formatDateVi(s.settledDate) : ""})
                    </span>
                  </div>
                  <div className="whitespace-nowrap tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">
                      Gốc {formatVnd(s.principal)}
                    </span>
                    <span className="ml-2 font-bold text-emerald-600 dark:text-emerald-400">
                      +Lãi {formatVnd(s.settledInterest ?? 0)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Tài sản Vàng */}
      <GoldAssetsSection />

      {/* Modal mở sổ tiết kiệm ngân hàng */}
      <Modal
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        title="Mở sổ tiết kiệm ngân hàng"
      >
        <form onSubmit={handleBankCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ngân hàng
              </label>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tên sổ
              </label>
              <input
                type="text"
                required
                value={savingName}
                onChange={(e) => setSavingName(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Số tiền gốc (VNĐ)
              </label>
              <AmountInput
                required
                value={principalStr}
                onChange={setPrincipalStr}
                ariaLabel="Số tiền gốc"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Lãi suất (%/năm)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={annualRateStr}
                onChange={(e) => setAnnualRateStr(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ngày bắt đầu gửi
              </label>
              <DateInputVi
                value={startDate}
                onChange={setStartDate}
                required
                ariaLabel="Ngày bắt đầu gửi"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Kỳ hạn (tháng)
              </label>
              <select
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {[1, 2, 3, 6, 9, 12, 18, 24, 36].map((m) => (
                  <option key={m} value={m}>
                    {m} tháng
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Phương thức dự kiến khi đáo hạn
            </label>
            <select
              value={maturityAction}
              onChange={(e) =>
                setMaturityAction(e.target.value as MaturityAction)
              }
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="settle">Tất toán cả gốc & lãi về ví</option>
              <option value="renew_principal">Tái tục gốc, nhận lãi về ví</option>
              <option value="renew_all">Tái tục gốc + lãi (lãi kép)</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <input
              type="checkbox"
              checked={isExistingBank}
              onChange={(e) => setIsExistingBank(e.target.checked)}
              className="accent-emerald-600"
            />
            <span>Khoản gửi có sẵn (không trừ ví)</span>
          </label>

          {!isExistingBank && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Trích từ ví (Chuyển khoản nội bộ)
              </label>
              <select
                value={sourceWalletId}
                onChange={(e) => setSourceWalletId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {normalWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatVnd(w.balance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {modalError && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200">
              {modalError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Đang tạo..." : "Lưu sổ tiết kiệm"}
          </button>
        </form>
      </Modal>

      {/* Modal Tất toán / Tái tục / Tất toán sớm */}
      <Modal
        open={Boolean(settlingSaving)}
        onClose={() => setSettlingSaving(null)}
        title="Tất toán / Tái tục sổ tiết kiệm"
        subtitle={
          settlingSaving
            ? `${settlingSaving.bankName} — ${settlingSaving.name} (Gốc ${formatVnd(settlingSaving.principal)})`
            : undefined
        }
      >
        {settlingSaving && (
          <form onSubmit={handleSettleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Hình thức xử lý
              </label>
              <select
                value={settleMode}
                onChange={(e) =>
                  setSettleMode(e.target.value as MaturityAction)
                }
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="settle">
                  Tất toán về ví (hoàn gốc + ghi nhận Thu nhập lãi)
                </option>
                <option value="renew_principal">
                  Tái tục gốc, nhận lãi về ví (ghi Thu nhập lãi)
                </option>
                <option value="renew_all">
                  Tái tục gốc + lãi (lãi nhập gốc kỳ mới)
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ngày thực hiện
                </label>
                <DateInputVi
                  value={settleDate}
                  onChange={setSettleDate}
                  required
                  ariaLabel="Ngày thực hiện"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Tiền lãi thực nhận (VNĐ)
                </label>
                <AmountInput
                  required
                  value={actualInterestStr}
                  onChange={setActualInterestStr}
                  ariaLabel="Tiền lãi thực nhận"
                />
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 p-3 text-xs dark:bg-amber-950/60">
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                Tính nhanh tất toán trước hạn (lãi không kỳ hạn):
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  step="0.05"
                  value={nonTermRateStr}
                  onChange={(e) => setNonTermRateStr(e.target.value)}
                  className="h-9 w-24 rounded-lg border border-amber-200 bg-white px-2.5 text-xs text-slate-900 dark:border-amber-800 dark:bg-slate-900 dark:text-slate-100"
                />
                <span className="text-amber-700 dark:text-amber-300">
                  %/năm
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const early = calculateEarlyWithdrawalInterest(
                      settlingSaving.principal,
                      Number(nonTermRateStr) || 0,
                      settlingSaving.startDate,
                      settleDate,
                    );
                    setActualInterestStr(formatCommaDigits(early));
                  }}
                  className="ml-auto rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Áp dụng lãi sớm
                </button>
              </div>
            </div>

            {settleMode !== "renew_all" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ví nhận tiền (tiền lãi tự ghi nhận Thu nhập & chia 6 hũ)
                </label>
                <select
                  value={targetWalletId}
                  onChange={(e) => setTargetWalletId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {normalWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatVnd(w.balance)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {settleMode !== "settle" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Lãi suất kỳ mới (%/năm)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={renewRateStr}
                    onChange={(e) => setRenewRateStr(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Kỳ hạn mới (tháng)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={renewTermStr}
                    onChange={(e) => setRenewTermStr(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {modalError && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200">
                {modalError}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? "Đang xử lý..." : "Xác nhận"}
            </button>
          </form>
        )}
      </Modal>

      {/* Modal tạo Túi Thần Tài / Quỹ sinh lời theo ngày */}
      <Modal
        open={flexModalOpen}
        onClose={() => setFlexModalOpen(false)}
        title="Thêm Túi Thần Tài / Quỹ sinh lời theo ngày"
      >
        <form onSubmit={handleFlexCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tên quỹ
              </label>
              <input
                type="text"
                required
                value={flexName}
                onChange={(e) => setFlexName(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nền tảng / Ví
              </label>
              <input
                type="text"
                required
                value={flexProvider}
                onChange={(e) => setFlexProvider(e.target.value)}
                placeholder="MoMo, ZaloPay..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Lãi suất (%/năm)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={flexRateStr}
                onChange={(e) => setFlexRateStr(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Độ trễ (T+ngày)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                value={flexDelayStr}
                onChange={(e) => setFlexDelayStr(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Hạn mức lãi (VNĐ)
              </label>
              <AmountInput
                value={flexCapStr}
                onChange={setFlexCapStr}
                ariaLabel="Hạn mức lãi"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Số tiền ban đầu (VNĐ)
              </label>
              <AmountInput
                value={flexInitAmountStr}
                onChange={setFlexInitAmountStr}
                ariaLabel="Số tiền ban đầu"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ngày bắt đầu
              </label>
              <DateInputVi
                value={flexInitDate}
                onChange={setFlexInitDate}
                required
                ariaLabel="Ngày bắt đầu"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <input
              type="checkbox"
              checked={flexIsExisting}
              onChange={(e) => setFlexIsExisting(e.target.checked)}
              className="accent-emerald-600"
            />
            <span>Số dư có sẵn (không trừ ví, tính lãi ngay)</span>
          </label>

          {!flexIsExisting && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nạp từ ví
              </label>
              <select
                value={flexSourceWalletId}
                onChange={(e) => setFlexSourceWalletId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {normalWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatVnd(w.balance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {modalError && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200">
              {modalError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Đang tạo..." : "Tạo quỹ sinh lời ngày"}
          </button>
        </form>
      </Modal>

      {/* Modal thao tác Túi Thần Tài */}
      <Modal
        open={Boolean(flexActionFund)}
        onClose={() => setFlexActionFund(null)}
        title={
          flexActionType === "bonus"
            ? "Thưởng x2 tiền lời"
            : flexActionType === "deposit"
              ? "Nạp thêm"
              : flexActionType === "withdraw"
                ? "Rút gốc về ví"
                : flexActionType === "interest_withdraw"
                  ? "Rút lãi về ví"
                  : flexActionType === "reconcile"
                    ? "Đối soát số dư"
                    : "Cập nhật lãi suất"
        }
        subtitle={
          flexActionFund
            ? `${flexActionFund.provider} — ${flexActionFund.name}`
            : undefined
        }
      >
        <form onSubmit={handleFlexActionSubmit} className="space-y-3.5">
          {flexActionType === "rate" ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Ngày áp dụng
                  </label>
                  <DateInputVi
                    value={flexActionDate}
                    onChange={setFlexActionDate}
                    required
                    ariaLabel="Ngày áp dụng lãi suất"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Lãi suất mới (%/năm)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={flexActionRate}
                    onChange={(e) => setFlexActionRate(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Hạn mức hưởng lãi (VNĐ)
                  </label>
                  <AmountInput
                    value={flexActionCap}
                    onChange={setFlexActionCap}
                    ariaLabel="Hạn mức hưởng lãi"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Độ trễ (T+ngày)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={flexActionDelay}
                    onChange={(e) => setFlexActionDelay(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {flexActionType === "bonus" && activeFundSim && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-200 bg-pink-50 px-3.5 py-2.5 text-xs text-pink-800 dark:border-pink-800 dark:bg-pink-950/60 dark:text-pink-200">
                  <span>Cộng vào số dư sinh lời (không trừ ví).</span>
                  {(activeFundSim.todayInterest > 0 ||
                    activeFundSim.estimatedDailyInterest > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        setFlexActionAmount(
                          formatCommaDigits(
                            activeFundSim.todayInterest > 0
                              ? activeFundSim.todayInterest
                              : activeFundSim.estimatedDailyInterest,
                          ),
                        )
                      }
                      className="rounded-lg bg-pink-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-pink-700"
                    >
                      Điền = lãi ngày (
                      {formatVnd(
                        activeFundSim.todayInterest > 0
                          ? activeFundSim.todayInterest
                          : activeFundSim.estimatedDailyInterest,
                      )}
                      )
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {flexActionType === "reconcile"
                      ? "Số dư thực tế (VNĐ)"
                      : flexActionType === "bonus"
                        ? "Tiền thưởng nhận được (VNĐ)"
                        : "Số tiền (VNĐ)"}
                  </label>
                  <AmountInput
                    required
                    autoFocus
                    value={flexActionAmount}
                    onChange={setFlexActionAmount}
                    ariaLabel={
                      flexActionType === "reconcile"
                        ? "Số dư thực tế"
                        : flexActionType === "bonus"
                          ? "Tiền thưởng nhận được"
                          : "Số tiền"
                    }
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Ngày
                  </label>
                  <DateInputVi
                    value={flexActionDate}
                    onChange={setFlexActionDate}
                    required
                    ariaLabel="Ngày"
                  />
                </div>
              </div>

              {flexActionType !== "reconcile" && flexActionType !== "bonus" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {flexActionType === "deposit" ? "Nạp từ ví" : "Nhận về ví"}
                  </label>
                  <select
                    value={flexActionWalletId}
                    onChange={(e) => setFlexActionWalletId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {normalWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatVnd(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={flexActionNote}
                  onChange={(e) => setFlexActionNote(e.target.value)}
                  placeholder={
                    flexActionType === "reconcile"
                      ? "Khớp số dư thực tế theo app MoMo"
                      : flexActionType === "bonus"
                        ? "Thưởng x2 tiền lời MoMo"
                        : "Ghi chú ngắn..."
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </>
          )}

          {modalError && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200">
              {modalError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Đang lưu..." : "Xác nhận"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
