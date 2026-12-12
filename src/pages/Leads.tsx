import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getLeads,
  getArchivedLeads,
  deleteLead,
  restoreLead,
  updateLeadStatus,
  type Lead,
  type LeadPriority,
  type LeadStatus,
} from "../data/leadStore";
import { getActiveSalesPersons } from "../data/salesPersonStore";
import { getClientById } from "../data/clientStore";
import Pagination from "../components/Pagination";
import BulkLeadUpload from "../components/BulkLeadUpload";

const PAGE_SIZE = 6;

export default function Leads() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"active" | "archived">("active");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [salesPersonFilter, setSalesPersonFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [salesPersons, setSalesPersons] = useState<
    Awaited<ReturnType<typeof getActiveSalesPersons>>
  >([]);

  const refresh = async () => {
    try {
      setLoading(true);
      const data =
        viewMode === "archived" ? await getArchivedLeads() : await getLeads();
      setLeads(data);
    } catch (error) {
      console.error("Failed to load leads:", error);
      setLeads([]);
      window.alert("Failed to load leads. Please refresh and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, [viewMode]);

  useEffect(() => {
    let mounted = true;
    async function loadSalesPersons() {
      try {
        const persons = await getActiveSalesPersons();
        if (mounted) setSalesPersons(persons);
      } catch (error) {
        console.error("Failed to load sales persons:", error);
        if (mounted) setSalesPersons([]);
      }
    }
    void loadSalesPersons();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredLeads = useMemo(() => {
    const searchText = search.trim().toLowerCase();
    return leads
      .filter((lead) => {
        const matchesSearch =
          !searchText ||
          (lead.id || "").toLowerCase().includes(searchText) ||
          (lead.companyName || "").toLowerCase().includes(searchText) ||
          (lead.contactPerson || "").toLowerCase().includes(searchText) ||
          (lead.phone || "").toLowerCase().includes(searchText) ||
          (lead.email || "").toLowerCase().includes(searchText) ||
          (lead.convertedClientId || "").toLowerCase().includes(searchText);
        return (
          Boolean(matchesSearch) &&
          (statusFilter === "All" || lead.status === statusFilter) &&
          (priorityFilter === "All" || lead.priority === priorityFilter) &&
          (sourceFilter === "All" || lead.leadSource === sourceFilter) &&
          (salesPersonFilter === "All" || lead.assignedTo === salesPersonFilter)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [
    leads,
    search,
    statusFilter,
    priorityFilter,
    sourceFilter,
    salesPersonFilter,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    statusFilter,
    priorityFilter,
    sourceFilter,
    salesPersonFilter,
    viewMode,
  ]);

  const totalPages = Math.ceil(filteredLeads.length / PAGE_SIZE);
  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) setCurrentPage(totalPages);
    if (totalPages === 0 && currentPage !== 1) setCurrentPage(1);
  }, [currentPage, totalPages]);

  const paginatedLeads = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredLeads.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredLeads, currentPage]);

  const totalLeads = leads.length;
  const newLeads = leads.filter((lead) => lead.status === "New").length;
  const followUpLeads = leads.filter(
    (lead) => lead.status === "Follow-up",
  ).length;
  const pipelineValue = filteredLeads
    .filter((lead) =>
      [
        "New",
        "Contacted",
        "Follow-up",
        "Quotation Sent",
        "Negotiation",
      ].includes(lead.status),
    )
    .reduce((total, lead) => total + Number(lead.expectedValue || 0), 0);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount || 0);

  const getStatusClass = (status: LeadStatus) => {
    switch (status) {
      case "New":
        return "bg-blue-50 text-blue-700";
      case "Contacted":
        return "bg-slate-100 text-slate-700";
      case "Follow-up":
        return "bg-orange-50 text-orange-700";
      case "Quotation Sent":
        return "bg-indigo-50 text-indigo-700";
      case "Negotiation":
        return "bg-amber-50 text-amber-700";
      case "Won":
        return "bg-green-50 text-green-700";
      case "Lost":
        return "bg-red-50 text-red-700";
      default:
        return "bg-slate-100 text-slate-700";
    }
  };

  const getPriorityClass = (priority: LeadPriority) => {
    switch (priority) {
      case "High":
        return "bg-red-50 text-red-700";
      case "Medium":
        return "bg-orange-50 text-orange-700";
      case "Low":
        return "bg-slate-100 text-slate-600";
      default:
        return "bg-slate-100 text-slate-600";
    }
  };

  const getSalesPersonName = (lead: Lead) =>
    salesPersons.find((person) => person.id === lead.assignedTo)?.name ||
    lead.assignedTo ||
    "—";

  const getConvertedClient = (lead: Lead) =>
    lead.convertedClientId ? getClientById(lead.convertedClientId) : undefined;

  const handleStatusChange = async (lead: Lead, status: LeadStatus) => {
    if (lead.convertedClientId) {
      window.alert(
        "This lead has already been converted to a client. Its status remains Won.",
      );
      return;
    }

    try {
      await updateLeadStatus(lead.id, status);
      await refresh();
    } catch (error) {
      console.error("Failed to update lead status:", error);
      window.alert("Failed to update lead status. Please try again.");
    }
  };

  const handleArchive = async (lead: Lead) => {
    if (
      !window.confirm(
        `Archive lead ${lead.companyName || lead.contactPerson || lead.id}?`,
      )
    )
      return;
    try {
      const archived = await deleteLead(lead.id);
      if (!archived) {
        window.alert("Lead could not be archived. Please try again.");
        return;
      }
      await refresh();
    } catch (error) {
      console.error("Failed to archive lead:", error);
      window.alert("Failed to archive lead. Please try again.");
    }
  };

  const handleRestore = async (lead: Lead) => {
    if (
      !window.confirm(
        `Restore lead ${lead.companyName || lead.contactPerson || lead.id}?`,
      )
    )
      return;
    try {
      const restored = await restoreLead(lead.id);
      if (!restored) {
        window.alert("Lead could not be restored. Please try again.");
        return;
      }
      await refresh();
    } catch (error) {
      console.error("Failed to restore lead:", error);
      window.alert("Failed to restore lead. Please try again.");
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setPriorityFilter("All");
    setSourceFilter("All");
    setSalesPersonFilter("All");
    setCurrentPage(1);
  };

  const renderActions = (lead: Lead) => {
    const convertedClient = getConvertedClient(lead);
    const isConverted = Boolean(lead.convertedClientId);
    return (
      <div className="inline-flex w-max flex-nowrap items-center gap-2 whitespace-nowrap">
        <button
          type="button"
          onClick={() => navigate(`/leads/${lead.id}`)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          View
        </button>
        {viewMode === "archived" ? (
          <button
            type="button"
            onClick={() => void handleRestore(lead)}
            className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100"
          >
            Restore
          </button>
        ) : (
          <>
            {convertedClient ? (
              <button
                type="button"
                onClick={() => navigate(`/clients/${convertedClient.id}`)}
                className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700"
              >
                Client
              </button>
            ) : lead.status === "Won" ? (
              <button
                type="button"
                onClick={() =>
                  navigate(`/add-client?leadId=${encodeURIComponent(lead.id)}`)
                }
                className="rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700"
              >
                Convert
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate(`/leads/${lead.id}/edit`)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-green-50"
              >
                Edit
              </button>
            )}
            {!isConverted && (
              <button
                type="button"
                onClick={() => void handleArchive(lead)}
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
              >
                Archive
              </button>
            )}
          </>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="mx-auto w-full min-w-0 space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {viewMode === "archived" ? "Archived Leads" : "Leads"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage leads, sales pipeline and follow-ups
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading leads...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 space-y-5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight text-slate-900">
            {viewMode === "archived" ? "Archived Leads" : "Leads"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage leads, sales pipeline and follow-ups
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              setViewMode((current) =>
                current === "active" ? "archived" : "active",
              )
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {viewMode === "active" ? "Archived Leads" : "← Active Leads"}
          </button>
          {viewMode === "active" && (
            <>
              <button
                type="button"
                onClick={() => navigate("/add-lead")}
                className="w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
              >
                + Add Lead
              </button>
              <button
                type="button"
                onClick={() => setShowBulkUpload(true)}
                className="w-full rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-700 hover:bg-green-100 sm:col-span-2"
              >
                ↑ Upload Leads
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === "active" && (
        <div className="grid w-full min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="min-w-0 rounded-xl border border-slate-200 border-l-4 border-l-slate-400 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">Total Leads</p>
              <span className="rounded-lg bg-slate-100 p-2">🎯</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {totalLeads}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-200 border-l-4 border-l-blue-500 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">New Leads</p>
              <span className="rounded-lg bg-blue-50 p-2">✨</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-600">{newLeads}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-200 border-l-4 border-l-orange-500 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">Follow-ups</p>
              <span className="rounded-lg bg-orange-50 p-2">📞</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-orange-600">
              {followUpLeads}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-200 border-l-4 border-l-green-500 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                Pipeline Value
              </p>
              <span className="rounded-lg bg-green-50 p-2">💰</span>
            </div>
            <p className="mt-2 break-words text-lg font-bold text-green-600 sm:text-xl">
              {formatCurrency(pipelineValue)}
            </p>
          </div>
        </div>
      )}

      <section className="w-full min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search leads..."
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100 sm:px-4"
          />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-green-500 focus:ring-2 focus:ring-green-100 sm:px-4"
          >
            <option value="All">All Status</option>
            <option value="New">New</option>
            <option value="Contacted">Contacted</option>
            <option value="Follow-up">Follow-up</option>
            <option value="Quotation Sent">Quotation Sent</option>
            <option value="Negotiation">Negotiation</option>
            <option value="Won">Won</option>
            <option value="Lost">Lost</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-green-500 focus:ring-2 focus:ring-green-100 sm:px-4"
          >
            <option value="All">All Priority</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-green-500 focus:ring-2 focus:ring-green-100 sm:px-4"
          >
            <option value="All">All Sources</option>
            {Array.from(
              new Set(leads.map((lead) => lead.leadSource).filter(Boolean)),
            ).map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
          <select
            value={salesPersonFilter}
            onChange={(event) => setSalesPersonFilter(event.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-green-500 focus:ring-2 focus:ring-green-100 sm:px-4"
          >
            <option value="All">All Sales Persons</option>
            {salesPersons.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Showing {filteredLeads.length}{" "}
            {viewMode === "archived"
              ? filteredLeads.length === 1
                ? "archived lead"
                : "archived leads"
              : filteredLeads.length === 1
                ? "lead"
                : "leads"}
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="self-start text-sm font-medium text-green-600 hover:text-green-800 sm:self-auto"
          >
            Reset Filters
          </button>
        </div>
      </section>

      {/* Mobile cards: readable without forcing a 1100px table onto a phone. */}
      <div className="grid min-w-0 grid-cols-1 gap-3 md:hidden">
        {paginatedLeads.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center">
            <div className="text-3xl">🎯</div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No Leads Found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Try changing the filters.
            </p>
            {viewMode === "active" && (
              <button
                type="button"
                onClick={() => navigate("/add-lead")}
                className="mt-4 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white"
              >
                + Add Lead
              </button>
            )}
          </div>
        ) : (
          paginatedLeads.map((lead) => {
            const isConverted = Boolean(lead.convertedClientId);
            return (
              <article
                key={lead.id}
                className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/leads/${lead.id}`)}
                    className="min-w-0 text-left"
                  >
                    <p className="break-words text-sm font-semibold text-slate-900">
                      {lead.companyName || lead.contactPerson || "Unnamed Lead"}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-400">
                      {lead.id}
                    </p>
                  </button>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${getPriorityClass(lead.priority)}`}
                  >
                    {lead.priority}
                  </span>
                </div>
                {isConverted && (
                  <p className="mt-2 inline-flex max-w-full break-all rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">
                    ✓ Client {lead.convertedClientId}
                  </p>
                )}
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-100 pt-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Contact</p>
                    <p className="mt-1 break-words font-medium text-slate-800">
                      {lead.contactPerson || "—"}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      {lead.phone || "—"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Source</p>
                    <p className="mt-1 break-words text-slate-800">
                      {lead.leadSource || "—"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Sales Person</p>
                    <p className="mt-1 break-words text-slate-800">
                      {getSalesPersonName(lead)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Expected Value</p>
                    <p className="mt-1 break-words font-semibold text-slate-900">
                      {formatCurrency(Number(lead.expectedValue || 0))}
                    </p>
                  </div>
                  {lead.email && (
                    <div className="col-span-2 min-w-0">
                      <p className="text-xs text-slate-500">Email</p>
                      <p className="mt-1 break-all text-slate-700">
                        {lead.email}
                      </p>
                    </div>
                  )}
                  {lead.sourceDetails && (
                    <div className="col-span-2 min-w-0">
                      <p className="text-xs text-slate-500">Source Details</p>
                      <p className="mt-1 break-words text-slate-700">
                        {lead.sourceDetails}
                      </p>
                    </div>
                  )}
                </div>
                <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
                  <label className="text-xs font-medium text-slate-500">
                    Lead Status
                  </label>
                  <select
                    value={lead.status}
                    disabled={isConverted}
                    onChange={(event) =>
                      void handleStatusChange(
                        lead,
                        event.target.value as LeadStatus,
                      )
                    }
                    className={`h-10 w-full rounded-lg border border-transparent px-3 text-sm font-semibold outline-none ${getStatusClass(lead.status)} ${isConverted ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                  >
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Follow-up">Follow-up</option>
                    <option value="Quotation Sent">Quotation Sent</option>
                    <option value="Negotiation">Negotiation</option>
                    <option value="Won">Won</option>
                    <option value="Lost">Lost</option>
                  </select>
                  {renderActions(lead)}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Desktop/tablet table remains available on md and larger screens. */}
      <div className="hidden min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Lead</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Sales Person</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="min-w-[300px] whitespace-nowrap px-4 py-3 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center">
                    <div className="mx-auto max-w-md">
                      <div className="text-3xl">🎯</div>
                      <h3 className="mt-3 text-sm font-semibold text-slate-900">
                        No Leads Found
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Try changing the filters.
                      </p>
                      {viewMode === "active" && (
                        <button
                          type="button"
                          onClick={() => navigate("/add-lead")}
                          className="mt-4 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white"
                        >
                          + Add Lead
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedLeads.map((lead) => {
                  const isConverted = Boolean(lead.convertedClientId);
                  return (
                    <tr
                      key={lead.id}
                      className="border-b border-slate-100 transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/leads/${lead.id}`)}
                          className="text-left"
                        >
                          <div className="font-semibold text-slate-900 hover:text-green-700">
                            {lead.companyName ||
                              lead.contactPerson ||
                              "Unnamed Lead"}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {lead.id}
                          </div>
                        </button>
                        {isConverted && (
                          <div className="mt-2 inline-flex rounded-full bg-green-50 px-2 py-1 text-[11px] font-semibold text-green-700">
                            ✓ Client {lead.convertedClientId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-sm font-medium text-slate-700">
                          {lead.contactPerson || "—"}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {lead.phone || "—"}
                        </div>
                        {lead.email && (
                          <div className="mt-1 max-w-[220px] truncate text-xs text-slate-400">
                            {lead.email}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="text-sm text-slate-700">
                          {lead.leadSource || "—"}
                        </div>
                        {lead.sourceDetails && (
                          <div className="mt-1 max-w-[160px] truncate text-xs text-slate-400">
                            {lead.sourceDetails}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {getSalesPersonName(lead)}
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold text-slate-800">
                        {formatCurrency(Number(lead.expectedValue || 0))}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getPriorityClass(lead.priority)}`}
                        >
                          {lead.priority}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={lead.status}
                          disabled={isConverted}
                          onChange={(event) =>
                            void handleStatusChange(
                              lead,
                              event.target.value as LeadStatus,
                            )
                          }
                          className={`max-w-[160px] rounded-lg border border-transparent px-2.5 py-2 text-xs font-semibold outline-none ${getStatusClass(lead.status)} ${isConverted ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                        >
                          <option value="New">New</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Follow-up">Follow-up</option>
                          <option value="Quotation Sent">Quotation Sent</option>
                          <option value="Negotiation">Negotiation</option>
                          <option value="Won">Won</option>
                          <option value="Lost">Lost</option>
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right">
                        <div className="inline-flex min-w-[300px] flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
                          {renderActions(lead)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination
        currentPage={currentPage}
        totalItems={filteredLeads.length}
        pageSize={PAGE_SIZE}
        onPageChange={setCurrentPage}
      />

      {showBulkUpload && (
        <BulkLeadUpload
          onClose={() => setShowBulkUpload(false)}
          onImported={async () => {
            await refresh();
            setShowBulkUpload(false);
          }}
        />
      )}
    </div>
  );
}
