import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { user, logout, canAccessAdmin, canApproveBookings, isSuperadmin } = useAuth();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

  const navItems = isSuperadmin
    ? [
        { label: "Companies", path: "/superadmin/companies" },
        { label: "FAQ", path: "/faq" },
      ]
    : [
        { label: "Dashboard", path: "/" },
        { label: "Find a Room", path: "/find-room" },
        { label: "My Bookings", path: "/my-bookings" },
        { label: "Reports", path: "/reports" },
        ...(canApproveBookings ? [{ label: "Approvals", path: "/approvals" }] : []),
        ...(canAccessAdmin ? [{ label: "Admin", path: "/admin" }] : []),
        { label: "FAQ", path: "/faq" },
      ];
  const initials =
    user?.avatar ||
    user?.name?.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() ||
    "RB";

  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavLinks = (isMobile = false) => (
    <div className={`flex ${isMobile ? "flex-col gap-2" : "items-center gap-1"}`}>
      {navItems.map((item) => {
        const isActive = location.pathname === item.path;
        const base = isMobile
          ? "rounded-md px-4 py-3 text-base"
          : "px-4 py-2 text-sm";
        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={() => setMobileOpen(false)}
            className={`${base} font-medium rounded-md transition-colors relative ${
              isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
            {isActive && !isMobile && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary rounded-full translate-y-3" />
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border sticky top-0 z-50">
        <div className="max-w-[1400px] mx-auto flex items-center justify-between h-16 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <CalendarDays className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold text-foreground">RoomBook</span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-muted-foreground"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <nav className="hidden md:flex items-center gap-1">{renderNavLinks()}</nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{today}</span>
            {user && (
              <>
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full border-2 border-primary flex items-center justify-center text-sm font-semibold text-primary">
                    {initials}
                  </div>
                  <div className="text-xs hidden sm:block">
                    <p className="font-medium text-foreground">{user.name}</p>
                    <p className="text-muted-foreground capitalize">{user.role}</p>
                  </div>
                </div>
                <Button aria-label="Log Out" variant="ghost" size="sm" onClick={logout} className="h-8 px-2 text-muted-foreground hover:text-destructive">
                  <LogOut className="w-4 h-4" />
                </Button>
              </>
            )}
          </div>
        </div>
        {mobileOpen && (
          <div className="md:hidden border-t border-border bg-card px-4 py-3 shadow-sm">
            {renderNavLinks(true)}
          </div>
        )}
      </header>

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}
