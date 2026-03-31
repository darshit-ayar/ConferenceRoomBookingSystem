import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, CreditCard } from "lucide-react";
import type { Payment, Subscription } from "@/types";

export default function Payments() {
  const qc = useQueryClient();
  const { data: payments = [], isLoading } = useQuery<Payment[]>({
    queryKey: ["payments"],
    queryFn: () => api.get("/payments/").then(r => r.data),
  });
  const { data: subscription } = useQuery<Subscription | null>({
    queryKey: ["subscription"],
    queryFn: () => api.get("/subscriptions/").then(r => r.data[0] ?? null),
  });

  const createPayment = useMutation({
    mutationFn: () => api.post("/payments/", {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payments"] }),
  });

  if (isLoading) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Subscription & Payments</h1>
          <p className="text-sm text-muted-foreground">Manage plan and renewals</p>
        </div>
        <Button onClick={() => createPayment.mutate()} disabled={createPayment.isPending}>
          {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Create Payment
        </Button>
      </div>

      {subscription && (
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="font-semibold">Plan: {subscription.plan_name}</div>
              <div className="text-sm text-muted-foreground">Status: {subscription.status}</div>
              <div className="text-sm text-muted-foreground">Ends: {subscription.end_date || "n/a"}</div>
            </div>
            <Badge variant="outline">Users: {subscription.user_limit || '-'} · {subscription.currency || 'INR'}</Badge>
          </CardContent>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-3">
        {payments.map((p) => (
          <Card key={p.id}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold">{p.amount} {p.currency}</div>
                <div className="text-sm text-muted-foreground">Order: {p.gateway_order_id || 'n/a'}</div>
                <div className="text-xs text-muted-foreground">{p.notes}</div>
              </div>
              <Badge variant={p.status === 'paid' ? 'default' : p.status === 'pending' ? 'outline' : 'destructive'}>{p.status}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
      {payments.length === 0 && <div className="text-sm text-muted-foreground">No payments yet.</div>}
    </div>
  );
}
