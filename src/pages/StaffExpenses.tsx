import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

type Expense = {
  id: string;
  expense_date: string;
  expense_month: string;
  staff_user_id: string | null;
  staff_name: string;
  store_office: string;
  category: string;
  description: string;
  amount: number;
  bill_number: string | null;
  payment_mode: string;
  receipt_path: string | null;
  status: string;
  rejection_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

type StaffMember = {
  id: number;
  name: string;
};

type ExpensePayment = {
  id: string;
  expense_id: string;
  batch_id: string | null;
  payment_date: string;
  amount: number;
  payment_method: string;
  transaction_reference: string | null;
  payment_type: "Payment" | "Reversal";
  reversal_of_payment_id: string | null;
  reversal_reason: string | null;
  created_at: string;
};

type ReimbursementBatch = {
  id: string;
  batch_number: string;
  payment_date: string;
  total_amount: number;
  bank_transaction_reference: string | null;
  payment_month: string;
  status: string;
  created_at: string;
};

const categories = [
  "Software Subscription",
  "Mobile/Internet Recharge",
  "Travel",
  "Food & Beverages",
  "Office Supplies",
  "Laptop/IT Repair",
  "Hardware/Maintenance",
  "Other",
];

const staffPaymentModes = [
  "Cash",
  "UPI",
  "Debit/Credit Card",
  "Personal Bank Transfer",
];

const reimbursementPaymentModes = [
  "Bank Transfer",
  "NEFT",
  "IMPS",
  "UPI",
  "Cash",
  "Other",
];

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const currentMonth = () => today().slice(0, 7);

const getExpenseMonth = (date: string) => `${date.slice(0, 7)}-01`;

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN");

const formatAmount = (amount: number) =>
  Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getStatusClass = (status: string) => {
  switch (status) {
    case "Approved":
      return "bg-green-50 text-green-700";
    case "Rejected":
      return "bg-red-50 text-red-700";
    case "Partially Paid":
      return "bg-blue-50 text-blue-700";
    case "Paid":
      return "bg-emerald-50 text-emerald-700";
    default:
      return "bg-yellow-50 text-yellow-700";
  }
};

export default function StaffExpenses() {
  const { profile } = useAuth();

  const isAccountsOrAdmin =
    profile?.role === "Administrator" || profile?.role === "Accounts";
  const canManageOwnExpenses =
    !isAccountsOrAdmin && profile?.can_access_staff_expenses === true;

  const [showForm, setShowForm] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [showReimbursement, setShowReimbursement] = useState(false);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<ExpensePayment[]>([]);
  const [batches, setBatches] = useState<ReimbursementBatch[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [reversingPaymentId, setReversingPaymentId] = useState<string | null>(
    null,
  );

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({});
  const [selectedExpenses, setSelectedExpenses] = useState<
    Record<string, boolean>
  >({});
  const [allocationAmounts, setAllocationAmounts] = useState<
    Record<string, string>
  >({});

  const [paymentForm, setPaymentForm] = useState({
    paymentDate: today(),
    paymentMonth: currentMonth(),
    paymentMethod: "Bank Transfer",
    transactionReference: "",
  });

  const [form, setForm] = useState({
    expenseDate: today(),
    staffName: isAccountsOrAdmin ? "" : profile?.full_name || "",
    storeOffice: "",
    category: "",
    description: "",
    amount: "",
    billNumber: "",
    paymentMode: "",
    receipt: null as File | null,
  });

  const updateField = (field: string, value: string | File | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const getPaidAmount = useCallback(
    (expenseId: string) => {
      return payments
        .filter((payment) => payment.expense_id === expenseId)
        .reduce((total, payment) => {
          return (
            total +
            (payment.payment_type === "Reversal"
              ? -Number(payment.amount)
              : Number(payment.amount))
          );
        }, 0);
    },
    [payments],
  );

  const getRemainingAmount = useCallback(
    (expense: Expense) => {
      return Math.max(0, Number(expense.amount) - getPaidAmount(expense.id));
    },
    [getPaidAmount],
  );

  const loadExpenses = useCallback(async () => {
    if (!profile?.id) return;

    setLoading(true);
    setError("");

    try {
      const { data, error: fetchError } = await supabase
        .from("staff_expenses")
        .select("*")
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (fetchError) throw fetchError;

      const records = (data || []) as Expense[];
      setExpenses(records);

      if (isAccountsOrAdmin) {
        const [paymentResult, batchResult] = await Promise.all([
          supabase
            .from("staff_expense_payments")
            .select("*")
            .order("payment_date", { ascending: false }),

          supabase
            .from("staff_reimbursement_batches")
            .select("*")
            .order("payment_date", { ascending: false }),
        ]);

        if (paymentResult.error) throw paymentResult.error;
        if (batchResult.error) throw batchResult.error;

        setPayments((paymentResult.data || []) as ExpensePayment[]);
        setBatches((batchResult.data || []) as ReimbursementBatch[]);
      } else {
        setPayments([]);
        setBatches([]);
      }

      const urls: Record<string, string> = {};

      await Promise.all(
        records.map(async (expense) => {
          if (!expense.receipt_path) return;

          const { data: signedData } = await supabase.storage
            .from("staff-expense-receipts")
            .createSignedUrl(expense.receipt_path, 300);

          if (signedData?.signedUrl) {
            urls[expense.id] = signedData.signedUrl;
          }
        }),
      );

      setReceiptUrls(urls);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Unable to load expenses: ${err.message}`
          : "Unable to load expenses.",
      );
    } finally {
      setLoading(false);
    }
  }, [profile?.id, isAccountsOrAdmin]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  // LOAD ACTIVE STAFF MEMBERS FOR ACCOUNTS / ADMIN EXPENSE ENTRY
  useEffect(() => {
    if (!isAccountsOrAdmin) {
      setStaffList([]);
      return;
    }

    let isMounted = true;

    const loadStaffList = async () => {
      setLoadingStaff(true);

      const { data, error: staffError } = await supabase
        .from("sales_persons")
        .select("id, name")
        .eq("type", "Staff")
        .eq("is_active", true)
        .order("name", { ascending: true });

      if (!isMounted) return;

      if (staffError) {
        setError(`Unable to load staff list: ${staffError.message}`);
        setStaffList([]);
      } else {
        setStaffList((data || []) as StaffMember[]);
      }

      setLoadingStaff(false);
    };

    loadStaffList();

    return () => {
      isMounted = false;
    };
  }, [isAccountsOrAdmin]);

  useEffect(() => {
    if (!isAccountsOrAdmin && profile?.full_name) {
      setForm((prev) => ({
        ...prev,
        staffName: profile.full_name || "",
      }));
    }
  }, [isAccountsOrAdmin, profile?.full_name]);

  const resetForm = () => {
    setEditingExpenseId(null);
    setForm({
      expenseDate: today(),
      staffName: isAccountsOrAdmin ? "" : profile?.full_name || "",
      storeOffice: "",
      category: "",
      description: "",
      amount: "",
      billNumber: "",
      paymentMode: "",
      receipt: null,
    });
  };

  const handleEditExpense = (expense: Expense) => {
    if (
      !profile?.id ||
      isAccountsOrAdmin ||
      expense.staff_user_id !== profile.id ||
      expense.status !== "Pending Approval"
    )
      return;

    setEditingExpenseId(expense.id);
    setForm({
      expenseDate: expense.expense_date,
      staffName: expense.staff_name,
      storeOffice: expense.store_office,
      category: expense.category,
      description: expense.description,
      amount: String(expense.amount),
      billNumber: expense.bill_number || "",
      paymentMode: expense.payment_mode,
      receipt: null,
    });
    setError("");
    setSuccess("");
    setShowReimbursement(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteExpense = async (expense: Expense) => {
    if (
      !profile?.id ||
      isAccountsOrAdmin ||
      expense.staff_user_id !== profile.id ||
      expense.status !== "Pending Approval"
    )
      return;

    if (
      !window.confirm(
        "Delete this pending expense? This action cannot be undone.",
      )
    )
      return;

    setProcessingId(expense.id);
    setError("");
    setSuccess("");

    try {
      const { data, error: deleteError } = await supabase
        .from("staff_expenses")
        .delete()
        .eq("id", expense.id)
        .eq("staff_user_id", profile.id)
        .eq("status", "Pending Approval")
        .select("id")
        .maybeSingle();

      if (deleteError) throw deleteError;
      if (!data)
        throw new Error(
          "Expense could not be deleted. It may no longer be pending approval.",
        );

      if (expense.receipt_path) {
        const { error: storageError } = await supabase.storage
          .from("staff-expense-receipts")
          .remove([expense.receipt_path]);
        if (storageError) {
          setError(
            `Expense deleted, but receipt cleanup failed: ${storageError.message}`,
          );
        }
      }

      setSuccess("Expense deleted successfully.");
      await loadExpenses();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Delete failed: ${err.message}`
          : "Unable to delete expense.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!profile?.id) {
      setError("Your login session is not available. Please log in again.");
      return;
    }

    if (editingExpenseId && !canManageOwnExpenses) {
      setError("You are not allowed to edit this expense.");
      return;
    }

    if (!form.staffName.trim()) {
      setError(
        isAccountsOrAdmin
          ? "Please select a staff member."
          : "Staff name is required.",
      );
      return;
    }

    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Please enter a valid expense amount.");
      return;
    }

    const file = form.receipt;
    if (file) {
      const allowedTypes = ["image/jpeg", "image/png", "application/pdf"];
      if (!allowedTypes.includes(file.type)) {
        setError("Only JPG, PNG or PDF receipts are allowed.");
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setError("Receipt file size must not exceed 2 MB.");
        return;
      }
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    let uploadedPath: string | null = null;

    try {
      const existingExpense = editingExpenseId
        ? expenses.find((item) => item.id === editingExpenseId)
        : undefined;

      if (
        editingExpenseId &&
        (!existingExpense ||
          existingExpense.status !== "Pending Approval" ||
          existingExpense.staff_user_id !== profile.id)
      ) {
        throw new Error(
          "This expense is no longer editable. Please refresh the page.",
        );
      }

      if (file) {
        const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const filePath = `${profile.id}/${crypto.randomUUID()}-${safeFileName}`;
        const { error: uploadError } = await supabase.storage
          .from("staff-expense-receipts")
          .upload(filePath, file, { contentType: file.type, upsert: false });
        if (uploadError)
          throw new Error(`Receipt upload failed: ${uploadError.message}`);
        uploadedPath = filePath;
      }

      const expensePayload = {
        expense_date: form.expenseDate,
        expense_month: getExpenseMonth(form.expenseDate),
        staff_user_id: editingExpenseId
          ? existingExpense!.staff_user_id
          : isAccountsOrAdmin
            ? null
            : profile.id,
        staff_name: form.staffName.trim(),
        created_by: profile.id,
        store_office: form.storeOffice.trim(),
        category: form.category,
        description: form.description.trim(),
        amount,
        bill_number: form.billNumber.trim() || null,
        payment_mode: form.paymentMode,
        receipt_path: uploadedPath || existingExpense?.receipt_path || null,
        status: "Pending Approval",
      };

      if (editingExpenseId) {
        const { data, error: updateError } = await supabase
          .from("staff_expenses")
          .update(expensePayload)
          .eq("id", editingExpenseId)
          .eq("staff_user_id", profile.id)
          .eq("status", "Pending Approval")
          .select("id")
          .maybeSingle();
        if (updateError)
          throw new Error(`Expense update failed: ${updateError.message}`);
        if (!data)
          throw new Error(
            "Expense was not updated. It may no longer be pending approval.",
          );

        if (uploadedPath && existingExpense?.receipt_path) {
          await supabase.storage
            .from("staff-expense-receipts")
            .remove([existingExpense.receipt_path]);
        }
        setSuccess("Expense updated successfully.");
      } else {
        const { error: insertError } = await supabase
          .from("staff_expenses")
          .insert(expensePayload);
        if (insertError)
          throw new Error(`Expense save failed: ${insertError.message}`);
        setSuccess("Expense submitted successfully.");
      }

      resetForm();
      setShowForm(false);
      await loadExpenses();
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage
          .from("staff-expense-receipts")
          .remove([uploadedPath]);
      }
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while saving the expense.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // APPROVE EXPENSE
  const handleApprove = async (expense: Expense) => {
    if (!profile?.id || !isAccountsOrAdmin) return;

    const confirmed = window.confirm(
      `Approve expense of ₹${formatAmount(expense.amount)} for ${expense.staff_name}?`,
    );

    if (!confirmed) return;

    setProcessingId(expense.id);
    setError("");
    setSuccess("");

    try {
      const { data, error: updateError } = await supabase
        .from("staff_expenses")
        .update({
          status: "Approved",
          approved_by: profile.id,
          approved_at: new Date().toISOString(),
          rejection_reason: null,
        })
        .eq("id", expense.id)
        .eq("status", "Pending Approval")
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;

      if (!data) {
        throw new Error(
          "This expense is no longer pending. Please refresh the page.",
        );
      }

      setSuccess("Expense approved successfully.");
      await loadExpenses();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Approval failed: ${err.message}`
          : "Unable to approve expense.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  // REJECT EXPENSE
  const handleReject = async (expense: Expense) => {
    if (!profile?.id || !isAccountsOrAdmin) return;

    const reason = window.prompt(
      `Enter rejection reason for ${expense.staff_name}'s expense:`,
    );

    if (!reason || !reason.trim()) return;

    setProcessingId(expense.id);
    setError("");
    setSuccess("");

    try {
      const { data, error: updateError } = await supabase
        .from("staff_expenses")
        .update({
          status: "Rejected",
          approved_by: profile.id,
          approved_at: new Date().toISOString(),
          rejection_reason: reason.trim(),
        })
        .eq("id", expense.id)
        .eq("status", "Pending Approval")
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;

      if (!data) {
        throw new Error(
          "This expense is no longer pending. Please refresh the page.",
        );
      }

      setSuccess("Expense rejected successfully.");
      await loadExpenses();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Rejection failed: ${err.message}`
          : "Unable to reject expense.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  // SELECT / DESELECT EXPENSE FOR REIMBURSEMENT
  const toggleExpenseSelection = (expense: Expense) => {
    setSelectedExpenses((prev) => {
      const next = { ...prev };
      const isSelected = Boolean(next[expense.id]);

      if (isSelected) {
        delete next[expense.id];
      } else {
        next[expense.id] = true;
      }

      return next;
    });

    setAllocationAmounts((prev) => {
      const next = { ...prev };

      if (selectedExpenses[expense.id]) {
        delete next[expense.id];
      } else {
        next[expense.id] = getRemainingAmount(expense).toFixed(2);
      }

      return next;
    });
  };

  const selectedTotal = useMemo(() => {
    return Object.entries(selectedExpenses).reduce(
      (total, [expenseId, selected]) => {
        if (!selected) return total;
        return total + Number(allocationAmounts[expenseId] || 0);
      },
      0,
    );
  }, [selectedExpenses, allocationAmounts]);

  const eligibleExpenses = useMemo(() => {
    return expenses.filter(
      (expense) =>
        ["Approved", "Partially Paid"].includes(expense.status) &&
        getRemainingAmount(expense) > 0,
    );
  }, [expenses, getRemainingAmount]);

  // RECORD REIMBURSEMENT BATCH
  const handleRecordReimbursement = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (!profile?.id || !isAccountsOrAdmin) return;

    const allocations = Object.entries(selectedExpenses)
      .filter(([, selected]) => selected)
      .map(([expenseId]) => ({
        expense_id: expenseId,
        amount: Number(allocationAmounts[expenseId] || 0),
      }));

    if (allocations.length === 0) {
      setError("Please select at least one expense.");
      return;
    }

    for (const allocation of allocations) {
      const expense = expenses.find(
        (item) => item.id === allocation.expense_id,
      );

      if (
        !expense ||
        !Number.isFinite(allocation.amount) ||
        allocation.amount <= 0 ||
        allocation.amount > getRemainingAmount(expense)
      ) {
        setError("Please check the allocation amounts and remaining balances.");
        return;
      }
    }

    if (!paymentForm.paymentDate || !paymentForm.paymentMonth) {
      setError("Please enter payment date and reimbursement month.");
      return;
    }

    const confirmed = window.confirm(
      `Record reimbursement of ₹${formatAmount(selectedTotal)} for ${allocations.length} expense(s)?`,
    );

    if (!confirmed) return;

    setRecordingPayment(true);
    setError("");
    setSuccess("");

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "record_staff_reimbursement_batch",
        {
          p_payment_date: paymentForm.paymentDate,
          p_payment_month: `${paymentForm.paymentMonth}-01`,
          p_payment_method: paymentForm.paymentMethod,
          p_bank_transaction_reference:
            paymentForm.transactionReference.trim() || null,
          p_allocations: allocations,
        },
      );

      if (rpcError) throw rpcError;

      setSuccess(`Reimbursement recorded successfully. Batch ID: ${data}`);

      setSelectedExpenses({});
      setAllocationAmounts({});
      setPaymentForm({
        paymentDate: today(),
        paymentMonth: currentMonth(),
        paymentMethod: "Bank Transfer",
        transactionReference: "",
      });

      setShowReimbursement(false);

      await loadExpenses();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Reimbursement failed: ${err.message}`
          : "Unable to record reimbursement.",
      );
    } finally {
      setRecordingPayment(false);
    }
  };
  // REVERSE REIMBURSEMENT — ADMIN ONLY
  const handleReversePayment = async (payment: ExpensePayment) => {
    if (profile?.role !== "Administrator") return;

    if (payment.payment_type !== "Payment") return;

    const alreadyReversed = payments.some(
      (item) =>
        item.payment_type === "Reversal" &&
        item.reversal_of_payment_id === payment.id,
    );

    if (alreadyReversed) {
      setError("This payment has already been reversed.");
      return;
    }

    const reason = window.prompt("Enter reversal reason:");

    if (!reason?.trim()) return;

    const reversalDate = window.prompt(
      "Enter reversal date (YYYY-MM-DD):",
      today(),
    );

    if (!reversalDate?.trim()) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(reversalDate)) {
      setError("Please enter date in YYYY-MM-DD format.");
      return;
    }

    if (
      !window.confirm(`Confirm reversal of ₹${formatAmount(payment.amount)}?`)
    ) {
      return;
    }

    setReversingPaymentId(payment.id);
    setError("");
    setSuccess("");

    try {
      const { error: rpcError } = await supabase.rpc(
        "reverse_staff_expense_payment",
        {
          p_payment_id: payment.id,
          p_reversal_date: reversalDate,
          p_reason: reason.trim(),
        },
      );

      if (rpcError) throw rpcError;

      setSuccess("Payment reversed successfully.");
      await loadExpenses();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Reversal failed: ${err.message}`
          : "Unable to reverse payment.",
      );
    } finally {
      setReversingPaymentId(null);
    }
  };
  const totalOutstanding = useMemo(() => {
    return eligibleExpenses.reduce(
      (total, expense) => total + getRemainingAmount(expense),
      0,
    );
  }, [eligibleExpenses, getRemainingAmount]);

  const totalPaid = useMemo(() => {
    return payments.reduce((total, payment) => {
      return (
        total +
        (payment.payment_type === "Reversal"
          ? -Number(payment.amount)
          : Number(payment.amount))
      );
    }, 0);
  }, [payments]);

  // REPORT FILTERS — ADMIN / ACCOUNTS ONLY
  const [reportType, setReportType] = useState<
    "ledger" | "transactions" | "summary"
  >("ledger");
  const [reportMonth, setReportMonth] = useState(currentMonth());
  const [reportStaff, setReportStaff] = useState("all");

  const getReportData = () => {
    const monthExpenses = expenses.filter((expense) =>
      expense.expense_date.startsWith(reportMonth),
    );
    const filteredExpenses = monthExpenses.filter(
      (expense) => reportStaff === "all" || expense.staff_name === reportStaff,
    );
    const filteredPayments = payments.filter((payment) => {
      if (!payment.payment_date.startsWith(reportMonth)) return false;
      const linkedExpense = expenses.find(
        (item) => item.id === payment.expense_id,
      );
      return (
        Boolean(linkedExpense) &&
        (reportStaff === "all" || linkedExpense?.staff_name === reportStaff)
      );
    });

    if (reportType === "ledger") {
      return {
        title: "Staff Expense Ledger",
        headers: [
          "Expense Date",
          "Staff Name",
          "Store / Office",
          "Category",
          "Description",
          "Bill Number",
          "Expense Amount (INR)",
          "Status",
          "Approved Date",
          "Rejection Reason",
        ],
        rows: filteredExpenses.map((expense) => [
          formatDate(expense.expense_date),
          expense.staff_name,
          expense.store_office,
          expense.category,
          expense.description,
          expense.bill_number || "",
          Number(expense.amount).toFixed(2),
          expense.status,
          expense.approved_at
            ? new Date(expense.approved_at).toLocaleDateString("en-IN")
            : "",
          expense.rejection_reason || "",
        ]),
      };
    }

    if (reportType === "transactions") {
      return {
        title: "Reimbursement Transaction Report",
        headers: [
          "Payment Date",
          "Staff Name",
          "Expense Description",
          "Payment Type",
          "Payment Method",
          "Transaction Reference",
          "Amount (INR)",
          "Reversal Reason",
        ],
        rows: filteredPayments.map((payment) => {
          const expense = expenses.find(
            (item) => item.id === payment.expense_id,
          );
          return [
            formatDate(payment.payment_date),
            expense?.staff_name || "",
            expense?.description || "",
            payment.payment_type,
            payment.payment_method,
            payment.transaction_reference || "",
            Number(payment.amount).toFixed(2),
            payment.reversal_reason || "",
          ];
        }),
      };
    }

    const approved = filteredExpenses.filter((item) =>
      ["Approved", "Partially Paid", "Paid"].includes(item.status),
    );
    const rejected = filteredExpenses.filter(
      (item) => item.status === "Rejected",
    );
    const reimbursed = filteredPayments.reduce(
      (sum, payment) =>
        sum +
        (payment.payment_type === "Reversal"
          ? -Number(payment.amount)
          : Number(payment.amount)),
      0,
    );
    const expenseTotal = filteredExpenses.reduce(
      (sum, item) => sum + Number(item.amount),
      0,
    );
    const paidByExpense = new Map<string, number>();
    filteredPayments.forEach((payment) =>
      paidByExpense.set(
        payment.expense_id,
        (paidByExpense.get(payment.expense_id) || 0) +
          (payment.payment_type === "Reversal"
            ? -Number(payment.amount)
            : Number(payment.amount)),
      ),
    );
    const outstanding = approved.reduce(
      (sum, item) =>
        sum +
        Math.max(0, Number(item.amount) - (paidByExpense.get(item.id) || 0)),
      0,
    );
    const categoryTotals = new Map<string, number>();
    filteredExpenses.forEach((item) =>
      categoryTotals.set(
        item.category,
        (categoryTotals.get(item.category) || 0) + Number(item.amount),
      ),
    );
    const staffTotals = new Map<string, number>();
    filteredExpenses.forEach((item) =>
      staffTotals.set(
        item.staff_name,
        (staffTotals.get(item.staff_name) || 0) + Number(item.amount),
      ),
    );
    const rows: string[][] = [
      ["Total Expenses", filteredExpenses.length.toString()],
      ["Expense Amount Total (INR)", expenseTotal.toFixed(2)],
      ["Approved / Partially Paid / Paid", approved.length.toString()],
      ["Rejected", rejected.length.toString()],
      ["Net Reimbursed (INR)", reimbursed.toFixed(2)],
      ["Outstanding Approved Amount (INR)", outstanding.toFixed(2)],
      ["", ""],
      ["Category-wise Expense", "Amount (INR)"],
      ...Array.from(categoryTotals.entries()).map(([name, amount]) => [
        name,
        amount.toFixed(2),
      ]),
      ["", ""],
      ["Staff-wise Expense", "Amount (INR)"],
      ...Array.from(staffTotals.entries()).map(([name, amount]) => [
        name,
        amount.toFixed(2),
      ]),
    ];
    return {
      title: "Monthly Staff Expense Summary",
      headers: ["Particulars", "Value"],
      rows,
    };
  };

  const escapeReportHtml = (value: string) => {
    const replacements: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return value.replace(/[&<>"']/g, (char) => replacements[char] || char);
  };

  const downloadReportPdf = () => {
    if (!isAccountsOrAdmin) return;
    const report = getReportData();
    const popup = window.open("", "_blank", "width=1100,height=800");
    if (!popup) {
      setError("Please allow pop-ups to print or save the PDF report.");
      return;
    }
    const tableHead = report.headers
      .map((header) => `<th>${escapeReportHtml(header)}</th>`)
      .join("");
    const tableRows = report.rows
      .map(
        (row) =>
          `<tr>${row.map((cell) => `<td>${escapeReportHtml(String(cell ?? ""))}</td>`).join("")}</tr>`,
      )
      .join("");
    popup.document.write(
      `<!doctype html><html><head><title>${escapeReportHtml(report.title)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#172033}h1{font-size:20px;margin-bottom:4px}.meta{color:#555;font-size:12px;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left;vertical-align:top}th{background:#eef2f7}tr:nth-child(even){background:#f8fafc}@media print{button{display:none}}</style></head><body><h1>${escapeReportHtml(report.title)}</h1><div class="meta">Bharatrath | Month: ${escapeReportHtml(reportMonth)} | Staff: ${escapeReportHtml(reportStaff === "all" ? "All Staff" : reportStaff)}</div><table><thead><tr>${tableHead}</tr></thead><tbody>${tableRows || `<tr><td colspan="${report.headers.length}">No records found for selected filters.</td></tr>`}</tbody></table><script>window.onload=function(){window.print();};<\/script></body></html>`,
    );
    popup.document.close();
  };

  const downloadReportCsv = () => {
    if (!isAccountsOrAdmin) return;
    const report = getReportData();
    const csvCell = (value: string) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [report.headers, ...report.rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${reportMonth}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Staff Expenses</h1>
          <p className="text-sm text-gray-500 mt-1">
            Submit and manage staff expense claims.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAccountsOrAdmin && (
            <button
              onClick={() => {
                setShowReimbursement(!showReimbursement);
                setShowForm(false);
                setError("");
                setSuccess("");
              }}
              className="px-4 py-2 rounded-lg border border-blue-900 text-blue-900 hover:bg-blue-50"
            >
              {showReimbursement ? "Close Reimbursement" : "Reimbursement"}
            </button>
          )}

          <button
            onClick={() => {
              setShowForm(!showForm);
              setShowReimbursement(false);
              setError("");
              setSuccess("");
            }}
            className="px-4 py-2 rounded-lg bg-blue-900 text-white hover:bg-blue-800"
          >
            {showForm ? "Close Form" : "+ Add Expense"}
          </button>
        </div>
      </div>

      {/* ALERTS */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* STAFF EXPENSE REPORTS — ADMIN / ACCOUNTS ONLY */}
      {isAccountsOrAdmin && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Staff Expense Reports
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Download filtered expense ledgers and reimbursement transaction
              reports.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Report Type
              </label>
              <select
                value={reportType}
                onChange={(e) =>
                  setReportType(
                    e.target.value as "ledger" | "transactions" | "summary",
                  )
                }
                className="w-full border rounded-lg px-3 py-2"
              >
                <option value="ledger">Staff Expense Ledger</option>
                <option value="transactions">
                  Reimbursement Transaction Report
                </option>
                <option value="summary">Monthly Summary Report</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Month</label>
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="w-full border rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Staff</label>
              <select
                value={reportStaff}
                onChange={(e) => setReportStaff(e.target.value)}
                className="w-full border rounded-lg px-3 py-2"
              >
                <option value="all">All Staff</option>
                {Array.from(
                  new Set(expenses.map((expense) => expense.staff_name)),
                )
                  .sort()
                  .map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={downloadReportPdf}
              className="px-4 py-2 rounded-lg bg-blue-900 text-white hover:bg-blue-800"
            >
              Download PDF
            </button>
            <button
              type="button"
              onClick={downloadReportCsv}
              className="px-4 py-2 rounded-lg border border-blue-900 text-blue-900 hover:bg-blue-50"
            >
              Download Excel (CSV)
            </button>
          </div>
          <p className="text-xs text-gray-500">
            PDF opens the print dialog; choose “Save as PDF”. Excel download is
            CSV format and opens in Microsoft Excel.
          </p>
        </div>
      )}

      {/* REIMBURSEMENT SUMMARY */}
      {isAccountsOrAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border rounded-xl p-5">
            <p className="text-sm text-gray-500">Approved / Partially Paid</p>
            <p className="text-2xl font-bold text-gray-800 mt-2">
              {eligibleExpenses.length}
            </p>
          </div>

          <div className="bg-white border rounded-xl p-5">
            <p className="text-sm text-gray-500">Total Outstanding</p>
            <p className="text-2xl font-bold text-orange-600 mt-2">
              ₹{formatAmount(totalOutstanding)}
            </p>
          </div>

          <div className="bg-white border rounded-xl p-5">
            <p className="text-sm text-gray-500">Net Reimbursements Recorded</p>
            <p className="text-2xl font-bold text-green-700 mt-2">
              ₹{formatAmount(totalPaid)}
            </p>
          </div>
        </div>
      )}

      {/* ADD EXPENSE FORM */}
      {showForm && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-5">
            {editingExpenseId ? "Edit Expense" : "Submit New Expense"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            {isAccountsOrAdmin && (
              <div>
                <label className="block text-sm font-medium mb-1">
                  Staff Name *
                </label>

                <select
                  required
                  value={form.staffName}
                  onChange={(e) => updateField("staffName", e.target.value)}
                  disabled={loadingStaff || staffList.length === 0}
                  className="w-full border rounded-lg px-3 py-2 disabled:bg-gray-100"
                >
                  <option value="">
                    {loadingStaff
                      ? "Loading staff..."
                      : staffList.length === 0
                        ? "No active Staff records found"
                        : "Select Staff"}
                  </option>

                  {staffList.map((staff) => (
                    <option key={staff.id} value={staff.name}>
                      {staff.name}
                    </option>
                  ))}
                </select>

                <p className="text-xs text-gray-500 mt-1">
                  For expenses entered by Accounts/Admin on behalf of staff.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium mb-1">
                  Expense Date *
                </label>
                <input
                  type="date"
                  required
                  value={form.expenseDate}
                  onChange={(e) => updateField("expenseDate", e.target.value)}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Store / Office *
                </label>
                <input
                  required
                  value={form.storeOffice}
                  onChange={(e) => updateField("storeOffice", e.target.value)}
                  placeholder="Enter store or office"
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Category *
                </label>
                <select
                  required
                  value={form.category}
                  onChange={(e) => updateField("category", e.target.value)}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="">Select Category</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => updateField("amount", e.target.value)}
                  placeholder="Enter amount"
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Staff Payment Mode *
                </label>
                <select
                  required
                  value={form.paymentMode}
                  onChange={(e) => updateField("paymentMode", e.target.value)}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="">Select Payment Mode</option>
                  {staffPaymentModes.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Bill Number (Optional)
                </label>
                <input
                  value={form.billNumber}
                  onChange={(e) => updateField("billNumber", e.target.value)}
                  placeholder="Enter bill number"
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  placeholder="Enter expense details"
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">
                  Receipt Attachment (JPG, PNG or PDF – Max 2 MB)
                </label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={(e) => {
                    const selectedFile = e.target.files?.[0] || null;

                    if (selectedFile) {
                      const validTypes = [
                        "image/jpeg",
                        "image/png",
                        "application/pdf",
                      ];

                      if (!validTypes.includes(selectedFile.type)) {
                        setError("Only JPG, PNG or PDF receipts are allowed.");
                        e.target.value = "";
                        return;
                      }

                      if (selectedFile.size > 2 * 1024 * 1024) {
                        setError("File size must not exceed 2 MB.");
                        e.target.value = "";
                        return;
                      }
                    }

                    setError("");
                    updateField("receipt", selectedFile);
                  }}
                  className="w-full border rounded-lg px-3 py-2"
                />

                {form.receipt && (
                  <p className="text-xs text-gray-500 mt-1">
                    Selected: {form.receipt.name}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                  setError("");
                }}
                className="px-4 py-2 border rounded-lg text-gray-700 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-blue-900 text-white disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Expense"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REIMBURSEMENT FORM */}
      {showReimbursement && isAccountsOrAdmin && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Record Staff Reimbursement
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Select approved expenses and allocate the actual payment amount.
            </p>
          </div>

          {eligibleExpenses.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No approved outstanding expenses available for reimbursement.
            </div>
          ) : (
            <form onSubmit={handleRecordReimbursement} className="space-y-5">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50 text-left">
                      <th className="p-3">Select</th>
                      <th className="p-3">Date</th>
                      <th className="p-3">Staff Name</th>
                      <th className="p-3">Category</th>
                      <th className="p-3 text-right">Expense Amount</th>
                      <th className="p-3 text-right">Paid</th>
                      <th className="p-3 text-right">Balance</th>
                      <th className="p-3">Payment Allocation (₹)</th>
                    </tr>
                  </thead>

                  <tbody>
                    {eligibleExpenses.map((expense) => {
                      const remaining = getRemainingAmount(expense);
                      const isSelected = Boolean(selectedExpenses[expense.id]);

                      return (
                        <tr
                          key={expense.id}
                          className="border-b hover:bg-gray-50"
                        >
                          <td className="p-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleExpenseSelection(expense)}
                            />
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            {formatDate(expense.expense_date)}
                          </td>

                          <td className="p-3">{expense.staff_name}</td>
                          <td className="p-3">{expense.category}</td>

                          <td className="p-3 text-right whitespace-nowrap">
                            ₹{formatAmount(expense.amount)}
                          </td>

                          <td className="p-3 text-right whitespace-nowrap">
                            ₹{formatAmount(getPaidAmount(expense.id))}
                          </td>

                          <td className="p-3 text-right font-medium whitespace-nowrap">
                            ₹{formatAmount(remaining)}
                          </td>

                          <td className="p-3 min-w-40">
                            <input
                              type="number"
                              min="0.01"
                              max={remaining}
                              step="0.01"
                              disabled={!isSelected}
                              value={allocationAmounts[expense.id] || ""}
                              onChange={(e) =>
                                setAllocationAmounts((prev) => ({
                                  ...prev,
                                  [expense.id]: e.target.value,
                                }))
                              }
                              className="w-full border rounded-lg px-2 py-2 disabled:bg-gray-100"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t pt-5">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Actual Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        paymentDate: e.target.value,
                      }))
                    }
                    className="w-full border rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Reimbursement Month *
                  </label>
                  <input
                    type="month"
                    required
                    value={paymentForm.paymentMonth}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        paymentMonth: e.target.value,
                      }))
                    }
                    className="w-full border rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Payment Method *
                  </label>
                  <select
                    required
                    value={paymentForm.paymentMethod}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        paymentMethod: e.target.value,
                      }))
                    }
                    className="w-full border rounded-lg px-3 py-2"
                  >
                    {reimbursementPaymentModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Bank Transaction Reference
                  </label>
                  <input
                    value={paymentForm.transactionReference}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        transactionReference: e.target.value,
                      }))
                    }
                    placeholder="UTR / Transaction ID"
                    className="w-full border rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
                <div>
                  <p className="text-sm text-gray-500">
                    Selected reimbursement total
                  </p>
                  <p className="text-2xl font-bold text-green-700">
                    ₹{formatAmount(selectedTotal)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {Object.values(selectedExpenses).filter(Boolean).length}{" "}
                    expense(s) selected
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={recordingPayment}
                    onClick={() => {
                      setShowReimbursement(false);
                      setSelectedExpenses({});
                      setAllocationAmounts({});
                      setError("");
                    }}
                    className="px-4 py-2 border rounded-lg text-gray-700"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      recordingPayment ||
                      selectedTotal <= 0 ||
                      Object.values(selectedExpenses).filter(Boolean).length ===
                        0
                    }
                    className="px-5 py-2 rounded-lg bg-blue-900 text-white disabled:opacity-50"
                  >
                    {recordingPayment ? "Recording..." : "Record Reimbursement"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* EXPENSE HISTORY */}
      <div className="bg-white border border-gray-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-lg font-semibold text-gray-800">
            Expense History
          </h2>

          <button
            onClick={loadExpenses}
            disabled={loading}
            className="px-3 py-2 text-sm border rounded-lg text-gray-700 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-gray-500">
            Loading expenses...
          </div>
        ) : expenses.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p className="font-medium">No expenses to display</p>
            <p className="text-sm mt-1">Submitted expenses will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-left">
                  <th className="p-3">Date</th>
                  {isAccountsOrAdmin && <th className="p-3">Staff Name</th>}
                  <th className="p-3">Category</th>
                  <th className="p-3">Description</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Receipt</th>
                  {(isAccountsOrAdmin || canManageOwnExpenses) && (
                    <th className="p-3">Action</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id} className="border-b hover:bg-gray-50">
                    <td className="p-3 whitespace-nowrap">
                      {formatDate(expense.expense_date)}
                    </td>

                    {isAccountsOrAdmin && (
                      <td className="p-3">{expense.staff_name}</td>
                    )}

                    <td className="p-3">{expense.category}</td>

                    <td className="p-3 min-w-48">
                      <div>{expense.description}</div>
                      {expense.rejection_reason && (
                        <p className="text-xs text-red-600 mt-1">
                          Reason: {expense.rejection_reason}
                        </p>
                      )}
                    </td>

                    <td className="p-3 text-right whitespace-nowrap">
                      ₹{formatAmount(expense.amount)}
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs ${getStatusClass(
                          expense.status,
                        )}`}
                      >
                        {expense.status}
                      </span>
                    </td>

                    <td className="p-3">
                      {receiptUrls[expense.id] ? (
                        <a
                          href={receiptUrls[expense.id]}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-700 hover:underline"
                        >
                          View
                        </a>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>

                    {(isAccountsOrAdmin || canManageOwnExpenses) && (
                      <td className="p-3 whitespace-nowrap">
                        {isAccountsOrAdmin ? (
                          expense.status === "Pending Approval" ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                disabled={processingId === expense.id}
                                onClick={() => handleApprove(expense)}
                                className="px-3 py-1 rounded bg-green-600 text-white text-xs hover:bg-green-700 disabled:opacity-50"
                              >
                                {processingId === expense.id
                                  ? "Processing..."
                                  : "Approve"}
                              </button>
                              <button
                                disabled={processingId === expense.id}
                                onClick={() => handleReject(expense)}
                                className="px-3 py-1 rounded bg-red-600 text-white text-xs hover:bg-red-700 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )
                        ) : expense.status === "Pending Approval" &&
                          expense.staff_user_id === profile?.id ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={
                                processingId === expense.id || submitting
                              }
                              onClick={() => handleEditExpense(expense)}
                              className="px-3 py-1 rounded bg-blue-700 text-white text-xs hover:bg-blue-800 disabled:opacity-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={
                                processingId === expense.id || submitting
                              }
                              onClick={() => handleDeleteExpense(expense)}
                              className="px-3 py-1 rounded bg-red-600 text-white text-xs hover:bg-red-700 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* REIMBURSEMENT BATCH HISTORY */}
      {isAccountsOrAdmin && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">
                Reimbursement History
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Recorded bank transactions and reimbursement batches.
              </p>
            </div>
            <button
              onClick={loadExpenses}
              disabled={loading}
              className="px-3 py-2 text-sm border rounded-lg text-gray-700 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {batches.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              No reimbursement batches recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-3">Batch Number</th>
                    <th className="p-3">Payment Date</th>
                    <th className="p-3">Reimbursement Month</th>
                    <th className="p-3">Transaction Reference</th>
                    <th className="p-3 text-right">Total Amount</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {batches.map((batch) => (
                    <tr key={batch.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 font-medium">{batch.batch_number}</td>
                      <td className="p-3 whitespace-nowrap">
                        {formatDate(batch.payment_date)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {batch.payment_month?.slice(0, 7)}
                      </td>
                      <td className="p-3">
                        {batch.bank_transaction_reference || "—"}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        ₹{formatAmount(batch.total_amount)}
                      </td>
                      <td className="p-3">{batch.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PAYMENT HISTORY */}
      {isAccountsOrAdmin && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-5">
            Individual Payment Records
          </h2>

          {payments.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              No payment records available.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-3">Payment Date</th>
                    <th className="p-3">Staff Name</th>
                    <th className="p-3">Expense Description</th>
                    <th className="p-3">Payment Method</th>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Reversal Reason</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => {
                    const expense = expenses.find(
                      (item) => item.id === payment.expense_id,
                    );

                    return (
                      <tr
                        key={payment.id}
                        className="border-b hover:bg-gray-50"
                      >
                        <td className="p-3 whitespace-nowrap">
                          {formatDate(payment.payment_date)}
                        </td>
                        <td className="p-3">{expense?.staff_name || "—"}</td>
                        <td className="p-3">{expense?.description || "—"}</td>
                        <td className="p-3">{payment.payment_method}</td>
                        <td className="p-3">
                          {payment.transaction_reference || "—"}
                        </td>
                        <td className="p-3">
                          {payment.payment_type === "Reversal" ? (
                            <span className="text-red-600">Reversal</span>
                          ) : (
                            <span className="text-green-700">Payment</span>
                          )}
                        </td>
                        <td className="p-3 min-w-48">
                          {payment.payment_type === "Reversal" ? (
                            <span className="text-red-600">
                              {payment.reversal_reason ||
                                "Reason not available"}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          ₹{formatAmount(payment.amount)}
                        </td>
                        {profile?.role === "Administrator" && (
                          <td className="p-3 whitespace-nowrap">
                            {payment.payment_type === "Payment" &&
                            !payments.some(
                              (item) =>
                                item.payment_type === "Reversal" &&
                                item.reversal_of_payment_id === payment.id,
                            ) ? (
                              <button
                                type="button"
                                disabled={reversingPaymentId === payment.id}
                                onClick={() => handleReversePayment(payment)}
                                className="px-3 py-1 rounded bg-red-600 text-white text-xs hover:bg-red-700 disabled:opacity-50"
                              >
                                {reversingPaymentId === payment.id
                                  ? "Reversing..."
                                  : "Reverse"}
                              </button>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
