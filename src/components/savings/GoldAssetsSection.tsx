import {
  Coins,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useFinance } from "../../context/FinanceContext";
import {
  formatCommaDigits,
  formatDateVi,
  formatVnd,
  parseCommaDigits,
} from "../../domain/format";
import {
  computeGoldPortfolioSummary,
  fetchLiveGoldPrices,
  formatChi,
  GOLD_TYPES_META,
  GOLD_TYPES_ORDER,
} from "../../domain/goldEngine";
import { useTodayString } from "../../hooks/useTodayString";
import type { GoldAsset, GoldMarketPrices, GoldType } from "../../types/finance";
import { AmountInput } from "../common/AmountInput";
import { DateInputVi } from "../common/DateInputVi";
import { Modal } from "../common/Modal";

function parseChiInput(raw: string): number {
  const normalized = raw.trim().replace(",", ".");
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 1000) / 1000;
}

function formatUpdatedTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} ${dd}/${mo}`;
}

export function GoldAssetsSection() {
  const {
    data,
    createGoldAsset,
    updateGoldAsset,
    deleteGoldAsset,
    updateGoldMarketPrices,
  } = useFinance();
  const todayStr = useTodayString();

  const normalWallets = useMemo(
    () => data.wallets.filter((w) => !w.isArchived && w.type !== "credit"),
    [data.wallets],
  );

  const marketPrices = data.profile.goldMarketPrices;

  const summary = useMemo(
    () => computeGoldPortfolioSummary(data.goldAssets, marketPrices),
    [data.goldAssets, marketPrices],
  );

  // ========= LIVE PRICE SYNC STATE =========
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [priceNotice, setPriceNotice] = useState<string | null>(null);
  const autoFetchedRef = useRef(false);

  // ========= MANUAL PRICE MODAL =========
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [manualRingPrice, setManualRingPrice] = useState("");
  const [manualSjcPrice, setManualSjcPrice] = useState("");

  // ========= ADD / EDIT GOLD LOT MODAL =========
  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [editingLot, setEditingLot] = useState<GoldAsset | null>(null);
  const [goldType, setGoldType] = useState<GoldType>("ring_9999");
  const [qtyStr, setQtyStr] = useState("1");
  const [isExisting, setIsExisting] = useState(false);
  const [unknownCost, setUnknownCost] = useState(false);
  const [buyPriceStr, setBuyPriceStr] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(todayStr);
  const [sourceWalletId, setSourceWalletId] = useState("");
  const [note, setNote] = useState("");

  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const handleRefreshOnlinePrices = async (silent = false) => {
    setFetchingPrice(true);
    if (!silent) setPriceNotice(null);
    try {
      const live = await fetchLiveGoldPrices();
      const now = new Date().toISOString();
      const patch: Partial<GoldMarketPrices> = {};
      if (live.ring_9999 && live.ring_9999 > 0) {
        patch.ring_9999 = {
          buyPricePerChi: live.ring_9999,
          updatedAt: now,
          source: "auto",
        };
      }
      if (live.sjc_bar && live.sjc_bar > 0) {
        patch.sjc_bar = {
          buyPricePerChi: live.sjc_bar,
          updatedAt: now,
          source: "auto",
        };
      }
      if (Object.keys(patch).length > 0) {
        await updateGoldMarketPrices(patch);
        if (!silent) setPriceNotice("Đã cập nhật giá vàng trực tuyến.");
      }
    } catch {
      if (!silent) {
        setPriceNotice(
          "Không thể lấy giá online lúc này. Bạn có thể bấm 'Sửa giá' để nhập thủ công.",
        );
      }
    } finally {
      setFetchingPrice(false);
    }
  };

  // Tự động lấy giá 1 lần nếu đã có lô vàng mà giá thị trường chưa cập nhật trong 6 giờ gần nhất
  useEffect(() => {
    if (autoFetchedRef.current || data.goldAssets.length === 0) return;
    const ringTs = marketPrices?.ring_9999?.updatedAt
      ? Date.parse(marketPrices.ring_9999.updatedAt)
      : 0;
    const sjcTs = marketPrices?.sjc_bar?.updatedAt
      ? Date.parse(marketPrices.sjc_bar.updatedAt)
      : 0;
    const latestTs = Math.max(ringTs, sjcTs);
    const sixHours = 6 * 60 * 60 * 1000;
    if (!latestTs || Date.now() - latestTs > sixHours) {
      autoFetchedRef.current = true;
      void handleRefreshOnlinePrices(true);
    }
  }, [data.goldAssets.length, marketPrices]);

  const openPriceModal = () => {
    setModalError(null);
    const ringVal = marketPrices?.ring_9999?.buyPricePerChi ?? 0;
    const sjcVal = marketPrices?.sjc_bar?.buyPricePerChi ?? 0;
    setManualRingPrice(ringVal > 0 ? formatCommaDigits(ringVal) : "");
    setManualSjcPrice(sjcVal > 0 ? formatCommaDigits(sjcVal) : "");
    setPriceModalOpen(true);
  };

  const handleSaveManualPrices = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const ring = parseCommaDigits(manualRingPrice);
    const sjc = parseCommaDigits(manualSjcPrice);
    if (ring <= 0 && sjc <= 0) {
      setModalError("Vui lòng nhập ít nhất 1 mức giá mua vào lớn hơn 0.");
      return;
    }

    setBusy(true);
    try {
      const now = new Date().toISOString();
      const patch: Partial<GoldMarketPrices> = {};
      if (ring > 0) {
        patch.ring_9999 = {
          buyPricePerChi: ring,
          updatedAt: now,
          source: "manual",
        };
      }
      if (sjc > 0) {
        patch.sjc_bar = {
          buyPricePerChi: sjc,
          updatedAt: now,
          source: "manual",
        };
      }
      await updateGoldMarketPrices(patch);
      setPriceNotice(null);
      setPriceModalOpen(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Không thể lưu giá vàng.",
      );
    } finally {
      setBusy(false);
    }
  };

  const pickDefaultWalletId = () =>
    normalWallets.slice().sort((a, b) => b.balance - a.balance)[0]?.id ??
    normalWallets[0]?.id ??
    "";

  const openCreateLot = () => {
    setModalError(null);
    setEditingLot(null);
    setGoldType("ring_9999");
    setQtyStr("1");
    setIsExisting(true);
    setUnknownCost(false);
    const defaultPrice = marketPrices?.ring_9999?.buyPricePerChi ?? 0;
    setBuyPriceStr(defaultPrice > 0 ? formatCommaDigits(defaultPrice) : "");
    setPurchaseDate(todayStr);
    setSourceWalletId(pickDefaultWalletId());
    setNote("");
    setLotModalOpen(true);
  };

  const openEditLot = (lot: GoldAsset) => {
    setModalError(null);
    setEditingLot(lot);
    setGoldType(lot.goldType);
    setQtyStr(String(lot.quantityChi));
    setIsExisting(lot.isExisting);
    const hasCost = lot.buyPricePerChi != null && lot.buyPricePerChi > 0;
    setUnknownCost(lot.isExisting && !hasCost);
    setBuyPriceStr(hasCost ? formatCommaDigits(lot.buyPricePerChi!) : "");
    setPurchaseDate(lot.purchaseDate ?? todayStr);
    setSourceWalletId(lot.sourceWalletId ?? pickDefaultWalletId());
    setNote(lot.note ?? "");
    setLotModalOpen(true);
  };

  const parsedQty = parseChiInput(qtyStr);
  const parsedBuyPrice = parseCommaDigits(buyPriceStr);
  const previewCostBasis =
    !unknownCost && parsedQty > 0 && parsedBuyPrice > 0
      ? Math.round(parsedQty * parsedBuyPrice)
      : 0;

  const handleSaveLot = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (parsedQty <= 0) {
      setModalError("Số chỉ vàng phải lớn hơn 0 (vd: 0.5, 1, 2.5).");
      return;
    }

    const skipCost = isExisting && unknownCost;
    if (!skipCost && parsedBuyPrice <= 0) {
      setModalError(
        "Vui lòng nhập giá mua/chỉ hoặc chọn 'Vàng có sẵn' → 'Chưa rõ giá mua'.",
      );
      return;
    }

    setBusy(true);
    try {
      if (editingLot) {
        await updateGoldAsset(editingLot.id, {
          goldType,
          quantityChi: parsedQty,
          isExisting,
          sourceWalletId: isExisting ? null : sourceWalletId || null,
          purchaseDate: skipCost ? null : purchaseDate || null,
          buyPricePerChi: skipCost ? null : parsedBuyPrice,
          note: note.trim(),
        });
      } else {
        await createGoldAsset({
          goldType,
          quantityChi: parsedQty,
          isExisting,
          purchaseDate: skipCost ? null : purchaseDate || todayStr,
          buyPricePerChi: skipCost ? null : parsedBuyPrice,
          sourceWalletId: isExisting ? null : sourceWalletId || null,
          note: note.trim(),
        });
      }
      setLotModalOpen(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Không thể lưu lô vàng.",
      );
    } finally {
      setBusy(false);
    }
  };

  const ringPrice = marketPrices?.ring_9999;
  const sjcPrice = marketPrices?.sjc_bar;
  const latestUpdateLabel = formatUpdatedTime(
    (ringPrice?.updatedAt ?? "") >= (sjcPrice?.updatedAt ?? "")
      ? ringPrice?.updatedAt
      : sjcPrice?.updatedAt,
  );

  return (
    <section className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Coins className="h-4.5 w-4.5 text-amber-500" />
          Tài sản Vàng ({formatChi(summary.totalChi)})
        </h2>
        <button
          type="button"
          onClick={openCreateLot}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-bold whitespace-nowrap text-slate-950 shadow-xs transition hover:bg-amber-400"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Thêm vàng
        </button>
      </div>

      {/* Thanh giá mua vào hiện tại của tiệm vàng */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              Giá mua vào hiện tại (VNĐ / chỉ)
            </p>
            {latestUpdateLabel && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Cập nhật: {latestUpdateLabel}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={fetchingPrice}
              onClick={() => void handleRefreshOnlinePrices(false)}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 text-xs font-bold whitespace-nowrap text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${fetchingPrice ? "animate-spin" : ""}`}
              />
              {fetchingPrice ? "Đang lấy..." : "Cập nhật giá"}
            </button>
            <button
              type="button"
              onClick={openPriceModal}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold whitespace-nowrap text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3 w-3 shrink-0" />
              Sửa giá
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {GOLD_TYPES_ORDER.map((typeId) => {
            const meta = GOLD_TYPES_META[typeId];
            const priceObj = marketPrices?.[typeId];
            return (
              <div
                key={typeId}
                className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 dark:bg-slate-900"
              >
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {meta.label}
                </span>
                <span className="text-sm font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                  {priceObj && priceObj.buyPricePerChi > 0
                    ? `${formatVnd(priceObj.buyPricePerChi)}/chỉ`
                    : "Chưa cập nhật"}
                </span>
              </div>
            );
          })}
        </div>

        {priceNotice && (
          <p className="mt-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            {priceNotice}
          </p>
        )}
      </div>

      {/* Tầng 1: Tổng quan danh mục Vàng */}
      {data.goldAssets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          Chưa có tài sản vàng nào. Nhấn <strong>"Thêm vàng"</strong> để ghi nhận vàng mua mới hoặc vàng đang tích lũy sẵn.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tổng khối lượng
              </p>
              <p className="mt-1 text-xl font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                {formatChi(summary.totalChi)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Nhẫn: {formatChi(summary.ring9999Chi)} • SJC:{" "}
                {formatChi(summary.sjcBarChi)}
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Giá vốn
              </p>
              <p className="mt-1 text-xl font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                {summary.totalCostBasis > 0
                  ? formatVnd(summary.totalCostBasis)
                  : "Chưa rõ"}
              </p>
              {summary.unknownCostChi > 0 && (
                <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                  Ngoài ra có {formatChi(summary.unknownCostChi)} chưa rõ giá
                </p>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Giá trị thị trường
              </p>
              <p className="mt-1 text-xl font-extrabold whitespace-nowrap text-amber-600 tabular-nums dark:text-amber-400">
                {summary.totalMarketValue > 0
                  ? formatVnd(summary.totalMarketValue)
                  : "Chưa có giá"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Theo giá mua vào hiện tại
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Lãi / Lỗ tạm tính
              </p>
              <p
                className={`mt-1 text-xl font-extrabold whitespace-nowrap tabular-nums ${
                  summary.unrealizedProfitLoss == null
                    ? "text-slate-400"
                    : summary.unrealizedProfitLoss >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {summary.unrealizedProfitLoss == null
                  ? "—"
                  : formatVnd(summary.unrealizedProfitLoss, true)}
              </p>
              <p
                className={`mt-1 text-[11px] font-semibold tabular-nums ${
                  summary.unrealizedProfitLossPercent == null
                    ? "text-slate-400"
                    : summary.unrealizedProfitLossPercent >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {summary.unrealizedProfitLossPercent == null
                  ? "Cần giá vốn & giá thị trường"
                  : `${summary.unrealizedProfitLossPercent >= 0 ? "+" : ""}${summary.unrealizedProfitLossPercent}% trên phần có giá vốn`}
              </p>
            </div>
          </div>

          {/* Tầng 2: Danh sách từng lô vàng */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {summary.valuations.map((v) => {
              const { lot } = v;
              const meta = GOLD_TYPES_META[lot.goldType];
              return (
                <div
                  key={lot.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-sm font-extrabold whitespace-nowrap text-slate-900 tabular-nums dark:text-white">
                          {formatChi(lot.quantityChi)}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          •{" "}
                          {lot.purchaseDate
                            ? formatDateVi(lot.purchaseDate)
                            : "Có sẵn"}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditLot(lot)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Xóa lô ${meta.label} (${formatChi(lot.quantityChi)})?`,
                              )
                            ) {
                              void deleteGoldAsset(lot.id);
                            }
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950 dark:hover:text-rose-300"
                          title="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:bg-slate-800/60">
                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Giá vốn
                        </span>
                        <div className="text-right sm:text-left">
                          <p className="font-bold whitespace-nowrap text-slate-900 tabular-nums dark:text-slate-100">
                            {v.costBasis != null
                              ? formatVnd(v.costBasis)
                              : "Chưa rõ"}
                          </p>
                          {lot.buyPricePerChi != null &&
                            lot.buyPricePerChi > 0 && (
                              <p className="text-[10px] whitespace-nowrap text-slate-400 tabular-nums">
                                {formatVnd(lot.buyPricePerChi)}/chỉ
                              </p>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Giá thị trường
                        </span>
                        <p className="font-bold whitespace-nowrap text-amber-600 tabular-nums dark:text-amber-400">
                          {v.hasMarketPrice
                            ? formatVnd(v.marketValue)
                            : "Chưa có giá"}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:flex-col sm:items-start">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Lãi / Lỗ
                        </span>
                        <div className="text-right sm:text-left">
                          <p
                            className={`font-bold whitespace-nowrap tabular-nums ${
                              v.profitLoss == null
                                ? "text-slate-400"
                                : v.profitLoss >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {v.profitLoss == null
                              ? "—"
                              : formatVnd(v.profitLoss, true)}
                          </p>
                          {v.profitLossPercent != null && (
                            <p
                              className={`text-[10px] font-semibold whitespace-nowrap tabular-nums ${
                                v.profitLossPercent >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {v.profitLossPercent >= 0 ? "+" : ""}
                              {v.profitLossPercent}%
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {lot.note && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Ghi chú: {lot.note}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal cập nhật giá mua vào thủ công */}
      <Modal
        open={priceModalOpen}
        onClose={() => setPriceModalOpen(false)}
        title="Sửa giá vàng mua vào (VNĐ / chỉ)"
      >
        <form onSubmit={handleSaveManualPrices} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Nhẫn trơn 9999 (VNĐ / chỉ)
            </label>
            <AmountInput
              value={manualRingPrice}
              onChange={setManualRingPrice}
              ariaLabel="Giá mua vào Nhẫn trơn 9999"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Vàng miếng SJC (VNĐ / chỉ)
            </label>
            <AmountInput
              value={manualSjcPrice}
              onChange={setManualSjcPrice}
              ariaLabel="Giá mua vào Vàng miếng SJC"
            />
          </div>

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
            {busy ? "Đang lưu..." : "Lưu bảng giá"}
          </button>
        </form>
      </Modal>

      {/* Modal Thêm / Sửa lô vàng */}
      <Modal
        open={lotModalOpen}
        onClose={() => setLotModalOpen(false)}
        title={editingLot ? "Sửa lô vàng" : "Thêm tài sản vàng"}
      >
        <form onSubmit={handleSaveLot} className="space-y-4">
          {/* Chọn loại vàng */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Loại vàng
            </label>
            <div className="grid grid-cols-2 gap-2">
              {GOLD_TYPES_ORDER.map((t) => {
                const meta = GOLD_TYPES_META[t];
                const active = goldType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setGoldType(t);
                      if (!editingLot && !buyPriceStr) {
                        const p = marketPrices?.[t]?.buyPricePerChi ?? 0;
                        if (p > 0) setBuyPriceStr(formatCommaDigits(p));
                      }
                    }}
                    className={`h-11 rounded-xl border px-3 text-xs font-semibold transition ${
                      active
                        ? "border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-950 dark:text-amber-200"
                        : "border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Số chỉ vàng */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Số lượng (chỉ)
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={qtyStr}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9.,]/g, "");
                setQtyStr(cleaned);
              }}
              placeholder="VD: 0.5, 1, 2.5"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-900 tabular-nums outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {/* Tùy chọn vàng có sẵn */}
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={isExisting}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsExisting(checked);
                  if (!checked) setUnknownCost(false);
                }}
                className="accent-emerald-600"
              />
              <span>Vàng có sẵn từ trước (không trừ ví)</span>
            </label>

            {isExisting && (
              <label className="flex cursor-pointer items-center gap-2 pl-5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={unknownCost}
                  onChange={(e) => setUnknownCost(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Chưa nhớ ngày mua & giá gốc (bổ sung sau)</span>
              </label>
            )}
          </div>

          {/* Ngày mua & Đơn giá mua/chỉ (ẩn khi chọn chưa nhớ giá gốc) */}
          {!(isExisting && unknownCost) && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Đơn giá mua (VNĐ / chỉ)
                  </label>
                  <AmountInput
                    required
                    value={buyPriceStr}
                    onChange={setBuyPriceStr}
                    ariaLabel="Đơn giá mua theo chỉ"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Ngày mua
                  </label>
                  <DateInputVi
                    value={purchaseDate}
                    onChange={setPurchaseDate}
                    required
                    ariaLabel="Ngày mua vàng"
                  />
                </div>
              </div>

              {previewCostBasis > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/60">
                  <span className="font-medium text-emerald-800 dark:text-emerald-200">
                    Giá vốn cố định
                  </span>
                  <span className="text-sm font-extrabold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-300">
                    {formatVnd(previewCostBasis)}
                  </span>
                </div>
              )}
            </>
          )}

          {/* Ví nguồn khi mua từ ví (isExisting = false) */}
          {!isExisting && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Trích từ ví (chuyển đổi tài sản)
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

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Ghi chú
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tiệm vàng, nơi cất..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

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
            {busy ? "Đang lưu..." : editingLot ? "Cập nhật" : "Lưu lô vàng"}
          </button>
        </form>
      </Modal>
    </section>
  );
}
