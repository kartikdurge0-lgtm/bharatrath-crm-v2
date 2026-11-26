import { supabase } from "../lib/supabase";

export type AccountingInvoiceStatus = "Active" | "Cancelled";

export interface AccountingInvoiceItem {
  description: string;
  hsn_code: string;
  amount: number | null;
}

export interface AccountingInvoice {
  id: number;
  invoice_number: string;
  financial_year: string;
  payment_id: number;
  invoice_id: number;
  client_id: number;
  invoice_date: string;
  payment_amount: number;
  taxable_amount: number;
  gst_rate: number;
  gst_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;

  company_name: string;
  brand_name: string;
  company_gstin: string;
  company_address: string;
  company_email: string;

  client_name: string | null;
  client_contact_person: string | null;
  client_phone: string | null;
  client_email: string | null;
  client_address: string | null;
  client_city: string | null;
  client_state: string | null;
  client_pincode: string | null;
  client_gstin: string | null;

  payment_method: string | null;
  transaction_reference: string | null;
  payment_notes: string | null;
  original_invoice_number: string | null;

  status: AccountingInvoiceStatus;
  created_at: string;
  cancelled_at: string | null;
  cancellation_reason_encoded: string | null;
  cancellation_metadata: string | null;
  updated_at: string;

  items: AccountingInvoiceItem[];
}

type OriginalInvoiceItem = {
  serviceName?: string;
  description?: string;
  service_name?: string;
  sac?: string | number;
  sac_code?: string | number;
  finalCost?: string | number;
  basicCost?: string | number;
};

type MappedInvoiceItem = {
  description: string;
  hsn_code: string;
  weight: number;
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapInvoiceItems(
  value: unknown,
  taxableAmount: number,
): AccountingInvoiceItem[] {
  if (!Array.isArray(value)) return [];

  const originalItems = value as OriginalInvoiceItem[];
  if (originalItems.length === 0) return [];

  const items: MappedInvoiceItem[] = originalItems.map((rawItem) => {
    const item =
      rawItem && typeof rawItem === "object"
        ? rawItem
        : ({} as OriginalInvoiceItem);

    const finalCost = toNumber(item.finalCost);
    const basicCost = toNumber(item.basicCost);

    return {
      description:
        item.serviceName?.trim() ||
        item.service_name?.trim() ||
        item.description?.trim() ||
        "Service",
      hsn_code: String(item.sac ?? item.sac_code ?? "").trim(),
      weight: finalCost > 0 ? finalCost : basicCost > 0 ? basicCost : 0,
    };
  });

  const totalWeight = items.reduce((total, item) => total + item.weight, 0);

  // Do not invent line amounts when original item values are unavailable.
  if (totalWeight <= 0) {
    return items.map((item) => ({
      description: item.description,
      hsn_code: item.hsn_code,
      amount: null,
    }));
  }

  const targetAmount = Math.round(toNumber(taxableAmount) * 100) / 100;
  let allocatedAmount = 0;

  return items.map((item, index) => {
    let amount: number;

    if (index === items.length - 1) {
      amount = Math.round((targetAmount - allocatedAmount) * 100) / 100;
    } else {
      amount =
        Math.round(((targetAmount * item.weight) / totalWeight) * 100) / 100;
      allocatedAmount += amount;
    }

    return {
      description: item.description,
      hsn_code: item.hsn_code,
      amount,
    };
  });
}

export async function getAccountingInvoices(): Promise<AccountingInvoice[]> {
  const { data, error } = await supabase
    .from("accounting_invoices")
    .select("*")
    .order("invoice_date", { ascending: false })
    .order("id", { ascending: false });

  if (error) throw new Error(error.message);

  const accountingInvoices = data ?? [];
  if (accountingInvoices.length === 0) return [];

  const invoiceIds = [
    ...new Set(accountingInvoices.map((item) => item.invoice_id)),
  ];

  const { data: originalInvoices, error: originalError } = await supabase
    .from("invoices")
    .select("id, items")
    .in("id", invoiceIds);

  if (originalError) {
    throw new Error(
      `Unable to load original invoice service details: ${originalError.message}`,
    );
  }

  const itemsMap = new Map<number, unknown>();
  (originalInvoices ?? []).forEach((invoice) => {
    itemsMap.set(invoice.id, invoice.items);
  });

  return accountingInvoices.map((invoice) => ({
    ...invoice,
    items: mapInvoiceItems(
      itemsMap.get(invoice.invoice_id),
      toNumber(invoice.taxable_amount),
    ),
  })) as AccountingInvoice[];
}

export async function getAccountingInvoiceById(
  id: number,
): Promise<AccountingInvoice | null> {
  const { data, error } = await supabase
    .from("accounting_invoices")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const { data: originalInvoice, error: originalError } = await supabase
    .from("invoices")
    .select("id, items")
    .eq("id", data.invoice_id)
    .maybeSingle();

  if (originalError) {
    throw new Error(
      `Unable to load original invoice service details: ${originalError.message}`,
    );
  }

  return {
    ...data,
    items: mapInvoiceItems(
      originalInvoice?.items,
      toNumber(data.taxable_amount),
    ),
  } as AccountingInvoice;
}
