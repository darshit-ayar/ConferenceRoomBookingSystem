import { useMemo, useState } from "react";
import { BarChart3, Download, TrendingUp, TrendingDown, Target, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { format, endOfMonth, endOfWeek, startOfMonth, startOfWeek, subDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";
import api, { getApiErrorMessage } from "@/lib/api";

type Summary = {
  total_rooms: number;
  active_rooms: number;
  today_bookings: number;
  available_now: number;
  total_bookings: number;
  no_shows: number;
  utilization_rate: number;
  range_start?: string | null;
  range_end?: string | null;
};

type UtilizationRow = {
  room_id: number;
  room_name: string;
  bookings: number;
  total_hours: number;
  utilization_rate: number;
};

type StatusBreakdown = {
  completed?: number;
  checkedIn?: number;
  noShow?: number;
  cancelled?: number;
};

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { toast } = useToast();
  const [period, setPeriod] = useState<"week" | "month" | "custom">("week");
  const [customStart, setCustomStart] = useState(format(subDays(new Date(), 6), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState(format(new Date(), "yyyy-MM-dd"));

  const range = useMemo(() => {
    const now = new Date();
    if (period === "month") {
      return {
        start: format(startOfMonth(now), "yyyy-MM-dd"),
        end: format(endOfMonth(now), "yyyy-MM-dd"),
        label: "This Month",
      };
    }
    if (period === "custom") {
      return {
        start: customStart,
        end: customEnd,
        label: customStart && customEnd ? `${customStart} to ${customEnd}` : "Custom Range",
      };
    }
    return {
      start: format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd"),
      end: format(endOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd"),
      label: "This Week",
    };
  }, [customEnd, customStart, period]);

  const canLoad = period !== "custom" || Boolean(range.start && range.end);
  const requestConfig = useMemo(
    () => ({
      params: {
        start: range.start,
        end: range.end,
      },
    }),
    [range.end, range.start]
  );

  const { data: summary, isLoading: summaryLoading } = useQuery<Summary>({
    queryKey: ["reports-summary", range.start, range.end],
    queryFn: () => api.get("/analytics/summary/", requestConfig).then((res) => res.data),
    enabled: canLoad,
  });
  const { data: utilization = [], isLoading: utilizationLoading } = useQuery<UtilizationRow[]>({
    queryKey: ["reports-utilization", range.start, range.end],
    queryFn: () => api.get("/analytics/utilization/", requestConfig).then((res) => res.data),
    enabled: canLoad,
  });
  const { data: peakHours = [], isLoading: peakHoursLoading } = useQuery<number[]>({
    queryKey: ["reports-peak-hours", range.start, range.end],
    queryFn: () => api.get("/analytics/peak-hours/", requestConfig).then((res) => res.data),
    enabled: canLoad,
  });
  const { data: statusBreakdown, isLoading: breakdownLoading } = useQuery<StatusBreakdown>({
    queryKey: ["reports-status-breakdown", range.start, range.end],
    queryFn: () => api.get("/analytics/status-breakdown/", requestConfig).then((res) => res.data),
    enabled: canLoad,
  });

  const isLoading = canLoad && (summaryLoading || utilizationLoading || peakHoursLoading || breakdownLoading);

  const peakHoursData = useMemo(
    () =>
      peakHours
        .map((bookings, hour) => ({ time: `${hour}:00`, bookings }))
        .filter((entry) => entry.bookings > 0),
    [peakHours]
  );

  const noShowData = useMemo(() => {
    const total = Math.max(summary?.total_bookings || 0, 1);
    return [
      { label: "Completed", rate: Math.round(((statusBreakdown?.completed || 0) / total) * 100) },
      { label: "Checked In", rate: Math.round(((statusBreakdown?.checkedIn || 0) / total) * 100) },
      { label: "No Show", rate: Math.round(((statusBreakdown?.noShow || 0) / total) * 100) },
      { label: "Cancelled", rate: Math.round(((statusBreakdown?.cancelled || 0) / total) * 100) },
    ];
  }, [statusBreakdown, summary?.total_bookings]);

  const availabilityRate = summary?.active_rooms ? Math.round(((summary.available_now || 0) / summary.active_rooms) * 100) : 0;
  const noShowRate = Math.round(((summary?.no_shows || 0) / Math.max(summary?.total_bookings || 1, 1)) * 100);

  const exportRows = useMemo(
    () => [
      ["Report Range", range.label],
      ["Start", range.start],
      ["End", range.end],
      [],
      ["Summary"],
      ["Total Bookings", String(summary?.total_bookings ?? 0)],
      ["Avg Utilization", `${summary?.utilization_rate ?? 0}%`],
      ["No-show Rate", `${noShowRate}%`],
      ["Availability Rate", `${availabilityRate}%`],
      [],
      ["Room Utilization"],
      ["Room", "Bookings", "Total Hours", "Utilization %"],
      ...utilization.map((item) => [item.room_name, String(item.bookings), String(item.total_hours), `${item.utilization_rate}%`]),
      [],
      ["Peak Usage Hours"],
      ["Time", "Bookings"],
      ...peakHoursData.map((item) => [item.time, String(item.bookings)]),
      [],
      ["Booking Outcome Breakdown"],
      ["Outcome", "Rate"],
      ...noShowData.map((item) => [item.label, `${item.rate}%`]),
    ],
    [availabilityRate, noShowData, noShowRate, peakHoursData, range.end, range.label, range.start, summary?.total_bookings, summary?.utilization_rate, utilization]
  );

  const handleExportCsv = () => {
    try {
      const csvContent = exportRows
        .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
        .join("\n");
      downloadBlob(`roombook-report-${range.start}-to-${range.end}.csv`, new Blob([csvContent], { type: "text/csv;charset=utf-8;" }));
      toast({ title: "CSV exported", description: `Downloaded ${range.label.toLowerCase()} analytics.` });
    } catch {
      toast({ title: "CSV export failed", description: "Please try again.", variant: "destructive" });
    }
  };

  const handleExportPdf = () => {
    try {
      const utilizationHtml = utilization
        .map((item) => `<tr><td>${item.room_name}</td><td>${item.bookings}</td><td>${item.total_hours}</td><td>${item.utilization_rate}%</td></tr>`)
        .join("");
      const peakHoursHtml = peakHoursData
        .map((item) => `<tr><td>${item.time}</td><td>${item.bookings}</td></tr>`)
        .join("");
      const outcomesHtml = noShowData
        .map((item) => `<tr><td>${item.label}</td><td>${item.rate}%</td></tr>`)
        .join("");

      const html = `
        <html>
          <head>
            <title>RoomBook Report</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 32px; color: #111827; }
              h1, h2 { margin-bottom: 8px; }
              p { margin: 0 0 16px; color: #4b5563; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
              th, td { border: 1px solid #d1d5db; padding: 8px 10px; text-align: left; font-size: 12px; }
              th { background: #f3f4f6; }
              .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0 28px; }
              .metric { border: 1px solid #d1d5db; border-radius: 12px; padding: 16px; }
              .metric-value { font-size: 24px; font-weight: 700; }
              .metric-label { font-size: 12px; color: #6b7280; margin-top: 6px; }
            </style>
          </head>
          <body>
            <h1>RoomBook Reports & Analytics</h1>
            <p>${range.label} • ${range.start} to ${range.end}</p>
            <div class="metrics">
              <div class="metric"><div class="metric-value">${summary?.total_bookings ?? 0}</div><div class="metric-label">Total Bookings</div></div>
              <div class="metric"><div class="metric-value">${summary?.utilization_rate ?? 0}%</div><div class="metric-label">Avg Utilization</div></div>
              <div class="metric"><div class="metric-value">${noShowRate}%</div><div class="metric-label">No-show Rate</div></div>
              <div class="metric"><div class="metric-value">${availabilityRate}%</div><div class="metric-label">Availability Rate</div></div>
            </div>
            <h2>Room Utilization</h2>
            <table><thead><tr><th>Room</th><th>Bookings</th><th>Total Hours</th><th>Utilization</th></tr></thead><tbody>${utilizationHtml}</tbody></table>
            <h2>Peak Usage Hours</h2>
            <table><thead><tr><th>Time</th><th>Bookings</th></tr></thead><tbody>${peakHoursHtml}</tbody></table>
            <h2>Booking Outcome Breakdown</h2>
            <table><thead><tr><th>Outcome</th><th>Rate</th></tr></thead><tbody>${outcomesHtml}</tbody></table>
          </body>
        </html>
      `;

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1000);
      };
      iframe.srcdoc = html;
      document.body.appendChild(iframe);

      toast({ title: "PDF export ready", description: "Print dialog opened for the current report." });
    } catch (error) {
      toast({ title: "PDF export failed", description: getApiErrorMessage(error), variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" /> Reports & Analytics
          </h1>
          <p className="text-sm text-muted-foreground">Room utilization, booking trends, and no-show analysis</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 justify-end">
          <Tabs value={period} onValueChange={(value) => setPeriod(value as "week" | "month" | "custom")}>
            <TabsList>
              <TabsTrigger value="week">This Week</TabsTrigger>
              <TabsTrigger value="month">This Month</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </Tabs>
          {period === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              />
              <span className="text-sm text-muted-foreground">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              />
            </div>
          )}
          <Button variant="outline" size="sm" className="gap-1" onClick={handleExportCsv} disabled={!canLoad}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" className="gap-1" onClick={handleExportPdf} disabled={!canLoad}>
            <Download className="w-3.5 h-3.5" /> Export PDF
          </Button>
        </div>
      </div>

      {!canLoad && (
        <Card className="border-dashed">
          <CardContent className="py-6 text-sm text-muted-foreground">
            Select both start and end dates to load a custom report range.
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-3xl font-bold text-foreground">{summary?.total_bookings ?? 0}</p>
            <p className="text-sm font-medium text-foreground">Total Bookings</p>
            <p className="text-xs text-success flex items-center gap-1 mt-1"><TrendingUp className="w-3 h-3" /> {range.label.toLowerCase()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-3xl font-bold text-foreground">{summary?.utilization_rate ?? 0}%</p>
            <p className="text-sm font-medium text-foreground">Avg Utilization</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1"><Target className="w-3 h-3" /> filtered by range</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-3xl font-bold text-foreground">{noShowRate}%</p>
            <p className="text-sm font-medium text-foreground">No-show Rate</p>
            <p className="text-xs text-destructive flex items-center gap-1 mt-1"><TrendingDown className="w-3 h-3" /> derived from filtered bookings</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-3xl font-bold text-foreground">{availabilityRate}%</p>
            <p className="text-sm font-medium text-foreground">Availability Rate</p>
            <p className="text-xs text-success flex items-center gap-1 mt-1"><TrendingUp className="w-3 h-3" /> live room snapshot</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Room Utilization Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {utilization.map((item) => (
                <div key={item.room_id} className="flex items-center gap-3">
                  <span className="text-sm text-foreground w-28 shrink-0">{item.room_name}</span>
                  <div className="flex-1 bg-secondary rounded-full h-6 relative overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary/80 flex items-center justify-end pr-2"
                      style={{ width: `${item.utilization_rate}%` }}
                    >
                      <span className="text-xs font-medium text-primary-foreground">{item.utilization_rate}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Peak Usage Hours</CardTitle>
              <span className="text-xs text-muted-foreground">{range.label}</span>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={peakHoursData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip />
                <Bar dataKey="bookings" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Booking Outcome Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 gap-4">
            {noShowData.map((item) => (
              <div key={item.label} className="bg-secondary/50 rounded-xl p-4 text-center">
                <p className="text-2xl font-bold text-foreground">{item.rate}%</p>
                <p className="text-sm text-muted-foreground mt-1">{item.label}</p>
                <div className="w-full bg-secondary rounded-full h-2 mt-3">
                  <div className="h-full rounded-full bg-destructive/70" style={{ width: `${item.rate}%` }} />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
