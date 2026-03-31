/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import api from "@/lib/api";
import type { AppUser, UserRole } from "@/types";

interface AuthContextType {
  user: AppUser | null;
  login: (email: string, password: string) => Promise<{ ok: boolean; payRequired?: boolean; message?: string; payment?: any }>;
  logout: () => void;
  isAdmin: boolean;
  isManager: boolean;
  isSuperadmin: boolean;
  canApproveBookings: boolean;
  canViewAuditLogs: boolean;
  canManageUsers: boolean;
  canManageRooms: boolean;
  canManageRules: boolean;
  canManageCompanySettings: boolean;
  canManageAdminResources: boolean;
  canAccessAdmin: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem("access_token");
      if (token) {
        try {
          const response = await api.get("/auth/me/");
          setUser(response.data);
        } catch (error) {
          console.error("Session restore failed", error);
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
        }
      }
      setIsLoading(false);
    };
    initAuth();
  }, []);

  const login = async (email: string, password: string): Promise<{ ok: boolean; payRequired?: boolean; message?: string; payment?: any }> => {
    try {
      const response = await api.post("/auth/login/", { email, password });
      const { access, refresh, user: userData } = response.data;
      localStorage.setItem("access_token", access);
      localStorage.setItem("refresh_token", refresh);
      setUser(userData);
      return { ok: true };
    } catch (error: any) {
      if (error?.response?.status === 402 && error.response.data?.pay_required) {
        return {
          ok: false,
          payRequired: true,
          message: error.response.data?.message,
          payment: error.response.data?.payment,
        };
      }
      if (error?.response?.status === 403) {
        return {
          ok: false,
          message: error.response.data?.error || error.response.data?.detail || "Access denied",
        };
      }
      console.error("Login failed:", error);
      return { ok: false };
    }
  };

  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
  };

  const role = user?.role ?? "";
  const canManageUsers = ["admin", "superadmin", "hr_admin"].includes(role);
  const canManageRooms = ["admin", "superadmin"].includes(role);
  const canManageRules = ["admin", "superadmin"].includes(role);
  const canManageCompanySettings = ["admin", "superadmin"].includes(role);
  const canManageAdminResources = canManageUsers || canManageRooms || canManageRules || canManageCompanySettings;
  const canApproveBookings =
    ["manager", "admin", "superadmin"].includes(role) ||
    !!(user?.approval_users?.includes(user.id)) ||
    !!(user?.approval_roles?.includes(role));
  const canViewAuditLogs = ["admin", "it_manager", "superadmin"].includes(role);
  const canAccessAdmin = canManageUsers || canManageRooms || canManageRules || canApproveBookings || canViewAuditLogs;

  return (
    <AuthContext.Provider value={{ 
      user, 
      login, 
      logout, 
      isAdmin: ["admin", "superadmin"].includes(role),
      isManager: role === "manager",
      isSuperadmin: role === "superadmin",
      canApproveBookings,
      canViewAuditLogs,
      canManageUsers,
      canManageRooms,
      canManageRules,
      canManageCompanySettings,
      canManageAdminResources,
      canAccessAdmin,
      isLoading 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
