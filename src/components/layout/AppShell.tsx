import {
  ArrowLeftRight,
  BarChart3,
  CircleHelp,
  Cloud,
  Download,
  FolderTree,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  Smartphone,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useAuth } from "../../context/AuthContext";
import { useFinance } from "../../context/FinanceContext";
import { useTheme } from "../../context/ThemeContext";
import { usePwaInstall } from "../../hooks/usePwaInstall";
import { Modal } from "../common/Modal";

export type NavTab =
  | "dashboard"
  | "transactions"
  | "wallets"
  | "jars"
  | "savings"
  | "reports"
  | "categories";

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenTour?: () => void;
  highlightQuickAdd?: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { id: "transactions", label: "Sổ giao dịch", shortLabel: "Giao dịch", icon: ArrowLeftRight },
  { id: "wallets", label: "Ví & Thẻ", shortLabel: "Ví & Thẻ", icon: Wallet },
  { id: "jars", label: "6 Chiếc Hũ", shortLabel: "6 Hũ", icon: PiggyBank },
  { id: "savings", label: "Tiết kiệm & MoMo", shortLabel: "Tiết kiệm", icon: TrendingUp },
  { id: "reports", label: "Báo cáo", shortLabel: "Báo cáo", icon: BarChart3 },
  { id: "categories", label: "Danh mục", shortLabel: "Danh mục", icon: FolderTree },
];

const MOBILE_PRIMARY_TABS: NavTab[] = ["dashboard", "transactions", "jars", "savings", "reports"];

export function AppShell({
  activeTab,
  onSelectTab,
  onOpenTour,
  highlightQuickAdd = false,
  children,
}: AppShellProps) {
  const { user, signOut } = useAuth();
  const { openQuickModal } = useFinance();
  const { resolved, toggleTheme } = useTheme();
  const { isInstalled, isIos, canPromptNative, promptInstall } = usePwaInstall();

  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const handleInstallClick = async () => {
    const res = await promptInstall();
    if (res === "manual") {
      setInstallGuideOpen(true);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-slate-900 lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                FinFlow
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                v1.0.2
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              {user?.mode === "firebase" ? (
                <>
                  <Cloud className="h-3 w-3 text-emerald-500" />
                  <span>Firebase Sync</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3 w-3 text-amber-500" />
                  <span>Chế độ Cục bộ</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 pb-3">
          <button
            type="button"
            onClick={() => openQuickModal(null)}
            className={`flex w-full items-center justify-between rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.99] ${
              highlightQuickAdd
                ? "ring-4 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900"
                : ""
            }`}
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Ghi giao dịch nhanh
            </span>
            <kbd className="rounded-md bg-emerald-700/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-100">
              N
            </kbd>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 p-3 dark:border-slate-800/80">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              Cài ứng dụng (PWA)
            </button>
          )}
          <div className="mb-2 flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {user?.displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {user?.email}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenTour && (
                <button
                  type="button"
                  onClick={onOpenTour}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-emerald-300"
                  title="Xem hướng dẫn"
                  aria-label="Xem hướng dẫn"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Đổi giao diện Sáng / Tối"
              >
                {resolved === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Wallet className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
            FinFlow
          </span>
          <span className="rounded-md bg-slate-100 px-1 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            v1.0.2
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Download className="h-3 w-3 shrink-0" />
              Cài app
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectTab("wallets")}
            className={`rounded-lg px-1.5 py-1 text-xs font-semibold transition sm:px-2 sm:py-1.5 ${
              activeTab === "wallets"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            Ví
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("categories")}
            className={`rounded-lg px-1.5 py-1 text-xs font-semibold transition sm:px-2 sm:py-1.5 ${
              activeTab === "categories"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            Mục
          </button>
          {onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              className="rounded-lg p-1.5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
              aria-label="Xem hướng dẫn"
              title="Xem hướng dẫn"
            >
              <CircleHelp className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Đổi màu giao diện"
          >
            {resolved === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-200 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
            aria-label="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-h-dvh pb-24 lg:pb-10 lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {/* Banner cài app nhanh trên Android khi trình duyệt sẵn sàng prompt */}
          {!isInstalled && canPromptNative && !bannerDismissed && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100 lg:hidden">
              <div className="flex items-center gap-2.5">
                <Smartphone className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs">
                  <p className="font-bold">Cài FinFlow lên màn hình chính</p>
                  <p className="opacity-80">Mở toàn màn hình và ghi chi tiêu nhanh như app gốc</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  Cài ngay
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900"
                  aria-label="Ẩn thông báo cài đặt"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {children}
        </div>
      </main>

      {/* Mobile Floating Action Button (+) */}
      <button
        type="button"
        onClick={() => openQuickModal(null)}
        aria-label="Ghi giao dịch nhanh"
        className={`fixed right-4 bottom-20 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xl shadow-emerald-600/35 transition hover:bg-emerald-700 active:scale-95 lg:hidden ${
          highlightQuickAdd
            ? "z-50 animate-bounce ring-4 ring-amber-400 ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950"
            : "z-30"
        }`}
      >
        <Plus className="h-7 w-7" />
      </button>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
        {NAV_ITEMS.filter((i) => MOBILE_PRIMARY_TABS.includes(i.id)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-semibold transition ${
                active
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? "stroke-[2.3]" : ""}`} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modal hướng dẫn cài app thủ công khi trình duyệt không hỗ trợ auto-prompt */}
      <Modal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        title="Cài đặt FinFlow lên điện thoại"
      >
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
          {isIos ? (
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Mở FinFlow bằng trình duyệt <strong>Safari</strong>.
              </li>
              <li>
                Nhấn biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh dưới cùng.
              </li>
              <li>
                Cuộn xuống chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> → nhấn <strong>Thêm</strong>.
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Mở FinFlow bằng trình duyệt <strong>Chrome</strong> trên Android.
              </li>
              <li>
                Nhấn nút <strong>Menu (⋮)</strong> ở góc trên bên phải trình duyệt.
              </li>
              <li>
                Chọn <strong>Cài đặt ứng dụng (Install app)</strong> hoặc{" "}
                <strong>Thêm vào màn hình chính (Add to Home screen)</strong> → nhấn <strong>Cài đặt</strong>.
              </li>
            </ol>
          )}
          <button
            type="button"
            onClick={() => setInstallGuideOpen(false)}
            className="mt-2 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Đã hiểu
          </button>
        </div>
      </Modal>
    </div>
  );
}
