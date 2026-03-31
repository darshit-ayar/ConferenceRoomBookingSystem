import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Pencil, Trash2, Pause, Play, Clock4, Users } from "lucide-react";
import type { AppUser, Company } from "@/types";

export default function SuperAdminCompanies() {
  const qc = useQueryClient();
  const { data: companies = [], isLoading } = useQuery<Company[]>({
    queryKey: ["companies"],
    queryFn: () => api.get("/companies/").then(r => r.data),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [usersOpen, setUsersOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [form, setForm] = useState({ name: "", server_connection_id: "", country: "IN", status: "active", service_from: "", service_to: "" });
  const todayIso = new Date().toISOString().slice(0, 10);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { ...form };
      return editing
        ? api.patch(`/companies/${editing.id}/`, payload)
        : api.post(`/companies/`, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["companies"] });
      setDialogOpen(false);
      setEditing(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/companies/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (c: Company) => {
      const next = c.status === "active" ? "suspended" : "active";
      return api.patch(`/companies/${c.id}/`, { status: next });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", server_connection_id: "", country: "IN", status: "active", service_from: "", service_to: "" });
    setDialogOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name,
      server_connection_id: c.server_connection_id,
      country: c.country || "",
      status: c.status,
      service_from: c.service_from || "",
      service_to: c.service_to || "",
    });
    setDialogOpen(true);
  };

  const setDuration = (months: number) => {
    const from = form.service_from ? new Date(form.service_from) : new Date();
    const to = new Date(from);
    to.setMonth(to.getMonth() + months);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    setForm((p) => ({ ...p, service_from: iso(from), service_to: iso(to) }));
  };

  const { data: companyUsers = [], isLoading: usersLoading } = useQuery<AppUser[]>({
    queryKey: ["company-users", selectedCompany?.id],
    queryFn: () => api.get(`/users/?company=${selectedCompany?.id}`).then(r => r.data),
    enabled: usersOpen && !!selectedCompany?.id,
  });

  const visibleCompanyUsers = useMemo(
    () => companyUsers.filter((user) => user.role !== "superadmin"),
    [companyUsers]
  );

  const roleCounts = useMemo(() => {
    return visibleCompanyUsers.reduce<Record<string, number>>((acc, user) => {
      acc[user.role] = (acc[user.role] || 0) + 1;
      return acc;
    }, {});
  }, [visibleCompanyUsers]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Superadmin: Companies</h1>
          <p className="text-sm text-muted-foreground">Add, edit, pause, or resume tenant services.</p>
        </div>
        <Button onClick={openCreate} className="gap-2"><Plus className="w-4 h-4" /> New Company</Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">All Companies</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Server ID</TableHead>
                <TableHead>Country</TableHead>
                <TableHead>Service Window</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-10"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></TableCell></TableRow>
              ) : companies.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-muted-foreground">{c.server_connection_id}</TableCell>
                  <TableCell>{c.country || ""}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {c.service_from ? `${c.service_from} → ${c.service_to || "open"}` : "not set"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={c.status === "active" ? "default" : c.status === "suspended" ? "destructive" : "secondary"}>{c.status}</Badge>
                  </TableCell>
                  <TableCell className="space-x-2">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedCompany(c);
                        setUsersOpen(true);
                      }}
                    >
                      <Users className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => toggleStatusMutation.mutate(c)}>
                      {toggleStatusMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : c.status === "active" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => deleteMutation.mutate(c.id)}>
                      {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && companies.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-sm text-muted-foreground">No companies yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={usersOpen} onOpenChange={setUsersOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Company Users</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">{selectedCompany?.name || "Company"}</p>
                <p className="text-xs text-muted-foreground">{selectedCompany?.server_connection_id}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(roleCounts).map(([role, count]) => (
                  <Badge key={role} variant="secondary" className="text-xs capitalize">
                    {role.replace("_", " ")}: {count}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="max-h-[360px] overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersLoading ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></TableCell></TableRow>
                  ) : visibleCompanyUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell className="text-muted-foreground">{user.email}</TableCell>
                      <TableCell className="capitalize">{user.role.replace("_", " ")}</TableCell>
                      <TableCell>
                        <Badge variant={user.is_active === false ? "destructive" : "secondary"}>
                          {user.is_active === false ? "Disabled" : "Active"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!usersLoading && visibleCompanyUsers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-sm text-muted-foreground">
                        No users found for this company.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUsersOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Company" : "New Company"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Acme Corp" />
            </div>
            <div>
              <Label>Server Connection ID</Label>
              <Input value={form.server_connection_id} onChange={e => setForm(p => ({ ...p, server_connection_id: e.target.value }))} placeholder="acme-001" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Country (ISO)</Label>
                <Input value={form.country} onChange={e => setForm(p => ({ ...p, country: e.target.value }))} placeholder="IN" />
              </div>
              <div>
                <Label>Status</Label>
                <select className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Service From</Label>
                <Input type="date" min={todayIso} value={form.service_from} onChange={e => setForm(p => ({ ...p, service_from: e.target.value }))} />
              </div>
              <div>
                <Label>Service To</Label>
                <Input type="date" min={form.service_from || todayIso} value={form.service_to} onChange={e => setForm(p => ({ ...p, service_to: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setDuration(3)} className="gap-1"><Clock4 className="w-4 h-4" /> +3 months</Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setDuration(6)} className="gap-1"><Clock4 className="w-4 h-4" /> +6 months</Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setDuration(12)} className="gap-1"><Clock4 className="w-4 h-4" /> +12 months</Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
