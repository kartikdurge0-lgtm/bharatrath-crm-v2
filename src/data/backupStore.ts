import { supabase } from "../lib/supabase";

export type CrmBackup = {
  app: "Bharatrath CRM";
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
};

const PAGE_SIZE = 500;

async function exportTable(table: string): Promise<Record<string, unknown>[]> {
  const records: Record<string, unknown>[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, to);

    if (error) {
      throw new Error(`Backup failed for ${table}: ${error.message}`);
    }

    const batch = (data ?? []) as Record<string, unknown>[];
    records.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return records;
}

export async function downloadCrmBackup(tableNames: string[]): Promise<void> {
  const uniqueTables = [
    ...new Set(tableNames.map((name) => name.trim())),
  ].filter(Boolean);

  if (uniqueTables.length === 0) {
    throw new Error("No backup tables have been configured.");
  }

  const tables: CrmBackup["tables"] = {};

  for (const table of uniqueTables) {
    tables[table] = await exportTable(table);
  }

  const backup: CrmBackup = {
    app: "Bharatrath CRM",
    version: 1,
    exportedAt: new Date().toISOString(),
    tables,
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

  link.href = url;
  link.download = `bharatrath-crm-backup-${timestamp}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
