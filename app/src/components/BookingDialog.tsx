import { useEffect, useMemo, useState } from "react";
import { X, CalendarDays, Clock, Users, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import api from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import type { Room } from "@/types";

interface Props {
  room: Room;
  onClose: () => void;
  date: string;
  startTime: string;
  endTime: string;
}

export default function BookingDialog({ room, onClose, date, startTime, endTime }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);
  const [agenda, setAgenda] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingStartTime, setBookingStartTime] = useState(startTime);
  const [bookingEndTime, setBookingEndTime] = useState(endTime);
  const [availabilityState, setAvailabilityState] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string;
  }>({
    checking: false,
    available: null,
    message: "Checking availability...",
  });
  const durationHours = useMemo(() => {
    const [startHour, startMinute] = bookingStartTime.split(":").map(Number);
    const [endHour, endMinute] = bookingEndTime.split(":").map(Number);
    return Number((((endHour * 60 + endMinute) - (startHour * 60 + startMinute)) / 60).toFixed(2));
  }, [bookingEndTime, bookingStartTime]);

  const bookingError = useMemo(() => {
    if (!bookingStartTime || !bookingEndTime) return "Select both start and end time.";
    const [startHour, startMinute] = bookingStartTime.split(":").map(Number);
    const [endHour, endMinute] = bookingEndTime.split(":").map(Number);
    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    const [roomStartHour, roomStartMinute] = room.available_from.split(":").map(Number);
    const [roomEndHour, roomEndMinute] = room.available_to.split(":").map(Number);
    const roomStartMinutes = roomStartHour * 60 + roomStartMinute;
    const roomEndMinutes = roomEndHour * 60 + roomEndMinute;

    if (endMinutes <= startMinutes) return "End time must be after start time.";
    if (startMinutes < roomStartMinutes || endMinutes > roomEndMinutes) {
      return `${room.name} is available between ${room.available_from} and ${room.available_to}.`;
    }
    if (durationHours > room.max_booking_hours) {
      return `Maximum booking duration for ${room.name} is ${room.max_booking_hours} hours.`;
    }
    return "";
  }, [bookingStartTime, bookingEndTime, durationHours, room]);

  useEffect(() => {
    if (bookingError) {
      setAvailabilityState({
        checking: false,
        available: false,
        message: bookingError,
      });
      return;
    }

    let cancelled = false;
    setAvailabilityState({
      checking: true,
      available: null,
      message: "Checking availability...",
    });

    const timer = window.setTimeout(async () => {
      try {
        const res = await api.get("/bookings/check-conflict/", {
          params: {
            room: room.id,
            date,
            start_time: bookingStartTime,
            end_time: bookingEndTime,
          },
        });
        if (cancelled) return;
        setAvailabilityState({
          checking: false,
          available: !!res.data?.available,
          message: res.data?.available ? (res.data?.message || "No conflicts for selected time slot") : (res.data?.error || "Conflict exists for selected time slot"),
        });
      } catch (error: any) {
        if (cancelled) return;
        setAvailabilityState({
          checking: false,
          available: false,
          message: error?.response?.data?.error || "Unable to verify availability right now.",
        });
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bookingError, bookingStartTime, bookingEndTime, room.id, date]);

  const addAttendee = () => {
    if (attendeeInput.trim()) {
      setAttendees([...attendees, attendeeInput.trim()]);
      setAttendeeInput("");
    }
  };

  const removeAttendee = (name: string) => {
    setAttendees(attendees.filter((a) => a !== name));
  };

  const handleConfirm = async () => {
    if (!title.trim()) {
      toast({ title: "Title Required", description: "Please enter a meeting title.", variant: "destructive" });
      return;
    }
    if (bookingError) {
      toast({ title: "Invalid Time Selection", description: bookingError, variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.post("/bookings/", {
        room: room.id,
        title,
        agenda,
        date,
        start_time: bookingStartTime,
        end_time: bookingEndTime,
        duration: durationHours,
        participants: attendees,
      });
      const bookingStatus = response.data?.status;
      toast({
        title: bookingStatus === "pending" ? "Booking Sent for Approval" : "Booking Confirmed!",
        description:
          bookingStatus === "pending"
            ? `${room.name} was submitted successfully and is now awaiting approval.`
            : `${room.name} booked successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-today'] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
      onClose();
    } catch (error: unknown) {
      console.error("Booking failed", error);
      const msg =
        (error as { response?: { data?: { non_field_errors?: string[]; error?: string } } })?.response?.data
          ?.non_field_errors?.[0] ||
        (error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Check for conflicts or duration limits.";
      toast({
        title: "Booking Failed",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-foreground/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-bold text-foreground">Book a Room</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-5 gap-6">
          {/* Left: Form (3 cols) */}
          <div className="col-span-3 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Meeting Details</h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Meeting Title</label>
                  <Input placeholder="e.g. Q2 Planning Session" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Date</label>
                    <div className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 text-sm bg-card">
                      <CalendarDays className="w-4 h-4 text-muted-foreground" /> {date}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        type="time"
                        value={bookingStartTime}
                        onChange={(e) => setBookingStartTime(e.target.value)}
                        min={room.available_from}
                        max={room.available_to}
                        className="pl-9"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        type="time"
                        value={bookingEndTime}
                        onChange={(e) => setBookingEndTime(e.target.value)}
                        min={room.available_from}
                        max={room.available_to}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>
                {bookingError ? (
                  <p className="text-xs font-medium text-destructive">{bookingError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Duration updates automatically from your selected times.</p>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Participants</h3>
              <div className="flex gap-2 mb-2">
                <Input placeholder="Add attendees (name or email...)" value={attendeeInput} onChange={(e) => setAttendeeInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addAttendee()} />
                <Button variant="outline" size="sm" onClick={addAttendee}>Add</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {attendees.map((a) => (
                  <Badge key={a} variant="secondary" className="gap-1 cursor-pointer" onClick={() => removeAttendee(a)}>
                    {a} <X className="w-3 h-3" />
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Agenda / Notes</h3>
              <Textarea placeholder="Optional: describe meeting purpose" value={agenda} onChange={(e) => setAgenda(e.target.value)} rows={3} />
            </div>
          </div>

          {/* Right: Room Summary (2 cols) */}
          <div className="col-span-2 space-y-5">
            <div className="bg-secondary/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Room Summary</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Room:</span><span className="font-medium text-foreground">{room.name}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Floor:</span><span className="text-foreground">{room.floor}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Building:</span><span className="text-foreground">{room.building}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Capacity:</span><span className="text-foreground">{room.capacity}</span></div>
              </div>
            </div>

            <div className="bg-secondary/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Duration</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Duration:</span><span className="text-foreground">{durationHours > 0 ? `${durationHours} hours` : "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Start Time:</span><span className="text-foreground">{bookingStartTime}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">End Time:</span><span className="text-foreground">{bookingEndTime}</span></div>
              </div>
            </div>

            <div className="bg-secondary/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Booking Rules</h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>• Max booking duration: {room.max_booking_hours} hours</li>
                <li>• Cancellation notice: 30 mins min</li>
                <li>• Auto release if no check-in 15 min</li>
                <li>• Available: {room.available_from} - {room.available_to}</li>
              </ul>
            </div>

            <div
              className={`rounded-xl p-4 flex items-center gap-2 ${
                availabilityState.checking
                  ? "bg-muted/60"
                  : availabilityState.available
                    ? "bg-success/5"
                    : "bg-destructive/5"
              }`}
            >
              {availabilityState.checking ? (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              ) : availabilityState.available ? (
                <CheckCircle2 className="w-4 h-4 text-success" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-destructive" />
              )}
              <span
                className={`text-sm font-medium ${
                  availabilityState.checking
                    ? "text-muted-foreground"
                    : availabilityState.available
                      ? "text-success"
                      : "text-destructive"
                }`}
              >
                {availabilityState.message}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-6 border-t border-border">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button onClick={handleConfirm} disabled={isSubmitting || !!bookingError || availabilityState.checking || availabilityState.available === false}>
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Confirm Booking
          </Button>
        </div>
      </div>
    </div>
  );
}
