import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarCheck, MapPin, Users, Clock, QrCode, Edit, Trash2, Calendar, CheckCircle2, XCircle, AlertCircle, Building2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import type { Booking } from "@/types";

const statusBadge: Record<string, { className: string; label: string; icon: React.ReactNode }> = {
  upcoming: { className: "bg-primary/10 text-primary border-0", label: "Upcoming", icon: <Calendar className="w-3 h-3" /> },
  "checked-in": { className: "bg-success/10 text-success border-0", label: "Checked In", icon: <CheckCircle2 className="w-3 h-3" /> },
  completed: { className: "bg-muted text-muted-foreground border-0", label: "Completed", icon: <CheckCircle2 className="w-3 h-3" /> },
  cancelled: { className: "bg-destructive/10 text-destructive border-0", label: "Cancelled", icon: <XCircle className="w-3 h-3" /> },
  "no-show": { className: "bg-warning/10 text-warning border-0", label: "No Show", icon: <AlertCircle className="w-3 h-3" /> },
  pending: { className: "bg-warning/10 text-warning border-0", label: "Pending Approval", icon: <AlertCircle className="w-3 h-3" /> },
};

const formatTime = (t: string) => {
  if (!t) return "";
  const parts = t.split(":");
  const h = parseInt(parts[0]);
  const m = parseInt(parts[1]);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h > 12 ? h - 12 : h === 0 ? 12 : h}:${m.toString().padStart(2, "0")} ${ampm}`;
};

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

function BookingCard({ booking, isPastView }: { booking: Booking; isPastView?: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const badge = statusBadge[booking.status] || statusBadge['upcoming'];
  const isUpcoming = booking.status === "upcoming" || booking.status === "pending";
  const isCheckedIn = booking.status === "checked-in";
  const isPast = booking.status === "completed" || booking.status === "cancelled" || booking.status === "no-show";

  const checkInMutation = useMutation({
    mutationFn: () => api.post(`/bookings/${booking.id}/check-in/`),
    onSuccess: () => {
      toast({ title: "Checked In!", description: "You have successfully checked in." });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error || "Error checking in.";
      toast({ title: "Check-in Failed", description: message, variant: "destructive" });
    }
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.post(`/bookings/${booking.id}/cancel/`),
    onSuccess: () => {
      toast({ title: "Booking Cancelled", description: "Your booking has been cancelled." });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error || "Error cancelling.";
      toast({ title: "Cancellation Failed", description: message, variant: "destructive" });
    }
  });

  return (
    <Card className="mb-4 hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <h3 className="text-base font-semibold text-foreground">{booking.title}</h3>
              <Badge className={`${badge.className} gap-1`}>{badge.icon}{badge.label}</Badge>
              {booking.status === "upcoming" && (
                <Badge variant="outline" className="text-warning border-warning/30 text-xs gap-1">
                  <AlertCircle className="w-3 h-3" /> Check-in required
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3 flex-wrap">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> {formatDate(booking.date)}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> {booking.room_name}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> {formatTime(booking.start_time)} – {formatTime(booking.end_time)}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> {booking.participants?.length || 0} attendees
              </span>
            </div>

            {booking.agenda && (
              <p className="text-xs text-muted-foreground mb-3 bg-secondary/50 rounded-lg px-3 py-2">
                <span className="font-medium text-foreground">Agenda:</span> {booking.agenda}
              </p>
            )}

            {/* Attendees */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Attendees:</span>
              <div className="flex -space-x-2">
                {(booking.participants || []).slice(0, 4).map((a: string, i: number) => (
                  <div key={i} title={a} className="w-6 h-6 rounded-full bg-primary/10 border-2 border-card flex items-center justify-center text-[10px] font-medium text-primary">
                    {a.split(" ").map(n => n[0]).join("")}
                  </div>
                ))}
                {booking.participants?.length > 4 && (
                  <div className="w-6 h-6 rounded-full bg-muted border-2 border-card flex items-center justify-center text-[10px] font-medium text-muted-foreground">
                    +{booking.participants.length - 4}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        {!isPast && (
          <div className="flex items-center gap-2 justify-end mt-3 pt-3 border-t border-border">
            {booking.status === "upcoming" && (
              <Button 
                size="sm" 
                onClick={() => checkInMutation.mutate()} 
                disabled={checkInMutation.isPending}
                className="gap-1"
              >
                {checkInMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <CalendarCheck className="w-3.5 h-3.5" />}
                Check In Now
              </Button>
            )}
            {(booking.status === "upcoming" || isCheckedIn) && (
              <Button 
                variant="outline" 
                size="sm" 
                className="gap-1 text-destructive hover:text-destructive" 
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Cancel
              </Button>
            )}
            {booking.status === "pending" && (
              <Badge variant="outline" className="text-warning border-warning/30 text-xs">Awaiting admin approval</Badge>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function MyBookings() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "upcoming");

  const { data: bookings = [], isLoading } = useQuery<Booking[]>({
    queryKey: ['my-bookings'],
    queryFn: () => api.get('/bookings/?mine=1').then(res => res.data),
    refetchInterval: 5000,
  });

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "upcoming" || tab === "past") setActiveTab(tab);
  }, [searchParams]);

  if (isLoading) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const upcoming = bookings.filter((b) => b.status === "upcoming" || b.status === "checked-in" || b.status === "pending");
  const past = bookings.filter((b) => b.status === "completed" || b.status === "cancelled" || b.status === "no-show");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-primary" /> My Bookings
          </h1>
          <p className="text-sm text-muted-foreground">Manage, check in, and cancel your reservations</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{upcoming.length}</span> upcoming ·
          <span className="font-medium text-foreground">{past.length}</span> past
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="upcoming" className="gap-1.5">
            <Calendar className="w-3.5 h-3.5" /> Upcoming ({upcoming.length})
          </TabsTrigger>
          <TabsTrigger value="past" className="gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Past ({past.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="mt-4">
          {upcoming.length > 0 ? (
            upcoming.map((b) => <BookingCard key={b.id} booking={b} />)
          ) : (
            <Card>
              <CardContent className="p-12 text-center">
                <Calendar className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">No upcoming bookings</p>
                <p className="text-sm text-muted-foreground mt-1">Find a room and make a reservation</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="past" className="mt-4">
          {past.length > 0 ? (
            past.map((b) => <BookingCard key={b.id} booking={b} isPastView />)
          ) : (
            <Card>
              <CardContent className="p-12 text-center">
                <CheckCircle2 className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">No past bookings</p>
                <p className="text-sm text-muted-foreground mt-1">Your completed bookings will appear here</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
