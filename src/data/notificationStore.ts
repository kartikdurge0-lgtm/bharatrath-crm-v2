import { supabase } from "../lib/supabase";

export type NotificationSettings = {
  id: number;
  email_enabled: boolean;
  email_recipients: string[];
  whatsapp_enabled: boolean;
  whatsapp_recipients: string[];
  module_alerts: Record<string, boolean>;
  created_at?: string;
  updated_at?: string;
};

export type NotificationLog = {
  id: number;
  event_key: string;
  module: string;
  title: string;
  message: string | null;
  channel: "email" | "whatsapp";
  recipient: string;
  provider: string | null;
  status: "queued" | "sent" | "delivered" | "read" | "failed" | "skipped";
  error_message: string | null;
  created_at: string;
  sent_at: string | null;
  delivered_at: string | null;
};

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const { data, error } = await supabase
    .from("notification_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    throw new Error(`Failed to load notification settings: ${error.message}`);
  }

  if (!data) {
    throw new Error("Notification settings record not found.");
  }

  return data as NotificationSettings;
}

export async function saveNotificationSettings(
  settings: Pick<
    NotificationSettings,
    | "email_enabled"
    | "email_recipients"
    | "whatsapp_enabled"
    | "whatsapp_recipients"
    | "module_alerts"
  >,
): Promise<void> {
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    throw new Error("Please login to update notification settings.");
  }

  const { data, error } = await supabase
    .from("notification_settings")
    .update({
      ...settings,
      updated_by: authData.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to save notification settings: ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "Notification settings were not updated. Please check Admin permissions or contact support.",
    );
  }
}

export async function getNotificationLogs(
  limit = 100,
): Promise<NotificationLog[]> {
  const safeLimit = Math.max(1, Math.min(limit, 500));

  const { data, error } = await supabase
    .from("notification_logs")
    .select(
      "id, event_key, module, title, message, channel, recipient, provider, status, error_message, created_at, sent_at, delivered_at",
    )
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw new Error(`Failed to load notification history: ${error.message}`);
  }

  return (data ?? []) as NotificationLog[];
}
