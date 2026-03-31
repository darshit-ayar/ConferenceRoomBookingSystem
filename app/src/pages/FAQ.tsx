import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, BookOpen, ShieldAlert, Settings2, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

interface ApiFAQItem {
  id: number;
  question: string;
  answer: string;
}

type HelpItem = {
  id: string;
  question: string;
  answer: string;
  tags: string[];
};

type RoleBucket = "user" | "admin" | "superadmin";

const FAQ_DATA: Record<
  RoleBucket,
  {
    title: string;
    description: string;
    icon: typeof BookOpen;
    items: HelpItem[];
  }
> = {
  user: {
    title: "User Help",
    description: "Booking, conflicts, cancellations, and daily usage guidance for employees.",
    icon: BookOpen,
    items: [
      {
        id: "user-book-room",
        question: "How do I book a room?",
        answer: "Go to Find a Room or use Quick Book from the dashboard, choose a valid time slot, and confirm the booking after availability is checked.",
        tags: ["Booking", "Getting Started"],
      },
      {
        id: "user-booking-rejected",
        question: "Why is my booking rejected?",
        answer: "Bookings can be rejected if they conflict with another reservation, fall outside working hours, exceed company rules, or require approval.",
        tags: ["Booking", "Errors"],
      },
      {
        id: "user-conflict",
        question: "What does conflict mean?",
        answer: "A conflict means another booking overlaps with your selected room and time. You will need to choose a different slot or room.",
        tags: ["Booking", "Conflicts"],
      },
      {
        id: "user-cancel",
        question: "How do I cancel a booking?",
        answer: "Open My Bookings, find the upcoming reservation, and cancel it if it is still within the allowed cancellation window.",
        tags: ["Booking", "Cancellation"],
      },
      {
        id: "user-auto-release",
        question: "What is auto-release?",
        answer: "If your company uses check-in rules, a room can be released automatically when nobody checks in within the allowed grace period.",
        tags: ["Booking", "Policy"],
      },
    ],
  },
  admin: {
    title: "Admin Help",
    description: "Guidance for room, user, rules, upload, and permission workflows.",
    icon: ShieldAlert,
    items: [
      {
        id: "admin-bulk-upload",
        question: "Why is bulk upload failing?",
        answer: "Check that your file contains valid user data like email and name columns. Duplicate users may be skipped, and invalid rows should be reported back in the result.",
        tags: ["Users", "Bulk Upload"],
      },
      {
        id: "admin-manage-users",
        question: "How do I manage users?",
        answer: "Use the Admin page to create, edit, disable, or remove users within your company. Your role controls which admin sections are available.",
        tags: ["Users", "Management"],
      },
      {
        id: "admin-rules",
        question: "Why are rules not applying?",
        answer: "Rules apply at the API level. If a change does not appear immediately, verify the save completed successfully and confirm the booking falls within the configured days, hours, and limits.",
        tags: ["Rules", "Troubleshooting"],
      },
      {
        id: "admin-permissions",
        question: "How do I fix permission issues?",
        answer: "Make sure the user has the correct role. HR/Admin roles can manage admin resources, managers handle approvals, and IT managers can view audit logs.",
        tags: ["Permissions", "Roles"],
      },
      {
        id: "admin-audit",
        question: "How do I view audit logs?",
        answer: "Audit log access is role-restricted. IT managers and superadmins can access it, while standard admins may not see that tab depending on permissions.",
        tags: ["Audit", "Permissions"],
      },
    ],
  },
  superadmin: {
    title: "Superadmin Guide",
    description: "Company management, tenant behavior, and system-wide operational help.",
    icon: Settings2,
    items: [
      {
        id: "sa-manage-companies",
        question: "How do I manage companies?",
        answer: "Use the Companies page to create tenants, edit company details, review users under a company, and pause or resume service windows.",
        tags: ["Companies", "Tenants"],
      },
      {
        id: "sa-multi-tenant",
        question: "How does the multi-tenant system work?",
        answer: "Each company is isolated from the others. Their rooms, users, bookings, and rules are scoped by company so data does not leak across tenants.",
        tags: ["Tenants", "Architecture"],
      },
      {
        id: "sa-global-settings",
        question: "How do I configure global settings?",
        answer: "Global operational control is handled mainly through company-level setup, activation state, and service windows. Superadmin is intentionally separated from day-to-day room booking.",
        tags: ["Settings", "Control"],
      },
      {
        id: "sa-admin-access",
        question: "Why does admin access differ per company?",
        answer: "Admins only see and manage data within their own company. Role-based restrictions and company scoping are enforced in both the UI and backend APIs.",
        tags: ["Permissions", "Companies"],
      },
      {
        id: "sa-debug-system",
        question: "How do I debug system-wide issues?",
        answer: "Start by checking company service status, role access, audit visibility, and any blocked subscription or activation states before drilling into tenant-specific behavior.",
        tags: ["Troubleshooting", "Operations"],
      },
    ],
  },
};

function getRoleBucket(role: string | undefined): RoleBucket {
  if (role === "superadmin") return "superadmin";
  if (["admin", "hr_admin", "it_manager", "manager"].includes(role || "")) return "admin";
  return "user";
}

export default function FAQ() {
  const [query, setQuery] = useState("");
  const { user } = useAuth();

  const roleBucket = getRoleBucket(user?.role);
  const roleContent = FAQ_DATA[roleBucket];
  const RoleIcon = roleContent.icon;

  const { data: apiFaqs = [], isLoading } = useQuery<ApiFAQItem[]>({
    queryKey: ["faq"],
    queryFn: () => api.get("/faq/").then((r) => r.data),
  });

  const allItems = useMemo<HelpItem[]>(() => {
    const mappedApiItems = apiFaqs.map((item) => ({
      id: `api-${item.id}`,
      question: item.question,
      answer: item.answer,
      tags: ["General"],
    }));
    return [...roleContent.items, ...mappedApiItems];
  }, [apiFaqs, roleContent.items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return allItems;
    return allItems.filter(
      (item) =>
        item.question.toLowerCase().includes(term) ||
        item.answer.toLowerCase().includes(term) ||
        item.tags.some((tag) => tag.toLowerCase().includes(term))
    );
  }, [allItems, query]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-gradient-to-br from-card via-card to-muted/30 p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <Badge variant="secondary" className="w-fit">Help Center</Badge>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <RoleIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{roleContent.title}</h1>
                <p className="text-sm text-muted-foreground">{roleContent.description}</p>
              </div>
            </div>
          </div>
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search help topics"
              className="pl-9"
            />
          </div>
        </div>
      </section>

      {isLoading ? (
        <div className="flex h-[30vh] items-center justify-center text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : filteredItems.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No matching help topics found. Try a broader search term.
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden border-border/80 shadow-sm">
          <CardHeader className="border-b border-border/60 bg-muted/20">
            <CardTitle className="text-base">{roleContent.title}</CardTitle>
            <p className="text-sm text-muted-foreground">
              Tailored help for your current access level.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <Accordion type="single" collapsible className="w-full">
              {filteredItems.map((item) => (
                <AccordionItem key={item.id} value={item.id} className="px-5">
                  <AccordionTrigger className="text-left text-sm font-semibold hover:no-underline">
                    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
                      <span>{item.question}</span>
                      <div className="flex flex-wrap gap-1">
                        {item.tags.map((tag) => (
                          <Badge key={`${item.id}-${tag}`} variant="outline" className="text-[10px]">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-6 text-muted-foreground">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
