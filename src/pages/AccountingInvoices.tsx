import { useEffect, useMemo, useState } from "react";

import {
  getAccountingInvoices,
  type AccountingInvoice,
} from "../data/accountingInvoiceStore";

import Pagination from "../components/Pagination";

const PAGE_SIZE = 6;

function formatCurrency(value: number) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date?: string | null) {
  if (!date) return "-";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusClasses(status: string) {
  return status === "Active"
    ? "border border-green-100 bg-green-50 text-green-700"
    : "border border-red-100 bg-red-50 text-red-600";
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function hasClientState(invoice: AccountingInvoice) {
  return Boolean(invoice.client_state?.trim());
}

function isMaharashtra(invoice: AccountingInvoice) {
  return invoice.client_state?.trim().toLowerCase() === "maharashtra";
}

function printAccountingInvoice(invoice: AccountingInvoice) {
  const printWindow = window.open("", "_blank", "width=900,height=700");

  if (!printWindow) {
    alert("Please allow pop-ups to print the tax invoice.");
    return;
  }

  const logoUrl = `${window.location.origin}/images/bharatrath-logo.png`;
  const isMaharashtra =
    invoice.client_state?.trim().toLowerCase() === "maharashtra";

  const itemRows = (invoice.items ?? [])
    .map(
      (item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(item.description)}</td>
        <td>${escapeHtml(item.hsn_code || "-")}</td>
        <td class="amount">
          ${
            item.amount !== null ? escapeHtml(formatCurrency(item.amount)) : "-"
          }
        </td>
      </tr>
    `,
    )
    .join("");

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(invoice.invoice_number)}</title>
        <style>
          * { box-sizing: border-box; }
          body {
            font-family: Arial, sans-serif;
            color: #1e293b;
            padding: 28px;
            margin: 0;
          }
          .invoice {
            border: 1px solid #cbd5e1;
            padding: 26px;
          }
          .header {
            display: flex;
            justify-content: space-between;
            gap: 20px;
            border-bottom: 2px solid #1e293b;
            padding-bottom: 20px;
          }
          .logo {
            width: 165px;
            height: auto;
            object-fit: contain;
            margin-bottom: 12px;
          }
          .company p, .invoice-meta p {
            margin: 5px 0;
            font-size: 12px;
            line-height: 1.5;
          }
          .invoice-meta {
            text-align: right;
            min-width: 200px;
          }
          h1 { font-size: 24px; margin: 5px 0 12px; }
          h2 { font-size: 15px; margin: 24px 0 10px; }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 12px;
          }
          td, th {
            border: 1px solid #cbd5e1;
            padding: 10px;
            text-align: left;
            font-size: 12px;
          }
          th { background: #f1f5f9; }
          .amount { text-align: right; }
          .total {
            font-weight: bold;
            background: #f8fafc;
          }

          .cancelled-stamp {
  display: inline-block;
  margin: 8px 0;
  padding: 6px 14px;
  border: 2px solid #dc2626;
  color: #dc2626;
  font-size: 18px;
  font-weight: bold;
  letter-spacing: 2px;
  transform: rotate(-5deg);
}
          .bill-to p {
            margin: 5px 0;
            font-size: 12px;
          }
          .footer {
            margin-top: 38px;
            padding-top: 12px;
            border-top: 1px solid #cbd5e1;
            text-align: center;
            color: #64748b;
            font-size: 10px;
          }
          @media print {
            body { padding: 0; }
            .invoice { border: none; }
          }
          @media (max-width: 600px) {
            .header { flex-direction: column; }
            .invoice-meta { text-align: left; }
          }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="header">
            <div class="company">
              <img class="logo" src="${escapeHtml(logoUrl)}" alt="Bharatrath Logo" />
              <p><strong>${escapeHtml(invoice.company_name)}</strong></p>
              <p>${escapeHtml(invoice.company_address)}</p>
              <p>GSTIN: ${escapeHtml(invoice.company_gstin)}</p>
              <p>${escapeHtml(invoice.company_email)}</p>
            </div>

            <div class="invoice-meta">
              <h1>TAX INVOICE</h1>
              ${
                invoice.status === "Cancelled"
                  ? `
      <div class="cancelled-stamp">
        CANCELLED
      </div>
      <p>Cancelled On: ${escapeHtml(
        invoice.cancelled_at ? formatDate(invoice.cancelled_at) : "-",
      )}</p>
    `
                  : ""
              }
              <p><strong>${escapeHtml(invoice.invoice_number)}</strong></p>
              <p>Date: ${escapeHtml(formatDate(invoice.invoice_date))}</p>
              <p>Financial Year: ${escapeHtml(invoice.financial_year)}</p>
            </div>
          </div>

          <h2>Bill To</h2>
          <div class="bill-to">
            <p><strong>${escapeHtml(invoice.client_name || "Client")}</strong></p>
            <p>${escapeHtml(invoice.client_contact_person || "")}</p>
            <p>${escapeHtml(invoice.client_address || "")}</p>
            <p>${escapeHtml(
              [
                invoice.client_city,
                invoice.client_state,
                invoice.client_pincode,
              ]
                .filter(Boolean)
                .join(", "),
            )}</p>
            <p>GSTIN: ${escapeHtml(invoice.client_gstin || "-")}</p>
          </div>

          <h2>Product / Service Details</h2>
          <table>
            <thead>
              <tr>
                <th style="width: 65px;">Sr. No.</th>
                <th>Product / Service Description</th>
                <th style="width: 100px;">HSN / SAC </th>
<th class="amount" style="width: 130px;">Taxable Amount</th>

              </tr>
            </thead>
            <tbody>
              ${
                itemRows ||
                `
                <tr>
                  <td>1</td>
                  <td>Service</td>
                  <td>-</td>
                  <td class="amount">—</td>
                </tr>
              `
              }

              <tr class="total">
  <td colspan="3">Total Taxable Amount</td>
  <td class="amount">${escapeHtml(formatCurrency(invoice.taxable_amount))}</td>
</tr>
              <tr class="total">
                <td colspan="3">Total / Amount Paid</td>
                <td class="amount">${escapeHtml(formatCurrency(invoice.payment_amount))}</td>
              </tr>
            </tbody>
          </table>

          <h2>GST Summary</h2>
          <table>
            <tr>
              <th>Description</th>
              <th class="amount">Amount</th>
            </tr>
            <tr>
              <td>Taxable Amount</td>
              <td class="amount">${escapeHtml(formatCurrency(invoice.taxable_amount))}</td>
            </tr>
            ${
              !hasClientState(invoice)
                ? `
                  <tr>
                    <td colspan="2">GST classification unavailable — client state is missing.</td>
                  </tr>
                `
                : isMaharashtra
                  ? `
                    <tr>
                      <td>CGST (9%)</td>
                      <td class="amount">${escapeHtml(formatCurrency(invoice.cgst_amount))}</td>
                    </tr>
                    <tr>
                      <td>SGST (9%)</td>
                      <td class="amount">${escapeHtml(formatCurrency(invoice.sgst_amount))}</td>
                    </tr>
                  `
                  : `
                    <tr>
                      <td>IGST (${escapeHtml(invoice.gst_rate)}%)</td>
                      <td class="amount">${escapeHtml(formatCurrency(invoice.igst_amount))}</td>
                    </tr>
                  `
            }
            <tr>
              <td><strong>Total GST (18%)</strong></td>
              <td class="amount"><strong>${escapeHtml(formatCurrency(invoice.gst_amount))}</strong></td>
            </tr>
            <tr class="total">
              <td>Total Amount (GST Inclusive)</td>
              <td class="amount">${escapeHtml(formatCurrency(invoice.total_amount))}</td>
            </tr>
          </table>

          <div class="footer">
            <p>This is a computer-generated tax invoice.</p>
            <p>${escapeHtml(invoice.company_name)} | Bharatrath</p>
          </div>
        </div>

        <script>
          window.onload = function () {
            const logo = document.querySelector(".logo");
            if (logo && !logo.complete) {
              logo.onload = () => window.print();
              logo.onerror = () => window.print();
            } else {
              window.print();
            }
          };
        </script>
      </body>
    </html>
  `);

  printWindow.document.close();
}

function SummaryCard({
  title,
  value,
  subtitle,
  accent,
}: {
  title: string;
  value: string;
  subtitle: string;
  accent: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 border-l-4 ${accent} bg-white p-4 shadow-sm`}
    >
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-2 break-words text-xl font-bold text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}

export default function AccountingInvoices() {
  const [invoices, setInvoices] = useState<AccountingInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedInvoice, setSelectedInvoice] =
    useState<AccountingInvoice | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadInvoices() {
      setLoading(true);
      setError("");

      try {
        const data = await getAccountingInvoices();

        if (mounted) setInvoices(data);
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load accounting invoices.",
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadInvoices();

    return () => {
      mounted = false;
    };
  }, []);

  const summary = useMemo(() => {
    const active = invoices.filter((item) => item.status === "Active");
    const cancelled = invoices.filter((item) => item.status === "Cancelled");

    return {
      total: invoices.length,
      active: active.length,
      cancelled: cancelled.length,
      taxable: active.reduce(
        (sum, item) => sum + Number(item.taxable_amount || 0),
        0,
      ),
      gst: active.reduce((sum, item) => sum + Number(item.gst_amount || 0), 0),
    };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase();

    return invoices.filter((invoice) => {
      const matchesSearch =
        !query ||
        invoice.invoice_number.toLowerCase().includes(query) ||
        String(invoice.payment_id).includes(query) ||
        (invoice.client_name || "").toLowerCase().includes(query) ||
        (invoice.original_invoice_number || "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || invoice.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [invoices, search, statusFilter]);

  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredInvoices.slice(start, start + PAGE_SIZE);
  }, [filteredInvoices, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Accounting Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Payment-wise accounting and GST invoice records
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <SummaryCard
          title="Total"
          value={String(summary.total)}
          subtitle="Accounting invoices"
          accent="border-l-slate-400"
        />
        <SummaryCard
          title="Active"
          value={String(summary.active)}
          subtitle="Active records"
          accent="border-l-green-500"
        />
        <SummaryCard
          title="Cancelled"
          value={String(summary.cancelled)}
          subtitle="Cancelled records"
          accent="border-l-red-400"
        />
        <SummaryCard
          title="Taxable Amount"
          value={formatCurrency(summary.taxable)}
          subtitle="Active invoices only"
          accent="border-l-blue-500"
        />
        <SummaryCard
          title="GST Amount"
          value={formatCurrency(summary.gst)}
          subtitle="Active invoices only"
          accent="border-l-amber-500"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:max-w-md">
            <label
              htmlFor="accounting-search"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Search invoices
            </label>
            <input
              id="accounting-search"
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Invoice number, client or payment ID"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="w-full md:w-48">
            <label
              htmlFor="accounting-status"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Status
            </label>
            <select
              id="accounting-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-semibold">
            Accounting invoices could not be loaded.
          </p>
          <p className="mt-1 break-words">{error}</p>
          <p className="mt-2 text-xs">
            The separate database migration has not yet been confirmed or
            applied.
          </p>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-1 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-slate-800">Invoice Records</h2>
          <p className="text-xs text-slate-500">
            {filteredInvoices.length} record(s) found
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading accounting invoices...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Please check the database setup before loading records.
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium text-slate-700">
              No accounting invoices found
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {invoices.length === 0
                ? "Accounting invoices will appear here when payment records generate them."
                : "Try changing your search or status filter."}
            </p>
          </div>
        ) : (
          <>
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Invoice No.</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Client</th>
                    <th className="px-4 py-3 font-semibold">Payment ID</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Taxable
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">GST</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Total
                    </th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-center font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedInvoices.map((invoice) => (
                    <tr
                      key={invoice.id}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-semibold text-blue-700">
                        {invoice.invoice_number}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDate(invoice.invoice_date)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">
                          {invoice.client_name || "-"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {invoice.client_phone || invoice.client_email || ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        #{invoice.payment_id}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                        {formatCurrency(invoice.taxable_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                        {formatCurrency(invoice.gst_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(invoice.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClasses(invoice.status)}`}
                        >
                          {invoice.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(invoice)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => printAccountingInvoice(invoice)}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                          >
                            Print
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={filteredInvoices.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {selectedInvoice && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-5"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="accounting-invoice-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2
                  id="accounting-invoice-title"
                  className="font-bold text-slate-900"
                >
                  Accounting Invoice
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedInvoice.invoice_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                aria-label="Close invoice details"
                className="rounded-lg px-3 py-2 text-lg text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-lg font-bold text-slate-900">
                    {selectedInvoice.company_name}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-600">
                    {selectedInvoice.company_address || "-"}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    GSTIN: {selectedInvoice.company_gstin || "-"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {selectedInvoice.company_email || ""}
                  </p>
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-xl font-bold tracking-wide text-slate-900">
                    TAX INVOICE
                  </p>
                  {selectedInvoice.status === "Cancelled" && (
                    <div className="mt-2 inline-block rotate-[-3deg] rounded border-2 border-red-600 px-3 py-1 text-sm font-bold tracking-widest text-red-600">
                      CANCELLED
                    </div>
                  )}
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {selectedInvoice.invoice_number}
                  </p>
                  <p className="text-sm text-slate-500">
                    Date: {formatDate(selectedInvoice.invoice_date)}
                  </p>
                  <p className="text-sm text-slate-500">
                    Financial Year: {selectedInvoice.financial_year || "-"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Bill To
                  </p>
                  <p className="font-semibold text-slate-900">
                    {selectedInvoice.client_name || "Client"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {selectedInvoice.client_contact_person || ""}
                  </p>
                  <p className="whitespace-pre-line text-sm text-slate-600">
                    {selectedInvoice.client_address || "-"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {[
                      selectedInvoice.client_city,
                      selectedInvoice.client_state,
                      selectedInvoice.client_pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p className="text-sm text-slate-600">
                    GSTIN: {selectedInvoice.client_gstin || "-"}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Reference Details
                  </p>
                  <p className="text-sm text-slate-700">
                    Payment ID: #{selectedInvoice.payment_id}
                  </p>
                  <p className="text-sm text-slate-700">
                    CRM Invoice:{" "}
                    {selectedInvoice.original_invoice_number || "-"}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-2 font-semibold text-slate-900">
                  Product / Service Details
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-3 font-semibold">Sr. No.</th>
                        <th className="px-3 py-3 font-semibold">Description</th>
                        <th className="px-3 py-3 font-semibold">HSN / SAC</th>
                        <th className="px-3 py-3 text-right font-semibold">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(selectedInvoice.items ?? []).length > 0 ? (
                        selectedInvoice.items!.map((item, index) => (
                          <tr key={`${selectedInvoice.id}-item-${index}`}>
                            <td className="px-3 py-3 text-slate-600">
                              {index + 1}
                            </td>
                            <td className="px-3 py-3 text-slate-800">
                              {item.description || "Service"}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {item.hsn_code || "-"}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-700 whitespace-nowrap">
                              {item.amount !== null
                                ? formatCurrency(item.amount)
                                : "-"}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-3 py-3 text-slate-600">1</td>
                          <td className="px-3 py-3 text-slate-800">Service</td>
                          <td className="px-3 py-3 text-slate-600">-</td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            -
                          </td>
                        </tr>
                      )}
                      <tr className="bg-slate-50 font-semibold">
                        <td colSpan={3} className="px-3 py-3 text-slate-800">
                          Total Taxable Amount
                        </td>
                        <td className="px-3 py-3 text-right text-slate-900">
                          {formatCurrency(selectedInvoice.taxable_amount)}
                        </td>
                      </tr>
                      <tr className="bg-slate-50 font-semibold">
                        <td colSpan={3} className="px-3 py-3 text-slate-800">
                          Total / Amount Paid
                        </td>
                        <td className="px-3 py-3 text-right text-slate-900">
                          {formatCurrency(selectedInvoice.payment_amount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="mb-2 font-semibold text-slate-900">
                  GST Summary
                </h3>
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <div className="flex justify-between border-b border-slate-100 p-3 text-sm">
                    <span className="text-slate-600">Taxable Amount</span>
                    <strong>
                      {formatCurrency(selectedInvoice.taxable_amount)}
                    </strong>
                  </div>

                  {!hasClientState(selectedInvoice) ? (
                    <div className="border-b border-slate-100 p-3 text-sm text-amber-700">
                      GST classification unavailable — client state is missing.
                    </div>
                  ) : isMaharashtra(selectedInvoice) ? (
                    <>
                      <div className="flex justify-between border-b border-slate-100 p-3 text-sm">
                        <span className="text-slate-600">CGST (9%)</span>
                        <strong>
                          {formatCurrency(selectedInvoice.cgst_amount)}
                        </strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 p-3 text-sm">
                        <span className="text-slate-600">SGST (9%)</span>
                        <strong>
                          {formatCurrency(selectedInvoice.sgst_amount)}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between border-b border-slate-100 p-3 text-sm">
                      <span className="text-slate-600">
                        IGST ({selectedInvoice.gst_rate}%)
                      </span>
                      <strong>
                        {formatCurrency(selectedInvoice.igst_amount)}
                      </strong>
                    </div>
                  )}

                  <div className="flex justify-between border-b border-slate-100 p-3 text-sm">
                    <span className="text-slate-600">
                      Total GST ({selectedInvoice.gst_rate}%)
                    </span>
                    <strong>
                      {formatCurrency(selectedInvoice.gst_amount)}
                    </strong>
                  </div>

                  <div className="flex justify-between bg-slate-50 p-3 text-base">
                    <strong>Total Amount (GST Inclusive)</strong>
                    <strong>
                      {formatCurrency(selectedInvoice.total_amount)}
                    </strong>
                  </div>
                </div>
              </div>

              {selectedInvoice.status === "Cancelled" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  This accounting invoice is cancelled. The record has been
                  retained.
                </div>
              )}

              <p className="border-t border-slate-200 pt-3 text-center text-xs text-slate-400">
                This is a computer-generated tax invoice.
              </p>
            </div>

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => printAccountingInvoice(selectedInvoice)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
              >
                Print Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
