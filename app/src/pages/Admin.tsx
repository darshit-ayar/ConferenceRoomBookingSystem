import { useState, useEffect, useMemo, useRef } from "react";
import { Settings, Plus, Edit, Power, PowerOff, Shield, FileText, BookOpen, Trash2, Users, CheckCircle2, XCircle, Image, UserPlus, Loader2, Clock3, CalendarDays, ListChecks, UploadCloud, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useToast } from "@/hooks/use-toast";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient, useQueries } from "@tanstack/react-query";
import api, { getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import type { AppUser, AuditLog, Booking, Room, UtilizationRow, RuleSet } from "@/types";

export default function Admin() {
  const { toast } = useToast();
  const {
    user,
    canApproveBookings,
    canViewAuditLogs,
    canManageUsers,
    canManageRooms,
    canManageRules,
    isSuperadmin,
  } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showEditRoom, setShowEditRoom] = useState(false);
  const [showEditUser, setShowEditUser] = useState(false);
  const [showBulkUsers, setShowBulkUsers] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [newRoom, setNewRoom] = useState<{name: string, floor: string, capacity: string, building: string, city: string, address_line: string, equipment: string, image: File | null}>({ name: "", floor: "1", capacity: "4", building: "HQ", city: "Ahmedabad", address_line: "", equipment: "", image: null });
  const [editRoom, setEditRoom] = useState<{name: string, floor: string, capacity: string, building: string, city: string, address_line: string, equipment: string, image: File | null, removeImage: boolean}>({ name: "", floor: "1", capacity: "4", building: "HQ", city: "Ahmedabad", address_line: "", equipment: "", image: null, removeImage: false });
  const [newUser, setNewUser] = useState({ first_name: "", last_name: "", email: "", password: "User123!", role: "employee", department: "IT" });
  const [editUserForm, setEditUserForm] = useState({ first_name: "", last_name: "", email: "", role: "employee", department: "IT", is_active: true });
  const [rulesForm, setRulesForm] = useState<RuleSet | null>(null);
  const [newRoomImagePreview, setNewRoomImagePreview] = useState<string>("");
  const [editRoomImagePreview, setEditRoomImagePreview] = useState<string>("");
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedUsersByRole, setSelectedUsersByRole] = useState<Record<string, number[]>>({});
  const [approvalConfigInitialized, setApprovalConfigInitialized] = useState(false);
  const [approvalSelectionDirty, setApprovalSelectionDirty] = useState(false);
  const lastHydratedRulesKey = useRef("");
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [forbiddenSections, setForbiddenSections] = useState<Record<string, boolean>>({});
  const canAccessAdmin = canManageUsers || canManageRooms || canManageRules || canApproveBookings || canViewAuditLogs;
  const availableTabs = useMemo(() => [
    ...(canManageRooms && !forbiddenSections.rooms ? ["rooms"] : []),
    ...(canManageUsers && !forbiddenSections.users ? ["users"] : []),
    ...(canManageRules && !forbiddenSections.rules ? ["rules"] : []),
    ...(canApproveBookings && !forbiddenSections.requests ? ["requests"] : []),
    ...(canViewAuditLogs && !forbiddenSections.audit ? ["audit"] : []),
  ], [canApproveBookings, canManageRooms, canManageRules, canManageUsers, canViewAuditLogs, forbiddenSections]);
  const activeTab = requestedTab && availableTabs.includes(requestedTab) ? requestedTab : (availableTabs[0] || "rooms");
  const approverRoleOptions = [
    { value: "admin", label: "Admin" },
    { value: "it_manager", label: "IT Manager" },
    { value: "hr_admin", label: "HR Admin" },
    { value: "manager", label: "Manager" },
  ];
  const manageableRoleOptions = useMemo(() => {
    const allOptions = [
      { value: "employee", label: "Employee" },
      { value: "manager", label: "Manager" },
      { value: "it_manager", label: "IT Manager" },
      { value: "hr_admin", label: "HR Admin" },
      { value: "admin", label: "Admin" },
      ...(isSuperadmin ? [{ value: "superadmin", label: "Super Admin" }] : []),
    ];
    if (user?.role === "hr_admin") {
      return allOptions.filter((option) => ["employee", "manager"].includes(option.value));
    }
    if (user?.role === "admin") {
      return allOptions.filter((option) => option.value !== "superadmin");
    }
    return allOptions;
  }, [isSuperadmin, user?.role]);
  const rulesSummary = useMemo(() => {
    if (!rulesForm) return null;
    const selectedApproverCount = Array.from(
      new Set(selectedRoles.flatMap((role) => selectedUsersByRole[role] || []))
    ).length;
    return {
      hours: `${rulesForm.working_hours_start || "--:--"} → ${rulesForm.working_hours_end || "--:--"}`,
      days: (rulesForm.working_days || []).length ? rulesForm.working_days.join(", ") : "Not set",
      holidays: rulesForm.holidays?.length ?? 0,
      maxDuration: rulesForm.max_booking_duration,
      maxPerDay: rulesForm.max_bookings_per_day,
      maxAdvance: rulesForm.max_advance_days,
      approval: approvalRequired
        ? (selectedApproverCount
            ? `${selectedApproverCount} approver${selectedApproverCount === 1 ? "" : "s"}`
            : `${selectedRoles.length || 0} role${selectedRoles.length === 1 ? "" : "s"}`)
        : "Not required",
    };
  }, [approvalRequired, rulesForm, selectedRoles, selectedUsersByRole]);
  const getRoomImageSrc = (room: Room) =>
    room.image ? `${room.image}${room.created_at ? `?v=${encodeURIComponent(room.created_at)}` : `?v=${room.id}`}` : "";

  useEffect(() => {
    if (!newRoom.image) {
      setNewRoomImagePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(newRoom.image);
    setNewRoomImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [newRoom.image]);

  useEffect(() => {
    if (!editRoom.image) {
      setEditRoomImagePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(editRoom.image);
    setEditRoomImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [editRoom.image]);

  const loadAdminSection = async <T,>(key: string, request: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      const result = await request();
      setSectionErrors((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setForbiddenSections((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return result;
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setForbiddenSections((prev) => ({ ...prev, [key]: true }));
        setSectionErrors((prev) => {
          if (!(key in prev)) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
        return fallback;
      }
      setSectionErrors((prev) => ({ ...prev, [key]: getApiErrorMessage(err) }));
      return fallback;
    }
  };

  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ['admin-rooms'],
    queryFn: () => loadAdminSection('rooms', () => api.get('/rooms/').then(res => res.data), []),
    enabled: canManageRooms,
    refetchInterval: 5000,
  });
  const editingRoomRecord = useMemo(
    () => rooms.find((room) => room.id === editingRoomId) ?? null,
    [editingRoomId, rooms]
  );

  const { data: pendingRequests = [], isLoading: requestsLoading } = useQuery<Booking[]>({
    queryKey: ['admin-requests'],
    queryFn: () => loadAdminSection('requests', async () => {
      const res = await api.get('/bookings/');
      return res.data.filter((b: Booking) => ['pending','manager-approved'].includes(b.status));
    }, []),
    enabled: canApproveBookings,
    refetchInterval: 5000,
  });
  const { data: utilization = [] } = useQuery<UtilizationRow[]>({
    queryKey: ['admin-utilization'],
    queryFn: () => loadAdminSection('rooms', () => api.get('/analytics/utilization/').then(res => res.data), []),
    enabled: canManageRooms,
  });

  const { data: users = [], isLoading: usersLoading } = useQuery<AppUser[]>({
    queryKey: ['admin-users'],
    queryFn: () => loadAdminSection('users', () => api.get('/users/').then(res => res.data), []),
    enabled: canManageUsers,
    refetchInterval: 5000,
  });

  const approvalRoleQueries = useQueries({
    queries: selectedRoles.map((role) => ({
      queryKey: ["approval-users", role],
      queryFn: () => api.get(`/users/by-role/?role=${role}`).then((res) => res.data as AppUser[]),
      enabled: canManageRules && approvalRequired,
      staleTime: 60_000,
    })),
  });

  const approvalUsersByRole = useMemo(() => {
    return selectedRoles.reduce<Record<string, AppUser[]>>((acc, role, index) => {
      acc[role] = approvalRoleQueries[index]?.data || [];
      return acc;
    }, {});
  }, [approvalRoleQueries, selectedRoles]);

  const approvalRoleQueriesLoading = useMemo(
    () => approvalRoleQueries.some((query) => query.isLoading),
    [approvalRoleQueries]
  );

  const flattenedApprovalUsers = useMemo(
    () =>
      Array.from(
        new Set(selectedRoles.flatMap((role) => selectedUsersByRole[role] || []))
      ),
    [selectedRoles, selectedUsersByRole]
  );

  const { data: auditLogs = [], isLoading: logsLoading } = useQuery<AuditLog[]>({
    queryKey: ['admin-audit-logs'],
    queryFn: () => loadAdminSection('audit', () => api.get('/audit-logs/').then(res => res.data), []),
    enabled: canViewAuditLogs,
    refetchInterval: 5000,
  });
  const { data: ruleset, isLoading: rulesLoading } = useQuery<RuleSet | null>({
    queryKey: ['ruleset'],
    queryFn: () => loadAdminSection('rules', async () => {
      const res = await api.get('/rules/');
      return res.data?.[0] ?? null;
    }, null),
    enabled: canManageRules,
    refetchInterval: 5000,
  });

  useEffect(() => {
    const hydrationKey = ruleset ? `${ruleset.id}-${ruleset.updated_at}` : "new";
    if (lastHydratedRulesKey.current !== hydrationKey) {
      setApprovalConfigInitialized(false);
    }
    if (approvalConfigInitialized || approvalSelectionDirty) {
      return;
    }
    if (ruleset) {
      setRulesForm(ruleset);
      setApprovalRequired(!!ruleset.approval_required);
      setSelectedRoles(ruleset.approval_roles || []);
    } else {
      setRulesForm({
        id: 0,
        company: 0,
        working_hours_start: "09:00",
        working_hours_end: "18:00",
        working_days: ["MON","TUE","WED","THU","FRI"],
        advanced_days: [],
        holidays: [],
        overrides: {},
        max_booking_duration: 4,
        max_bookings_per_day: 5,
        max_advance_days: 60,
        approval_required: false,
        approval_roles: [],
        approval_users: [],
      });
      setApprovalRequired(false);
      setSelectedRoles([]);
      setSelectedUsersByRole({});
    }
    lastHydratedRulesKey.current = hydrationKey;
    setApprovalConfigInitialized(true);
  }, [approvalConfigInitialized, approvalSelectionDirty, ruleset]);

  useEffect(() => {
    if (!ruleset) {
      // No persisted ruleset yet (first-time setup). Keep local role selections.
      return;
    }
    if (approvalSelectionDirty) {
      return;
    }
    if (selectedRoles.length > 0 && approvalRoleQueriesLoading) {
      return;
    }
    const grouped = selectedRoles.reduce<Record<string, number[]>>((acc, role) => {
      acc[role] = [];
      return acc;
    }, {});

    for (const role of selectedRoles) {
      const roleUsers = approvalUsersByRole[role] || [];
      grouped[role] = roleUsers
        .filter((user) => (ruleset.approval_users || []).includes(user.id))
        .map((user) => user.id);
    }

    setSelectedUsersByRole((prev) => {
      const hasChanged = JSON.stringify(prev) !== JSON.stringify(grouped);
      if (!hasChanged) {
        return prev;
      }
      return grouped;
    });
  }, [approvalSelectionDirty, ruleset, selectedRoles, approvalUsersByRole, approvalRoleQueriesLoading]);

  useEffect(() => {
    if (!availableTabs.length) return;
    if (requestedTab && availableTabs.includes(requestedTab)) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", activeTab);
    setSearchParams(next, { replace: true });
  }, [activeTab, availableTabs, requestedTab, searchParams, setSearchParams]);

  const saveRulesMutation = useMutation({
    mutationFn: async () => {
      if (!rulesForm) return;
      const payload = {
        ...rulesForm,
        holidays: rulesForm.holidays?.filter(Boolean) || [],
        working_days: rulesForm.working_days || [],
        approval_required: approvalRequired,
        approval_roles: approvalRequired ? selectedRoles : [],
        approval_users: approvalRequired ? flattenedApprovalUsers : [],
      };
      if (rulesForm.id) {
        return api.put(`/rules/${rulesForm.id}/`, payload);
      }
      return api.post('/rules/', payload);
    },
    onSuccess: (response) => {
      const savedRules = response?.data?.data;
      if (savedRules) {
        setRulesForm(savedRules);
        setApprovalRequired(!!savedRules.approval_required);
        setSelectedRoles(savedRules.approval_roles || []);
      }
      setApprovalSelectionDirty(false);
      queryClient.invalidateQueries({ queryKey: ['ruleset'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      toast({ title: "Rules updated" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to save rules", description: getApiErrorMessage(err), variant: "destructive" });
    }
  });

  const formatTime = (timeStr: string) => {
    if (!timeStr) return "";
    const [h, m] = timeStr.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 || 12;
    return `${h12}:${m} ${ampm}`;
  };

  const toggleRoomMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.patch(`/rooms/${id}/`, { status: status === "active" ? "maintenance" : "active" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
      toast({ title: "Room Updated", description: "Status changed successfully." });
    }
  });

  const deleteRoomMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/rooms/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
      toast({ title: "Room Removed", description: "Deleted successfully.", variant: "destructive" });
    }
  });

  const addRoomMutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      formData.append('name', newRoom.name);
      formData.append('floor', newRoom.floor);
      formData.append('capacity', newRoom.capacity);
      formData.append('building', newRoom.building);
      formData.append('city', newRoom.city);
      formData.append('address_line', newRoom.address_line);
      formData.append('equipment', JSON.stringify(newRoom.equipment.split(',').map(s => s.trim()).filter(Boolean)));
      formData.append('available_from', "08:00");
      formData.append('available_to', "20:00");
      formData.append('max_booking_hours', "4");
      if (newRoom.image) {
        formData.append('image', newRoom.image);
      }
      return api.post('/rooms/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
      setShowAddRoom(false);
      setNewRoom({ name: "", floor: "1", capacity: "4", building: "HQ", city: "Ahmedabad", address_line: "", equipment: "", image: null });
      setNewRoomImagePreview("");
      toast({ title: "Room Added", description: "Created successfully." });
    }
  });

  const editRoomMutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      formData.append('name', editRoom.name);
      formData.append('floor', editRoom.floor);
      formData.append('capacity', editRoom.capacity);
      formData.append('building', editRoom.building);
      formData.append('city', editRoom.city);
      formData.append('address_line', editRoom.address_line);
      formData.append('equipment', JSON.stringify(editRoom.equipment.split(',').map(s => s.trim()).filter(Boolean)));
      if (editRoom.image) {
        formData.append('image', editRoom.image);
      } else if (editRoom.removeImage) {
        formData.append('image', "");
      }
      return api.patch(`/rooms/${editingRoomId}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
      setShowEditRoom(false);
      setEditingRoomId(null);
      setEditRoomImagePreview("");
      toast({ title: "Room Updated", description: "Saved successfully." });
    }
  });

  const handleEditClick = (room: Room) => {
    setEditingRoomId(room.id);
    setEditRoom({
      name: room.name,
      floor: room.floor.toString(),
      capacity: room.capacity.toString(),
      building: room.building || "HQ",
      city: room.city || "Ahmedabad",
      address_line: room.address_line || "",
      equipment: room.equipment ? room.equipment.join(", ") : "",
      image: null,
      removeImage: false
    });
    setShowEditRoom(true);
  };

  const approveMutation = useMutation({
    mutationFn: (id: number) => api.post(`/bookings/${id}/approve/`),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-today'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      const booking = response.data;
      toast({
        title: booking?.status === "upcoming" ? "Approved" : "Approval recorded",
        description: booking?.status === "upcoming"
          ? "Booking confirmed."
          : (booking?.approval_note || "Waiting for the remaining approvers."),
      });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: (id: number) => api.post(`/bookings/${id}/reject/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-today'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({ title: "Rejected", description: "Booking cancelled.", variant: "destructive" });
    }
  });

  const createUserMutation = useMutation({
    mutationFn: () => api.post('/users/', newUser),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      selectedRoles.forEach((role) => queryClient.invalidateQueries({ queryKey: ['approval-users', role] }));
      setShowCreateUser(false);
      setNewUser({ first_name: "", last_name: "", email: "", password: "User123!", role: "employee", department: "IT" });
      toast({ title: "User Created", description: "New user added successfully." });
    },
    onError: (err: any) => toast({ title: "Failed to create user", description: getApiErrorMessage(err), variant: "destructive" })
  });

  const updateUserMutation = useMutation({
    mutationFn: (payload: any) => api.patch(`/users/${editingUser?.id}/`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      selectedRoles.forEach((role) => queryClient.invalidateQueries({ queryKey: ['approval-users', role] }));
      setShowEditUser(false);
      setEditingUser(null);
      toast({ title: "User Updated" });
    },
    onError: (err: any) => toast({ title: "Failed to update user", description: err?.response?.data ?? "Try again", variant: "destructive" })
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/users/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      selectedRoles.forEach((role) => queryClient.invalidateQueries({ queryKey: ['approval-users', role] }));
      toast({ title: "User Deleted", variant: "destructive" });
    },
    onError: () => toast({ title: "Failed to delete user", variant: "destructive" })
  });

  const toggleUserMutation = useMutation({
    mutationFn: (user: AppUser) => api.patch(`/users/${user.id}/`, { is_active: !user.is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      selectedRoles.forEach((role) => queryClient.invalidateQueries({ queryKey: ['approval-users', role] }));
    },
    onError: () => toast({ title: "Failed to change status", variant: "destructive" })
  });

  const bulkUploadMutation = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/users/bulk-upload/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      selectedRoles.forEach((role) => queryClient.invalidateQueries({ queryKey: ['approval-users', role] }));
      setShowBulkUsers(false);
      toast({ title: "Bulk upload complete", description: `${res.data?.created || 0} users added` });
    },
    onError: (err: any) => toast({ title: "Bulk upload failed", description: err?.response?.data?.error ?? "Check file format", variant: "destructive" })
  });

  const handleHolidayUpload = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string) || "";
      const matches = Array.from(text.matchAll(/\d{4}-\d{2}-\d{2}/g)).map(m => m[0]);
      if (matches.length === 0) {
        toast({ title: "No dates found in file", variant: "destructive" });
        return;
      }
      setRulesForm((p) => {
        if (!p) return p;
        const merged = Array.from(new Set([...(p.holidays || []), ...matches]));
        return { ...p, holidays: merged };
      });
      toast({ title: "Holidays imported", description: `${matches.length} date(s) detected` });
    };
    reader.readAsText(file);
  };

  if (!canAccessAdmin) {
    return (
      <Card>
        <CardHeader><CardTitle>Access Denied</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          You do not have permission to access admin tools.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {Object.keys(sectionErrors).length > 0 && (
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="py-4 space-y-1">
            <p className="text-sm font-medium text-destructive">Some admin sections could not be loaded.</p>
            {Object.entries(sectionErrors).map(([section, message]) => (
              <p key={section} className="text-xs text-destructive/90">
                {section}: {message}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
      {availableTabs.length === 0 ? (
        <Card>
          <CardHeader><CardTitle>Admin Access</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            You do not have access to admin tools.
          </CardContent>
        </Card>
      ) : null}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Settings className="w-5 h-5 text-primary" /> Admin Panel
          </h1>
          <p className="text-sm text-muted-foreground">Manage the admin tools available for your role.</p>
        </div>
        {(canManageUsers || canManageRooms) && (
          <div className="flex items-center gap-2 w-full sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
            {canManageUsers && (
              <>
                <Button className="gap-2" onClick={() => setShowCreateUser(true)}><UserPlus className="w-4 h-4" /> Create User</Button>
                <Button variant="secondary" className="gap-2" onClick={() => setShowBulkUsers(true)}><FileText className="w-4 h-4" /> Bulk Upload</Button>
              </>
            )}
            {canManageRooms && (
              <Button className="gap-2" onClick={() => setShowAddRoom(true)}><Plus className="w-4 h-4" /> Add Room</Button>
            )}
          </div>
        )}
      </div>

      {availableTabs.length > 0 && (
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          const next = new URLSearchParams(searchParams);
          next.set("tab", value);
          setSearchParams(next, { replace: true });
        }}
      >
        <TabsList>
          {canManageRooms && <TabsTrigger value="rooms" className="gap-1"><BookOpen className="w-3.5 h-3.5" /> Rooms</TabsTrigger>}
          {canApproveBookings && (
            <TabsTrigger value="requests" className="gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Requests
              {pendingRequests.length > 0 && (
                <Badge className="ml-1 bg-destructive text-destructive-foreground border-0 text-[10px] px-1.5 py-0">{pendingRequests.length}</Badge>
              )}
            </TabsTrigger>
          )}
          {canManageUsers && <TabsTrigger value="users" className="gap-1"><Users className="w-3.5 h-3.5" /> Users</TabsTrigger>}
          {canManageRules && <TabsTrigger value="rules" className="gap-1"><Shield className="w-3.5 h-3.5" /> Rules</TabsTrigger>}
          {canViewAuditLogs && <TabsTrigger value="audit" className="gap-1"><FileText className="w-3.5 h-3.5" /> Audit Log</TabsTrigger>}
        </TabsList>

        {/* Room Management */}
        <TabsContent value="rooms" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room Name</TableHead>
                    <TableHead>Address</TableHead>
                    <TableHead>Floor</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Amenities</TableHead>
                    <TableHead>Image</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Utilization</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roomsLoading ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-10"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></TableCell></TableRow>
                  ) : rooms.map((room) => (
                    <TableRow key={room.id}>
                      <TableCell className="font-medium">
                        <div>{room.name}</div>
                        {room.location && <div className="text-xs text-muted-foreground mt-1">{room.location}</div>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {[room.address_line, room.building, room.city].filter(Boolean).join(", ") || "Not set"}
                      </TableCell>
                      <TableCell>Floor {room.floor}</TableCell>
                      <TableCell>{room.capacity}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {room.equipment?.map((a: string) => (
                            <Badge key={a} variant="secondary" className="text-xs">{a}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="w-12 h-8 rounded overflow-hidden bg-muted flex items-center justify-center">
                          {room.image ? (
                            <img
                              src={getRoomImageSrc(room)}
                              alt={room.name}
                              className="block w-full h-full object-cover"
                              onError={(event) => {
                                event.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <BookOpen className="w-4 h-4 opacity-20" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={room.status === "active" ? "bg-success/10 text-success border-0" : "bg-warning/10 text-warning border-0"}>
                          {room.status === "active" ? "Active" : "Maintenance"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const roomUtilization = utilization.find((item) => item.room_id === room.id);
                          const utilizationRate = roomUtilization?.utilization_rate ?? 0;
                          return (
                            <div className="flex items-center gap-2">
                              <div className="w-16 bg-secondary rounded-full h-2">
                                <div className="h-full bg-primary rounded-full" style={{ width: `${utilizationRate}%` }} />
                              </div>
                              <span className="text-xs text-muted-foreground">{utilizationRate}%</span>
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => handleEditClick(room)}><Edit className="w-3.5 h-3.5" /></Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 px-2" 
                            onClick={() => toggleRoomMutation.mutate({ id: room.id, status: room.status })}
                            disabled={toggleRoomMutation.isPending}
                          >
                            {room.status === "active" ? <PowerOff className="w-3.5 h-3.5 text-destructive" /> : <Power className="w-3.5 h-3.5 text-success" />}
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 px-2" 
                            onClick={() => deleteRoomMutation.mutate(room.id)}
                            disabled={deleteRoomMutation.isPending}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Booking Requests (approval) */}
        <TabsContent value="requests" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Pending Booking Requests</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {pendingRequests.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-muted-foreground/30" />
                  <p className="font-medium">All caught up!</p>
                  <p className="text-sm">No pending requests to review.</p>
                </div>
              ) : (
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Requested By</TableHead>
                      <TableHead>Room</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requestsLoading ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-10"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></TableCell></TableRow>
                    ) : pendingRequests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell className="font-medium">{req.user_name}</TableCell>
                        <TableCell>{req.room_name}</TableCell>
                        <TableCell>{req.date}</TableCell>
                        <TableCell>{formatTime(req.start_time)} – {formatTime(req.end_time)}</TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <Badge
                              className={
                                req.status === "manager-approved"
                                  ? "bg-primary/10 text-primary border-0"
                                  : "bg-warning/10 text-warning border-0"
                              }
                            >
                              {req.status === "manager-approved" ? "Partially Approved" : "Pending"}
                            </Badge>
                            {req.approval_note ? (
                              <p className="text-xs text-muted-foreground">{req.approval_note}</p>
                            ) : (
                              <p className="text-xs text-muted-foreground">Awaiting required approvers</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button 
                              size="sm" 
                              className="gap-1 h-8" 
                              onClick={() => approveMutation.mutate(req.id)}
                              disabled={approveMutation.isPending}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="gap-1 h-8 text-destructive hover:text-destructive" 
                              onClick={() => rejectMutation.mutate(req.id)}
                              disabled={rejectMutation.isPending}
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Users Management */}
        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">User Management</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersLoading ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-10"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></TableCell></TableRow>
                  ) : users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary">
                            {u.avatar || u.name?.substring(0, 2).toUpperCase()}
                          </div>
                          {u.name}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <Badge className={u.role === "admin" ? "bg-primary/10 text-primary border-0" : "bg-secondary text-secondary-foreground border-0"}>
                          {{
                            admin: "Admin",
                            employee: "Employee",
                            manager: "Manager",
                            superadmin: "Super Admin",
                            it_manager: "IT Manager",
                            hr_admin: "HR Admin",
                          }[u.role] || u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="flex gap-2">
                        <Button variant="ghost" size="sm" className="h-8 px-2"
                          onClick={() => {
                            setEditingUser(u);
                            setEditUserForm({
                              first_name: u.name?.split(' ')[0] ?? "",
                              last_name: u.name?.split(' ').slice(1).join(' ') ?? "",
                              email: u.email,
                              role: u.role,
                              department: u.department ?? "IT",
                              is_active: u.is_active !== false,
                            });
                            setShowEditUser(true);
                          }}>
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 px-2"
                          onClick={() => toggleUserMutation.mutate(u)}>
                          {u.is_active === false ? <Power className="w-3.5 h-3.5 text-green-600" /> : <PowerOff className="w-3.5 h-3.5 text-amber-600" />}
                        </Button>
                        <Button variant="ghost" size="sm" className="h-8 px-2 text-destructive"
                          onClick={() => deleteUserMutation.mutate(u.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Booking Rules */}
        <TabsContent value="rules" className="mt-4">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <CardTitle className="text-base">Booking Rules</CardTitle>
                  <p className="text-sm text-muted-foreground">Control when and how employees can reserve rooms.</p>
                </div>
                <Button onClick={() => saveRulesMutation.mutate()} disabled={saveRulesMutation.isPending}>
                  {saveRulesMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Save Rules
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {rulesLoading || !rulesForm ? (
                <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Loading rules...</div>
              ) : (
                <div className="grid xl:grid-cols-[1.4fr,0.9fr] gap-6">
                  <div className="space-y-5">
                    <Card className="border border-border/60 shadow-sm">
                      <CardHeader className="flex flex-row items-start justify-between pb-3">
                        <div className="flex items-start gap-3">
                          <div className="rounded-lg bg-primary/10 p-2 text-primary">
                            <Clock3 className="w-5 h-5" />
                          </div>
                          <div>
                            <CardTitle className="text-sm">Working Hours</CardTitle>
                            <p className="text-xs text-muted-foreground">Set the daily booking window.</p>
                          </div>
                        </div>
                        <Badge variant="secondary" className="text-xs">Weekdays</Badge>
                      </CardHeader>
                      <CardContent className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Start</label>
                          <input type="time" value={rulesForm.working_hours_start} onChange={e => setRulesForm(p => p && ({ ...p, working_hours_start: e.target.value }))} className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card" />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">End</label>
                          <input type="time" value={rulesForm.working_hours_end} onChange={e => setRulesForm(p => p && ({ ...p, working_hours_end: e.target.value }))} className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border border-border/60 shadow-sm">
                      <CardHeader className="flex flex-row items-start gap-3 pb-3">
                        <div className="rounded-lg bg-primary/10 p-2 text-primary">
                          <CalendarDays className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-sm">Working Days</CardTitle>
                          <p className="text-xs text-muted-foreground">Select days employees can book.</p>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <ToggleGroup
                          type="multiple"
                          value={rulesForm.working_days || []}
                          onValueChange={(value) => setRulesForm(p => p && ({ ...p, working_days: value }))}
                          className="flex flex-wrap justify-start gap-2"
                        >
                          {["MON","TUE","WED","THU","FRI","SAT","SUN"].map(day => (
                            <ToggleGroupItem key={day} value={day} variant="outline" size="sm" className="rounded-full px-3 text-xs">
                              {day}
                            </ToggleGroupItem>
                          ))}
                        </ToggleGroup>
                      </CardContent>
                    </Card>

                    <Card className="border border-border/60 shadow-sm">
                      <CardHeader className="flex flex-row items-start gap-3 pb-3">
                        <div className="rounded-lg bg-primary/10 p-2 text-primary">
                          <ListChecks className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-sm">Booking Limits</CardTitle>
                          <p className="text-xs text-muted-foreground">Avoid overuse and conflicts.</p>
                        </div>
                      </CardHeader>
                      <CardContent className="grid sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Max Duration (hrs)</label>
                          <input type="number" min={1} value={rulesForm.max_booking_duration} onChange={e => setRulesForm(p => p && ({ ...p, max_booking_duration: Number(e.target.value) }))} className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card" />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Max Bookings / Day</label>
                          <input type="number" min={1} value={rulesForm.max_bookings_per_day} onChange={e => setRulesForm(p => p && ({ ...p, max_bookings_per_day: Number(e.target.value) }))} className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card" />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Max Advance Days</label>
                          <input type="number" min={1} value={rulesForm.max_advance_days} onChange={e => setRulesForm(p => p && ({ ...p, max_advance_days: Number(e.target.value) }))} className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border border-border/60 shadow-sm">
                      <CardHeader className="flex flex-row items-start gap-3 pb-3">
                        <div className="rounded-lg bg-primary/10 p-2 text-primary">
                          <Shield className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-sm">Approval Settings</CardTitle>
                          <p className="text-xs text-muted-foreground">Choose who must approve bookings before they are confirmed.</p>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <label className="flex items-center gap-3 rounded-lg border border-border px-3 py-3">
                          <input
                            type="checkbox"
                            checked={approvalRequired}
                            onChange={(e) =>
                              {
                                setApprovalSelectionDirty(true);
                                setApprovalRequired(e.target.checked);
                                if (!e.target.checked) {
                                  setSelectedRoles([]);
                                  setSelectedUsersByRole({});
                                }
                              }
                            }
                          />
                          <div>
                            <p className="text-sm font-medium">Approval Required</p>
                            <p className="text-xs text-muted-foreground">New bookings will stay pending until an assigned approver reviews them.</p>
                          </div>
                        </label>

                        {approvalRequired && (
                          <>
                            <div>
                              <label className="text-xs font-medium text-muted-foreground mb-2 block">Select Role(s)</label>
                              <div className="flex flex-wrap gap-2">
                                {approverRoleOptions.map((role) => (
                                  <label
                                    key={role.value}
                                    className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                                      selectedRoles.includes(role.value)
                                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                        : "border-border bg-background text-foreground hover:bg-muted"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="sr-only"
                                      checked={selectedRoles.includes(role.value)}
                                      onChange={() => {
                                        setApprovalSelectionDirty(true);
                                        const nextRoles = selectedRoles.includes(role.value)
                                          ? selectedRoles.filter((value) => value !== role.value)
                                          : [...selectedRoles, role.value];
                                        setSelectedRoles(nextRoles);
                                        setSelectedUsersByRole((prev) =>
                                          Object.fromEntries(
                                            Object.entries(prev).filter(([savedRole]) => nextRoles.includes(savedRole))
                                          )
                                        );
                                      }}
                                    />
                                    <span
                                      className={`h-2.5 w-2.5 rounded-full ${
                                        selectedRoles.includes(role.value)
                                          ? "bg-primary-foreground"
                                          : "bg-muted-foreground/40"
                                      }`}
                                    />
                                    {role.label}
                                  </label>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-3">
                              {selectedRoles.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                                  Select at least one approver role to choose specific users.
                                </div>
                              ) : (
                                selectedRoles.map((role, index) => {
                                  const roleUsers = approvalUsersByRole[role] || [];
                                  const loadingRoleUsers = approvalRoleQueries[index]?.isLoading;
                                  const roleLabel = approverRoleOptions.find((item) => item.value === role)?.label || role;
                                  return (
                                    <div key={role} className="rounded-lg border border-border p-3">
                                      <div className="mb-2">
                                        <p className="text-sm font-medium">{roleLabel}</p>
                                        <p className="text-xs text-muted-foreground">Select one or more users from this role.</p>
                                      </div>
                                      {loadingRoleUsers ? (
                                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                          <Loader2 className="w-4 h-4 animate-spin" /> Loading users...
                                        </div>
                                      ) : roleUsers.length === 0 ? (
                                        <div className="text-sm text-muted-foreground">No users found for this role in your company.</div>
                                      ) : (
                                        <div className="grid gap-2 sm:grid-cols-2">
                                          {roleUsers.map((user) => (
                                            <label key={user.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
                                              <input
                                                type="checkbox"
                                                checked={(selectedUsersByRole[role] || []).includes(user.id)}
                                                onChange={(e) =>
                                                  {
                                                    setApprovalSelectionDirty(true);
                                                    setSelectedUsersByRole((prev) => {
                                                      const next = new Set(prev[role] || []);
                                                      if (e.target.checked) next.add(user.id);
                                                      else next.delete(user.id);
                                                      return { ...prev, [role]: Array.from(next) };
                                                    });
                                                  }
                                                }
                                              />
                                              <div>
                                                <p className="text-sm font-medium">{user.name}</p>
                                                <p className="text-xs text-muted-foreground">{user.email}</p>
                                              </div>
                                            </label>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="border border-dashed border-border shadow-sm">
                      <CardHeader className="flex flex-row items-start gap-3 pb-3">
                        <div className="rounded-lg bg-primary/10 p-2 text-primary">
                          <UploadCloud className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-sm">Holidays</CardTitle>
                          <p className="text-xs text-muted-foreground">Add or import dates to block bookings.</p>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Holiday Dates (comma separated YYYY-MM-DD)</label>
                          <input
                            value={(rulesForm.holidays || []).join(", ")}
                            onChange={e => setRulesForm(p => p && ({ ...p, holidays: e.target.value.split(',').map(x => x.trim()).filter(Boolean) }))}
                            className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card"
                            placeholder="2026-12-25, 2026-01-01"
                          />
                        </div>
                        <div className="rounded-md border border-border bg-muted/30 p-3">
                          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Import Holidays (PDF/PPT/Excel)</label>
                          <input
                            type="file"
                            accept=".pdf,.ppt,.pptx,.xls,.xlsx,.csv,.txt"
                            onChange={e => handleHolidayUpload(e.target.files?.[0] || null)}
                            className="block w-full text-sm text-muted-foreground file:mr-4 file:rounded-md file:border-0 file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted/80"
                          />
                          <p className="text-xs text-muted-foreground mt-1">We scan for YYYY-MM-DD patterns; review before saving.</p>
                        </div>
                        {(rulesForm.holidays || []).length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {(rulesForm.holidays || []).slice(0, 8).map((date) => (
                              <Badge key={date} variant="secondary" className="text-xs">{date}</Badge>
                            ))}
                            {(rulesForm.holidays || []).length > 8 && (
                              <Badge variant="outline" className="text-xs">+{(rulesForm.holidays || []).length - 8} more</Badge>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="space-y-4">
                    <Card className="border border-primary/20 bg-primary/5 shadow-sm">
                      <CardHeader className="flex flex-row items-start gap-3 pb-3">
                        <div className="rounded-lg bg-primary/20 p-2 text-primary">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                          <CardTitle className="text-sm">Rules Summary</CardTitle>
                          <p className="text-xs text-muted-foreground">Live view of the current policy.</p>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Hours</span>
                          <span className="font-medium">{rulesSummary?.hours}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Working Days</span>
                          <span className="font-medium">{rulesSummary?.days}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Holidays</span>
                          <span className="font-medium">{rulesSummary?.holidays}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Approval</span>
                          <span className="font-medium">{rulesSummary?.approval}</span>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="border border-border/60 shadow-sm">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm">Limits Snapshot</CardTitle>
                        <p className="text-xs text-muted-foreground">Instant view of booking caps.</p>
                      </CardHeader>
                      <CardContent className="grid gap-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Max duration</span>
                          <span className="font-medium">{rulesSummary?.maxDuration} hrs</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Bookings per day</span>
                          <span className="font-medium">{rulesSummary?.maxPerDay}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Advance window</span>
                          <span className="font-medium">{rulesSummary?.maxAdvance} days</span>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="border border-border/60 bg-card shadow-sm">
                      <CardContent className="text-xs text-muted-foreground py-3">
                        Changes take effect immediately across all employees.
                      </CardContent>
                    </Card>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Audit Log */}
        <TabsContent value="audit" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                  <TableBody>
                    {logsLoading ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-10"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></TableCell></TableRow>
                    ) : auditLogs.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{new Date(entry.timestamp).toLocaleString()}</TableCell>
                        <TableCell><Badge variant="secondary" className="text-xs">{entry.action}</Badge></TableCell>
                        <TableCell className="text-sm">{entry.user_name}</TableCell>
                        <TableCell className="text-sm font-medium">{entry.entity} ({entry.entity_id})</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{entry.detail}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      )}

      {/* Add Room Dialog */}
      <Dialog open={showAddRoom} onOpenChange={setShowAddRoom}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Add New Room</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Room Name</label>
              <input value={newRoom.name} onChange={e => setNewRoom(p => ({ ...p, name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="e.g., Conference Room D" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">City</label>
                <select value={newRoom.city} onChange={e => setNewRoom(p => ({ ...p, city: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="Ahmedabad">Ahmedabad</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Pune">Pune</option>
                  <option value="Delhi">Delhi</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Building</label>
                <select value={newRoom.building} onChange={e => setNewRoom(p => ({ ...p, building: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="HQ">HQ</option>
                  <option value="Main Tower">Main Tower</option>
                  <option value="North Wing">North Wing</option>
                  <option value="Annex A">Annex A</option>
                  <option value="Annex B">Annex B</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Full Address</label>
              <input value={newRoom.address_line} onChange={e => setNewRoom(p => ({ ...p, address_line: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="e.g., Prahladnagar Corporate Park, Block C" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Floor</label>
                <select value={newRoom.floor} onChange={e => setNewRoom(p => ({ ...p, floor: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="1">Floor 1</option>
                  <option value="2">Floor 2</option>
                  <option value="3">Floor 3</option>
                  <option value="4">Floor 4</option>
                  <option value="5">Floor 5</option>
                  <option value="6">Floor 6</option>
                  <option value="7">Floor 7</option>
                  <option value="10">Floor 10</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Capacity</label>
                <input type="number" value={newRoom.capacity} onChange={e => setNewRoom(p => ({ ...p, capacity: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Amenities (comma-separated)</label>
              <input value={newRoom.equipment} onChange={e => setNewRoom(p => ({ ...p, equipment: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Projector, Whiteboard, Video Conf" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Room Image</label>
              <div className="border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:bg-accent/50 transition-colors relative">
                <input type="file" onChange={e => setNewRoom(p => ({ ...p, image: e.target.files?.[0] || null }))} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" accept="image/png, image/jpeg" />
                {newRoomImagePreview ? (
                  <div className="space-y-3">
                    <img src={newRoomImagePreview} alt="New room preview" className="mx-auto h-36 w-full max-w-xs rounded-xl object-cover shadow-sm" />
                    <p className="text-sm text-foreground font-medium">{newRoom.image?.name}</p>
                    <p className="text-xs text-muted-foreground">Tap to replace the current preview</p>
                  </div>
                ) : (
                  <>
                    <Image className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">{newRoom.image ? newRoom.image.name : "Click to upload room image"}</p>
                    <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 5MB</p>
                  </>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddRoom(false)}>Cancel</Button>
            <Button onClick={() => addRoomMutation.mutate()} disabled={addRoomMutation.isPending}>
              {addRoomMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Add Room
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload Users */}
      <Dialog open={showBulkUsers} onOpenChange={setShowBulkUsers}>
        <DialogContent>
          <DialogHeader><DialogTitle>Bulk Upload Employees</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">Upload CSV/XLS/XLSX/PDF containing columns or lines with <strong>Name</strong>, <strong>Email</strong>, and optional <strong>Designation/Department</strong>. New users default to role <strong>employee</strong> with password <code>User123!</code>.</p>
            <input type="file" accept=".csv,.xls,.xlsx,.pdf" onChange={e => e.target.files?.[0] && bulkUploadMutation.mutate(e.target.files[0])} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkUsers(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Room Dialog */}
      <Dialog open={showEditRoom} onOpenChange={setShowEditRoom}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Edit Room</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Room Name</label>
              <input value={editRoom.name} onChange={e => setEditRoom(p => ({ ...p, name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="e.g., Conference Room D" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">City</label>
                <select value={editRoom.city} onChange={e => setEditRoom(p => ({ ...p, city: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="Ahmedabad">Ahmedabad</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Pune">Pune</option>
                  <option value="Delhi">Delhi</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Building</label>
                <select value={editRoom.building} onChange={e => setEditRoom(p => ({ ...p, building: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="HQ">HQ</option>
                  <option value="Main Tower">Main Tower</option>
                  <option value="North Wing">North Wing</option>
                  <option value="Annex A">Annex A</option>
                  <option value="Annex B">Annex B</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Full Address</label>
              <input value={editRoom.address_line} onChange={e => setEditRoom(p => ({ ...p, address_line: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="e.g., Prahladnagar Corporate Park, Block C" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Floor</label>
                <select value={editRoom.floor} onChange={e => setEditRoom(p => ({ ...p, floor: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  <option value="1">Floor 1</option>
                  <option value="2">Floor 2</option>
                  <option value="3">Floor 3</option>
                  <option value="4">Floor 4</option>
                  <option value="5">Floor 5</option>
                  <option value="6">Floor 6</option>
                  <option value="7">Floor 7</option>
                  <option value="10">Floor 10</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Capacity</label>
                <input type="number" value={editRoom.capacity} onChange={e => setEditRoom(p => ({ ...p, capacity: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Amenities (comma-separated)</label>
              <input value={editRoom.equipment} onChange={e => setEditRoom(p => ({ ...p, equipment: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Projector, Whiteboard, Video Conf" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Room Image</label>
              <div className="flex gap-3">
                <div className="flex-1 border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:bg-accent/50 transition-colors relative">
                  <input type="file" onChange={e => setEditRoom(p => ({ ...p, image: e.target.files?.[0] || null, removeImage: false }))} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" accept="image/png, image/jpeg" />
                  {editRoom.removeImage ? (
                    <div className="space-y-2">
                      <Trash2 className="w-8 h-8 text-destructive mx-auto" />
                      <p className="text-sm font-medium text-destructive">Image will be removed</p>
                      <p className="text-xs text-muted-foreground">Save changes to apply this update.</p>
                    </div>
                  ) : editRoomImagePreview || editingRoomRecord?.image ? (
                    <div className="space-y-3">
                      <img
                        src={editRoomImagePreview || editingRoomRecord?.image}
                        alt="Room preview"
                        className="mx-auto h-36 w-full max-w-xs rounded-xl object-cover shadow-sm"
                      />
                      <p className="text-sm text-foreground font-medium">{editRoom.image?.name || "Current room image"}</p>
                      <p className="text-xs text-muted-foreground">Tap to replace the current image</p>
                    </div>
                  ) : (
                    <>
                      <Image className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">{editRoom.image ? editRoom.image.name : "Click to upload new image"}</p>
                      <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 5MB</p>
                    </>
                  )}
                </div>
                <Button variant="outline" className="h-auto text-destructive hover:text-destructive hover:bg-destructive/10 flex-col justify-center px-4" onClick={(e) => { e.preventDefault(); setEditRoom(p => ({ ...p, image: null, removeImage: true })); toast({title: "Image Removed", description: "The room image will be deleted upon saving."}); }}>
                  <Trash2 className="w-5 h-5 mb-1" />
                  <span className="text-xs text-muted-foreground">Remove</span>
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditRoom(false)}>Cancel</Button>
            <Button onClick={() => editRoomMutation.mutate()} disabled={editRoomMutation.isPending}>
              {editRoomMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={showCreateUser} onOpenChange={setShowCreateUser}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create New User</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">First Name</label>
                <input value={newUser.first_name} onChange={e => setNewUser(p => ({ ...p, first_name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="John" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Last Name</label>
                <input value={newUser.last_name} onChange={e => setNewUser(p => ({ ...p, last_name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Doe" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Email</label>
              <input type="email" value={newUser.email} onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="john@company.com" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Role</label>
                <select value={newUser.role} onChange={e => setNewUser(p => ({ ...p, role: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  {manageableRoleOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Department</label>
                <input value={newUser.department} onChange={e => setNewUser(p => ({ ...p, department: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="IT" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Password</label>
              <input type="password" value={newUser.password} onChange={e => setNewUser(p => ({ ...p, password: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring" placeholder="Set a strong password" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateUser(false)}>Cancel</Button>
            <Button onClick={() => createUserMutation.mutate()} disabled={createUserMutation.isPending}>
              {createUserMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Create User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={showEditUser} onOpenChange={setShowEditUser}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit User</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">First Name</label>
                <input value={editUserForm.first_name} onChange={e => setEditUserForm(p => ({ ...p, first_name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Last Name</label>
                <input value={editUserForm.last_name} onChange={e => setEditUserForm(p => ({ ...p, last_name: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Email</label>
              <input type="email" value={editUserForm.email} onChange={e => setEditUserForm(p => ({ ...p, email: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Role</label>
                <select value={editUserForm.role} onChange={e => setEditUserForm(p => ({ ...p, role: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card">
                  {manageableRoleOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Department</label>
                <input value={editUserForm.department} onChange={e => setEditUserForm(p => ({ ...p, department: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditUser(false)}>Cancel</Button>
            <Button onClick={() => updateUserMutation.mutate(editUserForm)} disabled={updateUserMutation.isPending}>
              {updateUserMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
