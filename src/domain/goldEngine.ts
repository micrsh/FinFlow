import type {
  GoldAsset,
  GoldMarketPrices,
  GoldType,
} from "../types/finance";

export const GOLD_TYPES_ORDER: GoldType[] = ["ring_9999", "sjc_bar"];

export const GOLD_TYPES_META: Record<
  GoldType,
  {
    id: GoldType;
    label: string;
    shortLabel: string;
    vangTodayCode: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  ring_9999: {
    id: "ring_9999",
    label: "Nhẫn trơn 9999",
    shortLabel: "Nhẫn 9999",
    vangTodayCode: "SJ9999",
    badgeBg: "bg-amber-100 dark:bg-amber-950",
    badgeText: "text-amber-800 dark:text-amber-300",
  },
  sjc_bar: {
    id: "sjc_bar",
    label: "Vàng miếng SJC",
    shortLabel: "Vàng SJC",
    vangTodayCode: "SJL1L10",
    badgeBg: "bg-amber-500/20 dark:bg-amber-900/60",
    badgeText: "text-amber-900 dark:text-amber-200",
  },
};

export function formatChi(qty: number): string {
  const rounded = Math.round(qty * 1000) / 1000;
  return `${String(rounded).replace(".", ",")} chỉ`;
}

/**
 * API vang.today trả giá theo lượng (1 lượng = 10 chỉ).
 * Chuẩn hóa an toàn sang VNĐ / 1 chỉ.
 */
export function normalizeBuyPriceToChi(rawBuy: number): number {
  if (!Number.isFinite(rawBuy) || rawBuy <= 0) return 0;
  // Giá 1 lượng vàng VN thường > 30.000.000 đ; 1 chỉ < 30.000.000 đ
  if (rawBuy > 30_000_000) {
    return Math.round(rawBuy / 10);
  }
  return Math.round(rawBuy);
}

/**
 * Đọc giá mua vào (VNĐ/chỉ) từ JSON trả về của https://www.vang.today/api/prices.
 * Hỗ trợ linh hoạt cả dạng { data: [...] } lẫn { prices: { SJL1L10: {...}, SJ9999: {...} } }.
 */
export function parseVangTodayResponse(
  payload: unknown,
): Partial<Record<GoldType, number>> {
  const result: Partial<Record<GoldType, number>> = {};
  if (!payload || typeof payload !== "object") return result;
  const obj = payload as Record<string, unknown>;

  const tryExtract = (code: string, buyVal: unknown) => {
    const num = Number(buyVal);
    if (!Number.isFinite(num) || num <= 0) return;
    const upper = code.toUpperCase();
    if (upper === "SJ9999" || upper === "BT9999NTT") {
      if (!result.ring_9999 || upper === "SJ9999") {
        result.ring_9999 = normalizeBuyPriceToChi(num);
      }
    } else if (upper === "SJL1L10" || upper === "SJC") {
      if (!result.sjc_bar || upper === "SJL1L10") {
        result.sjc_bar = normalizeBuyPriceToChi(num);
      }
    }
  };

  // Dạng 1: { data: [{ type_code, buy, ... }] }
  if (Array.isArray(obj.data)) {
    for (const item of obj.data) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const code = String(rec.type_code ?? rec.type ?? rec.code ?? "");
      tryExtract(code, rec.buy ?? rec.buy_price);
    }
  }

  // Dạng 2: { prices: { SJ9999: { buy }, SJL1L10: { buy } } }
  if (obj.prices && typeof obj.prices === "object" && !Array.isArray(obj.prices)) {
    for (const [code, val] of Object.entries(
      obj.prices as Record<string, unknown>,
    )) {
      if (val && typeof val === "object") {
        const rec = val as Record<string, unknown>;
        tryExtract(code, rec.buy ?? rec.buy_price);
      }
    }
  }

  return result;
}

export async function fetchLiveGoldPrices(): Promise<
  Partial<Record<GoldType, number>>
> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://www.vang.today/api/prices", {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    const parsed = parseVangTodayResponse(json);
    if (!parsed.ring_9999 && !parsed.sjc_bar) {
      throw new Error("Không đọc được bảng giá vàng từ nguồn trực tuyến.");
    }
    return parsed;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface GoldLotValuation {
  lot: GoldAsset;
  costBasis: number | null;
  marketBuyPricePerChi: number;
  hasMarketPrice: boolean;
  marketValue: number;
  /** Dùng cho Net Worth: giá thị trường nếu đã có, fallback về giá vốn nếu chưa cập nhật giá */
  netWorthValue: number;
  profitLoss: number | null;
  profitLossPercent: number | null;
}

