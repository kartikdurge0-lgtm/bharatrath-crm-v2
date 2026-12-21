import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import DashboardLayout from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import RoleProtectedRoute from "./components/RoleProtectedRoute";
import StaffExpenseProtectedRoute from "./components/StaffExpenseProtectedRoute";

import { AuthProvider, type CRMRole } from "./contexts/AuthContext";

// Authentication
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";

// Dashboard
import Dashboard from "./pages/Dashboard";

// Clients
import Clients from "./pages/Clients";
import AddClient from "./pages/AddClient";
import ClientDetails from "./pages/ClientDetails";
import EditClient from "./pages/EditClient";

// Renewals
import Renewals from "./pages/Renewals";
import AddRenewal from "./pages/AddRenewal";
import RenewalDetails from "./pages/RenewalDetails";
import EditRenewal from "./pages/EditRenewal";

// Follow-ups
import FollowUps from "./pages/FollowUps";
import AddFollowUp from "./pages/AddFollowUp";
import FollowUpDetails from "./pages/FollowUpDetails";
import EditFollowUp from "./pages/EditFollowUp";

// Sales Persons
import SalesPersons from "./pages/SalesPersons";
import AddSalesPerson from "./pages/AddSalesPerson";

// Leads
import Leads from "./pages/Leads";
import AddLead from "./pages/AddLead";
import LeadDetails from "./pages/LeadDetails";
import EditLead from "./pages/EditLead";

// Services
import Services from "./pages/Services";
import AddService from "./pages/AddService";
import ServiceDetails from "./pages/ServiceDetails";
import EditService from "./pages/EditService";

// Quotations
import Quotations from "./pages/Quotations";
import AddQuotation from "./pages/AddQuotation";
import QuotationDetails from "./pages/QuotationDetails";
import EditQuotation from "./pages/EditQuotation";

// Invoices
import Invoices from "./pages/Invoices";
import AddInvoice from "./pages/AddInvoice";
import InvoiceDetails from "./pages/InvoiceDetails";
import EditInvoice from "./pages/EditInvoice";

// Payments
import Payments from "./pages/Payments";
import AccountingInvoices from "./pages/AccountingInvoices";

// Reports
import Reports from "./pages/Reports";

// Settings
import Settings from "./pages/Settings";

// Team Hub
import DailyStatus from "./pages/DailyStatus";

// Staff Expenses
import StaffExpenses from "./pages/StaffExpenses";

const ALL_ROLES: CRMRole[] = [
  "Administrator",
  "Sales",
  "Accounts",
  "Operations",
];

const ADMIN_SALES: CRMRole[] = ["Administrator", "Sales"];

const ADMIN_ACCOUNTS: CRMRole[] = ["Administrator", "Accounts"];

const ADMIN_OPERATIONS: CRMRole[] = ["Administrator", "Operations"];

const ADMIN_SALES_ACCOUNTS: CRMRole[] = ["Administrator", "Sales", "Accounts"];

