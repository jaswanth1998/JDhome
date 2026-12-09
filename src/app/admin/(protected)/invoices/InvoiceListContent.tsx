"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  FileText,
  Pencil,
  Link2,
  Check,
  Download,
  Trash2,
  Loader2,
  FileUp,
} from "lucide-react";
import {
  InvoiceStatusBadge,
  MonthlySummary,
} from "@/components/admin/invoices";
import { downloadDocumentPdf, toInvoiceDocument } from "@/lib/pdf";
import { downloadUploadedInvoice } from "@/lib/pdf/uploadedInvoice";
import {
  deleteInvoice,
  indexById,
  listClients,
  listInvoices,
  type Client,
  type Invoice,
} from "@/lib/db";

/**
 * An invoice document joined (in memory) to its client. Firestore has no joins:
 * the list loads `invoices` and `clients` once and matches them by `client_id`.
 */
type InvoiceRow = Invoice & { client: Client | null };

const STATUS_TABS = ["all", "draft", "sent", "paid", "overdue"] as const;

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(amount);
}

function formatDate(dateStr: string) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function InvoiceListContent() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<(typeof STATUS_TABS)[number]>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [view, setView] = useState<"list" | "monthly">("list");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<{
    id: string;
    action: "download" | "delete";
  } | null>(null);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      // Newest first (listInvoices orders by created_at desc); status tabs filter in memory.
      const [all, clients] = await Promise.all([listInvoices(), listClients()]);
      const clientsById = indexById(clients);
      setInvoices(
        all.map((inv) => ({ ...inv, client: clientsById[inv.client_id] ?? null }))
      );
    } catch {
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  async function handleCopyShareLink(token: string, id: string) {
    const url = `${window.location.origin}/share/?token=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      // Clipboard needs a secure context; show the link so it can be copied.
      prompt("Copy this link:", url);
    }
  }

  async function handleDownload(id: string) {
    setRowBusy({ id, action: "download" });
    try {
      const inv = invoices.find((row) => row.id === id);
      if (!inv || !inv.client) {
        alert("Failed to load invoice");
        return;
      }

      if (inv.pdf_name) {
        await downloadUploadedInvoice(inv.id, inv.invoice_number);
        return;
      }

      // The invoice document already carries everything the PDF needs
      const items = [...inv.items].sort((a, b) => a.sort_order - b.sort_order);

      // Render the PDF in the browser and save it locally
      await downloadDocumentPdf(toInvoiceDocument(inv, inv.client, items));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to download invoice");
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDelete(id: string, invoiceNumber: string) {
    if (!confirm(`Delete invoice ${invoiceNumber}? This cannot be undone.`))
      return;
    setRowBusy({ id, action: "delete" });
    try {
      // Also removes the public share copy and any uploaded PDF
      await deleteInvoice(id);
      await fetchInvoices();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete invoice");
    } finally {
      setRowBusy(null);
    }
  }

  const tabInvoices =
    activeTab === "all"
      ? invoices
      : invoices.filter((inv) => inv.status === activeTab);
  const companies = [
    ...new Set(
      tabInvoices.flatMap((inv) =>
        inv.sent_from_company ? [inv.sent_from_company] : []
      )
    ),
  ].sort();
  const byCompany =
    companyFilter === "all"
      ? tabInvoices
      : tabInvoices.filter((inv) => inv.sent_from_company === companyFilter);
  const filtered = searchQuery
    ? byCompany.filter(
        (inv) =>
          inv.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
          inv.client?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          inv.sent_from_company
            ?.toLowerCase()
            .includes(searchQuery.toLowerCase())
      )
    : byCompany;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Invoices
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Create, send, and track invoices
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => router.push("/admin/invoices/upload")}
            className="btn btn-outline btn-sm"
            title="Keep a copy of an invoice you already sent"
          >
            <FileUp className="w-4 h-4" />
            <span className="hidden sm:inline">Upload existing</span>
          </button>
          <button
            onClick={() => router.push("/admin/invoices/new")}
            className="btn btn-primary btn-sm"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* View switch */}
      <div className="flex gap-4 border-b border-[var(--border-light)] mb-4">
        {(
          [
            ["list", "Invoices"],
            ["monthly", "Monthly summary"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            className={`pb-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              view === key
                ? "border-[var(--accent-teal)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "monthly" ? (
        <MonthlySummary />
      ) : (
        <>
      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div className="flex flex-wrap lg:flex-nowrap gap-1 bg-[var(--neutral-light-gray)] rounded-lg p-1 lg:overflow-x-auto">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? "bg-white text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <input
            type="text"
            className="input !h-9 text-sm !pl-9"
            placeholder="Search invoices..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        {companies.length > 0 && (
          <select
            className="input !h-9 text-sm sm:!w-auto"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            title="Filter by the company the invoice was sent from"
          >
            <option value="all">All companies</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="spinner text-[var(--accent-teal)]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-lg border border-[var(--border-light)]">
          <FileText className="w-12 h-12 text-[var(--text-muted)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--text-muted)] mb-4">
            {tabInvoices.length === 0 && activeTab === "all"
              ? "No invoices yet"
              : "No invoices match your search"}
          </p>
          {tabInvoices.length === 0 && (
            <button
              onClick={() => router.push("/admin/invoices/new")}
              className="btn btn-primary btn-sm"
            >
              <Plus className="w-4 h-4" />
              Create your first invoice
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden lg:block bg-white rounded-lg border border-[var(--border-light)] overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-light)] bg-[var(--neutral-lightest-gray)]">
                  <th className="text-left px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Number
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Client
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Sent From
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Date
                  </th>
                  <th className="text-right px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Total
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-right px-4 py-3 font-semibold text-[var(--text-muted)] text-xs uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => router.push(`/admin/invoices/view?id=${inv.id}`)}
                    className="border-b border-[var(--border-light)] last:border-b-0 hover:bg-[var(--neutral-lightest-gray)] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      {inv.invoice_number}
                      {inv.pdf_name && (
                        <span className="ml-2 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                          Uploaded
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {inv.client?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {inv.sent_from_company ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {formatDate(inv.invoice_date)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-[var(--text-primary)]">
                      {formatCurrency(inv.total)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <InvoiceStatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {!inv.pdf_name && (
                        <button
                          title="Edit"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/admin/invoices/edit?id=${inv.id}`);
                          }}
                          disabled={rowBusy?.id === inv.id}
                          className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        )}
                        {!inv.pdf_name && (
                        <button
                          title="Copy client link"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyShareLink(inv.public_token, inv.id);
                          }}
                          className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                        >
                          {copiedId === inv.id ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Link2 className="w-4 h-4" />
                          )}
                        </button>
                        )}
                        <button
                          title="Download PDF"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownload(inv.id);
                          }}
                          disabled={rowBusy?.id === inv.id}
                          className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                        >
                          {rowBusy?.id === inv.id &&
                          rowBusy.action === "download" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(inv.id, inv.invoice_number);
                          }}
                          disabled={rowBusy?.id === inv.id}
                          className="p-1.5 rounded hover:bg-red-50 text-[var(--text-muted)] hover:text-red-600 transition-colors disabled:opacity-40"
                        >
                          {rowBusy?.id === inv.id &&
                          rowBusy.action === "delete" ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="lg:hidden space-y-2">
            {filtered.map((inv) => (
              <div
                key={inv.id}
                onClick={() => router.push(`/admin/invoices/view?id=${inv.id}`)}
                className="bg-white rounded-lg border border-[var(--border-light)] p-3 cursor-pointer active:bg-[var(--neutral-lightest-gray)] transition-colors"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    {inv.invoice_number}
                    {inv.pdf_name && (
                      <span className="ml-2 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                        Uploaded
                      </span>
                    )}
                  </span>
                  <InvoiceStatusBadge status={inv.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[var(--text-secondary)]">
                    {inv.client?.name ?? "—"}
                    {inv.sent_from_company && (
                      <span className="text-xs text-[var(--text-muted)]">
                        {" · "}
                        {inv.sent_from_company}
                      </span>
                    )}
                  </span>
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    {formatCurrency(inv.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatDate(inv.invoice_date)}
                  </p>
                  <div className="flex items-center justify-end gap-1">
                    {!inv.pdf_name && (
                    <button
                      title="Edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/admin/invoices/edit?id=${inv.id}`);
                      }}
                      disabled={rowBusy?.id === inv.id}
                      className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    )}
                    {!inv.pdf_name && (
                    <button
                      title="Copy client link"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyShareLink(inv.public_token, inv.id);
                      }}
                      className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                    >
                      {copiedId === inv.id ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : (
                        <Link2 className="w-4 h-4" />
                      )}
                    </button>
                    )}
                    <button
                      title="Download PDF"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownload(inv.id);
                      }}
                      disabled={rowBusy?.id === inv.id}
                      className="p-1.5 rounded hover:bg-[var(--neutral-light-gray)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40"
                    >
                      {rowBusy?.id === inv.id &&
                      rowBusy.action === "download" ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(inv.id, inv.invoice_number);
                      }}
                      disabled={rowBusy?.id === inv.id}
                      className="p-1.5 rounded hover:bg-red-50 text-[var(--text-muted)] hover:text-red-600 transition-colors disabled:opacity-40"
                    >
                      {rowBusy?.id === inv.id && rowBusy.action === "delete" ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
