import { supabase } from "../lib/supabase";

import { getClientById } from "./clientStore";

import { queueNotificationEvent } from "./notificationEventStore";

/* =========================================================

   TYPES

========================================================= */

export type FollowUpStatus = "Pending" | "Completed";

export type FollowUpPriority = "High" | "Medium" | "Low";

export type FollowUpRelatedType = "Lead" | "Client" | "Quotation" | "Renewal";

export type FollowUp = {
  id: string;

  relatedType?: FollowUpRelatedType;

  relatedId?: string;

  relatedName?: string;

  clientId: string;

  clientName: string;

  contactPerson: string;

  phone: string;

  purpose: string;

  followUpType: string;

  followUpDate: string;

  followUpTime: string;

  priority: FollowUpPriority;

  assignedTo: string;

  reminder: string;

  nextFollowUpDate: string;

  nextFollowUpTime: string;

  nextAction: string;

  notes: string;

  clientResponse: string;

  internalNotes: string;

  status: FollowUpStatus;

  completedAt?: string;

  isArchived?: boolean;

  archivedAt?: string;

  createdAt: string;
};

/* =========================================================

   DATABASE ROW

========================================================= */

type FollowUpRow = {
  id: number;

  lead_id: number | null;

  client_id: number | null;

  assigned_to_id: number | null;

  follow_up_date: string;

  follow_up_time: string | null;

  type: string;

  subject: string | null;

  notes: string | null;

  outcome: string | null;

  next_action: string | null;

  next_follow_up_date: string | null;

  status: string;

  priority: string;

  created_by: string | null;

  created_at: string;

  updated_at: string;

  completed_at: string | null;

  is_archived: boolean;

  archived_at: string | null;

  archived_by: string | null;
};

/* =========================================================

   RELATED DATABASE ROWS

========================================================= */

type ClientRow = {
  id: number;

  crm_client_id: string | null;

  company_name: string;

  contact_person: string | null;

  phone: string | null;

  is_archived?: boolean | null;
};

type LeadRow = {
  id: number;

  company_name: string;

  contact_person: string | null;

  phone: string | null;
};

type SalesPersonRow = {
  id: number;

  name: string;
};

/* =========================================================

   ACTIVITY LOG

========================================================= */

async function logActivity({
  action,

  module,

  recordId,

  recordName,

  description,

  oldData,

  newData,
}: {
  action: string;

  module: string;

  recordId: string;

  recordName?: string;

  description: string;

  oldData?: unknown;

  newData?: unknown;
}) {
  try {
    const { error } = await supabase.from("activity_logs").insert({
      action,

      module,

      record_id: recordId,

      record_name: recordName || "",

      description,

      old_data: oldData ?? null,

      new_data: newData ?? null,
    });

    if (error) {
      console.error("Follow-up activity log error:", error);
    }
  } catch (error) {
    console.error("Follow-up activity log exception:", error);
  }
}
async function notifyFollowUpEvent(
  event: Parameters<typeof queueNotificationEvent>[0],
): Promise<void> {
  try {
    await queueNotificationEvent(event);
  } catch (error) {
    console.warn("Follow-up notification could not be queued:", error);
  }
}
/* =========================================================

   ID HELPERS

========================================================= */

function getDatabaseId(
  displayId: string | undefined,

  prefix: string,
): number | null {
  if (!displayId) {
    return null;
  }

  const match = displayId.match(new RegExp(`^${prefix}-(\\d+)$`, "i"));

  if (!match) {
    return null;
  }

  const id = Number(match[1]);

  return Number.isFinite(id) ? id : null;
}

function formatId(prefix: string, id: number): string {
  return `${prefix}-${String(id).padStart(3, "0")}`;
}

function getFollowUpDatabaseId(displayId: string): number | null {
  return getDatabaseId(displayId, "FU");
}

function getLeadDatabaseId(displayId: string | undefined): number | null {
  return getDatabaseId(displayId, "LEAD");
}

function getClientDisplayDatabaseId(
  displayId: string | undefined,
): number | null {
  return getDatabaseId(displayId, "CL");
}

function getSalesPersonDatabaseId(displayId: string): number | null {
  return getDatabaseId(displayId, "SP");
}

