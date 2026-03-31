import roomBoardroom from "@/assets/room-boardroom.jpg";
import roomConfB from "@/assets/room-confb.jpg";
import roomConfC from "@/assets/room-confc.jpg";
import roomHuddle1 from "@/assets/room-huddle1.jpg";
import roomHuddle2 from "@/assets/room-huddle2.jpg";
import roomTraining from "@/assets/room-training.jpg";

export type RoomStatus = "active" | "maintenance" | "disabled";
export type BookingStatus = "upcoming" | "checked-in" | "completed" | "cancelled" | "no-show" | "pending";
export type SlotStatus = "free" | "busy" | "hold";

export interface Room {
  id: string;
  name: string;
  floor: number;
  building: string;
  capacity: number;
  amenities: string[];
  image: string;
  status: RoomStatus;
  utilization: number;
}

export interface Booking {
  id: string;
  roomId: string;
  roomName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  attendees: string[];
  status: BookingStatus;
  organizer: string;
  agenda?: string;
  floor: number;
  building: string;
  officeAddress?: string;
}

export interface Notification {
  id: string;
  type: "reminder" | "auto-release" | "conflict" | "info";
  title: string;
  description: string;
  time: string;
  read: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  user: string;
  target: string;
  timestamp: string;
  details: string;
}

export const rooms: Room[] = [
  { id: "r1", name: "Boardroom A", floor: 3, building: "HQ", capacity: 12, amenities: ["Projector", "Video Conf", "Whiteboard"], image: roomBoardroom, status: "active", utilization: 72 },
  { id: "r2", name: "Conf Room B", floor: 2, building: "HQ", capacity: 8, amenities: ["Whiteboard", "AV System"], image: roomConfB, status: "active", utilization: 58 },
  { id: "r3", name: "Huddle Room 1", floor: 1, building: "HQ", capacity: 4, amenities: ["AV System"], image: roomHuddle1, status: "active", utilization: 85 },
  { id: "r4", name: "Huddle Room 2", floor: 3, building: "HQ", capacity: 10, amenities: ["Projector", "Video Conf", "Whiteboard"], image: roomHuddle2, status: "active", utilization: 52 },
  { id: "r5", name: "Training Room", floor: 1, building: "HQ", capacity: 20, amenities: ["Projector", "Whiteboard"], image: roomTraining, status: "maintenance", utilization: 41 },
  { id: "r6", name: "Conf Room C", floor: 2, building: "HQ", capacity: 10, amenities: ["Video Conf", "Whiteboard", "AV System"], image: roomConfC, status: "active", utilization: 38 },
];