export function computeGoldLotValuation(
  lot: GoldAsset,
  marketPrices?: Partial<GoldMarketPrices>,
): GoldLotValuation {
  const qty = Math.max(0, Number(lot.quantityChi) || 0);
  const costBasis =
    lot.costBasis != null
      ? Math.round(lot.costBasis)
      : lot.buyPricePerChi != null && lot.buyPricePerChi > 0
        ? Math.round(qty * lot.buyPricePerChi)
        : null;

  const marketBuyPricePerChi = Math.max(
    0,
    Math.round(marketPrices?.[lot.goldType]?.buyPricePerChi ?? 0),
  );
  const hasMarketPrice = marketBuyPricePerChi > 0;
  const marketValue = hasMarketPrice ? Math.round(qty * marketBuyPricePerChi) : 0;
  const netWorthValue = hasMarketPrice ? marketValue : costBasis ?? 0;

  let profitLoss: number | null = null;
  let profitLossPercent: number | null = null;

  if (hasMarketPrice && costBasis != null) {
    profitLoss = marketValue - costBasis;
    if (costBasis > 0) {
      profitLossPercent = Math.round((profitLoss / costBasis) * 1000) / 10;
    }
  }

  return {
    lot,
    costBasis,
    marketBuyPricePerChi,
    hasMarketPrice,
    marketValue,
    netWorthValue,
    profitLoss,
    profitLossPercent,
  };
}

export interface GoldPortfolioSummary {
  totalChi: number;
  ring9999Chi: number;
  sjcBarChi: number;
  knownCostChi: number;
  unknownCostChi: number;
  totalCostBasis: number;
  totalMarketValue: number;
  trackedMarketValue: number;
  totalNetWorthValue: number;
  unrealizedProfitLoss: number | null;
  unrealizedProfitLossPercent: number | null;
  valuations: GoldLotValuation[];
}

export function computeGoldPortfolioSummary(
  lots: GoldAsset[],
  marketPrices?: Partial<GoldMarketPrices>,
): GoldPortfolioSummary {
  let totalChi = 0;
  let ring9999Chi = 0;
  let sjcBarChi = 0;
  let knownCostChi = 0;
  let unknownCostChi = 0;
  let totalCostBasis = 0;
  let totalMarketValue = 0;
  let trackedMarketValue = 0;
  let totalNetWorthValue = 0;
  let hasTrackedMarketPrice = false;

  const valuations = lots.map((lot) => {
    const v = computeGoldLotValuation(lot, marketPrices);
    const qty = Math.max(0, Number(lot.quantityChi) || 0);
    totalChi += qty;
    if (lot.goldType === "ring_9999") ring9999Chi += qty;
    else sjcBarChi += qty;

    totalMarketValue += v.marketValue;
    totalNetWorthValue += v.netWorthValue;

    if (v.costBasis != null) {
      knownCostChi += qty;
      totalCostBasis += v.costBasis;
      if (v.hasMarketPrice) {
        hasTrackedMarketPrice = true;
        trackedMarketValue += v.marketValue;
      }
    } else {
      unknownCostChi += qty;
    }
    return v;
  });

  const roundChi = (n: number) => Math.round(n * 1000) / 1000;

  let unrealizedProfitLoss: number | null = null;
  let unrealizedProfitLossPercent: number | null = null;
  if (totalCostBasis > 0 && hasTrackedMarketPrice) {
    // Chỉ tính Lãi/Lỗ trên các lô vừa có giá vốn vừa có giá thị trường để không bị âm giả
    const comparableCost = valuations
      .filter((v) => v.costBasis != null && v.hasMarketPrice)
      .reduce((s, v) => s + (v.costBasis ?? 0), 0);
    if (comparableCost > 0) {
      unrealizedProfitLoss = trackedMarketValue - comparableCost;
      unrealizedProfitLossPercent =
        Math.round((unrealizedProfitLoss / comparableCost) * 1000) / 10;
    }
  }

  return {
    totalChi: roundChi(totalChi),
    ring9999Chi: roundChi(ring9999Chi),
    sjcBarChi: roundChi(sjcBarChi),
    knownCostChi: roundChi(knownCostChi),
    unknownCostChi: roundChi(unknownCostChi),
    totalCostBasis,
    totalMarketValue,
    trackedMarketValue,
    totalNetWorthValue,
    unrealizedProfitLoss,
    unrealizedProfitLossPercent,
    valuations,
  };
}