/* =========================================================

   NORMALIZERS

========================================================= */

function normalizeStatus(value: string): FollowUpStatus {
  return value === "Completed" ? "Completed" : "Pending";
}

function normalizePriority(value: string): FollowUpPriority {
  if (value === "High" || value === "Low") {
    return value;
  }

  return "Medium";
}

/* =========================================================

   CLIENT RESOLUTION

   IMPORTANT:

   CL-001 etc. are CRM IDs.

   Supabase clients.id is a separate numeric ID.

========================================================= */

async function resolveClientDatabaseId(
  clientDisplayId: string | undefined,

  clientName?: string,
): Promise<number | null> {
  /* -------------------------------------------------------

     1. BEST METHOD — crm_client_id

  ------------------------------------------------------- */

  if (clientDisplayId?.trim()) {
    const { data, error } = await supabase

      .from("clients")

      .select("id")

      .eq("crm_client_id", clientDisplayId.trim())

      .maybeSingle();

    if (error) {
      console.error("Client CRM ID lookup error:", error);
    }

    if (data) {
      return Number(data.id);
    }
  }

  /* -------------------------------------------------------

     2. LOCAL CLIENT → COMPANY NAME

     Only as legacy fallback.

  ------------------------------------------------------- */

  if (clientDisplayId) {
    const localClient = getClientById(clientDisplayId);

    if (localClient?.company?.trim()) {
      const cleanName = localClient.company.trim();

      const { data, error } = await supabase

        .from("clients")

        .select("id, crm_client_id, company_name")

        .eq("company_name", cleanName)

        .eq("is_archived", false)

        .limit(2);

      if (error) {
        console.error("Client company fallback error:", error);
      }

      /*

       * Only use company fallback when exactly one

       * active record exists.

       *

       * This avoids accidentally connecting a duplicate.

       */

      if (data && data.length === 1) {
        return Number(data[0].id);
      }

      if (data && data.length > 1) {
        console.warn(`Multiple active clients found for "${cleanName}".`);

        return null;
      }
    }
  }

  /* -------------------------------------------------------

     3. Name fallback

  ------------------------------------------------------- */

  if (clientName?.trim()) {
    const cleanName = clientName.trim();

    const { data, error } = await supabase

      .from("clients")

      .select("id, crm_client_id, company_name")

      .eq("company_name", cleanName)

      .eq("is_archived", false)

      .limit(2);

    if (error) {
      console.error("Client name lookup error:", error);
    }

    if (data && data.length === 1) {
      return Number(data[0].id);
    }

    if (data && data.length > 1) {
      console.warn(`Multiple active clients found for "${cleanName}".`);

      return null;
    }
  }

  /* -------------------------------------------------------

     4. Legacy numeric fallback

     Only if no better mapping exists.

  ------------------------------------------------------- */

  const numericId = getClientDisplayDatabaseId(clientDisplayId);

  if (numericId !== null) {
    const { data, error } = await supabase

      .from("clients")

      .select("id")

      .eq("id", numericId)

      .eq("is_archived", false)

      .maybeSingle();

    if (error) {
      console.error("Client numeric fallback error:", error);
    }

    if (data) {
      return Number(data.id);
    }
  }

  return null;
}

/* =========================================================

   LEAD RESOLUTION

========================================================= */

async function resolveLeadDatabaseId(
  leadDisplayId: string | undefined,

  leadName?: string,
): Promise<number | null> {
  /* -------------------------------------------------------

     1. LEAD-xxx → Supabase numeric ID

  ------------------------------------------------------- */

  const numericId = getLeadDatabaseId(leadDisplayId);

  if (numericId !== null) {
    const { data, error } = await supabase

      .from("leads")

      .select("id")

      .eq("id", numericId)

      .maybeSingle();

    if (error) {
      console.error("Lead numeric ID lookup error:", error);
    }

    if (data) {
      return Number(data.id);
    }
  }

  /* -------------------------------------------------------

     2. Company name fallback

  ------------------------------------------------------- */

  if (leadName?.trim()) {
    const cleanName = leadName.trim();

    const { data, error } = await supabase

      .from("leads")

      .select("id, company_name")

      .eq("company_name", cleanName)

      .limit(2);

    if (error) {
      console.error("Lead company lookup error:", error);
    }

    if (data && data.length === 1) {
      return Number(data[0].id);
    }

    if (data && data.length > 1) {
      console.warn(`Multiple leads found for "${cleanName}".`);
    }
  }

  return null;
}

