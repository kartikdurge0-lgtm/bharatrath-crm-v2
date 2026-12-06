import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";

type ServiceStatus = "Active" | "Inactive";

type ServiceCategory =
  | "Website"
  | "App"
  | "Digital Marketing"
  | "Domain & Hosting"
  | "AMC"
  | "Software"
  | "Other";

type BillingType = "One Time" | "Monthly" | "Yearly" | "As Required";

type Service = {
  id: number;
  service_code: string;
  name: string;
  category: ServiceCategory | null;
  description: string | null;
  default_price: number | null;
  billing_type: BillingType;
  renewal_interval_months: number | null;
  sac_code: string | null;
  gst_percent: number | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

const renewalOptions = [
  { value: "0", label: "No Renewal" },
  { value: "1", label: "1 Month" },
  { value: "3", label: "3 Months" },
  { value: "6", label: "6 Months" },
  { value: "12", label: "1 Year" },
  { value: "24", label: "2 Years" },
];

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100";

const labelClass = "mb-2 block text-sm font-medium text-gray-700";

export default function EditService() {
  const navigate = useNavigate();
  const { serviceId } = useParams<{ serviceId: string }>();

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    service_name: "",
    category: "" as ServiceCategory | "",
    description: "",
    default_price: "",
    billing_type: "One Time" as BillingType,
    renewal_interval_months: "0",
    custom_renewal_months: "",
    sac_code: "",
    gst_percent: "18",
    status: "Active" as ServiceStatus,
    notes: "",
  });

  const loadService = useCallback(async () => {
    if (!serviceId) {
      setService(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("service_code", serviceId)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        setService(null);
        return;
      }

      const loadedService = data as Service;
      setService(loadedService);

      const renewalMonths = Number(loadedService.renewal_interval_months ?? 0);

      const standardOption = renewalOptions.some(
        (option) => Number(option.value) === renewalMonths,
      );

      setForm({
        service_name: loadedService.name || "",
        category: loadedService.category || "",
        description: loadedService.description || "",
        default_price:
          loadedService.default_price !== null
            ? String(loadedService.default_price)
            : "",
        billing_type: loadedService.billing_type || "One Time",
        renewal_interval_months: standardOption
          ? String(renewalMonths)
          : "custom",
        custom_renewal_months:
          renewalMonths > 0 && !standardOption ? String(renewalMonths) : "",
        sac_code: loadedService.sac_code || "",
        gst_percent:
          loadedService.gst_percent !== null
            ? String(loadedService.gst_percent)
            : "18",
        status: loadedService.is_active ? "Active" : "Inactive",
        notes: loadedService.notes || "",
      });
    } catch (error) {
      console.error("Service load error:", error);
      window.alert(
        error instanceof Error ? error.message : "Unable to load service.",
      );
      setService(null);
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    loadService();
  }, [loadService]);

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  async function handleSubmit() {
    if (!service || saving) return;

    if (!form.service_name.trim()) {
      window.alert("Please enter the service name.");
      return;
    }

    if (!form.category) {
      window.alert("Please select a category.");
      return;
    }

    if (!form.default_price.trim()) {
      window.alert("Please enter the default price.");
      return;
    }

    const price = Number(form.default_price);

    if (!Number.isFinite(price) || price < 0) {
      window.alert("Please enter a valid default price.");
      return;
    }

    const gst = Number(form.gst_percent);

    if (![0, 5, 12, 18, 28].includes(gst)) {
      window.alert("Please select a valid GST percentage.");
      return;
    }

    let renewalMonths = 0;

    if (form.renewal_interval_months === "custom") {
      const customMonths = Number(form.custom_renewal_months);

      if (
        !form.custom_renewal_months.trim() ||
        !Number.isInteger(customMonths) ||
        customMonths < 1
      ) {
        window.alert("Please enter a valid custom renewal interval in months.");
        return;
      }

      renewalMonths = customMonths;
    } else {
      renewalMonths = Number(form.renewal_interval_months);

      if (!Number.isInteger(renewalMonths) || renewalMonths < 0) {
        window.alert("Please select a valid renewal interval.");
        return;
      }
    }

    setSaving(true);

    try {
      const { data, error } = await supabase
        .from("services")
        .update({
          name: form.service_name.trim(),
          category: form.category,
          description: form.description.trim() || null,
          default_price: price,
          billing_type: form.billing_type,
          renewal_interval_months: renewalMonths,
          sac_code: form.sac_code.trim() || null,
          gst_percent: gst,
          is_active: form.status === "Active",
          notes: form.notes.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("service_code", service.service_code)
        .select("*")
        .single();

      if (error) throw error;
      if (!data) throw new Error("Service could not be updated.");

      setService(data as Service);
      window.alert("Service updated successfully.");

      navigate(`/services/${service.service_code}`);
    } catch (error) {
      console.error("Service update error:", error);
      window.alert(
        error instanceof Error ? error.message : "Unable to update service.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-green-600" />
        <p className="text-sm text-gray-500">Loading service...</p>
      </div>
    );
  }

  if (!service) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Service Not Found
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            The requested service could not be found.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/services")}
          className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
        >
          Back to Services
        </button>
      </div>
    );
  }

  const displayServiceId = service.service_code;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Edit Service</h2>
          <p className="mt-1 text-sm text-gray-500">
            Service ID: {displayServiceId}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/services/${displayServiceId}`)}
          className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          ← Back
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-6 py-5">
          <h3 className="text-lg font-semibold text-gray-900">
            Service Information
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Update the service details below.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-2">
          <div>
            <label className={labelClass}>Service Name *</label>
            <input
              type="text"
              value={form.service_name}
              onChange={(e) => updateField("service_name", e.target.value)}
              placeholder="e.g. Website Development"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Category *</label>
            <select
              value={form.category}
              onChange={(e) => updateField("category", e.target.value)}
              className={inputClass}
            >
              <option value="">Select category</option>
              <option value="Website">Website</option>
              <option value="App">App</option>
              <option value="Digital Marketing">Digital Marketing</option>
              <option value="Domain & Hosting">Domain & Hosting</option>
              <option value="AMC">AMC</option>
              <option value="Software">Software</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Default Price *</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                ₹
              </span>
              <input
                type="number"
                min="0"
                value={form.default_price}
                onChange={(e) => updateField("default_price", e.target.value)}
                placeholder="0"
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Billing Type *</label>
            <select
              value={form.billing_type}
              onChange={(e) => updateField("billing_type", e.target.value)}
              className={inputClass}
            >
              <option value="One Time">One Time</option>
              <option value="Monthly">Monthly</option>
              <option value="Yearly">Yearly</option>
              <option value="As Required">As Required</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Renewal Interval</label>
            <select
              value={form.renewal_interval_months}
              onChange={(e) =>
                updateField("renewal_interval_months", e.target.value)
              }
              className={inputClass}
            >
              {renewalOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              <option value="custom">Custom</option>
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Default renewal cycle when this service is assigned to a client.
            </p>
          </div>

          {form.renewal_interval_months === "custom" && (
            <div>
              <label className={labelClass}>Custom Interval (Months) *</label>
              <input
                type="number"
                min="1"
                step="1"
                value={form.custom_renewal_months}
                onChange={(e) =>
                  updateField("custom_renewal_months", e.target.value)
                }
                placeholder="e.g. 9"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label className={labelClass}>SAC Code</label>
            <input
              type="text"
              value={form.sac_code}
              onChange={(e) => updateField("sac_code", e.target.value)}
              placeholder="e.g. 998314"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>GST (%)</label>
            <select
              value={form.gst_percent}
              onChange={(e) => updateField("gst_percent", e.target.value)}
              className={inputClass}
            >
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              rows={4}
              placeholder="Describe the service..."
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Status</label>
            <select
              value={form.status}
              onChange={(e) => updateField("status", e.target.value)}
              className={inputClass}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              rows={3}
              placeholder="Add internal notes..."
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-gray-200 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate(`/services/${displayServiceId}`)}
            disabled={saving}
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="rounded-lg bg-green-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
