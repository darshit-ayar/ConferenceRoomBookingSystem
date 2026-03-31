import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";

export default function EmailSettings() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["email-settings"],
    queryFn: () => api.get("/email-settings/").then(r => r.data[0] ?? null),
  });

  const mutation = useMutation({
    mutationFn: (payload: any) => data ? api.put(`/email-settings/${data.id}/`, payload) : api.post('/email-settings/', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["email-settings"] }),
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload = Object.fromEntries(form.entries());
    mutation.mutate(payload);
  };

  if (isLoading) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  return (
    <Card>
      <CardContent className="p-6 space-y-4">
        <div>
          <h1 className="text-xl font-bold">Email Settings</h1>
          <p className="text-sm text-muted-foreground">Configure SMTP (Gmail/Outlook)</p>
        </div>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <div>
            <Label>Provider</Label>
            <Input name="provider" defaultValue={data?.provider || "gmail"} />
          </div>
          <div>
            <Label>Host</Label>
            <Input name="host" defaultValue={data?.host || ""} required />
          </div>
          <div>
            <Label>Port</Label>
            <Input name="port" type="number" defaultValue={data?.port || 587} required />
          </div>
          <div>
            <Label>Username</Label>
            <Input name="username" defaultValue={data?.username || ""} />
          </div>
          <div className="flex items-center gap-2">
            <Label>Use TLS</Label>
            <input type="checkbox" name="use_tls" defaultChecked={data?.use_tls ?? true} />
            <Label>Use SSL</Label>
            <input type="checkbox" name="use_ssl" defaultChecked={data?.use_ssl ?? false} />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
