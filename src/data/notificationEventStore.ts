import { supabase } from "../lib/supabase";

export type NotificationEvent = {
  module: string;
  action:
    | "created"
    | "updated"
    | "archived"
    | "restored"
    | "payment_received"
    | "payment_updated"
    | "completed"
    | "status_changed";
  title: string;
  message?: string;
  related_entity_type?: string;
  related_entity_id?: string | number;
};

export async function queueNotificationEvent(
  event: NotificationEvent,
): Promise<{ queued: number; event_key?: string }> {
  const { data, error } = await supabase.functions.invoke(
    "queue-crm-notification",
    { body: event },
  );

  if (error) {
    throw new Error(`Notification queue failed: ${error.message}`);
  }

  if (!data?.ok) {
    throw new Error(data?.error || "Unable to queue notification.");
  }

  return {
    queued: data.queued ?? 0,
    event_key: data.event_key,
  };
}