/* =========================================================

   SALES PERSON RESOLUTION

========================================================= */

async function resolveSalesPersonDatabaseId(
  displayId: string | undefined,

  name?: string,
): Promise<number | null> {
  /* -------------------------------------------------------

     1. SP-xxx → numeric database ID

  ------------------------------------------------------- */

  const numericId = getSalesPersonDatabaseId(displayId || "");

  if (numericId !== null) {
    const { data, error } = await supabase

      .from("sales_persons")

      .select("id")

      .eq("id", numericId)

      .maybeSingle();

    if (error) {
      console.error("Sales person numeric lookup error:", error);
    }

    if (data) {
      return Number(data.id);
    }
  }

  /* -------------------------------------------------------

     2. Name fallback

  ------------------------------------------------------- */

  if (name?.trim()) {
    const cleanName = name.trim();

    const { data, error } = await supabase

      .from("sales_persons")

      .select("id, name")

      .eq("name", cleanName)

      .limit(2);

    if (error) {
      console.error("Sales person name lookup error:", error);
    }

    if (data && data.length === 1) {
      return Number(data[0].id);
    }
  }

  return null;
}

/* =========================================================

   BATCH LOAD RELATED DATA

   IMPORTANT:

   This removes the N+1 query problem.

========================================================= */

async function loadRelatedMaps(rows: FollowUpRow[]) {
  const clientIds = Array.from(
    new Set(
      rows

        .map((row) => row.client_id)

        .filter((id): id is number => id !== null),
    ),
  );

  const leadIds = Array.from(
    new Set(
      rows.map((row) => row.lead_id).filter((id): id is number => id !== null),
    ),
  );

  const salesPersonIds = Array.from(
    new Set(
      rows

        .map((row) => row.assigned_to_id)

        .filter((id): id is number => id !== null),
    ),
  );

  const clientMap = new Map<number, ClientRow>();

  const leadMap = new Map<number, LeadRow>();

  const salesPersonMap = new Map<number, SalesPersonRow>();

  /*

   * No IDs means no query needed.

   */

  const clientPromise =
    clientIds.length > 0
      ? supabase

          .from("clients")

          .select(
            "id, crm_client_id, company_name, contact_person, phone, is_archived",
          )

          .in("id", clientIds)
      : Promise.resolve({ data: [], error: null });

  const leadPromise =
    leadIds.length > 0
      ? supabase

          .from("leads")

          .select("id, company_name, contact_person, phone")

          .in("id", leadIds)
      : Promise.resolve({ data: [], error: null });

  const salesPromise =
    salesPersonIds.length > 0
      ? supabase

          .from("sales_persons")

          .select("id, name")

          .in("id", salesPersonIds)
      : Promise.resolve({ data: [], error: null });

  const [clientsResult, leadsResult, salesResult] = await Promise.all([
    clientPromise,

    leadPromise,

    salesPromise,
  ]);

  if (clientsResult.error) {
    console.error("Batch client lookup error:", clientsResult.error);
  }

  if (leadsResult.error) {
    console.error("Batch lead lookup error:", leadsResult.error);
  }

  if (salesResult.error) {
    console.error("Batch sales person lookup error:", salesResult.error);
  }

  for (const client of (clientsResult.data ?? []) as ClientRow[]) {
    clientMap.set(Number(client.id), client);
  }

  for (const lead of (leadsResult.data ?? []) as LeadRow[]) {
    leadMap.set(Number(lead.id), lead);
  }

  for (const person of (salesResult.data ?? []) as SalesPersonRow[]) {
    salesPersonMap.set(Number(person.id), person);
  }

  return {
    clientMap,

    leadMap,

    salesPersonMap,
  };
}

/* =========================================================

   MAP SINGLE ROW

========================================================= */

