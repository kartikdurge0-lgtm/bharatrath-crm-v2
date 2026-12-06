import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type {
  BillingType,
  GSTPercent,
  Service,
  ServiceCategory,
} from "../data/serviceStore";

type RenewalOption = "0" | "1" | "3" | "6" | "12" | "24" | "custom";

export default function AddService() {
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    service_name: "",
    category: "" as ServiceCategory | "",
    description: "",
    default_price: "",
    billing_type: "One Time" as BillingType,
    renewal_interval_months: "0" as RenewalOption,
    custom_renewal_months: "",
    sac_code: "",
    gst_percent: "18" as string,
    status: "Active" as Service["status"],
    notes: "",
  });

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleSubmit = async () => {
    if (saving) return;

    // Validation
    if (!form.service_name.trim()) {
      window.alert("Please enter the service name.");
      return;
    }

    if (!form.category) {
      window.alert("Please select a category.");
      return;
    }

    if (!form.billing_type) {
      window.alert("Please select a billing type.");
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

    const gst = Number(form.gst_percent) as GSTPercent;

    if (![0, 5, 12, 18, 28].includes(gst)) {
      window.alert("Please select a valid GST percentage.");
      return;
    }

    // Renewal Interval
    const renewalMonths =
      form.renewal_interval_months === "custom"
        ? Number(form.custom_renewal_months)
        : Number(form.renewal_interval_months);

    if (
      !Number.isInteger(renewalMonths) ||
      renewalMonths < 0 ||
      (form.renewal_interval_months === "custom" && renewalMonths < 1)
    ) {
      window.alert("Please enter a valid renewal interval in months.");
      return;
    }

    setSaving(true);

    try {
      // Generate Service Code
      const { data: existingServices, error: fetchError } = await supabase
        .from("services")
        .select("service_code");

      if (fetchError) {
        console.error("Failed to check service codes:", fetchError);
        window.alert("Unable to create service. Please try again.");
        return;
      }

      let maxNumber = 0;

      (existingServices || []).forEach((service) => {
        const match = String(service.service_code || "").match(/^SRV-(\d+)$/);

        if (match) {
          const number = Number(match[1]);

          if (number > maxNumber) {
            maxNumber = number;
          }
        }
      });

      const serviceCode = `SRV-${String(maxNumber + 1).padStart(3, "0")}`;

      // Save to Supabase
      const { data, error } = await supabase
        .from("services")
        .insert({
          service_code: serviceCode,
          name: form.service_name.trim(),
          category: form.category,
          description: form.description.trim() || null,
          default_price: price,
          billing_type: form.billing_type,
          renewal_interval_months: renewalMonths,
          sac_code: form.sac_code.trim() || null,
          gst_percent: gst,
          notes: form.notes.trim() || null,
          is_active: form.status === "Active",
        })
        .select()
        .single();

      if (error) {
        console.error("Failed to add service:", error);
        window.alert(error.message);
        return;
      }

      const newService: Service = {
        id: data.service_code,
        service_name: data.name,
        category: data.category || "",
        description: data.description || "",
        default_price: Number(data.default_price || 0),
        billing_type: data.billing_type,
        renewal_interval_months: Number(data.renewal_interval_months ?? 0),
        sac_code: data.sac_code || "",
        gst_percent: Number(data.gst_percent || 0) as GSTPercent,
        status: data.is_active ? "Active" : "Inactive",
        notes: data.notes || "",
        createdAt: data.created_at
          ? data.created_at.substring(0, 10)
          : new Date().toISOString().substring(0, 10),
        updatedAt: data.updated_at || undefined,
      };

      console.log("Service created in Supabase:", newService);

      window.alert("Service added successfully.");

      navigate(`/services/${newService.id}`);
    } catch (error) {
      console.error("Unexpected service creation error:", error);
      window.alert("Something went wrong while creating the service.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Add Service</h2>

          <p className="mt-1 text-sm text-gray-500">
            Add a new service to your service catalogue
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/services")}
          className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          ← Back to Services
        </button>
      </div>

      {/* Form Card */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {/* Card Header */}
        <div className="border-b border-gray-200 px-6 py-5">
          <h3 className="text-lg font-semibold text-gray-900">
            Service Information
          </h3>

          <p className="mt-1 text-sm text-gray-500">
            Enter the service details below.
          </p>
        </div>

        {/* Form */}
        <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-2">
          {/* Service Name */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Service Name *
            </label>

            <input
              type="text"
              value={form.service_name}
              onChange={(e) => updateField("service_name", e.target.value)}
              placeholder="e.g. Website Development"
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>

          {/* Category */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Category *
            </label>

            <select
              value={form.category}
              onChange={(e) => updateField("category", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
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

          {/* Default Price */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Default Price *
            </label>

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
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pl-9 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          {/* Billing Type */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Billing Type *
            </label>

            <select
              value={form.billing_type}
              onChange={(e) => updateField("billing_type", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="One Time">One Time</option>
              <option value="Monthly">Monthly</option>
              <option value="Yearly">Yearly</option>
              <option value="As Required">As Required</option>
            </select>
          </div>

          {/* Renewal Interval */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Renewal Interval
            </label>

            <select
              value={form.renewal_interval_months}
              onChange={(e) =>
                updateField("renewal_interval_months", e.target.value)
              }
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="0">No Renewal</option>
              <option value="1">1 Month</option>
              <option value="3">3 Months</option>
              <option value="6">6 Months</option>
              <option value="12">1 Year</option>
              <option value="24">2 Years</option>
              <option value="custom">Custom</option>
            </select>

            <p className="mt-1 text-xs text-gray-500">
              Default renewal cycle for this service.
            </p>
          </div>

          {/* Custom Renewal Months */}
          {form.renewal_interval_months === "custom" && (
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Custom Interval (Months) *
              </label>

              <input
                type="number"
                min="1"
                step="1"
                value={form.custom_renewal_months}
                onChange={(e) =>
                  updateField("custom_renewal_months", e.target.value)
                }
                placeholder="e.g. 18"
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </div>
          )}

          {/* SAC Code */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              SAC Code
            </label>

            <input
              type="text"
              value={form.sac_code}
              onChange={(e) => updateField("sac_code", e.target.value)}
              placeholder="e.g. 998314"
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>

          {/* GST */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              GST (%)
            </label>

            <select
              value={form.gst_percent}
              onChange={(e) => updateField("gst_percent", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="0">0%</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>

          {/* Description */}
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Description
            </label>

            <textarea
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              rows={4}
              placeholder="Describe the service..."
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>

          {/* Status */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Status
            </label>

            <select
              value={form.status}
              onChange={(e) => updateField("status", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          {/* Notes */}
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Notes
            </label>

            <textarea
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              rows={3}
              placeholder="Add internal notes..."
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-gray-200 px-6 py-4">
          <button
            type="button"
            onClick={() => navigate("/services")}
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
            {saving ? "Saving..." : "Save Service"}
          </button>
        </div>
      </div>
    </div>
  );
}
