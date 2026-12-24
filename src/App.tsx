import { useState } from "react";
import { AppShell, type NavTab } from "./components/layout/AppShell";
import { AuthScreen } from "./components/layout/AuthScreen";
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
  const { loading, error } = useFinance();
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");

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
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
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