function mapFollowUpRow(
  row: FollowUpRow,

  clientMap: Map<number, ClientRow>,

  leadMap: Map<number, LeadRow>,

  salesPersonMap: Map<number, SalesPersonRow>,
): FollowUp {
  const client =
    row.client_id !== null ? clientMap.get(row.client_id) : undefined;

  const lead = row.lead_id !== null ? leadMap.get(row.lead_id) : undefined;

  const salesPerson =
    row.assigned_to_id !== null
      ? salesPersonMap.get(row.assigned_to_id)
      : undefined;

  let relatedType: FollowUpRelatedType | undefined;

  let relatedId: string | undefined;

  let relatedName: string | undefined;

  if (row.lead_id !== null) {
    relatedType = "Lead";

    relatedId = formatId("LEAD", row.lead_id);

    relatedName = lead?.company_name;
  } else if (row.client_id !== null) {
    relatedType = "Client";

    /*

     * IMPORTANT:

     * Prefer CRM client ID.

     * Do NOT assume CL-xxx equals Supabase ID.

     */

    relatedId = client?.crm_client_id || formatId("CL", row.client_id);

    relatedName = client?.company_name;
  }

  return {
    id: formatId("FU", row.id),

    relatedType,

    relatedId,

    relatedName,

    clientId:
      client?.crm_client_id ||
      (row.client_id !== null ? formatId("CL", row.client_id) : ""),

    clientName: client?.company_name || lead?.company_name || relatedName || "",

    contactPerson: client?.contact_person || lead?.contact_person || "",

    phone: client?.phone || lead?.phone || "",

    purpose: row.subject ?? "",

    followUpType: row.type,

    followUpDate: row.follow_up_date,

    followUpTime: row.follow_up_time ?? "",

    priority: normalizePriority(row.priority),

    assignedTo: salesPerson ? formatId("SP", salesPerson.id) : "",

    reminder: "",

    nextFollowUpDate: row.next_follow_up_date ?? "",

    /*

     * Current follow_ups schema does not expose

     * next_follow_up_time.

     */

    nextFollowUpTime: "",

    nextAction: row.next_action ?? "",

    notes: row.notes ?? "",

    clientResponse: row.outcome ?? "",

    internalNotes: "",

    status: normalizeStatus(row.status),

    completedAt: row.completed_at ?? undefined,

    isArchived: row.is_archived,

    archivedAt: row.archived_at ?? undefined,

    createdAt: row.created_at,
  };
}

/* =========================================================

   MAP MANY

========================================================= */

async function mapFollowUps(rows: FollowUpRow[]): Promise<FollowUp[]> {
  if (rows.length === 0) {
    return [];
  }

  const { clientMap, leadMap, salesPersonMap } = await loadRelatedMaps(rows);

  return rows.map((row) =>
    mapFollowUpRow(row, clientMap, leadMap, salesPersonMap),
  );
}

/* =========================================================

   GET ALL

========================================================= */

