import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  getLead,
  updateLeadStatus,
  markLeadWon,
  markLeadLost,
  type Lead,
  type LeadStatus,
} from "../data/leadStore";

import { getActiveSalesPersons } from "../data/salesPersonStore";
import { getServices } from "../data/serviceStore";
import { getLeadFollowUps } from "../data/followUpStore";

import type { FollowUp } from "../data/followUpStore";

import { getClientById } from "../data/clientStore";

export default function LeadDetails() {
  const { leadId } = useParams();

  const navigate = useNavigate();

  const [refresh, setRefresh] = useState(0);

  /* =======================================================
     LEAD
  ======================================================= */

  const [lead, setLead] = useState<Lead | null>(null);

  const [loadingLead, setLoadingLead] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadLead() {
      if (!leadId) {
        if (mounted) {
          setLead(null);
          setLoadingLead(false);
        }

        return;
      }

      setLoadingLead(true);

      try {
        const result = await getLead(leadId);

        if (!mounted) {
          return;
        }

        setLead(result);
      } catch (error) {
        console.error("Failed to load lead:", error);

        if (mounted) {
          setLead(null);
        }
      } finally {
        if (mounted) {
          setLoadingLead(false);
        }
      }
    }

    void loadLead();

    return () => {
      mounted = false;
    };
  }, [leadId, refresh]);

  /* =======================================================
     SALES PERSONS
  ======================================================= */

  const [salesPersons, setSalesPersons] = useState<
    Awaited<ReturnType<typeof getActiveSalesPersons>>
  >([]);

  useEffect(() => {
    let mounted = true;

    async function loadSalesPersons() {
      try {
        const persons = await getActiveSalesPersons();

        if (!mounted) {
          return;
        }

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

  /* =======================================================
     SERVICES
  ======================================================= */

  const [services, setServices] = useState<
    Awaited<ReturnType<typeof getServices>>
  >([]);

  useEffect(() => {
    let mounted = true;

    async function loadServices() {
      try {
        const data = await getServices();

        if (!mounted) {
          return;
        }

        setServices(data);
      } catch (error) {
        console.error("Failed to load services:", error);

        if (mounted) {
          setServices([]);
        }
      }
    }

    void loadServices();

    return () => {
      mounted = false;
    };
  }, []);

  /* =======================================================
     FOLLOW-UPS
  ======================================================= */

  const [followUps, setFollowUps] = useState<FollowUp[]>([]);

  const [loadingFollowUps, setLoadingFollowUps] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadFollowUps() {
      if (!leadId) {
        if (mounted) {
          setFollowUps([]);
          setLoadingFollowUps(false);
        }

        return;
      }

      setLoadingFollowUps(true);

      try {
        const data = await getLeadFollowUps(leadId);

        if (!mounted) {
          return;
        }

        setFollowUps(data);
      } catch (error) {
        console.error("Failed to load lead follow-ups:", error);

        if (mounted) {
          setFollowUps([]);
        }
      } finally {
        if (mounted) {
          setLoadingFollowUps(false);
        }
      }
    }

    void loadFollowUps();

    return () => {
      mounted = false;
    };
  }, [leadId, refresh]);

  /* =======================================================
     LOADING
  ======================================================= */

  if (loadingLead) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-sm text-gray-500">Loading lead...</p>
        </div>
      </div>
    );
  }

  /* =======================================================
     NOT FOUND
  ======================================================= */

  if (!lead) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-gray-800">
            Lead not found
          </h2>

          <button
            type="button"
            onClick={() => navigate("/leads")}
            className="mt-4 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            Back to Leads
          </button>
        </div>
      </div>
    );
  }

  /* =======================================================
     RELATED DATA
  ======================================================= */

  const salesPerson = salesPersons.find(
    (person) => person.id === lead.assignedTo,
  );

  const service = services.find((item) => item.id === lead.interestedService);

  /*
   * Frontend convertedClientId is always CRM ID:
   *
   * CL-005
   */

  const convertedClient = lead.convertedClientId
    ? getClientById(lead.convertedClientId)
    : undefined;

  const isConverted = Boolean(lead.convertedClientId);

  /* =======================================================
     STATUS
  ======================================================= */

  const handleStatusChange = async (status: LeadStatus) => {
    /*
     * A converted lead belongs to the client lifecycle.
     *
     * Do not allow it to move away from Won.
     */

    if (isConverted) {
      alert(
        "This lead has already been converted to a client. Its status remains Won.",
      );

      return;
    }

    try {
      await updateLeadStatus(lead.id, status);

      setRefresh((value) => value + 1);
    } catch (error) {
      console.error("Failed to update lead status:", error);

      alert("Failed to update lead status. Please try again.");
    }
  };

  /* =======================================================
     MARK WON
  ======================================================= */

  const handleWon = async () => {
    if (lead.status === "Won") {
      return;
    }

    try {
      await markLeadWon(lead.id);

      setRefresh((value) => value + 1);
    } catch (error) {
      console.error("Failed to mark lead as won:", error);

      alert("Failed to mark lead as won. Please try again.");
    }
  };

  /* =======================================================
     MARK LOST
  ======================================================= */

  const handleLost = async () => {
    if (isConverted) {
      alert("A converted lead cannot be marked as Lost.");

      return;
    }

    const reason = window.prompt("Enter lost reason:");

    if (reason === null) {
      return;
    }

    const trimmedReason = reason.trim();

    if (!trimmedReason) {
      alert("Please enter a lost reason.");

      return;
    }

    try {
      await markLeadLost(lead.id, trimmedReason);

      setRefresh((value) => value + 1);
    } catch (error) {
      console.error("Failed to mark lead as lost:", error);

      alert("Failed to mark lead as lost. Please try again.");
    }
  };

  /* =======================================================
     CONVERSION
  ======================================================= */

  const handleConvertToClient = () => {
    if (lead.status !== "Won") {
      alert("Only a Won lead can be converted to a client.");

      return;
    }

    if (isConverted) {
      if (convertedClient) {
        navigate(`/clients/${convertedClient.id}`);
      }

      return;
    }

    navigate(`/add-client?leadId=${encodeURIComponent(lead.id)}`);
  };

  /* =======================================================
     CREATE QUOTATION
  ======================================================= */

  const handleCreateQuotation = () => {
    if (lead.status === "Lost") {
      return;
    }

    navigate(`/add-quotation?leadId=${encodeURIComponent(lead.id)}`);
  };

  /* =======================================================
     STATUS OPTIONS
  ======================================================= */

  const statusOptions: LeadStatus[] = [
    "New",
    "Contacted",
    "Follow-up",
    "Quotation Sent",
    "Negotiation",
    "Won",
    "Lost",
  ];

  return (
    <div className="mx-auto w-full max-w-[1800px] min-w-0 space-y-4 pb-8 sm:space-y-6">
      {/* =================================================
          HEADER
      ================================================= */}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <button
            type="button"
            onClick={() => navigate("/leads")}
            className="mb-3 text-sm text-gray-500 hover:text-gray-800"
          >
            ← Back to Leads
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">
              {lead.companyName || lead.contactPerson}
            </h1>

            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                lead.status === "Won"
                  ? "bg-green-100 text-green-700"
                  : lead.status === "Lost"
                    ? "bg-red-100 text-red-700"
                    : "bg-blue-100 text-blue-700"
              }`}
            >
              {lead.status}
            </span>

            {isConverted && (
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                Converted
              </span>
            )}

            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                lead.priority === "High"
                  ? "bg-red-100 text-red-700"
                  : lead.priority === "Medium"
                    ? "bg-yellow-100 text-yellow-700"
                    : "bg-gray-100 text-gray-600"
              }`}
            >
              {lead.priority} Priority
            </span>
          </div>

          <p className="mt-1 text-sm text-gray-500">Lead ID: {lead.id}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate(`/leads/${lead.id}/edit`)}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Edit Lead
          </button>

          {lead.status !== "Lost" && (
            <button
              type="button"
              onClick={handleCreateQuotation}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              + Create Quotation
            </button>
          )}

          {!isConverted && lead.status !== "Won" && (
            <button
              type="button"
              onClick={handleWon}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
            >
              Mark Won
            </button>
          )}

          {!isConverted && lead.status !== "Lost" && (
            <button
              type="button"
              onClick={handleLost}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              Mark Lost
            </button>
          )}
        </div>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Expected Value</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            ₹{Number(lead.expectedValue || 0).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Sales Person</p>
          <p className="mt-1 break-words text-sm font-semibold text-slate-900">
            {salesPerson?.name || lead.assignedTo || "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Next Follow-up</p>
          <p className="mt-1 break-words text-sm font-semibold text-slate-900">
            {lead.nextFollowUpDate
              ? `${lead.nextFollowUpDate}${lead.nextFollowUpTime ? ` · ${lead.nextFollowUpTime}` : ""}`
              : "Not scheduled"}
          </p>
        </div>
      </section>

      {/* =================================================
          CONVERSION
      ================================================= */}

      {lead.status === "Won" && (
        <section className="rounded-xl border border-green-200 bg-green-50 p-5">
          {convertedClient ? (
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold text-green-800">
                  Lead converted to Client
                </p>

                <p className="mt-1 text-sm text-green-700">
                  Client:{" "}
                  {convertedClient.company || convertedClient.contactPerson}
                </p>

                <p className="mt-1 text-xs text-green-600">
                  Client ID: {convertedClient.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/clients/${convertedClient.id}`)}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
              >
                View Client
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold text-green-800">Deal Won</p>

                <p className="mt-1 text-sm text-green-700">
                  This lead is won but has not been converted into a client yet.
                </p>
              </div>

              <button
                type="button"
                onClick={handleConvertToClient}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
              >
                Convert to Client
              </button>
            </div>
          )}
        </section>
      )}

      {/* =================================================
          STATUS
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              Lead Status
            </h2>

            {isConverted && (
              <p className="mt-1 text-xs text-gray-500">
                Converted leads remain in Won status.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {statusOptions.map((status) => (
            <button
              type="button"
              key={status}
              disabled={isConverted}
              onClick={() => handleStatusChange(status)}
              className={`rounded-lg border px-3 py-2 text-sm transition ${
                lead.status === status
                  ? "border-green-600 bg-green-50 font-medium text-green-700"
                  : isConverted
                    ? "cursor-not-allowed border-gray-200 bg-gray-50 text-gray-300"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </section>

      {/* =================================================
          BASIC INFORMATION
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-5 text-base font-semibold text-gray-900">
          Basic Information
        </h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <InfoItem label="Company" value={lead.companyName} />

          <InfoItem label="Contact Person" value={lead.contactPerson} />

          <InfoItem label="Phone" value={lead.phone} />

          <InfoItem label="Email" value={lead.email} />

          <InfoItem label="Address" value={lead.address} />

          <InfoItem label="Lead Source" value={lead.leadSource} />

          <InfoItem label="Source Details" value={lead.sourceDetails} />

          <InfoItem
            label="Sales Person"
            value={salesPerson?.name || lead.assignedTo}
          />

          <InfoItem
            label="Interested Service"
            value={
              service?.service_name ||
              service?.serviceName ||
              lead.interestedService
            }
          />

          <InfoItem
            label="Follow-up Assigned To"
            value={lead.followUpAssignedTo}
          />
        </div>
      </section>

      {/* =================================================
          REQUIREMENT
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-4 text-base font-semibold text-gray-900">
          Requirement
        </h2>

        <div className="rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
          {lead.requirement || "No requirement added."}
        </div>
      </section>

      {/* =================================================
          COMMERCIAL
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="mb-5 text-base font-semibold text-gray-900">
          Commercial
        </h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <InfoItem
            label="Expected Value"
            value={`₹${Number(lead.expectedValue || 0).toLocaleString(
              "en-IN",
            )}`}
          />

          <InfoItem
            label="Expected Closing"
            value={lead.expectedClosingDate || "-"}
          />

          <InfoItem
            label="Commission"
            value={
              lead.commissionApplicable
                ? `${lead.commissionPercent}%`
                : "Not Applicable"
            }
          />

          <InfoItem
            label="Expected Commission"
            value={
              lead.commissionApplicable
                ? `₹${Number(lead.commissionAmount || 0).toLocaleString(
                    "en-IN",
                  )}`
                : "₹0"
            }
          />

          <InfoItem label="Commission Status" value={lead.commissionStatus} />

          {lead.commissionPaidDate && (
            <InfoItem
              label="Commission Paid Date"
              value={lead.commissionPaidDate}
            />
          )}
        </div>
      </section>

      {/* =================================================
          REFERENCE
      ================================================= */}

      {(lead.referencePersonName ||
        lead.referencePersonPhone ||
        lead.referencePersonEmail) && (
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-5 text-base font-semibold text-gray-900">
            Reference / Referral
          </h2>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <InfoItem
              label="Reference Person"
              value={lead.referencePersonName}
            />

            <InfoItem label="Phone" value={lead.referencePersonPhone} />

            <InfoItem label="Email" value={lead.referencePersonEmail} />
          </div>
        </section>
      )}

      {/* =================================================
          FOLLOW-UP
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Follow-up</h2>

          <button
            type="button"
            onClick={() =>
              navigate(
                `/add-follow-up?relatedType=Lead&relatedId=${encodeURIComponent(
                  lead.id,
                )}`,
              )
            }
            className="rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            + Add Follow-up
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <InfoItem
            label="Next Follow-up"
            value={
              lead.nextFollowUpDate
                ? `${lead.nextFollowUpDate} ${lead.nextFollowUpTime || ""}`
                : "-"
            }
          />

          <InfoItem label="Next Action" value={lead.nextAction} />

          <InfoItem
            label="Total Follow-ups"
            value={loadingFollowUps ? "Loading..." : String(followUps.length)}
          />
        </div>

        {loadingFollowUps ? (
          <div className="mt-5 rounded-lg bg-gray-50 p-4 text-center">
            <p className="text-sm text-gray-500">Loading follow-ups...</p>
          </div>
        ) : (
          followUps.length > 0 && (
            <>
              <div className="mt-5 space-y-3 md:hidden">
                {followUps.map((followUp) => (
                  <article
                    key={followUp.id}
                    className="rounded-lg border border-gray-200 bg-gray-50 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">Date & Time</p>
                        <p className="mt-1 text-sm font-semibold text-gray-900">
                          {followUp.followUpDate}
                          {followUp.followUpTime
                            ? ` · ${followUp.followUpTime}`
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-700">
                        {followUp.status}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-gray-500">Purpose</p>
                    <p className="mt-1 break-words text-sm text-gray-800">
                      {followUp.purpose || "-"}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-200 pt-3">
                      <p className="min-w-0 break-words text-xs text-gray-600">
                        Assigned to: {followUp.assignedTo || "-"}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate(`/follow-ups/${followUp.id}`)}
                        className="shrink-0 text-sm font-medium text-green-700 hover:underline"
                      >
                        View
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="mt-5 hidden overflow-x-auto rounded-lg border border-gray-100 md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs text-gray-500">
                      <th className="px-3 py-3">Date</th>

                      <th className="px-3 py-3">Purpose</th>

                      <th className="px-3 py-3">Assigned To</th>

                      <th className="px-3 py-3">Status</th>

                      <th className="px-3 py-3">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {followUps.map((followUp) => (
                      <tr
                        key={followUp.id}
                        className="border-b border-gray-100"
                      >
                        <td className="px-3 py-3">
                          {followUp.followUpDate}

                          {followUp.followUpTime
                            ? ` ${followUp.followUpTime}`
                            : ""}
                        </td>

                        <td className="px-3 py-3">{followUp.purpose || "-"}</td>

                        <td className="px-3 py-3">
                          {followUp.assignedTo || "-"}
                        </td>

                        <td className="px-3 py-3">{followUp.status}</td>

                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/follow-ups/${followUp.id}`)
                            }
                            className="text-green-600 hover:underline"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        )}
      </section>

      {/* =================================================
          NOTES
      ================================================= */}

      {(lead.notes || lead.internalNotes) && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {lead.notes && (
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="mb-4 text-base font-semibold text-gray-900">
                Notes
              </h2>

              <p className="whitespace-pre-wrap text-sm text-gray-700">
                {lead.notes}
              </p>
            </div>
          )}

          {lead.internalNotes && (
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="mb-4 text-base font-semibold text-gray-900">
                Internal Notes
              </h2>

              <p className="whitespace-pre-wrap text-sm text-gray-700">
                {lead.internalNotes}
              </p>
            </div>
          )}
        </section>
      )}

      {/* =================================================
          LOST REASON
      ================================================= */}

      {lead.lostReason && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="mb-2 text-base font-semibold text-red-800">
            Lost Reason
          </h2>

          <p className="text-sm text-red-700">{lead.lostReason}</p>
        </section>
      )}

      {/* =================================================
          META
      ================================================= */}

      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <InfoItem label="Created At" value={lead.createdAt} />

          <InfoItem label="Updated At" value={lead.updatedAt || "-"} />

          <InfoItem label="Converted At" value={lead.convertedAt || "-"} />

          <InfoItem
            label="Converted Client"
            value={lead.convertedClientId || "-"}
          />
        </div>
      </section>
    </div>
  );
}

/* =========================================================
   INFO ITEM
========================================================= */

function InfoItem({
  label,
  value,
}: {
  label: string;
  value?: string | number;
}) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-gray-400">{label}</p>

      <p className="text-sm font-medium text-gray-800">
        {value !== undefined && value !== "" ? value : "-"}
      </p>
    </div>
  );
}
