import { useCallback, useEffect, useState } from "react";
import {
  getNotificationSettings,
  saveNotificationSettings,
  getNotificationLogs,
  type NotificationSettings as ChannelNotificationSettings,
  type NotificationLog,
} from "../data/notificationStore";

const MODULES = [
  ["leads", "Leads"],
  ["followups", "Follow-ups"],
  ["clients", "Clients"],
  ["services", "Services"],
  ["renewals", "Renewals"],
  ["quotations", "Quotations"],
  ["invoices", "Invoices"],
  ["payments", "Payments"],
  ["attendance", "Attendance"],
  ["daily_status", "Daily Status"],
  ["system", "System Alerts"],
] as const;

export default function NotificationCenter() {
  const [settings, setSettings] = useState<ChannelNotificationSettings | null>(
    null,
  );
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [savedSettings, history] = await Promise.all([
        getNotificationSettings(),
        getNotificationLogs(100),
      ]);

      setSettings(savedSettings);
      setLogs(history);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load notification settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateSetting = <K extends keyof ChannelNotificationSettings>(
    key: K,
    value: ChannelNotificationSettings[K],
  ) => {
    setSettings((current) =>
      current ? { ...current, [key]: value } : current,
    );
  };

  const saveChanges = async () => {
    if (!settings) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await saveNotificationSettings({
        email_enabled: settings.email_enabled,
        email_recipients: settings.email_recipients,
        whatsapp_enabled: settings.whatsapp_enabled,
        whatsapp_recipients: settings.whatsapp_recipients,
        module_alerts: settings.module_alerts,
      });

      setMessage("Notification settings saved successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-500">
        Loading notification settings...
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="p-5">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || "Notification settings could not be loaded."}
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const recipientText = (values: string[]) => values.join("\n");

  const parseRecipients = (value: string) =>
    Array.from(
      new Set(
        value
          .split(/[\n,;]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );

  return (
    <section className="space-y-6 p-4 sm:p-5 md:p-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Notification Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Configure CRM email, WhatsApp and notification history.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              Email Notifications
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Send CRM alerts to the configured email addresses.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.email_enabled}
            onChange={(e) => updateSetting("email_enabled", e.target.checked)}
            className="h-5 w-5 accent-green-600"
          />
        </div>

        <label className="mt-4 block text-sm font-medium text-slate-700">
          Email recipients
        </label>
        <textarea
          rows={3}
          value={recipientText(settings.email_recipients)}
          onChange={(e) =>
            updateSetting("email_recipients", parseRecipients(e.target.value))
          }
          placeholder="info@bharatrath.com"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-green-500"
        />
        <p className="mt-1 text-xs text-slate-400">
          Enter one email address per line.
        </p>
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Email delivery is not active yet. Notifications are currently stored
          in the CRM queue until the email provider is configured.
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              WhatsApp Notifications
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              All configured team numbers will receive enabled alerts after
              official WhatsApp API setup.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.whatsapp_enabled}
            onChange={(e) =>
              updateSetting("whatsapp_enabled", e.target.checked)
            }
            className="h-5 w-5 accent-green-600"
          />
        </div>

        <label className="mt-4 block text-sm font-medium text-slate-700">
          Team WhatsApp numbers
        </label>
        <textarea
          rows={4}
          value={recipientText(settings.whatsapp_recipients)}
          onChange={(e) =>
            updateSetting(
              "whatsapp_recipients",
              parseRecipients(e.target.value),
            )
          }
          placeholder="+91XXXXXXXXXX"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-green-500"
        />
        <p className="mt-1 text-xs text-slate-400">
          Use international format, one number per line.
        </p>

        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          WhatsApp sending is not active until the official API and approved
          message templates are configured. Enabling this option only saves your
          preference.
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="font-semibold text-slate-900">Module-wise Alerts</h3>
        <p className="mt-1 text-xs text-slate-500">
          Choose which CRM modules can generate notifications.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {MODULES.map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-3"
            >
              <span className="text-sm font-medium text-slate-700">
                {label}
              </span>
              <input
                type="checkbox"
                checked={settings.module_alerts?.[key] ?? true}
                onChange={(e) =>
                  updateSetting("module_alerts", {
                    ...settings.module_alerts,
                    [key]: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-green-600"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={() => void saveChanges()}
          disabled={saving}
          className="w-full rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60 sm:w-auto"
        >
          {saving ? "Saving..." : "Save Notification Settings"}
        </button>
      </div>

      <div className="border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              Notification History
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Latest 100 notification attempts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-[720px] w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["Date", "Module", "Channel", "Recipient", "Status"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="px-3 py-3 text-left font-semibold text-slate-600"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-8 text-center text-slate-500"
                  >
                    No notification history available yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                      {new Date(log.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3">{log.module}</td>
                    <td className="px-3 py-3 capitalize">{log.channel}</td>
                    <td className="px-3 py-3">{log.recipient}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
