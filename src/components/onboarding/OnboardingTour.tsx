import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  PiggyBank,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type { NavTab } from "../layout/AppShell";

export interface OnboardingStep {
  tab: NavTab;
  title: string;
  description: string;
  icon: typeof LayoutDashboard;
  highlightQuickAdd?: boolean;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    tab: "dashboard",
    title: "Tổng quan tài sản & Thu chi",
    description:
      "Theo dõi Tổng tài sản ròng, số dư ví hiện có, Thu – Chi trong tháng và báo cáo Lương 12 tháng ngay khi mở ứng dụng.",
    icon: LayoutDashboard,
  },
  {
    tab: "wallets",
    title: "Đa ví & Thẻ tín dụng",
    description:
      "Quản lý Tiền mặt, Ngân hàng, Ví điện tử và Thẻ tín dụng. Hỗ trợ nhập số dư ban đầu, chốt sao kê và bật thông báo nhắc hạn.",
    icon: Wallet,
  },
  {
    tab: "dashboard",
    title: "Ghi giao dịch siêu nhanh",
    description:
      "Nhấn nút \"+\" màu xanh được đánh dấu sáng (hoặc phím N trên máy tính) để ghi Chi tiêu, Thu nhập hay Chuyển khoản nội bộ.",
    icon: Plus,
    highlightQuickAdd: true,
  },
  {
    tab: "jars",
    title: "Phương pháp 6 Chiếc Hũ tự động",
    description:
      "Mọi khoản Thu nhập và Số dư ban đầu của ví tự động chia vào 6 hũ (55/10/10/10/10/5). Khi Chi tiêu, tiền tự trừ đúng hũ tương ứng.",
    icon: PiggyBank,
  },
  {
    tab: "savings",
    title: "Tiết kiệm, Túi Thần Tài & Vàng",
    description:
      "Tự tính lãi ngày sổ tiết kiệm, lãi kép & thưởng x2 Túi Thần Tài MoMo, đồng thời theo dõi Giá vốn và Giá thị trường Vàng 9999 / SJC.",
    icon: TrendingUp,
  },
  {
    tab: "reports",
    title: "Báo cáo trực quan & Cây danh mục",
    description:
      "Xem biểu đồ chi tiêu Cha – Con, so sánh Thu – Chi nhiều tháng, xuất CSV/JSON và tùy chỉnh danh mục tại nút \"Mục\" trên thanh đầu trang.",
    icon: BarChart3,
  },
];

interface OnboardingTourProps {
  open: boolean;
  stepIndex: number;
  paused?: boolean;
  onChangeStep: (nextIndex: number) => void;
  onSkip: () => void;
  onFinish: () => void;
  onStartInitialBalance: () => void;
}

export function OnboardingTour({
  open,
  stepIndex,
  paused = false,
  onChangeStep,
  onSkip,
  onFinish,
  onStartInitialBalance,
}: OnboardingTourProps) {
  if (!open || paused) return null;

  const total = ONBOARDING_STEPS.length;
  const safeIndex = Math.min(total - 1, Math.max(0, stepIndex));
  const step = ONBOARDING_STEPS[safeIndex];
  const Icon = step.icon;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === total - 1;

  return (
    <div
      role="dialog"
      aria-label="Hướng dẫn sử dụng FinFlow"
      className={`fixed inset-x-3 z-40 sm:inset-x-auto sm:right-6 sm:w-[430px] lg:bottom-6 lg:left-72 lg:right-auto ${
        step.highlightQuickAdd ? "bottom-36 sm:bottom-24" : "bottom-16 sm:bottom-6"
      }`}
    >
      <div className="rounded-2xl border-2 border-emerald-500 bg-white p-4 shadow-2xl dark:border-emerald-400 dark:bg-slate-900">
        {/* Thanh trạng thái bước & nút Bỏ qua */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              Hướng dẫn {safeIndex + 1}/{total}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <span>Bỏ qua</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Thanh tiến độ 6 bước */}
        <div className="mt-2.5 grid grid-cols-6 gap-1.5">
          {ONBOARDING_STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onChangeStep(idx)}
              aria-label={`Chuyển tới bước ${idx + 1}`}
              className={`h-1.5 w-full rounded-full transition ${
                idx <= safeIndex
                  ? "bg-emerald-500 dark:bg-emerald-400"
                  : "bg-slate-200 dark:bg-slate-700"
              }`}
            />
          ))}
        </div>

        {/* Nội dung chính của bước */}
        <div className="mt-3.5 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {step.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {step.description}
            </p>
          </div>
        </div>

        {/* Nút điều hướng */}
        {isLast ? (
          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={onStartInitialBalance}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Wallet className="h-4 w-4 shrink-0" />
              <span>Nhập số dư ví ban đầu</span>
            </button>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onChangeStep(safeIndex - 1)}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Quay lại</span>
              </button>
              <button
                type="button"
                onClick={onFinish}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Hoàn tất</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-2">
            {isFirst ? (
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Mẹo: Nhấn nút ? để xem lại bất cứ lúc nào
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onChangeStep(safeIndex - 1)}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Quay lại</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeStep(safeIndex + 1)}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <span>Tiếp theo</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
