import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { getClientsFromSupabase, type Client } from "../data/clientStore";
import { getFollowUps, type FollowUp } from "../data/followUpStore";
import { getActiveRenewals, type Renewal } from "../data/renewalStore";
import { getLeads, type Lead } from "../data/leadStore";
import { getSalesPersons } from "../data/salesPersonStore";
import {
  getInvoicePaymentSummary,
  getInvoicesSorted,
  type Invoice,
} from "../data/invoiceStore";

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

const formatDate = (value: string) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatCard({
  title,
  value,
  description,
  icon,
  tone,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: string;
  tone: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border border-slate-200 border-l-4 ${tone} bg-white p-4 shadow-sm`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-1.5 truncate text-2xl font-bold text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-xl">
          {icon}
        </span>
      </div>
    </div>
  );
}

function Section({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  action?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900">
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        {action && (
          <button
            type="button"
            onClick={action}
            className="shrink-0 text-xs font-semibold text-green-700 hover:text-green-800"
          >
            View all →
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { profile, role, authLoading, profileLoading } = useAuth();

  const isAdmin = role === "Administrator";
  const isAccounts = role === "Accounts";
  const isSales = role === "Sales";
  const isOperations = role === "Operations";
  const isFinanceRole = isAdmin || isAccounts;

  const [clients, setClients] = useState<Client[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [renewals, setRenewals] = useState<Renewal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [pendingExpenseCount, setPendingExpenseCount] = useState(0);
  const [mappingMissing, setMappingMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadDashboardData = useCallback(async () => {
    if (!profile?.id || !role) return;

    setLoading(true);
    setLoadError("");
    setMappingMissing(false);

    try {
      let linkedSalesPersonId: number | null = null;

      if (isSales || isOperations) {
        const people = await getSalesPersons();
        const linkedPerson = people.find(
          (person) =>
            person.profileId === profile.id && person.status === "Active",
        );
        const numericSalesPersonId = linkedPerson
          ? Number(linkedPerson.id.replace(/^SP-/i, ""))
          : NaN;
        linkedSalesPersonId = Number.isFinite(numericSalesPersonId)
          ? numericSalesPersonId
          : null;

        if (!linkedSalesPersonId) {
          setMappingMissing(true);
          setClients([]);
          setLeads([]);
          setFollowUps([]);
          setRenewals([]);
          setInvoices([]);
          setPendingExpenseCount(0);
          return;
        }
      }

      const jobs: PromiseLike<unknown>[] = [];

      if (isAdmin) {
        jobs.push(
          getClientsFromSupabase(),
          getFollowUps(),
          getActiveRenewals(),
        );
        jobs.push(getInvoicesSorted(), getLeads());
        jobs.push(
          supabase
            .from("staff_expenses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Pending Approval"),
        );
      } else if (isAccounts) {
        jobs.push(getInvoicesSorted());
        jobs.push(
          supabase
            .from("staff_expenses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Pending Approval"),
        );
      } else if (isSales && linkedSalesPersonId !== null) {
        jobs.push(getClientsFromSupabase(), getLeads(), getFollowUps());
      } else if (isOperations && linkedSalesPersonId !== null) {
        jobs.push(getFollowUps());
      }

      const results = await Promise.all(jobs);
      let index = 0;

      if (isAdmin) {
        setClients(results[index++] as Client[]);
        setFollowUps(results[index++] as FollowUp[]);
        setRenewals(results[index++] as Renewal[]);
        setInvoices(results[index++] as Invoice[]);
        setLeads(results[index++] as Lead[]);
        const expenseResult = results[index] as {
          count: number | null;
          error: { message: string } | null;
        };
        if (expenseResult.error) throw new Error(expenseResult.error.message);
        setPendingExpenseCount(expenseResult.count ?? 0);
      } else if (isAccounts) {
        setInvoices(results[index++] as Invoice[]);
        const expenseResult = results[index] as {
          count: number | null;
          error: { message: string } | null;
        };
        if (expenseResult.error) throw new Error(expenseResult.error.message);
        setPendingExpenseCount(expenseResult.count ?? 0);
        setClients([]);
        setLeads([]);
        setFollowUps([]);
        setRenewals([]);
      } else if (isSales && linkedSalesPersonId !== null) {
        const allClients = results[index++] as Client[];
        const allLeads = results[index++] as Lead[];
        const allFollowUps = results[index++] as FollowUp[];
        const displayId = `SP-${String(linkedSalesPersonId).padStart(3, "0")}`;

        setClients(allClients.filter((client) => !client.archived));
        setLeads(allLeads.filter((lead) => lead.assignedTo === displayId));
        setFollowUps(
          allFollowUps.filter((item) => item.assignedTo === displayId),
        );
        setRenewals([]);
        setInvoices([]);
      } else if (isOperations && linkedSalesPersonId !== null) {
        const allFollowUps = results[index] as FollowUp[];
        const displayId = `SP-${String(linkedSalesPersonId).padStart(3, "0")}`;
        setFollowUps(
          allFollowUps.filter((item) => item.assignedTo === displayId),
        );
        setClients([]);
        setLeads([]);
        setRenewals([]);
        setInvoices([]);
      }
    } catch (error) {
      console.error("Failed to load dashboard data:", error);
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load dashboard data.",
      );
      setClients([]);
      setLeads([]);
      setFollowUps([]);
      setRenewals([]);
      setInvoices([]);
      setPendingExpenseCount(0);
    } finally {
      setLoading(false);
    }
  }, [profile?.id, role, isAdmin, isAccounts, isSales, isOperations]);

  useEffect(() => {
    if (authLoading || profileLoading) return;
    void loadDashboardData();
    const handleFocus = () => void loadDashboardData();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [authLoading, profileLoading, loadDashboardData]);

  const activeClients = useMemo(
    () =>
      clients.filter(
        (client) => client.status === "Active" && !client.archived,
      ),
    [clients],
  );

  const openFollowUps = useMemo(
    () =>
      followUps
        .filter((item) => item.status === "Pending")
        .sort(
          (a, b) =>
            new Date(a.followUpDate).getTime() -
            new Date(b.followUpDate).getTime(),
        ),
    [followUps],
  );

  const upcomingRenewals = useMemo(
    () =>
      renewals
        .filter((item) => item.status !== "Overdue")
        .sort(
          (a, b) =>
            new Date(a.renewalDate).getTime() -
            new Date(b.renewalDate).getTime(),
        )
        .slice(0, 5),
    [renewals],
  );

  const outstanding = useMemo(
    () =>
      invoices
        // Draft invoices are not yet issued and must not count as outstanding.
        .filter(
          (invoice) =>
            invoice.status !== "Cancelled" && invoice.status !== "Draft",
        )
        .reduce(
          (total, invoice) => total + getInvoicePaymentSummary(invoice).balance,
          0,
        ),
    [invoices],
  );

  const recentClients = useMemo(
    () =>
      [...clients]
        .filter((client) => !client.archived)
        .sort((a, b) => {
          const sequence = (id: string) => Number(id.match(/(\d+)$/)?.[1] || 0);
          return sequence(b.id) - sequence(a.id);
        })
        .slice(0, 5),
    [clients],
  );

  const activeRenewalCount = renewals.filter(
    (item) => item.status === "Upcoming" || item.status === "Due Soon",
  ).length;

  const stats = useMemo(() => {
    if (isAdmin) {
      return [
        {
          title: "Total Clients",
          value: clients.filter((c) => !c.archived).length,
          description: `${activeClients.length} active clients`,
          icon: "👥",
          tone: "border-l-green-500",
        },
        {
          title: "Active Renewals",
          value: activeRenewalCount,
          description: "Upcoming renewals",
          icon: "🔄",
          tone: "border-l-blue-500",
        },
        {
          title: "Outstanding",
          value: money(outstanding),
          description: "Invoice balance due",
          icon: "💰",
          tone: "border-l-orange-500",
        },
        {
          title: "Pending Expense Approvals",
          value: pendingExpenseCount,
          description: "Require review",
          icon: "🧾",
          tone: "border-l-red-500",
        },
      ];
    }
    if (isAccounts) {
      return [
        {
          title: "Total Invoices",
          value: invoices.length,
          description: "All recorded invoices",
          icon: "🧾",
          tone: "border-l-blue-500",
        },
        {
          title: "Outstanding",
          value: money(outstanding),
          description: "Invoice balance due",
          icon: "💰",
          tone: "border-l-orange-500",
        },
        {
          title: "Pending Expense Approvals",
          value: pendingExpenseCount,
          description: "Require review",
          icon: "📌",
          tone: "border-l-red-500",
        },
      ];
    }
    if (isSales) {
      return [
        {
          title: "My Clients",
          value: clients.length,
          description: `${activeClients.length} active clients`,
          icon: "👥",
          tone: "border-l-green-500",
        },
        {
          title: "My Leads",
          value: leads.length,
          description: "Assigned leads",
          icon: "🎯",
          tone: "border-l-blue-500",
        },
        {
          title: "Open Follow-ups",
          value: openFollowUps.length,
          description: "Need attention",
          icon: "📞",
          tone: "border-l-orange-500",
        },
      ];
    }
    return [
      {
        title: "Assigned Follow-ups",
        value: followUps.length,
        description: "Assigned to you",
        icon: "📋",
        tone: "border-l-blue-500",
      },
      {
        title: "Open Follow-ups",
        value: openFollowUps.length,
        description: "Need attention",
        icon: "📞",
        tone: "border-l-orange-500",
      },
    ];
  }, [
    isAdmin,
    isAccounts,
    isSales,
    clients,
    activeClients,
    activeRenewalCount,
    outstanding,
    pendingExpenseCount,
    invoices.length,
    leads.length,
    openFollowUps.length,
    followUps.length,
  ]);

  const pageTitle = isAdmin
    ? "Administrator Dashboard"
    : isAccounts
      ? "Accounts Dashboard"
      : isSales
        ? "Sales Dashboard"
        : "Operations Dashboard";

  if (authLoading || profileLoading || loading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-slate-500">
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1800px] min-w-0 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
          {pageTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Welcome{profile?.full_name ? `, ${profile.full_name}` : ""}. Here is
          your role-based CRM overview.
        </p>
      </div>

      {mappingMissing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Your CRM user is not linked to an active Sales Person record. Ask an
          Administrator to link your account under Settings → Team. Your
          personal dashboard data will appear after linking.
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Dashboard data could not be fully loaded: {loadError}
        </div>
      )}

      {!mappingMissing && (
        <>
          <div
            className={`grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 ${stats.length > 3 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}
          >
            {stats.map((stat) => (
              <StatCard key={stat.title} {...stat} />
            ))}
          </div>

          {isAdmin && (
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <Section
                title="Recent Clients"
                subtitle="Recently added clients"
                action={() => navigate("/clients")}
              >
                <div className="divide-y divide-slate-100">
                  {recentClients.length ? (
                    recentClients.map((client) => (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => navigate(`/clients/${client.id}`)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-green-50/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900">
                            {client.company}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {client.services}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                          {client.status}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="px-4 py-7 text-center text-sm text-slate-500">
                      No clients found.
                    </p>
                  )}
                </div>
              </Section>
              <Section
                title="Upcoming Renewals"
                subtitle="Renewals requiring attention"
                action={() => navigate("/renewals")}
              >
                <div className="divide-y divide-slate-100">
                  {upcomingRenewals.length ? (
                    upcomingRenewals.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(`/renewals/${item.id}`)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-green-50/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900">
                            {item.clientName}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {item.service} · {formatDate(item.renewalDate)}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold text-slate-900">
                          {money(item.amount)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="px-4 py-7 text-center text-sm text-slate-500">
                      No upcoming renewals.
                    </p>
                  )}
                </div>
              </Section>
            </div>
          )}

          {(isAdmin || isSales || isOperations) && (
            <Section
              title={isAdmin ? "Open Follow-ups" : "My Open Follow-ups"}
              subtitle="Follow-ups that need attention"
              action={() => navigate("/follow-ups")}
            >
              <div className="divide-y divide-slate-100">
                {openFollowUps.length ? (
                  openFollowUps.slice(0, 7).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/follow-ups/${item.id}`)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-green-50/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {item.clientName}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">
                          {item.purpose} · {formatDate(item.followUpDate)}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${item.priority === "High" ? "bg-red-50 text-red-700" : item.priority === "Medium" ? "bg-orange-50 text-orange-700" : "bg-slate-100 text-slate-600"}`}
                      >
                        {item.priority}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-4 py-7 text-center text-sm text-slate-500">
                    No open follow-ups.
                  </p>
                )}
              </div>
            </Section>
          )}

          {(isAdmin || isAccounts) && (
            <Section
              title="Pending Expense Approvals"
              subtitle="Staff expenses waiting for approval"
              action={() => navigate("/staff-expenses")}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-4">
                <div>
                  <p className="text-2xl font-bold text-slate-900">
                    {pendingExpenseCount}
                  </p>
                  <p className="text-xs text-slate-500">
                    Expenses pending approval
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/staff-expenses")}
                  className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Review Expenses
                </button>
              </div>
            </Section>
          )}

          {isSales && (
            <Section
              title="My Assigned Leads"
              subtitle="Leads assigned to your CRM user"
              action={() => navigate("/leads")}
            >
              <div className="divide-y divide-slate-100">
                {leads.slice(0, 7).map((lead) => (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => navigate(`/leads/${lead.id}`)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-green-50/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {lead.companyName}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {lead.contactPerson} · {lead.status}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {lead.priority}
                    </span>
                  </button>
                ))}
                {leads.length === 0 && (
                  <p className="px-4 py-7 text-center text-sm text-slate-500">
                    No leads assigned.
                  </p>
                )}
              </div>
            </Section>
          )}

          {isSales && (
            <Section
              title="My Clients"
              subtitle="Clients assigned to you"
              action={() => navigate("/clients")}
            >
              <div className="divide-y divide-slate-100">
                {recentClients.map((client) => (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => navigate(`/clients/${client.id}`)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-green-50/50"
                  >
                    <span className="truncate text-sm font-medium text-slate-900">
                      {client.company}
                    </span>
                    <span className="text-xs text-slate-500">
                      {client.status}
                    </span>
                  </button>
                ))}
                {clients.length === 0 && (
                  <p className="px-4 py-7 text-center text-sm text-slate-500">
                    No clients assigned.
                  </p>
                )}
              </div>
            </Section>
          )}

          {isFinanceRole && (
            <Section
              title="Financial Overview"
              subtitle="Invoice balances requiring attention"
              action={() => navigate("/invoices")}
            >
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Invoices</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {invoices.length}
                  </p>
                </div>
                <div className="rounded-lg bg-orange-50 p-4">
                  <p className="text-xs text-orange-700">Total Outstanding</p>
                  <p className="mt-1 text-xl font-bold text-orange-800">
                    {money(outstanding)}
                  </p>
                </div>
              </div>
            </Section>
          )}

          <Section
            title="Quick Actions"
            subtitle="Shortcuts available for your role"
          >
            <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 xl:grid-cols-4">
              {(isAdmin || isSales) && (
                <button
                  type="button"
                  onClick={() => navigate("/add-client")}
                  className="rounded-lg border border-green-100 bg-green-50 px-4 py-3 text-left text-sm font-semibold text-green-800 hover:bg-green-100"
                >
                  👥 Add Client
                </button>
              )}
              {(isAdmin || isSales) && (
                <button
                  type="button"
                  onClick={() => navigate("/quotations")}
                  className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-left text-sm font-semibold text-blue-800 hover:bg-blue-100"
                >
                  📋 New Quotation
                </button>
              )}
              {isFinanceRole && (
                <button
                  type="button"
                  onClick={() => navigate("/invoices")}
                  className="rounded-lg border border-orange-100 bg-orange-50 px-4 py-3 text-left text-sm font-semibold text-orange-800 hover:bg-orange-100"
                >
                  🧾 Invoices
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate("/renewals")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-100"
                >
                  🔄 Renewals
                </button>
              )}
              {(isAdmin || isSales || isOperations) && (
                <button
                  type="button"
                  onClick={() => navigate("/follow-ups")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-100"
                >
                  📞 Follow-ups
                </button>
              )}
              {(isAdmin || isAccounts) && (
                <button
                  type="button"
                  onClick={() => navigate("/staff-expenses")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-100"
                >
                  💼 Staff Expenses
                </button>
              )}
            </div>
          </Section>
        </>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void loadDashboardData()}
          disabled={loading}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh dashboard"}
        </button>
      </div>
    </div>
  );
}
