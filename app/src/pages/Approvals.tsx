import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Check, X } from "lucide-react";
import type { Booking } from "@/types";

export default function Approvals() {
  const qc = useQueryClient();
  const { data: bookings = [], isLoading } = useQuery<Booking[]>({
    queryKey: ["approvals"],
    queryFn: () => api.get("/bookings/?status=pending").then(r => r.data),
    refetchInterval: 5000,
  });

  const approve = useMutation({
    mutationFn: (id: number) => api.post(`/bookings/${id}/approve/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["approvals"] });
      qc.invalidateQueries({ queryKey: ["my-bookings"] });
      qc.invalidateQueries({ queryKey: ["my-bookings-today"] });
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const reject = useMutation({
    mutationFn: (id: number) => api.post(`/bookings/${id}/reject/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["approvals"] });
      qc.invalidateQueries({ queryKey: ["my-bookings"] });
      qc.invalidateQueries({ queryKey: ["my-bookings-today"] });
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  if (isLoading) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Pending Approvals</h1>
        <p className="text-sm text-muted-foreground">Approve or reject requests</p>
      </div>
      {bookings.map((b) => (
        <Card key={b.id}>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="font-semibold">{b.title}</div>
              <div className="text-sm text-muted-foreground">{b.date} · {b.start_time} - {b.end_time}</div>
              <Badge variant="outline" className="mt-1">{b.status}</Badge>
              {b.approval_note ? <p className="mt-1 text-xs text-muted-foreground">{b.approval_note}</p> : null}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => reject.mutate(b.id)} disabled={reject.isPending}>
                {reject.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Reject
              </Button>
              <Button size="sm" onClick={() => approve.mutate(b.id)} disabled={approve.isPending}>
                {approve.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Approve
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {bookings.length === 0 && <div className="text-sm text-muted-foreground">No pending approvals.</div>}
    </div>
  );
}
