import { Component, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import AppLayout from "@/components/AppLayout";
import Dashboard from "@/pages/Dashboard";
import FindRoom from "@/pages/FindRoom";
import MyBookings from "@/pages/MyBookings";
import Reports from "@/pages/Reports";
import Admin from "@/pages/Admin";
import Login from "@/pages/Login";
import NotFound from "@/pages/NotFound";
import Approvals from "@/pages/Approvals";
import Payments from "@/pages/Payments";
import EmailSettings from "@/pages/EmailSettings";
import FAQ from "@/pages/FAQ";
import Profile from "@/pages/Profile";
import SuperAdminCompanies from "@/pages/SuperAdminCompanies";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      staleTime: 0,
    },
  },
});

class AdminErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string; stack: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "", stack: "" };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string }) {
    console.error("Admin route render failed", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    const stack = info?.componentStack || "";
    this.setState({ message, stack });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-sm text-destructive">
          <p className="font-medium">Admin page failed to load.</p>
          <p className="mt-1 text-xs text-destructive/90">{this.state.message || "Refresh the page or sign in again."}</p>
          {this.state.stack ? (
            <details className="mt-3 text-xs text-destructive/80">
              <summary className="cursor-pointer">Technical details</summary>
              <pre className="mt-2 whitespace-pre-wrap">{this.state.stack}</pre>
            </details>
          ) : null}
        </div>
      );
    }
    return this.props.children;
  }
}

function AccessDeniedPage({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h1 className="text-lg font-semibold text-foreground">Access Denied</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function ProtectedRoutes() {
  const {
    user,
    canAccessAdmin,
    canApproveBookings,
    canManageCompanySettings,
    isSuperadmin,
    isLoading,
  } = useAuth();
  const location = useLocation();

  if (isLoading) return null;

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  if (isSuperadmin) {
    return (
      <AppLayout>
        <Routes>
          <Route path="/superadmin/companies" element={<SuperAdminCompanies />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="*" element={<Navigate to="/superadmin/companies" replace />} />
        </Routes>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/find-room" element={<FindRoom />} />
        <Route path="/my-bookings" element={<MyBookings />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/admin" element={canAccessAdmin ? <AdminErrorBoundary><Admin /></AdminErrorBoundary> : <AccessDeniedPage message="You do not have permission to access the admin area." />} />
        <Route path="/approvals" element={canApproveBookings ? <Approvals /> : <AccessDeniedPage message="You do not have permission to approve bookings." />} />
        <Route path="/payments" element={canManageCompanySettings ? <Payments /> : <AccessDeniedPage message="You do not have permission to manage payments." />} />
        <Route path="/email-settings" element={canManageCompanySettings ? <EmailSettings /> : <AccessDeniedPage message="You do not have permission to manage email settings." />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/superadmin/companies" element={isSuperadmin ? <SuperAdminCompanies /> : <Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppLayout>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginGuard />} />
            <Route path="/*" element={<ProtectedRoutes />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

function LoginGuard() {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;

  if (user) return <Navigate to="/" replace />;
  return <Login />;
}

export default App;
