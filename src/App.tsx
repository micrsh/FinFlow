import { useEffect, useRef, useState } from "react";
import { AppShell, type NavTab } from "./components/layout/AppShell";
import { AuthScreen } from "./components/layout/AuthScreen";
import {
  ONBOARDING_STEPS,
  OnboardingTour,
} from "./components/onboarding/OnboardingTour";
import { QuickTransactionModal } from "./components/transactions/QuickTransactionModal";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { FinanceProvider, useFinance } from "./context/FinanceContext";
import { ThemeProvider } from "./context/ThemeContext";
import { CategoriesPage } from "./pages/CategoriesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { JarsPage } from "./pages/JarsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SavingsPage } from "./pages/SavingsPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { WalletsPage } from "./pages/WalletsPage";

function AuthenticatedApp() {
  const {
    data,
    loading,
    error,
    quickModalOpen,
    completeOnboarding,
    requestEditWallet,
  } = useFinance();
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const autoOpenedRef = useRef(false);

  // Tự động bật Tour 1 lần duy nhất cho tài khoản mới tạo từ v1.0.2 (onboardingCompleted === false)
  useEffect(() => {
    if (
      !loading &&
      data.profile.initialized &&
      data.profile.onboardingCompleted === false &&
      !autoOpenedRef.current
    ) {
      autoOpenedRef.current = true;
      setTourStep(0);
      setActiveTab("dashboard");
      setTourOpen(true);
    }
  }, [loading, data.profile.initialized, data.profile.onboardingCompleted]);

  const markTourDoneIfNeeded = () => {
    if (data.profile.onboardingCompleted === false) {
      void completeOnboarding();
    }
  };

  const handleOpenTour = () => {
    setTourStep(0);
    setActiveTab("dashboard");
    setTourOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleChangeTourStep = (nextIndex: number) => {
    const clamped = Math.min(
      ONBOARDING_STEPS.length - 1,
      Math.max(0, nextIndex),
    );
    setTourStep(clamped);
    setActiveTab(ONBOARDING_STEPS[clamped].tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSkipTour = () => {
    setTourOpen(false);
    markTourDoneIfNeeded();
  };

  const handleFinishTour = () => {
    setTourOpen(false);
    markTourDoneIfNeeded();
    setActiveTab("dashboard");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartInitialBalance = () => {
    setTourOpen(false);
    markTourDoneIfNeeded();
    const normalWallets = data.wallets.filter(
      (w) => !w.isArchived && w.type !== "credit",
    );
    const target =
      normalWallets.find((w) => (w.initialBalance ?? 0) === 0) ??
      normalWallets[0];
    setActiveTab("wallets");
    if (target) {
      requestEditWallet(target.id);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const highlightQuickAdd =
    tourOpen &&
    !quickModalOpen &&
    Boolean(ONBOARDING_STEPS[tourStep]?.highlightQuickAdd);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-emerald-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">
            Đang đồng bộ dữ liệu FinFlow...
          </p>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onOpenTour={handleOpenTour}
      highlightQuickAdd={highlightQuickAdd}
    >
      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          Lỗi đồng bộ: {error}
        </div>
      )}

      {activeTab === "dashboard" && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === "transactions" && <TransactionsPage />}
      {activeTab === "wallets" && <WalletsPage />}
      {activeTab === "jars" && <JarsPage />}
      {activeTab === "savings" && <SavingsPage />}
      {activeTab === "reports" && <ReportsPage />}
      {activeTab === "categories" && <CategoriesPage />}

      <OnboardingTour
        open={tourOpen}
        stepIndex={tourStep}
        paused={quickModalOpen}
        onChangeStep={handleChangeTourStep}
        onSkip={handleSkipTour}
        onFinish={handleFinishTour}
        onStartInitialBalance={handleStartInitialBalance}
      />

      <QuickTransactionModal />
    </AppShell>
  );
}

function RootRouter() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!user) return <AuthScreen />;

  return (
    <FinanceProvider>
      <AuthenticatedApp />
    </FinanceProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