export async function getFollowUps(): Promise<FollowUp[]> {
  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("is_archived", false)

    .order("follow_up_date", {
      ascending: true,
    })

    .order("follow_up_time", {
      ascending: true,
    });

  if (error) {
    console.error("Supabase follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   GET SINGLE

========================================================= */

export async function getFollowUp(id: string): Promise<FollowUp | null> {
  const databaseId = getFollowUpDatabaseId(id);

  if (databaseId === null) {
    return null;
  }

  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("id", databaseId)

    .maybeSingle();

  if (error) {
    console.error("Supabase follow-up error:", error);

    return null;
  }

  if (!data) {
    return null;
  }

  const result = await mapFollowUps([data as FollowUpRow]);

  return result[0] || null;
}

/* =========================================================

   GENERATE ID

========================================================= */

export async function generateFollowUpId(): Promise<string> {
  const { data, error } = await supabase

    .from("follow_ups")

    .select("id")

    .order("id", {
      ascending: false,
    })

    .limit(1)

    .maybeSingle();

  if (error || !data) {
    return "FU-001";
  }

  return formatId("FU", Number(data.id) + 1);
}

/* =========================================================

   ADD FOLLOW-UP

========================================================= */

export async function addFollowUp(
  followUp: FollowUp,
): Promise<FollowUp | null> {
  /* -------------------------------------------------------

     QUOTATION / RENEWAL



     Current database structure only has:

     lead_id

     client_id



     Therefore do not silently create orphan records.

  ------------------------------------------------------- */

  if (
    followUp.relatedType === "Quotation" ||
    followUp.relatedType === "Renewal"
  ) {
    throw new Error(
      `${followUp.relatedType} follow-ups are not yet supported by the current database structure.`,
    );
  }

  /* -------------------------------------------------------

     RESOLVE CLIENT

  ------------------------------------------------------- */

  const clientId =
    followUp.relatedType === "Client"
      ? await resolveClientDatabaseId(followUp.clientId, followUp.clientName)
      : null;

  /* -------------------------------------------------------

     RESOLVE LEAD

  ------------------------------------------------------- */

  const leadId =
    followUp.relatedType === "Lead"
      ? await resolveLeadDatabaseId(
          followUp.relatedId,

          followUp.relatedName || followUp.clientName,
        )
      : null;

  /* -------------------------------------------------------

     RESOLVE SALES PERSON

  ------------------------------------------------------- */

  const assignedToId = await resolveSalesPersonDatabaseId(followUp.assignedTo);

  /* -------------------------------------------------------

     CURRENT USER

  ------------------------------------------------------- */

  const {
    data: { user },
  } = await supabase.auth.getUser();

  /* -------------------------------------------------------

     VALIDATION

  ------------------------------------------------------- */

  if (followUp.relatedType === "Client" && clientId === null) {
    throw new Error(
      `Client "${followUp.clientName}" was not found in the database.`,
    );
  }

  if (followUp.relatedType === "Lead" && leadId === null) {
    throw new Error(
      `Lead "${
        followUp.relatedName || followUp.clientName
      }" was not found in the database.`,
    );
  }

  if (assignedToId === null) {
    throw new Error("Assigned team member was not found in the database.");
  }

  /* -------------------------------------------------------

     INSERT

  ------------------------------------------------------- */

  const { data, error } = await supabase

    .from("follow_ups")

    .insert({
      lead_id: followUp.relatedType === "Lead" ? leadId : null,

      client_id: followUp.relatedType === "Client" ? clientId : null,

      assigned_to_id: assignedToId,

      follow_up_date: followUp.followUpDate,

      follow_up_time: followUp.followUpTime || null,

      type: followUp.followUpType || "General",

      subject: followUp.purpose || null,

      notes: followUp.notes || null,

      outcome: followUp.clientResponse || null,

      next_action: followUp.nextAction || null,

      next_follow_up_date: followUp.nextFollowUpDate || null,

      status: followUp.status,

      priority: followUp.priority,

      created_by: user?.id ?? null,

      completed_at: followUp.completedAt || null,

      is_archived: false,

      archived_at: null,

      archived_by: null,

      updated_at: new Date().toISOString(),
    })

    .select("*")

    .single();

  if (error) {
    console.error("Add follow-up error:", error);

    throw error;
  }

  const createdList = await mapFollowUps([data as FollowUpRow]);

  const createdFollowUp = createdList[0] || null;

  if (!createdFollowUp) {
    return null;
  }

  /*

   * Activity log should NOT block the user

   * from returning to the Lead page.

   */

  void logActivity({
    action: "CREATE",

    module: "Follow-ups",

    recordId: createdFollowUp.id,

    recordName:
      createdFollowUp.clientName ||
      createdFollowUp.relatedName ||
      createdFollowUp.id,

    description: `Created follow-up for "${
      createdFollowUp.clientName || createdFollowUp.relatedName || "record"
    }"`,

    newData: {
      purpose: createdFollowUp.purpose,

      followUpType: createdFollowUp.followUpType,

      followUpDate: createdFollowUp.followUpDate,

      followUpTime: createdFollowUp.followUpTime,

      priority: createdFollowUp.priority,

      assignedTo: createdFollowUp.assignedTo,

      status: createdFollowUp.status,
    },
  });
  await notifyFollowUpEvent({
    module: "followups",
    action: "created",
    title: "New Follow-up Created",
    message: `Follow-up created for ${
      createdFollowUp.clientName || createdFollowUp.relatedName || "record"
    }. Purpose: ${createdFollowUp.purpose || "General"}. Date: ${
      createdFollowUp.followUpDate
    }. Priority: ${createdFollowUp.priority}.`,
    related_entity_type: "follow_up",
    related_entity_id: createdFollowUp.id,
  });
  return createdFollowUp;
}

/* =========================================================

   INTERNAL UPDATE

========================================================= */

async function updateFollowUpInternal(
  id: string,

  updates: Partial<FollowUp>,

  activityAction: string,

  activityDescription: string,
): Promise<FollowUp | null> {
  const databaseId = getFollowUpDatabaseId(id);

  if (databaseId === null) {
    return null;
  }

  /*

   * Load existing record.

   */

  const existing = await getFollowUp(id);

  if (!existing) {
    return null;
  }

  const databaseUpdates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  /* -------------------------------------------------------

     RELATED TYPE

  ------------------------------------------------------- */

  const targetRelatedType = updates.relatedType ?? existing.relatedType;

  /* -------------------------------------------------------

     CLIENT

  ------------------------------------------------------- */

  if (
    targetRelatedType === "Client" &&
    (updates.clientId !== undefined ||
      updates.relatedId !== undefined ||
      updates.relatedType !== undefined)
  ) {
    const clientDisplayId =
      updates.clientId || updates.relatedId || existing.clientId;

    const resolvedClientId = await resolveClientDatabaseId(
      clientDisplayId,

      updates.clientName || updates.relatedName || existing.clientName,
    );

    if (resolvedClientId === null) {
      throw new Error(
        `Client "${
          updates.clientName || updates.relatedName || existing.clientName || ""
        }" was not found in the database.`,
      );
    }

    databaseUpdates.client_id = resolvedClientId;

    databaseUpdates.lead_id = null;
  }

  /* -------------------------------------------------------

     LEAD

  ------------------------------------------------------- */

  if (
    targetRelatedType === "Lead" &&
    (updates.relatedId !== undefined || updates.relatedType !== undefined)
  ) {
    const leadDisplayId = updates.relatedId || existing.relatedId;

    const resolvedLeadId = await resolveLeadDatabaseId(
      leadDisplayId,

      updates.relatedName ||
        updates.clientName ||
        existing.relatedName ||
        existing.clientName,
    );

    if (resolvedLeadId === null) {
      throw new Error(
        `Lead "${
          updates.relatedName ||
          updates.clientName ||
          existing.relatedName ||
          existing.clientName ||
          ""
        }" was not found in the database.`,
      );
    }

    databaseUpdates.lead_id = resolvedLeadId;

    databaseUpdates.client_id = null;
  }

  /* -------------------------------------------------------

     QUOTATION / RENEWAL

  ------------------------------------------------------- */

  if (targetRelatedType === "Quotation" || targetRelatedType === "Renewal") {
    throw new Error(
      `${targetRelatedType} follow-ups are not yet supported by the current database structure.`,
    );
  }

  /* -------------------------------------------------------

     ASSIGNED TO

  ------------------------------------------------------- */

  if (updates.assignedTo !== undefined) {
    const assignedToId = await resolveSalesPersonDatabaseId(updates.assignedTo);

    if (assignedToId === null) {
      throw new Error("Assigned team member was not found in the database.");
    }

    databaseUpdates.assigned_to_id = assignedToId;
  }

  /* -------------------------------------------------------

     BASIC FIELDS

  ------------------------------------------------------- */

  if (updates.followUpDate !== undefined) {
    databaseUpdates.follow_up_date = updates.followUpDate;
  }

  if (updates.followUpTime !== undefined) {
    databaseUpdates.follow_up_time = updates.followUpTime || null;
  }

  if (updates.followUpType !== undefined) {
    databaseUpdates.type = updates.followUpType;
  }

  if (updates.purpose !== undefined) {
    databaseUpdates.subject = updates.purpose || null;
  }

  if (updates.notes !== undefined) {
    databaseUpdates.notes = updates.notes || null;
  }

  if (updates.clientResponse !== undefined) {
    databaseUpdates.outcome = updates.clientResponse || null;
  }

  if (updates.nextAction !== undefined) {
    databaseUpdates.next_action = updates.nextAction || null;
  }

  if (updates.nextFollowUpDate !== undefined) {
    databaseUpdates.next_follow_up_date = updates.nextFollowUpDate || null;
  }

  if (updates.priority !== undefined) {
    databaseUpdates.priority = updates.priority;
  }

  if (updates.status !== undefined) {
    databaseUpdates.status = updates.status;
  }

  if (updates.completedAt !== undefined) {
    databaseUpdates.completed_at = updates.completedAt || null;
  }

  if (updates.isArchived !== undefined) {
    databaseUpdates.is_archived = updates.isArchived;

    if (updates.isArchived) {
      databaseUpdates.archived_at = new Date().toISOString();
    } else {
      databaseUpdates.archived_at = null;

      databaseUpdates.archived_by = null;
    }
  }

  /* -------------------------------------------------------

     DATABASE UPDATE

  ------------------------------------------------------- */

  const { data, error } = await supabase

    .from("follow_ups")

    .update(databaseUpdates)

    .eq("id", databaseId)

    .select("*")

    .maybeSingle();

  if (error) {
    console.error("Update follow-up error:", error);

    throw error;
  }

  if (!data) {
    return null;
  }

  const updatedList = await mapFollowUps([data as FollowUpRow]);

  const updatedFollowUp = updatedList[0] || null;

  if (!updatedFollowUp) {
    return null;
  }

  /*

   * Do not make the UI wait for activity log.

   */

  void logActivity({
    action: activityAction,

    module: "Follow-ups",

    recordId: updatedFollowUp.id,

    recordName:
      updatedFollowUp.clientName ||
      updatedFollowUp.relatedName ||
      updatedFollowUp.id,

    description: activityDescription,

    oldData: {
      status: existing.status,

      purpose: existing.purpose,

      followUpDate: existing.followUpDate,

      followUpTime: existing.followUpTime,

      priority: existing.priority,

      assignedTo: existing.assignedTo,

      notes: existing.notes,
    },

    newData: {
      status: updatedFollowUp.status,

      purpose: updatedFollowUp.purpose,

      followUpDate: updatedFollowUp.followUpDate,

      followUpTime: updatedFollowUp.followUpTime,

      priority: updatedFollowUp.priority,

      assignedTo: updatedFollowUp.assignedTo,

      notes: updatedFollowUp.notes,
    },
  });
  const notificationAction =
    updates.isArchived === true
      ? "archived"
      : updates.isArchived === false
        ? "restored"
        : existing.status !== updatedFollowUp.status
          ? updatedFollowUp.status === "Completed"
            ? "completed"
            : "status_changed"
          : "updated";

  const notificationTitle =
    notificationAction === "archived"
      ? "Follow-up Archived"
      : notificationAction === "restored"
        ? "Follow-up Restored"
        : notificationAction === "completed"
          ? "Follow-up Completed"
          : notificationAction === "status_changed"
            ? "Follow-up Reopened"
            : "Follow-up Updated";

  await notifyFollowUpEvent({
    module: "followups",
    action: notificationAction,
    title: notificationTitle,
    message: `${updatedFollowUp.clientName || updatedFollowUp.relatedName || "Follow-up"} — ${updatedFollowUp.purpose || "General"}. Status: ${existing.status} → ${updatedFollowUp.status}.`,
    related_entity_type: "follow_up",
    related_entity_id: updatedFollowUp.id,
  });
  return updatedFollowUp;
}

/* =========================================================

   UPDATE

========================================================= */

export async function updateFollowUp(
  id: string,

  updates: Partial<FollowUp>,
): Promise<FollowUp | null> {
  return updateFollowUpInternal(
    id,

    updates,

    "UPDATE",

    `Updated follow-up ${id}`,
  );
}

/* =========================================================

   COMPLETE

========================================================= */

export async function completeFollowUp(id: string): Promise<FollowUp | null> {
  return updateFollowUpInternal(
    id,

    {
      status: "Completed",

      completedAt: new Date().toISOString(),
    },

    "FOLLOW_UP_COMPLETED",

    `Completed follow-up ${id}`,
  );
}

/* =========================================================

   REOPEN

========================================================= */

export async function reopenFollowUp(id: string): Promise<FollowUp | null> {
  return updateFollowUpInternal(
    id,

    {
      status: "Pending",

      completedAt: "",
    },

    "UPDATE",

    `Reopened follow-up ${id}`,
  );
}

/* =========================================================

   ARCHIVE

========================================================= */

export async function deleteFollowUp(id: string): Promise<boolean> {
  const updated = await updateFollowUpInternal(
    id,

    {
      isArchived: true,
    },

    "ARCHIVE",

    `Archived follow-up ${id}`,
  );

  return updated !== null;
}

export async function restoreFollowUp(id: string): Promise<FollowUp | null> {
  return updateFollowUpInternal(
    id,

    {
      isArchived: false,
    },

    "UPDATE",

    `Restored follow-up ${id}`,
  );
}

export async function getArchivedFollowUps(): Promise<FollowUp[]> {
  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("is_archived", true)

    .order("archived_at", {
      ascending: false,
    });

  if (error) {
    console.error("Archived follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   GET BY RELATED RECORD

========================================================= */

export async function getFollowUpsByRelatedRecord(
  relatedType: FollowUpRelatedType,

  relatedId: string,
): Promise<FollowUp[]> {
  let query = supabase.from("follow_ups").select("*").eq("is_archived", false);

  /* -------------------------------------------------------

     LEAD

  ------------------------------------------------------- */

  if (relatedType === "Lead") {
    const databaseId = await resolveLeadDatabaseId(relatedId);

    if (databaseId === null) {
      return [];
    }

    query = query.eq("lead_id", databaseId);
  } else if (relatedType === "Client") {
    /* -------------------------------------------------------

     CLIENT

  ------------------------------------------------------- */

    const localClient = getClientById(relatedId);

    const databaseId = await resolveClientDatabaseId(
      relatedId,

      localClient?.company,
    );

    if (databaseId === null) {
      return [];
    }

    query = query.eq("client_id", databaseId);
  } else {
    /* -------------------------------------------------------

     QUOTATION / RENEWAL

  ------------------------------------------------------- */

    return [];
  }

  const { data, error } = await query.order("follow_up_date", {
    ascending: true,
  });

  if (error) {
    console.error("Related follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   LEAD FOLLOW-UPS

========================================================= */

export async function getLeadFollowUps(leadId: string): Promise<FollowUp[]> {
  return getFollowUpsByRelatedRecord("Lead", leadId);
}

/* =========================================================

   CLIENT FOLLOW-UPS

========================================================= */

export async function getClientFollowUps(
  clientId: string,
): Promise<FollowUp[]> {
  return getFollowUpsByRelatedRecord("Client", clientId);
}

/* =========================================================

   QUOTATION FOLLOW-UPS

========================================================= */

export async function getQuotationFollowUps(
  quotationId: string,
): Promise<FollowUp[]> {
  void quotationId;

  return [];
}

/* =========================================================

   RENEWAL FOLLOW-UPS

========================================================= */

export async function getRenewalFollowUps(
  renewalId: string,
): Promise<FollowUp[]> {
  void renewalId;

  return [];
}

/* =========================================================

   PENDING

========================================================= */

export async function getPendingFollowUps(): Promise<FollowUp[]> {
  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("status", "Pending")

    .eq("is_archived", false)

    .order("follow_up_date", {
      ascending: true,
    })

    .order("follow_up_time", {
      ascending: true,
    });

  if (error) {
    console.error("Pending follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   COMPLETED

========================================================= */

export async function getCompletedFollowUps(): Promise<FollowUp[]> {
  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("status", "Completed")

    .eq("is_archived", false)

    .order("follow_up_date", {
      ascending: false,
    });

  if (error) {
    console.error("Completed follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   TODAY

========================================================= */

export async function getTodayFollowUps(): Promise<FollowUp[]> {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .eq("follow_up_date", today)

    .eq("status", "Pending")

    .eq("is_archived", false)

    .order("follow_up_time", {
      ascending: true,
    });

  if (error) {
    console.error("Today's follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}

/* =========================================================

   OVERDUE

========================================================= */

export async function getOverdueFollowUps(): Promise<FollowUp[]> {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase

    .from("follow_ups")

    .select("*")

    .lt("follow_up_date", today)

    .eq("status", "Pending")

    .eq("is_archived", false)

    .order("follow_up_date", {
      ascending: true,
    });

  if (error) {
    console.error("Overdue follow-ups error:", error);

    return [];
  }

  return mapFollowUps((data ?? []) as FollowUpRow[]);
}
