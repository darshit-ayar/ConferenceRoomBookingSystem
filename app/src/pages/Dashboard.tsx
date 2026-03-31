import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Search, CalendarPlus, Clock, History, Users, BarChart3, CalendarCheck, AlertTriangle, Bell, Info, Settings, FileText, Loader2, Zap, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { AnalyticsSummary, Booking, Notification, Room, RuleSet } from "@/types";

const statusColors: Record<string, string> = {
  active: "bg-success",
  maintenance: "bg-warning",
  disabled: "bg-destructive",
};

const slotStyle: Record<string, string> = {
  free: "bg-emerald-50 text-emerald-700",
  busy: "bg-rose-50 text-rose-700",
  hold: "bg-amber-50 text-amber-700",
  holiday: "bg-slate-100 text-slate-700",
};

export default function Dashboard() {
  const { user, canManageRooms, canViewAuditLogs } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [timeRange, setTimeRange] = useState("");
  const [capacity, setCapacity] = useState("");

  const formatDateWithToday = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const today = new Date();
    const isToday = date.toDateString() === today.toDateString();
    const formatted = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return isToday ? `Today, ${formatted}` : formatted;
  };

  // Queries
  const { data: summary, isLoading: loadingSummary } = useQuery<AnalyticsSummary>({
    queryKey: ['analytics-summary'],
    queryFn: () => api.get('/analytics/summary/').then(res => res.data),
    refetchInterval: 5000,
  });
  const { data: ruleset } = useQuery<RuleSet | null>({
    queryKey: ['ruleset'],
    queryFn: async () => {
      const res = await api.get('/rules/');
      return res.data?.[0] ?? null;
    },
    refetchInterval: 5000,
  });

  const { data: rooms = [], isLoading: loadingRooms } = useQuery<Room[]>({
    queryKey: ['rooms'],
    queryFn: () => api.get('/rooms/').then(res => res.data),
    refetchInterval: 5000,
  });

  const { data: bookings = [], isLoading: loadingBookings } = useQuery<Booking[]>({
    queryKey: ['bookings', selectedDate],
    queryFn: () => api.get(`/bookings/?date=${selectedDate}`).then(res => res.data),
    refetchInterval: 5000,
  });
  const { data: myBookings = [], isLoading: loadingMyBookings } = useQuery<Booking[]>({
    queryKey: ['my-bookings-today', selectedDate],
    queryFn: () => api.get(`/bookings/?date=${selectedDate}&mine=1`).then(res => res.data),
    refetchInterval: 5000,
  });

  const { data: notifications = [], isLoading: loadingNotifications } = useQuery<Notification[]>({
    queryKey: ['notifications'],
    queryFn: () => api.get('/notifications/').then(res => res.data),
    refetchInterval: 5000,
  });

  const clearNotificationsMutation = useMutation({
    mutationFn: () => api.post('/notifications/clear-all/'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({ title: "Notifications cleared", description: "Your notification list is now empty." });
    },
  });

  const isLoading = loadingSummary || loadingRooms || loadingBookings || loadingMyBookings || loadingNotifications;
  const activeRooms = rooms.filter((r) => r.status === "active");

  const workingHours = useMemo(() => {
    const start = ruleset?.working_hours_start || "09:00";
    const end = ruleset?.working_hours_end || "18:00";
    return { start, end };
  }, [ruleset]);

  const hourLabels = useMemo(() => {
    const labels: string[] = [];
    const start = parseInt(workingHours.start.split(':')[0]);
    const end = parseInt(workingHours.end.split(':')[0]);
    for (let h = start; h < end; h++) {
      const label = `${((h + 11) % 12 + 1)}${h < 12 ? 'am' : 'pm'}`;
      labels.push(label);
    }
    return labels;
  }, [workingHours]);

  const timeOptions = useMemo(() => {
    const options: string[] = [];
    const start = parseInt(workingHours.start.split(':')[0]);
    const end = parseInt(workingHours.end.split(':')[0]);
    for (let h = start; h < end; h++) {
      const next = h + 1;
      const fmt = (v: number) => `${v.toString().padStart(2, '0')}:00`;
      options.push(`${fmt(h)}-${fmt(next)}`);
    }
    return options;
  }, [workingHours]);

  useEffect(() => {
    if (!timeRange && timeOptions.length) {
      setTimeRange(timeOptions[0]);
    }
  }, [timeOptions, timeRange]);

  const isHoliday = useMemo(() => {
    if (!ruleset) return false;
    if (ruleset.holidays?.includes(selectedDate)) return true;
    const dayCode = ["SUN","MON","TUE","WED","THU","FRI","SAT"][new Date(selectedDate).getDay()];
    return !ruleset.working_days?.includes(dayCode);
  }, [ruleset, selectedDate]);

  const availabilityRows = useMemo(() => {
    return activeRooms.slice(0, 4).map((room) => {
      const roomBookings = bookings.filter((booking) => booking.room === room.id);
      return {
        room,
        slots: isHoliday ? hourLabels.map(label => ({ label, status: "holiday" as const })) : hourLabels.map((label, index) => {
          const hour = parseInt(workingHours.start.split(':')[0]) + index;
          const isBusy = roomBookings.some((booking) => {
            const bookingStart = Number(booking.start_time.split(":")[0]);
            const bookingEnd = Number(booking.end_time.split(":")[0]);
            return hour >= bookingStart && hour < bookingEnd;
          });
          return { label, status: isBusy ? "busy" : "free" };
        }),
      };
    });
  }, [activeRooms, bookings, hourLabels, workingHours, isHoliday]);

  if (isLoading) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row gap-6">
      {/* Left Sidebar */}
      <aside className="w-full md:w-52 shrink-0 space-y-6">
        {/* Quick Actions */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Quick Actions</p>
          <div className="space-y-1">
            <Link to="/find-room">
              <Button variant="ghost" className="w-full justify-start gap-2 text-primary font-medium text-sm h-9">
                <CalendarPlus className="w-4 h-4" /> Book a Room
              </Button>
            </Link>
            <Link to="/my-bookings?tab=upcoming">
              <Button variant="ghost" className="w-full justify-start gap-2 text-sm text-foreground h-9">
                <Clock className="w-4 h-4" /> My Upcoming
              </Button>
            </Link>
            <Link to="/my-bookings?tab=past">
              <Button variant="ghost" className="w-full justify-start gap-2 text-sm text-foreground h-9">
                <History className="w-4 h-4" /> Past Bookings
              </Button>
            </Link>
          </div>
        </div>

        {/* Room Status */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Room Status</p>
          <div className="space-y-2">
            {rooms.slice(0, 5).map((room) => (
              <div key={room.id} className="flex items-center gap-2 text-sm">
                <span className={`w-2.5 h-2.5 rounded-full ${statusColors[room.status]}`} />
                <span className="text-foreground">{room.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Admin */}
        {(canManageRooms || canViewAuditLogs) && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Admin</p>
            <div className="space-y-1">
              {canManageRooms && (
                <Link to="/admin">
                  <Button variant="ghost" className="w-full justify-start gap-2 text-sm text-foreground h-9">
                    <Settings className="w-4 h-4" /> Manage Rooms
                  </Button>
                </Link>
              )}
              {canViewAuditLogs && (
                <Link to="/admin?tab=audit">
                  <Button variant="ghost" className="w-full justify-start gap-2 text-sm text-foreground h-9">
                    <FileText className="w-4 h-4" /> Audit Log
                  </Button>
                </Link>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* Main content */}
      <div className="flex-1 space-y-6">
        {/* Quick Book */}
        <Card>
          <CardContent className="p-5">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary fill-primary/20" /> Quick Book
            </h2>
            {isHoliday && (
              <div className="mb-3 text-sm text-primary font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Selected date is a holiday/non-working day. Booking disabled.
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
              <div className="flex-1">
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Date</label>
                <div className="relative group">
                  <CalendarCheck className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <div className="w-full border border-border rounded-lg pl-3 pr-9 py-2 bg-card text-sm h-10 flex items-center text-foreground group-focus-within:ring-2 group-focus-within:ring-ring">
                    {formatDateWithToday(selectedDate)}
                  </div>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex-1">
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Time Range</label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={timeRange}
                    onChange={(e) => setTimeRange(e.target.value)}
                    disabled={isHoliday}
                    className="w-full border border-border rounded-lg pl-9 pr-8 py-2 bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring h-10 appearance-none text-foreground bg-transparent disabled:opacity-60"
                  >
                    {timeOptions.map(opt => (
                      <option key={opt} value={opt}>{`${opt.split('-')[0]} - ${opt.split('-')[1]}`}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
              <div className="flex-1">
                <label className="text-xs text-muted-foreground font-medium mb-1.5 block">Capacity</label>
                <div className="relative">
                  <Users className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full border border-border rounded-lg pl-9 pr-8 py-2 bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring h-10 appearance-none text-foreground bg-transparent"
                  >
                    <option value="">Any Capacity</option>
                    <option value="2">2+ People</option>
                    <option value="4">4+ People</option>
                    <option value="10">10+ People</option>
                    <option value="20">20+ People</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
              <Link to={`/find-room?date=${selectedDate}&start=${timeRange.split('-')[0] || ""}&end=${timeRange.split('-')[1] || ""}&capacity=${capacity}`} className="w-full sm:w-auto">
                <Button className="w-full sm:w-auto gap-2 px-6 h-10" disabled={isHoliday || !timeRange}>
                  <Search className="w-4 h-4" /> Search Rooms
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-primary">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-3xl font-bold text-primary">{summary?.available_now ?? 0}</p>
                  <p className="text-xs text-muted-foreground">of {summary?.active_rooms ?? 0} total rooms</p>
                  <p className="text-sm font-medium mt-1">Available Now</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-success">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-3xl font-bold text-success">{summary?.today_bookings ?? 0}</p>
                  <p className="text-xs text-muted-foreground">confirmed bookings</p>
                  <p className="text-sm font-medium mt-1">Booked Today</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                  <CalendarPlus className="w-5 h-5 text-success" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-destructive">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-3xl font-bold text-destructive">{summary?.no_shows ?? 0}</p>
                  <p className="text-xs text-muted-foreground">auto released</p>
                  <p className="text-sm font-medium mt-1">No-shows</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-destructive" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-info">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-3xl font-bold text-info">{summary?.utilization_rate ?? 0}%</p>
                  <p className="text-xs text-muted-foreground">avg this week</p>
                  <p className="text-sm font-medium mt-1">Utilization</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-info/10 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5 text-info" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Availability + My Bookings */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Today's Availability */}
          <Card className="col-span-1 lg:col-span-3">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Today's Availability</CardTitle>
                <span className="text-sm text-muted-foreground">{new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border/80 bg-background">
                <div className="min-w-[720px]">
                  <div
                    className="grid items-center gap-3 border-b border-border/80 px-5 py-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    style={{ gridTemplateColumns: `120px repeat(${hourLabels.length}, minmax(0, 1fr))` }}
                  >
                    <div>Room</div>
                    {hourLabels.map((label) => (
                      <div key={label} className="text-center text-[13px] font-semibold normal-case tracking-normal">
                        {label.toUpperCase()}
                      </div>
                    ))}
                  </div>

                  <div className="divide-y divide-border/80">
                    {availabilityRows.map(({ room, slots }) => (
                      <div
                        key={room.id}
                        className="grid items-center gap-3 px-5 py-3"
                        style={{ gridTemplateColumns: `120px repeat(${hourLabels.length}, minmax(0, 1fr))` }}
                      >
                        <div className="text-[15px] font-medium text-foreground">{room.name}</div>
                        {slots.map((slot) => (
                          <div
                            key={`${room.id}-${slot.label}`}
                            className={`inline-flex h-8 items-center justify-center rounded-md px-2 text-xs font-medium ${slotStyle[slot.status]}`}
                          >
                            {slot.status === "busy" ? "Busy" : slot.status === "holiday" ? "Holiday" : slot.status === "hold" ? "Hold" : "Free"}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-6 border-t border-border/80 px-5 py-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-emerald-500" />
                      <span>Free</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-rose-500" />
                      <span>Busy</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-amber-500" />
                      <span>On Hold</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* My Bookings Today */}
          <Card className="col-span-1 lg:col-span-2">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">My Bookings Today</CardTitle>
                <span className="text-sm text-primary font-medium">{myBookings.length} Meetings</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {myBookings.length === 0 ? (
                <div className="py-6 text-sm text-muted-foreground">No personal bookings for this date.</div>
              ) : myBookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div className="flex items-center gap-4">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{b.start_time}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.duration}h
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{b.title}</p>
                      <p className="text-xs text-muted-foreground">{b.room_name}</p>
                    </div>
                  </div>
                  <Badge variant={b.status === "checked-in" ? "default" : "secondary"} className={b.status === "checked-in" ? "bg-success/15 text-success border-0" : "bg-primary/10 text-primary border-0"}>
                    {b.status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Notifications */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Notifications</CardTitle>
              <div className="flex items-center gap-3">
                <span className="text-sm text-primary font-medium">{notifications.length} New</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => clearNotificationsMutation.mutate()}
                  disabled={notifications.length === 0 || clearNotificationsMutation.isPending}
                >
                  {clearNotificationsMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Clear"}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.length === 0 ? (
              <div className="py-6 text-sm text-muted-foreground">No notifications right now.</div>
            ) : notifications.map((n) => (
              <div key={n.id} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${n.type === "reminder" ? "bg-warning/10" : "bg-info/10"}`}>
                  {n.type === "reminder" ? <Bell className="w-4 h-4 text-warning" /> : <Info className="w-4 h-4 text-info" />}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.body}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
