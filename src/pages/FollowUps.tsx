import { useEffect, useMemo, useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  getFollowUps,
  getArchivedFollowUps,
  deleteFollowUp,
  restoreFollowUp,
  completeFollowUp,
  reopenFollowUp,
} from "../data/followUpStore";

import type {
  FollowUp,
  FollowUpPriority,
  FollowUpRelatedType,
  FollowUpStatus,
} from "../data/followUpStore";

import { getActiveSalesPersons } from "../data/salesPersonStore";

import Pagination from "../components/Pagination";

const PAGE_SIZE = 6;

const relatedTypes: FollowUpRelatedType[] = [
  "Lead",

  "Client",

  "Quotation",

  "Renewal",
];

const priorities: FollowUpPriority[] = ["High", "Medium", "Low"];

const statuses: FollowUpStatus[] = ["Pending", "Completed"];

/* =================================================

   DATE / TIME HELPERS

================================================= */

function formatDate(date: string): string {
  if (!date) return "—";

  const parts = date.split("-");

  if (parts.length !== 3) {
    return date;
  }

  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function formatTime(time: string): string {
  if (!time) return "";

  const [hourString, minute] = time.split(":");

  const hour = Number(hourString);

  if (!Number.isFinite(hour)) {
    return time;
  }

  const suffix = hour >= 12 ? "PM" : "AM";

  const displayHour = hour % 12 === 0 ? 12 : hour % 12;

  return `${displayHour}:${minute} ${suffix}`;
}

function isOverdue(followUp: FollowUp): boolean {
  if (followUp.status !== "Pending") {
    return false;
  }

  if (!followUp.followUpDate) {
    return false;
  }

  const today = new Date().toISOString().split("T")[0];

  return followUp.followUpDate < today;
}

function isToday(followUp: FollowUp): boolean {
  if (followUp.status !== "Pending") {
    return false;
  }

  const today = new Date().toISOString().split("T")[0];

  return followUp.followUpDate === today;
}

/* =================================================

   BADGE CLASSES

================================================= */

function priorityClass(priority: FollowUpPriority) {
  if (priority === "High") {
    return "bg-red-50 text-red-600 border border-red-100";
  }

  if (priority === "Low") {
    return "bg-slate-50 text-slate-600 border border-slate-200";
  }

  return "bg-amber-50 text-amber-700 border border-amber-100";
}

function statusClass(status: FollowUpStatus) {
  if (status === "Completed") {
    return "bg-green-50 text-green-700 border border-green-100";
  }

  return "bg-blue-50 text-blue-600 border border-blue-100";
}

function relatedTypeClass(type?: FollowUpRelatedType) {
  if (type === "Lead") {
    return "bg-blue-50 text-blue-600 border border-blue-100";
  }

  if (type === "Client") {
    return "bg-green-50 text-green-700 border border-green-100";
  }

  if (type === "Quotation") {
    return "bg-slate-50 text-slate-700 border border-slate-200";
  }

  if (type === "Renewal") {
    return "bg-amber-50 text-amber-700 border border-amber-100";
  }

  return "bg-slate-50 text-slate-600 border border-slate-200";
}

/* =================================================

   PAGE

================================================= */

export default function FollowUps() {
  const navigate = useNavigate();

  const [followUps, setFollowUps] = useState<FollowUp[]>([]);

  const [loading, setLoading] = useState(true);

  const [salesPersons, setSalesPersons] = useState<
    Awaited<ReturnType<typeof getActiveSalesPersons>>
  >([]);

  const [search, setSearch] = useState("");

  const [relatedType, setRelatedType] = useState<FollowUpRelatedType | "">("");

  const [priority, setPriority] = useState<FollowUpPriority | "">("");

  const [status, setStatus] = useState<FollowUpStatus | "">("");

  const [assignedTo, setAssignedTo] = useState("");

  const [viewFilter, setViewFilter] = useState<
    "All" | "Today" | "Overdue" | "Pending" | "Completed"
  >("All");

  const [currentPage, setCurrentPage] = useState(1);

  const [showArchived] = useState(false);

  const [archivedFollowUps, setArchivedFollowUps] = useState<FollowUp[]>([]);

  /* =================================================

     LOAD FOLLOW-UPS

  ================================================= */

  useEffect(() => {
    let mounted = true;

    async function loadFollowUps() {
      try {
        setLoading(true);

        const data = await getFollowUps();

        if (!mounted) return;

        setFollowUps(data);
      } catch (error) {
        console.error("Failed to load follow-ups:", error);

        if (mounted) {
          setFollowUps([]);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadFollowUps();

    const handleFocus = () => {
      void loadFollowUps();
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      mounted = false;

      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  useEffect(() => {
    if (!showArchived) return;

    let mounted = true;

    async function loadArchivedFollowUps() {
      try {
        const data = await getArchivedFollowUps();

        if (mounted) {
          setArchivedFollowUps(data);
        }
      } catch (error) {
        console.error("Failed to load archived follow-ups:", error);

        if (mounted) {
          setArchivedFollowUps([]);
        }
      }
    }

    void loadArchivedFollowUps();

    return () => {
      mounted = false;
    };
  }, [showArchived]);

  /* =================================================

     LOAD SALES PERSONS

  ================================================= */

  useEffect(() => {
    let mounted = true;

    async function loadSalesPersons() {
      try {
        const persons = await getActiveSalesPersons();

        if (!mounted) return;

        setSalesPersons(persons);
      } catch (error) {
        console.error("Failed to load sales persons:", error);

        if (mounted) {
          setSalesPersons([]);
        }
      }
    }

    void loadSalesPersons();

    return () => {
      mounted = false;
    };
  }, []);

  /* =================================================

     ASSIGNED PERSON MAP

  ================================================= */

  const assignedNames = useMemo(() => {
    const map = new Map<string, string>();

    salesPersons.forEach((person) => {
      map.set(person.id, person.name);
    });

    return map;
  }, [salesPersons]);

  /* =================================================

     FILTERED + SORTED FOLLOW-UPS

     IMPORTANT:

     Latest CREATED entry first.

     Oldest CREATED entry last.

     Filter → Sort → Pagination

  ================================================= */

  const filteredFollowUps = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    const sourceFollowUps = showArchived ? archivedFollowUps : followUps;

    return [...sourceFollowUps]

      .filter((followUp) => {
        if (!searchText) {
          return true;
        }

        const text = [
          followUp.id,

          followUp.relatedName,

          followUp.clientName,

          followUp.contactPerson,

          followUp.phone,

          followUp.purpose,

          followUp.nextAction,

          followUp.notes,

          followUp.internalNotes,
        ]

          .filter(Boolean)

          .join(" ")

          .toLowerCase();

        return text.includes(searchText);
      })

      .filter((followUp) => {
        if (!relatedType) return true;

        return followUp.relatedType === relatedType;
      })

      .filter((followUp) => {
        if (!priority) return true;

        return followUp.priority === priority;
      })

      .filter((followUp) => {
        if (!status) return true;

        return followUp.status === status;
      })

      .filter((followUp) => {
        if (!assignedTo) return true;

        return followUp.assignedTo === assignedTo;
      })

      .filter((followUp) => {
        if (showArchived) {
          return true;
        }

        if (viewFilter === "Today") {
          return isToday(followUp);
        }

        if (viewFilter === "Overdue") {
          return isOverdue(followUp);
        }

        if (viewFilter === "Pending") {
          return followUp.status === "Pending";
        }

        if (viewFilter === "Completed") {
          return followUp.status === "Completed";
        }

        return true;
      })

      .sort((a, b) => {
        /*

         * IMPORTANT:

         * createdAt determines entry order.

         *

         * Newest = first

         * Oldest = last

         */

        const dateA = new Date(a.createdAt).getTime();

        const dateB = new Date(b.createdAt).getTime();

        /*

         * If createdAt is valid, newest first.

         */

        if (Number.isFinite(dateA) && Number.isFinite(dateB)) {
          return dateB - dateA;
        }

        /*

         * Safe fallback:

         * Follow-up ID is numeric and normally increases

         * with every new entry.

         *

         * FU-010 should come before FU-009.

         */

        const idA = Number(a.id.replace(/\D/g, ""));

        const idB = Number(b.id.replace(/\D/g, ""));

        if (Number.isFinite(idA) && Number.isFinite(idB)) {
          return idB - idA;
        }

        return 0;
      });
  }, [
    followUps,

    search,

    relatedType,

    priority,

    status,

    assignedTo,

    viewFilter,

    showArchived,

    archivedFollowUps,
  ]);

  /* =================================================

     SUMMARY

  ================================================= */

  const total = followUps.length;

  const pending = followUps.filter(
    (followUp) => followUp.status === "Pending",
  ).length;

  const completed = followUps.filter(
    (followUp) => followUp.status === "Completed",
  ).length;

  const todayCount = followUps.filter((followUp) => isToday(followUp)).length;

  const overdueCount = followUps.filter((followUp) =>
    isOverdue(followUp),
  ).length;

  /* =================================================

     PAGINATION

  ================================================= */

  const totalPages = Math.ceil(filteredFollowUps.length / PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,

    relatedType,

    priority,

    status,

    assignedTo,

    viewFilter,

    showArchived,
  ]);

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }

    if (totalPages === 0 && currentPage !== 1) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const paginatedFollowUps = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;

    return filteredFollowUps.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredFollowUps, currentPage]);

  /* =================================================

     ACTIONS

  ================================================= */

  async function handleComplete(id: string) {
    try {
      await completeFollowUp(id);

      const updatedFollowUps = await getFollowUps();

      setFollowUps(updatedFollowUps);
    } catch (error) {
      console.error("Failed to complete follow-up:", error);

      alert("Failed to complete follow-up. Please try again.");
    }
  }

  async function handleReopen(id: string) {
    try {
      await reopenFollowUp(id);

      const updatedFollowUps = await getFollowUps();

      setFollowUps(updatedFollowUps);
    } catch (error) {
      console.error("Failed to reopen follow-up:", error);

      alert("Failed to reopen follow-up. Please try again.");
    }
  }

  async function handleArchive(id: string) {
    const confirmed = window.confirm(
      `Are you sure you want to archive follow-up ${id}? It will be moved to Archived Records.`,
    );

    if (!confirmed) return;

    try {
      const success = await deleteFollowUp(id);

      if (!success) {
        throw new Error("Failed to archive follow-up");
      }

      const updatedFollowUps = await getFollowUps();

      setFollowUps(updatedFollowUps);

      if (showArchived) {
        const updatedArchivedFollowUps = await getArchivedFollowUps();

        setArchivedFollowUps(updatedArchivedFollowUps);
      }
    } catch (error) {
      console.error("Failed to archive follow-up:", error);

      alert("Failed to archive follow-up. Please try again.");
    }
  }

  async function handleRestore(id: string) {
    try {
      const restored = await restoreFollowUp(id);

      if (!restored) {
        throw new Error("Failed to restore follow-up");
      }

      const updatedArchivedFollowUps = await getArchivedFollowUps();

      setArchivedFollowUps(updatedArchivedFollowUps);

      const updatedFollowUps = await getFollowUps();

      setFollowUps(updatedFollowUps);
    } catch (error) {
      console.error("Failed to restore follow-up:", error);

      alert("Failed to restore follow-up. Please try again.");
    }
  }

  function resetFilters() {
    setSearch("");

    setRelatedType("");

    setPriority("");

    setStatus("");

    setAssignedTo("");

    setViewFilter("All");

    setCurrentPage(1);
  }

  /* =================================================

     SUMMARY CARD CLASS

  ================================================= */

  function summaryCardClass(
    filter: "All" | "Today" | "Overdue" | "Pending" | "Completed",

    borderColor: string,

    ringColor: string,
  ) {
    const active = viewFilter === filter;

    return [
      "rounded-xl border border-slate-200 border-l-4 bg-white p-3 text-left shadow-sm transition sm:p-4",

      "hover:shadow-md",

      borderColor,

      active ? `ring-2 ${ringColor}` : "",
    ].join(" ");
  }

  /* =================================================

     RENDER

  ================================================= */

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0">
      {/* =================================================

          PAGE HEADER

      ================================================= */}

      <div className="mb-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Follow-ups
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage follow-ups across leads, clients, quotations and renewals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/add-follow-up")}
          className="w-full shrink-0 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#15803D] sm:w-auto"
        >
          + Add Follow-up
        </button>
      </div>

      {/* =================================================

          SUMMARY

      ================================================= */}

      <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setViewFilter("All")}
          className={summaryCardClass(
            "All",

            "border-l-[#94A3B8]",

            "ring-slate-100",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#334155]">Total</p>

            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-50 text-sm">
              📞
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-slate-900">{total}</p>
        </button>

        <button
          type="button"
          onClick={() => setViewFilter("Today")}
          className={summaryCardClass(
            "Today",

            "border-l-[#3B82F6]",

            "ring-blue-100",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#334155]">Today</p>

            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-sm">
              📅
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-[#3B82F6]">{todayCount}</p>
        </button>

        <button
          type="button"
          onClick={() => setViewFilter("Overdue")}
          className={summaryCardClass(
            "Overdue",

            "border-l-[#F97316]",

            "ring-orange-100",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#334155]">Overdue</p>

            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-50 text-sm">
              ⚠️
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-[#EF4444]">
            {overdueCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setViewFilter("Pending")}
          className={summaryCardClass(
            "Pending",

            "border-l-[#F59E0B]",

            "ring-amber-100",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#334155]">Pending</p>

            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-sm">
              ⏳
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-[#F59E0B]">{pending}</p>
        </button>

        <button
          type="button"
          onClick={() => setViewFilter("Completed")}
          className={summaryCardClass(
            "Completed",

            "border-l-[#16A34A]",

            "ring-green-100",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#334155]">Completed</p>

            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 text-sm">
              ✓
            </span>
          </div>

          <p className="mt-2 text-2xl font-bold text-[#16A34A]">{completed}</p>
        </button>
      </div>

      {/* =================================================

          FILTERS

      ================================================= */}

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search follow-ups..."
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#16A34A] focus:ring-2 focus:ring-green-100"
          />

          <select
            value={relatedType}
            onChange={(e) =>
              setRelatedType(e.target.value as FollowUpRelatedType | "")
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#16A34A] focus:ring-2 focus:ring-green-100"
          >
            <option value="">All Related Types</option>

            {relatedTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) =>
              setPriority(e.target.value as FollowUpPriority | "")
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#16A34A] focus:ring-2 focus:ring-green-100"
          >
            <option value="">All Priorities</option>

            {priorities.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as FollowUpStatus | "")}
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#16A34A] focus:ring-2 focus:ring-green-100"
          >
            <option value="">All Status</option>

            {statuses.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#16A34A] focus:ring-2 focus:ring-green-100"
          >
            <option value="">All Team Members</option>

            {salesPersons

              .filter(
                (person) =>
                  person.type === "Staff" || person.type === "Part-time",
              )

              .map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
          </select>
        </div>

        {(search ||
          relatedType ||
          priority ||
          status ||
          assignedTo ||
          viewFilter !== "All") && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-semibold text-[#16A34A] hover:text-[#15803D]"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* =================================================

          TABLE

      ================================================= */}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="py-12 text-center">
            <div className="mb-2 text-3xl">📞</div>

            <h3 className="text-base font-semibold text-slate-900">
              Loading follow-ups...
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Please wait while follow-ups are loaded.
            </p>
          </div>
        ) : paginatedFollowUps.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mb-2 text-3xl">📞</div>

            <h3 className="text-base font-semibold text-slate-900">
              No follow-ups found
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              {showArchived
                ? "There are no archived follow-ups."
                : "Create a follow-up or change your filters."}
            </p>

            <button
              type="button"
              onClick={() => navigate("/add-follow-up")}
              className="mt-4 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D]"
            >
              + Add Follow-up
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {paginatedFollowUps.map((followUp) => (
                <article
                  key={followUp.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-slate-900">
                        {followUp.relatedName || followUp.clientName || "—"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500">
                          {followUp.id}
                        </span>
                        {followUp.relatedType && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${relatedTypeClass(followUp.relatedType)}`}
                          >
                            {followUp.relatedType}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${statusClass(followUp.status)}`}
                    >
                      {followUp.status}
                    </span>
                  </div>
                  {followUp.purpose && (
                    <p className="mt-2 break-words text-xs text-slate-500">
                      {followUp.purpose}
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Contact</p>
                      <p className="mt-1 break-words font-medium text-slate-800">
                        {followUp.contactPerson || "—"}
                      </p>
                      {followUp.phone && (
                        <p className="mt-0.5 break-words text-xs text-slate-500">
                          {followUp.phone}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Follow-up</p>
                      <p
                        className={`mt-1 font-semibold ${isOverdue(followUp) ? "text-red-600" : "text-slate-800"}`}
                      >
                        {formatDate(followUp.followUpDate)}
                      </p>
                      {followUp.followUpTime && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatTime(followUp.followUpTime)}
                        </p>
                      )}
                      {isOverdue(followUp) && (
                        <span className="mt-1 inline-block rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                          Overdue
                        </span>
                      )}
                      {isToday(followUp) && (
                        <span className="mt-1 inline-block rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600">
                          Today
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Assigned to</p>
                      <p className="mt-1 break-words text-sm text-slate-700">
                        {assignedNames.get(followUp.assignedTo) ||
                          followUp.assignedTo ||
                          "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Priority</p>
                      <span
                        className={`mt-1 inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${priorityClass(followUp.priority)}`}
                      >
                        {followUp.priority}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/follow-ups/${followUp.id}`)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700"
                    >
                      View
                    </button>
                    {followUp.status === "Pending" ? (
                      <button
                        type="button"
                        onClick={() => void handleComplete(followUp.id)}
                        className="rounded-lg bg-[#16A34A] px-3 py-2 text-sm font-semibold text-white"
                      >
                        Complete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleReopen(followUp.id)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-600"
                      >
                        Reopen
                      </button>
                    )}
                    {showArchived ? (
                      <button
                        type="button"
                        onClick={() => void handleRestore(followUp.id)}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700"
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleArchive(followUp.id)}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-600"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1050px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F4F7FA]">
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Related Record
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Contact
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Follow-up
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Assigned To
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Priority
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </th>

                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedFollowUps.map((followUp) => (
                    <tr
                      key={followUp.id}
                      className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-semibold text-slate-900">
                          {followUp.relatedName || followUp.clientName || "—"}
                        </div>

                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-xs text-slate-500">
                            {followUp.id}
                          </span>

                          {followUp.relatedType && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${relatedTypeClass(
                                followUp.relatedType,
                              )}`}
                            >
                              {followUp.relatedType}
                            </span>
                          )}
                        </div>

                        {followUp.purpose && (
                          <p className="mt-1 max-w-[230px] truncate text-xs text-slate-500">
                            {followUp.purpose}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="text-sm text-slate-900">
                          {followUp.contactPerson || "—"}
                        </div>

                        {followUp.phone && (
                          <div className="mt-1 text-xs text-slate-500">
                            {followUp.phone}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <div
                          className={`text-sm font-semibold ${
                            isOverdue(followUp)
                              ? "text-red-600"
                              : "text-slate-900"
                          }`}
                        >
                          {formatDate(followUp.followUpDate)}
                        </div>

                        <div className="mt-1 text-xs text-slate-500">
                          {formatTime(followUp.followUpTime)}
                        </div>

                        {isOverdue(followUp) && (
                          <span className="mt-1 inline-block rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                            Overdue
                          </span>
                        )}

                        {isToday(followUp) && (
                          <span className="mt-1 inline-block rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600">
                            Today
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <span className="text-sm text-slate-700">
                          {assignedNames.get(followUp.assignedTo) ||
                            followUp.assignedTo ||
                            "—"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${priorityClass(
                            followUp.priority,
                          )}`}
                        >
                          {followUp.priority}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${statusClass(
                            followUp.status,
                          )}`}
                        >
                          {followUp.status}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/follow-ups/${followUp.id}`)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View
                          </button>

                          {followUp.status === "Pending" ? (
                            <button
                              type="button"
                              onClick={() => void handleComplete(followUp.id)}
                              className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#15803D]"
                            >
                              Complete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleReopen(followUp.id)}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-100"
                            >
                              Reopen
                            </button>
                          )}

                          {showArchived ? (
                            <button
                              type="button"
                              onClick={() => void handleRestore(followUp.id)}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-100"
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleArchive(followUp.id)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-100"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={filteredFollowUps.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
