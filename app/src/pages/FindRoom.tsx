import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, CalendarDays, Clock, Users, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import BookingDialog from "@/components/BookingDialog";
import type { Room } from "@/types";

type RoomAvailability = Room & { available?: boolean };

const equipmentAliases: Record<string, string> = {
  tv: "Display",
  "tv screen": "Display",
  display: "Display",
  projector: "Projector",
  whiteboard: "Whiteboard",
  "video conferencing": "Video Conferencing",
  "video conf": "Video Conferencing",
  "conference phone": "Speakerphone",
  speakerphone: "Speakerphone",
  "hdmi dock": "HDMI Dock",
  "dual display": "Dual Display",
  monitor: "Monitor",
  "smart board": "Smart Board",
  "sound system": "Sound System",
  "mic array": "Mic Array",
  "stage display": "Stage Display",
};

function normalizeEquipmentLabel(value: string) {
  const normalized = value.trim().toLowerCase();
  return equipmentAliases[normalized] || value.trim();
}

export default function FindRoom() {
  const [searchParams] = useSearchParams();
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [selectedFloor, setSelectedFloor] = useState("All Floors");
  const [bookingRoom, setBookingRoom] = useState<RoomAvailability | null>(null);
  const [capacity, setCapacity] = useState(searchParams.get("capacity") || "4");
  
  const [searchDate, setSearchDate] = useState(searchParams.get("date") || new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState(searchParams.get("start") || "10:00");
  const [endTime, setEndTime] = useState(searchParams.get("end") || "11:00");

  const { data: rooms = [], isLoading, refetch } = useQuery<RoomAvailability[]>({
    queryKey: ['available-rooms', searchDate, startTime, endTime],
    queryFn: () => api.get(`/rooms/availability/?date=${searchDate}&start_time=${startTime}&end_time=${endTime}`).then(res => res.data),
    refetchInterval: 5000,
  });

  const amenityOptions = useMemo(() => {
    const uniqueAmenities = new Set<string>();
    rooms.forEach((room) => {
      room.equipment?.forEach((item) => {
        const normalized = normalizeEquipmentLabel(item);
        if (normalized) uniqueAmenities.add(normalized);
      });
    });
    return Array.from(uniqueAmenities).sort((a, b) => a.localeCompare(b));
  }, [rooms]);

  const floorOptions = useMemo(() => {
    const uniqueFloors = Array.from(new Set(rooms.map((room) => room.floor))).sort((a, b) => a - b);
    return ["All Floors", ...uniqueFloors.map((floor) => `Floor ${floor}`)];
  }, [rooms]);

  const toggleAmenity = (a: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const filteredRooms = rooms.filter((r) => {
    if (r.status === "maintenance") return false;
    if (selectedFloor !== "All Floors" && `Floor ${r.floor}` !== selectedFloor) return false;
    if (capacity && r.capacity < parseInt(capacity)) return false;
    if (selectedAmenities.length > 0) {
      const normalizedEquipment = (r.equipment || []).map((item: string) => normalizeEquipmentLabel(item));
      return selectedAmenities.every((amenity) => normalizedEquipment.includes(amenity));
    }
    return true;
  });

  const getRoomImageSrc = (room: RoomAvailability) =>
    room.image ? `${room.image}${room.created_at ? `?v=${encodeURIComponent(room.created_at)}` : `?v=${room.id}`}` : "";

  return (
    <div className="space-y-6">
      {/* Search Section */}
      <Card>
        <CardContent className="p-6">
          <h1 className="text-xl font-bold flex items-center gap-2 mb-1">
            <Search className="w-5 h-5 text-primary" /> Find a Room
          </h1>
          <p className="text-sm text-muted-foreground mb-5">Search by date, time, capacity and amenities</p>

          {/* Search Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-5">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Date</label>
              <input
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Capacity</label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex items-end">
              <Button className="w-full gap-2 h-[38px]" onClick={() => refetch()}>
                <Search className="w-4 h-4" /> Search
              </Button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground mr-1">Filter:</span>
              {amenityOptions.map((a) => (
                <button
                  key={a}
                  onClick={() => toggleAmenity(a)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    selectedAmenities.includes(a)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-foreground border-border hover:bg-accent"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-sm text-muted-foreground whitespace-nowrap">Select Floor:</span>
              <select
                value={selectedFloor}
                onChange={(e) => setSelectedFloor(e.target.value)}
                className="border border-border rounded-lg px-3 py-1.5 text-sm bg-card w-full sm:w-auto"
              >
                {floorOptions.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      <div>
        <p className="text-sm text-foreground font-medium mb-4">{filteredRooms.length} rooms available for your time slot</p>
        {isLoading ? (
          <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary" /></div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredRooms.map((room) => (
              <Card key={room.id} className="overflow-hidden hover:shadow-lg transition-shadow">
                <div className="relative">
                  {room.image ? (
                    <img
                      src={getRoomImageSrc(room)}
                      alt={room.name}
                      className="block w-full h-44 object-cover bg-muted"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                        const fallback = event.currentTarget.nextElementSibling as HTMLElement | null;
                        if (fallback) fallback.style.display = "flex";
                      }}
                    />
                  ) : (
                    null
                  )}
                  <div
                    className="w-full h-44 bg-muted items-center justify-center text-muted-foreground"
                    style={{ display: room.image ? "none" : "flex" }}
                  >
                    <Users className="w-12 h-12 opacity-20" />
                  </div>
                  <Badge className="absolute top-3 right-3 bg-primary/90 text-primary-foreground border-0 gap-1">
                    <Users className="w-3 h-3" /> {room.capacity} Seats
                  </Badge>
                </div>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-semibold text-foreground">{room.name}</h3>
                    <Badge variant="secondary" className="bg-success/10 text-success border-0 text-xs">Available</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">Floor {room.floor} · {room.building}</p>
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {room.equipment?.map((a: string) => (
                      <span key={a} className="text-xs px-2 py-1 rounded-md bg-secondary text-secondary-foreground">{normalizeEquipmentLabel(a)}</span>
                    ))}
                  </div>
                  <Button className="w-full" onClick={() => setBookingRoom(room)}>Book Now</Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Conflict Banner - Removed for now or could be added back if backend supports specific recommendation */}

      {/* Booking Dialog */}
      {bookingRoom && (
        <BookingDialog 
          room={bookingRoom} 
          onClose={() => { setBookingRoom(null); refetch(); }} 
          date={searchDate}
          startTime={startTime}
          endTime={endTime}
        />
      )}
    </div>
  );
}