export const bookings: Booking[] = [
  // Upcoming - Arav (admin)
  { id: "b1", roomId: "r3", roomName: "Huddle 1", title: "Standup", date: "2026-03-23", startTime: "09:30", endTime: "10:00", attendees: ["Arav Rao", "Priya Kumar"], status: "checked-in", organizer: "Arav Rao", floor: 1, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b2", roomId: "r2", roomName: "Conf Room B", title: "Product Review", date: "2026-03-24", startTime: "11:00", endTime: "12:00", attendees: ["Arav Rao", "Sneha Mehta", "Priya Kumar", "Raj S", "Meera T"], status: "upcoming", organizer: "Arav Rao", floor: 2, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b3", roomId: "r1", roomName: "Boardroom A", title: "Q2 Planning", date: "2026-03-25", startTime: "14:00", endTime: "15:30", attendees: ["Arav Rao", "Priya Kumar", "Sneha Mehta", "Raj S", "Meera T", "Vikram P", "Anita G", "Dev L"], status: "upcoming", organizer: "Arav Rao", agenda: "Review Q2 goals and plan sprints", floor: 3, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b10", roomId: "r6", roomName: "Conf Room C", title: "Sprint Retro", date: "2026-03-27", startTime: "16:00", endTime: "17:00", attendees: ["Arav Rao", "Priya Kumar", "Sneha Mehta"], status: "upcoming", organizer: "Arav Rao", agenda: "Sprint 14 retrospective", floor: 2, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  // Upcoming - Priya (user)
  { id: "b11", roomId: "r4", roomName: "Huddle Room 2", title: "Design Review", date: "2026-03-24", startTime: "10:00", endTime: "10:30", attendees: ["Priya Kumar", "Sneha Mehta"], status: "upcoming", organizer: "Priya Kumar", floor: 3, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b12", roomId: "r1", roomName: "Boardroom A", title: "Client Presentation", date: "2026-03-26", startTime: "13:00", endTime: "14:30", attendees: ["Priya Kumar", "Arav Rao", "Raj S"], status: "pending", organizer: "Priya Kumar", agenda: "Present Q1 results to client stakeholders", floor: 3, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  // Past - Arav (admin)
  { id: "b4", roomId: "r5", roomName: "Training Room", title: "Onboarding Session", date: "2026-03-10", startTime: "10:00", endTime: "12:00", attendees: ["Arav Rao", "HR Team"], status: "completed", organizer: "Arav Rao", floor: 1, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b5", roomId: "r4", roomName: "Huddle Room 2", title: "Design Sync", date: "2026-03-12", startTime: "15:00", endTime: "15:30", attendees: ["Arav Rao", "Sneha Mehta"], status: "completed", organizer: "Arav Rao", floor: 3, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b6", roomId: "r2", roomName: "Conf Room B", title: "Budget Review", date: "2026-03-08", startTime: "09:00", endTime: "10:30", attendees: ["Arav Rao", "Finance Team"], status: "completed", organizer: "Arav Rao", agenda: "Review Q1 budget allocations", floor: 2, building: "Annex B", officeAddress: "Plot 12, Whitefield Tech Park, Bangalore" },
  { id: "b7", roomId: "r1", roomName: "Boardroom A", title: "All Hands", date: "2026-03-05", startTime: "11:00", endTime: "12:30", attendees: ["Arav Rao", "All Staff"], status: "completed", organizer: "Arav Rao", agenda: "Monthly all-hands town hall", floor: 3, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b8", roomId: "r3", roomName: "Huddle 1", title: "1-on-1 with Priya", date: "2026-03-14", startTime: "14:00", endTime: "14:30", attendees: ["Arav Rao", "Priya Kumar"], status: "no-show", organizer: "Arav Rao", floor: 1, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  // Past - Priya (user)
  { id: "b13", roomId: "r6", roomName: "Conf Room C", title: "UX Workshop", date: "2026-03-09", startTime: "10:00", endTime: "12:00", attendees: ["Priya Kumar", "Sneha Mehta", "Design Team"], status: "completed", organizer: "Priya Kumar", agenda: "Wireframe review and usability testing", floor: 2, building: "Annex B", officeAddress: "Plot 12, Whitefield Tech Park, Bangalore" },
  { id: "b14", roomId: "r3", roomName: "Huddle 1", title: "Quick Sync", date: "2026-03-11", startTime: "16:00", endTime: "16:30", attendees: ["Priya Kumar", "Raj S"], status: "cancelled", organizer: "Priya Kumar", floor: 1, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
  { id: "b15", roomId: "r2", roomName: "Conf Room B", title: "Feature Demo", date: "2026-03-06", startTime: "14:00", endTime: "15:00", attendees: ["Priya Kumar", "Arav Rao", "Meera T"], status: "completed", organizer: "Priya Kumar", agenda: "Demo new dashboard features to stakeholders", floor: 2, building: "HQ", officeAddress: "Tower A, 5th Cross, Indiranagar, Bangalore" },
];

export const notifications: Notification[] = [
  { id: "n1", type: "reminder", title: "Reminder: Product Review in 30 min", description: "Conf Room B · Floor 2", time: "10:30 AM", read: false },
  { id: "n2", type: "auto-release", title: "Auto-release: Huddle 2 freed up", description: "No check-in after 15 min", time: "09:45 AM", read: false },
];

export const availabilityGrid: Record<string, SlotStatus[]> = {
  "Board A":   ["free", "busy", "busy", "free", "free", "hold", "free", "free"],
  "Conf B":    ["busy", "busy", "free", "free", "busy", "busy", "free", "free"],
  "Training":  ["free", "free", "hold", "busy", "busy", "free", "free", "free"],
  "Huddle 1":  ["free", "busy", "free", "free", "free", "free", "busy", "free"],
};

export const timeSlots = ["9AM", "10AM", "11AM", "12PM", "1PM", "2PM", "3PM", "4PM"];

export const auditLog: AuditEntry[] = [
  { id: "a1", action: "Room Created", user: "Admin", target: "Conf Room C", timestamp: "2026-03-15 09:00", details: "Added new conference room on Floor 2" },
  { id: "a2", action: "Booking Cancelled", user: "Arav Rao", target: "Training Room", timestamp: "2026-03-16 14:30", details: "Cancelled onboarding session" },
  { id: "a3", action: "Room Disabled", user: "Admin", target: "Training Room", timestamp: "2026-03-16 15:00", details: "Set to maintenance mode" },
  { id: "a4", action: "Auto-release", user: "System", target: "Huddle 2", timestamp: "2026-03-17 09:45", details: "No check-in after 15 minutes" },
  { id: "a5", action: "Booking Created", user: "Arav Rao", target: "Boardroom A", timestamp: "2026-03-17 08:00", details: "Q2 Planning - 2:00 PM to 3:30 PM" },
];

export const currentUser = {
  name: "Arav Rao",
  initials: "AR",
  email: "arav.rao@company.com",
  role: "admin" as const,
};