const ADMIN_ONLY: CRMRole[] = ["Administrator"];

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* PUBLIC AUTHENTICATION */}

          <Route path="/login" element={<Login />} />

          <Route path="/auth/callback" element={<AuthCallback />} />

          {/* AUTHENTICATED CRM */}

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              {/* DASHBOARD */}

              <Route path="/" element={<Dashboard />} />

              {/* TEAM HUB */}

              <Route element={<RoleProtectedRoute allowedRoles={ALL_ROLES} />}>
                <Route path="/daily-status" element={<DailyStatus />} />
              </Route>

              {/* STAFF EXPENSES */}

              <Route element={<StaffExpenseProtectedRoute />}>
                <Route path="/staff-expenses" element={<StaffExpenses />} />
              </Route>

              {/* CLIENT MANAGEMENT */}

              <Route element={<RoleProtectedRoute allowedRoles={ALL_ROLES} />}>
                <Route path="/clients" element={<Clients />} />
                <Route path="/add-client" element={<AddClient />} />

                <Route path="/clients/:clientId" element={<ClientDetails />} />

                <Route
                  path="/clients/:clientId/edit"
                  element={<EditClient />}
                />

                {/* RENEWALS */}

                <Route path="/renewals" element={<Renewals />} />
                <Route path="/add-renewal" element={<AddRenewal />} />

                <Route
                  path="/renewals/:renewalId"
                  element={<RenewalDetails />}
                />

                <Route
                  path="/renewals/:renewalId/edit"
                  element={<EditRenewal />}
                />
              </Route>

              {/* LEADS AND FOLLOW-UPS */}

              <Route
                element={<RoleProtectedRoute allowedRoles={ADMIN_SALES} />}
              >
                <Route path="/leads" element={<Leads />} />
                <Route path="/add-lead" element={<AddLead />} />

                <Route path="/leads/:leadId" element={<LeadDetails />} />

                <Route path="/leads/:leadId/edit" element={<EditLead />} />

                <Route path="/follow-ups" element={<FollowUps />} />
                <Route path="/add-follow-up" element={<AddFollowUp />} />

                <Route
                  path="/follow-ups/:followUpId"
                  element={<FollowUpDetails />}
                />

                <Route
                  path="/follow-ups/:followUpId/edit"
                  element={<EditFollowUp />}
                />
              </Route>

              {/* SALES PERSONS - ADMINISTRATOR ONLY */}

              <Route element={<RoleProtectedRoute allowedRoles={ADMIN_ONLY} />}>
                <Route path="/sales-persons" element={<SalesPersons />} />
                <Route path="/add-sales-person" element={<AddSalesPerson />} />
              </Route>

              {/* SERVICES */}

              <Route
                element={
                  <RoleProtectedRoute
                    allowedRoles={["Administrator", "Accounts", "Operations"]}
                  />
                }
              >
                <Route path="/services" element={<Services />} />

                <Route
                  path="/services/:serviceId"
                  element={<ServiceDetails />}
                />
              </Route>

              <Route
                element={<RoleProtectedRoute allowedRoles={ADMIN_OPERATIONS} />}
              >
                <Route path="/add-service" element={<AddService />} />

                <Route
                  path="/services/:serviceId/edit"
                  element={<EditService />}
                />
              </Route>

              {/* QUOTATIONS */}

              <Route
                element={
                  <RoleProtectedRoute allowedRoles={ADMIN_SALES_ACCOUNTS} />
                }
              >
                <Route path="/quotations" element={<Quotations />} />

                <Route
                  path="/quotations/:quotationId"
                  element={<QuotationDetails />}
                />
              </Route>

              <Route
                element={<RoleProtectedRoute allowedRoles={ADMIN_SALES} />}
              >
                <Route path="/add-quotation" element={<AddQuotation />} />

                <Route
                  path="/quotations/:quotationId/edit"
                  element={<EditQuotation />}
                />
              </Route>

              {/* INVOICES */}

              <Route
                element={
                  <RoleProtectedRoute allowedRoles={ADMIN_SALES_ACCOUNTS} />
                }
              >
                <Route path="/invoices" element={<Invoices />} />
                <Route path="/add-invoice" element={<AddInvoice />} />

                <Route
                  path="/invoices/:invoiceId"
                  element={<InvoiceDetails />}
                />

                <Route
                  path="/invoices/:invoiceId/edit"
                  element={<EditInvoice />}
                />
              </Route>

              {/* PAYMENTS AND ACCOUNTING */}

              <Route
                element={<RoleProtectedRoute allowedRoles={ADMIN_ACCOUNTS} />}
              >
                <Route path="/payments" element={<Payments />} />

                <Route
                  path="/accounting-invoices"
                  element={<AccountingInvoices />}
                />
              </Route>

              {/* REPORTS */}

              <Route element={<RoleProtectedRoute allowedRoles={ALL_ROLES} />}>
                <Route path="/reports" element={<Reports />} />
              </Route>

              {/* SETTINGS */}

              <Route element={<RoleProtectedRoute allowedRoles={ADMIN_ONLY} />}>
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Route>
          </Route>

          {/* FALLBACK */}

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
