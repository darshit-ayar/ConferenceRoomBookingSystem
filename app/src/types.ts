export interface Room {
  id: number;
  name: string;
  capacity: number;
  floor: number;
  building: string;
  city?: string;
  address_line?: string;
  location?: string;
  equipment: string[];
  available_from?: string;
  available_to?: string;
  max_booking_hours: number;
  requires_approval: boolean;
  status: 'active' | 'maintenance' | 'inactive';
  image?: string;
  created_at?: string;
}

export interface Booking {
  id: number;
  room: number;
  room_name?: string;
  room_location?: string;
  user?: number;
  user_name?: string;
  title: string;
  agenda?: string;
  date: string;
  start_time: string;
  end_time: string;
  duration: number;
  participants: string[];
  status: string;
  approval_note?: string;
  approval_user_ids?: number[];
  is_recurring?: boolean;
  recurring_type?: string;
  check_in_time?: string | null;
  check_out_time?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Notification {
  id: number;
  type: string;
  title: string;
  body: string;
  read: boolean;
  created_at: string;
}

export interface AppUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "employee" | "manager" | "superadmin" | "it_manager" | "hr_admin";
  department?: string;
  avatar?: string;
  initials?: string;
  username?: string;
  is_active?: boolean;
  approval_roles?: string[];
  approval_users?: number[];
}

export interface RuleSet {
  id: number;
  company: number;
  working_hours_start: string;
  working_hours_end: string;
  working_days: string[];
  advanced_days: any[];
  holidays: string[];
  overrides: Record<string, any>;
  max_booking_duration: number;
  max_bookings_per_day: number;
  max_advance_days: number;
  approval_required: boolean;
  approval_roles: string[];
  approval_users: number[];
}

export interface AnalyticsSummary {
  total_rooms: number;
  active_rooms: number;
  today_bookings: number;
  available_now: number;
  total_bookings: number;
  no_shows: number;
  utilization_rate: number;
}

export interface UtilizationRow {
  room_id: number;
  room_name: string;
  bookings: number;
  total_hours: number;
  utilization_rate: number;
}

export interface StatusBreakdown {
  upcoming: number;
  managerApproved?: number;
  completed: number;
  cancelled: number;
  noShow: number;
  checkedIn: number;
}

export interface Payment {
  id: number;
  amount: number;
  currency: string;
  status: string;
  gateway_order_id?: string;
  gateway_payment_id?: string;
  notes?: string;
  created_at?: string;
}

export interface Subscription {
  id: number;
  plan_name: string;
  status: string;
  start_date?: string;
  end_date?: string;
  user_limit?: number;
  currency?: string;
}

export interface Company {
  id: number;
  name: string;
  server_connection_id: string;
  country?: string;
  status: string;
  service_from?: string;
  service_to?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ApprovalSettings {
  approval_mode: 'none' | 'all' | 'capacity';
  approval_capacity_threshold: number;
  approval_roles: string[];
}

export interface AuditLog {
  id: number;
  user_name: string;
  action: string;
  entity: string;
  entity_id: string;
  detail: string;
  timestamp: string;
}
