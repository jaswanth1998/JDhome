"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  ClipboardList,
  FileText,
  ImagePlus,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  RefreshCw,
  StickyNote,
  Trash2,
  X,
  UserPlus,
  UserRoundCheck,
} from "lucide-react";
import {
  LEAD_NOTE_IMAGES_MAX,
  LEAD_NOTE_MAX_LENGTH,
  LEAD_NOTES_MAX,
  NOT_SPECIFIED,
  addLeadNote,
  createClient,
  deleteLead,
  ensureLeadRef,
  findEstimateByNumber,
  findInvoiceByNumber,
  getClient,
  getLead,
  leadEstimateNumber,
  leadIdLabel,
  leadInvoiceNumber,
  leadStage,
  listClients,
  updateLead,
  type Lead,
  type LeadStage,
} from "@/lib/db";
import {
  AdTag,
  ConfirmDialog,
  FollowUpChip,
  LeadFormModal,
  LeadStageSelect,
  NotePhotos,
  OriginTag,
  PhotoViewer,
  Toast,
  botStatusText,
  displayService,
  formatDateTime,
  hasCity,
  hasPhone,
  localDay,
  originLabel,
  phoneHref,
  phoneKey,
  shrinkPhoto,
  stageLabel,
  timeAgo,
  useToast,
} from "@/components/admin/leads";

const DETAIL_LABELS: Record<string, string> = {
  garageIssue: "Garage issue",
  propertyType: "Property type",
  cameraCount: "Number of cameras",
  cameraFeatures: "Camera features",
};

const ATTRIBUTION_LABELS: Record<string, string> = {
  gclid: "Google Ads click id",
  gbraid: "Google Ads click id (app)",
  wbraid: "Google Ads click id (web-to-app)",
  utm_source: "Source",
  utm_medium: "Medium",
  utm_campaign: "Campaign",
  utm_term: "Search term",
  utm_content: "Ad content",
  landingPage: "Landing page",
};

const PREFERRED: Record<string, string> = { phone: "Phone call", text: "Text message", email: "Email" };

function Section({ title, icon, children, action }: { title: string; icon?: React.ReactNode; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="bg-white rounded-lg border border-[var(--border-light)] p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-3 py-2 border-b border-[var(--border-light)] last:border-b-0 text-sm">
      <dt className="sm:w-40 shrink-0 text-xs sm:text-sm text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 text-[var(--text-primary)] break-words">{children}</dd>
    </div>
  );
}

const bigBtn =
  "flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-semibold border transition-colors";

export default function LeadDetailContent() {
  const router = useRouter();
  const id = useSearchParams().get("id");

  const [lead, setLead] = useState<Lead | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  // The invoice / estimate already made from this lead (same code), if any.
  const [linked, setLinked] = useState<{ invoiceId: string | null; estimateId: string | null } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(0);

  const [busy, setBusy] = useState<null | "stage" | "followup" | "note" | "client" | "delete">(null);
  const [noteText, setNoteText] = useState("");
  // Photos picked for the next note: JPEG data URLs, already shrunk.
  const [notePhotos, setNotePhotos] = useState<string[]>([]);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { toast, show, dismiss } = useToast();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: Lead | null = null;
      let failed = false;
      try {
        next = id ? await getLead(id) : null;
      } catch {
        failed = true;
      }
      if (next && !next.leadRef) {
        try {
          next = { ...next, leadRef: await ensureLeadRef(next.id) };
        } catch {
          /* shown without an id; assigned on the next load */
        }
      }
      let docs: { invoiceId: string | null; estimateId: string | null } | null = null;
      if (next?.leadRef) {
        try {
          const [inv, est] = await Promise.all([
            findInvoiceByNumber(leadInvoiceNumber(next.leadRef)),
            findEstimateByNumber(leadEstimateNumber(next.leadRef)),
          ]);
          docs = { invoiceId: inv?.id ?? null, estimateId: est?.id ?? null };
        } catch {
          docs = null;
        }
      }
      let name: string | null = null;
      if (next?.clientId) {
        try {
          name = (await getClient(next.clientId))?.name ?? null;
        } catch {
          name = null;
        }
      }
      if (cancelled) return;
      setNow(Date.now());
      setLead(next);
      setClientName(name);
      setLinked(docs);
      setState(failed ? "error" : next ? "ready" : "missing");
    })();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const reload = () => {
    setState("loading");
    setReloadKey((k) => k + 1);
  };

  if (state === "loading") {
    return (
      <div className="flex items-center justify-center py-20" role="status" aria-label="Loading lead">
        <Loader2 className="w-8 h-8 text-[var(--accent-teal)] animate-spin" />
      </div>
    );
  }

  if (state !== "ready" || !lead) {
    return (
      <div className="max-w-md mx-auto text-center py-14 px-4 bg-white rounded-lg border border-[var(--border-light)]">
        <AlertCircle className="w-10 h-10 text-[var(--text-muted)] mx-auto mb-3" />
        <p className="font-medium text-[var(--text-primary)]">
          {state === "error" ? "This lead could not be loaded" : "This lead could not be found"}
        </p>
        <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">
          {state === "error" ? "Check your connection, then try again." : "It may have been deleted."}
        </p>
        <div className="flex justify-center gap-2">
          <Link href="/admin/leads" className="btn btn-outline btn-sm">
            Back to leads
          </Link>
          {state === "error" && (
            <button onClick={reload} className="btn btn-primary btn-sm">
              <RefreshCw className="w-4 h-4" />
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  const today = localDay(now);
  const stage = leadStage(lead);
  const phone = hasPhone(lead) ? phoneHref(lead.phone) : null;
  const notes = [...(lead.notes ?? [])].reverse();
  const isManual = lead.status === "manual";
  const details = Object.entries(lead.details ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
  const attribution = Object.entries(lead.attribution ?? {}).filter(([, v]) => !!v);

  async function saveStage(next: LeadStage) {
    if (!lead) return;
    const prev = lead.stage;
    setBusy("stage");
    setLead((l) => (l ? { ...l, stage: next } : l));
    try {
      await updateLead(lead.id, { stage: next });
      show("success", `Stage: ${stageLabel(next)}`);
    } catch {
      setLead((l) => (l ? { ...l, stage: prev } : l));
      show("error", "Could not save the stage. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function saveFollowUp(day: string | null) {
    if (!lead) return;
    const prev = lead.followUpOn ?? null;
    setBusy("followup");
    setLead((l) => (l ? { ...l, followUpOn: day } : l));
    try {
      await updateLead(lead.id, { followUpOn: day });
      show("success", day ? "Follow-up date saved" : "Follow-up date cleared");
    } catch {
      setLead((l) => (l ? { ...l, followUpOn: prev } : l));
      show("error", "Could not save the follow-up date. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function pickPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = LEAD_NOTE_IMAGES_MAX - notePhotos.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) show("error", `You can add up to ${LEAD_NOTE_IMAGES_MAX} photos to one note.`);
    if (picked.length === 0) return;
    setPreparingPhotos(true);
    try {
      const ready: string[] = [];
      for (const file of picked) ready.push(await shrinkPhoto(file));
      setNotePhotos((p) => [...p, ...ready].slice(0, LEAD_NOTE_IMAGES_MAX));
    } catch (e) {
      show("error", e instanceof Error ? e.message : "Could not add the photo.");
    } finally {
      setPreparingPhotos(false);
    }
  }

  async function saveNote() {
    if (!lead || (!noteText.trim() && notePhotos.length === 0)) return;
    setBusy("note");
    try {
      const saved = await addLeadNote(lead.id, noteText, notePhotos);
      setLead((l) => (l ? { ...l, notes: [...(l.notes ?? []), saved] } : l));
      setNoteText("");
      setNotePhotos([]);
      setNow(Date.now());
      show("success", "Note added");
    } catch (e) {
      show("error", e instanceof Error ? e.message : "Could not add the note.");
    } finally {
      setBusy(null);
    }
  }

  async function saveAsClient() {
    if (!lead) return;
    setBusy("client");
    try {
      const clients = await listClients();
      const pk = hasPhone(lead) ? phoneKey(lead.phone) : "";
      const email = lead.email.trim().toLowerCase();
      let client = clients.find(
        (c) => (pk && phoneKey(c.phone) === pk) || (email && (c.email ?? "").trim().toLowerCase() === email),
      );
      const reused = !!client;
      if (!client) {
        client = await createClient({
          name: lead.name,
          email: lead.email,
          phone: hasPhone(lead) ? lead.phone : null,
          address: lead.address || null,
        });
      }
      await updateLead(lead.id, { clientId: client.id });
      setLead((l) => (l ? { ...l, clientId: client.id } : l));
      setClientName(client.name);
      show("success", reused ? `Linked to existing client ${client.name}` : "Saved as a new client");
    } catch (e) {
      show("error", "Could not save as client: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!lead) return;
    setBusy("delete");
    try {
      await deleteLead(lead.id);
      router.push("/admin/leads");
    } catch (e) {
      setBusy(null);
      setConfirmDelete(false);
      show("error", e instanceof Error ? e.message : "Could not delete the lead.");
    }
  }

  return (
    <div className="max-w-5xl">
      {/* Header */}
      <div className="flex items-start gap-2 mb-4">
        <Link
          href="/admin/leads"
          aria-label="Back to leads"
          className="p-2.5 -ml-2 rounded-lg hover:bg-white transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5 text-[var(--text-muted)]" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] break-words">{lead.name}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{displayService(lead)}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <OriginTag lead={lead} />
            <AdTag lead={lead} />
            {lead.leadRef && (
              <span className="text-xs font-mono font-semibold text-[var(--text-secondary)]">Lead {leadIdLabel(lead)}</span>
            )}
            <span className="text-xs text-[var(--text-muted)]" title={formatDateTime(lead.createdAt)}>
              {timeAgo(lead.createdAt, now)}
            </span>
          </div>
        </div>
      </div>

      {/* Contact actions */}
      {(phone || lead.email) && (
        <div className="flex gap-2 mb-4">
          {phone && (
            <>
              <a href={`tel:${phone}`} className={`${bigBtn} bg-[var(--navy-800)] text-white border-transparent hover:bg-[var(--navy-700)]`}>
                <Phone className="w-4 h-4" />
                Call
              </a>
              <a href={`sms:${phone}`} className={`${bigBtn} bg-white text-[var(--navy-800)] border-[var(--border-medium)] hover:border-[var(--navy-800)]`}>
                <MessageSquare className="w-4 h-4" />
                Text
              </a>
            </>
          )}
          {lead.email && (
            <a href={`mailto:${lead.email}`} className={`${bigBtn} bg-white text-[var(--navy-800)] border-[var(--border-medium)] hover:border-[var(--navy-800)]`}>
              <Mail className="w-4 h-4" />
              Email
            </a>
          )}
        </div>
      )}

      {/* Progress strip */}
      <div className="bg-white rounded-lg border border-[var(--border-light)] p-4 mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)] mb-1.5">Stage</p>
          <LeadStageSelect stage={stage} size="md" saving={busy === "stage"} onChange={saveStage} />
        </div>
        <div>
          <label htmlFor="followup" className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Follow up on
          </label>
          <div className="flex items-center gap-2">
            <input
              id="followup"
              type="date"
              className="input !h-11 text-sm flex-1 min-w-0"
              value={lead.followUpOn ?? ""}
              disabled={busy === "followup"}
              onChange={(e) => saveFollowUp(e.target.value || null)}
            />
            {lead.followUpOn && (
              <button
                onClick={() => saveFollowUp(null)}
                disabled={busy === "followup"}
                className="btn btn-outline btn-sm !h-11 shrink-0"
              >
                Clear
              </button>
            )}
          </div>
          {lead.followUpOn && (
            <div className="mt-2">
              <FollowUpChip lead={lead} today={today} now={now} />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Section
            title="Request"
            action={
              <button onClick={() => setEditOpen(true)} className="btn btn-outline btn-sm !py-1.5">
                <Pencil className="w-3.5 h-3.5" />
                Edit details
              </button>
            }
          >
            {lead.message ? (
              <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap bg-[var(--neutral-lightest-gray)] rounded-lg p-3 mb-3">
                {lead.message}
              </p>
            ) : (
              <p className="text-sm text-[var(--text-muted)] mb-3">No message.</p>
            )}
            <dl>
              <Row label="Service">{displayService(lead)}</Row>
              <Row label="City">{hasCity(lead) ? lead.city : <span className="text-[var(--text-muted)]">Not given</span>}</Row>
              <Row label="Address">
                {lead.address ? (
                  <span className="whitespace-pre-wrap">{lead.address}</span>
                ) : (
                  <span className="text-[var(--text-muted)]">Not given</span>
                )}
              </Row>
              {lead.timing && lead.timing !== NOT_SPECIFIED && <Row label="Timing">{lead.timing}</Row>}
              {details.map(([k, v]) => (
                <Row key={k} label={DETAIL_LABELS[k] ?? k}>
                  {Array.isArray(v) ? v.join(", ") : String(v)}
                </Row>
              ))}
            </dl>
          </Section>

          <Section title="Notes" icon={<StickyNote className="w-4 h-4 text-[var(--text-muted)]" />}>
            {(lead.notes?.length ?? 0) < LEAD_NOTES_MAX ? (
              <div className="mb-4">
                <label htmlFor="note" className="sr-only">
                  New note
                </label>
                <textarea
                  id="note"
                  className="input textarea text-sm !min-h-[80px]"
                  rows={3}
                  maxLength={LEAD_NOTE_MAX_LENGTH}
                  placeholder="e.g. Called, left a voicemail"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote();
                  }}
                />
                {notePhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {notePhotos.map((src, i) => (
                      <div key={i} className="relative w-20 h-20">
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(src)}
                          aria-label={`View photo ${i + 1}`}
                          className="w-full h-full rounded-md overflow-hidden border border-[var(--border-light)]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise */}
                          <img src={src} alt={`Photo ${i + 1} for the new note`} className="w-full h-full object-cover" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotePhotos((p) => p.filter((_, j) => j !== i))}
                          aria-label={`Remove photo ${i + 1}`}
                          className="absolute -top-2 -right-2 p-1 rounded-full bg-white border border-[var(--border-light)] shadow text-[var(--text-muted)] hover:text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 mt-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <label
                      className={`inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-teal)] ${
                        notePhotos.length >= LEAD_NOTE_IMAGES_MAX || preparingPhotos || busy === "note"
                          ? "opacity-50 pointer-events-none"
                          : "cursor-pointer hover:underline"
                      }`}
                    >
                      {preparingPhotos ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      {preparingPhotos ? "Preparing..." : "Add photos"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        disabled={notePhotos.length >= LEAD_NOTE_IMAGES_MAX || preparingPhotos || busy === "note"}
                        onChange={(e) => {
                          pickPhotos(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <span className="text-xs text-[var(--text-muted)]">
                      {noteText.length.toLocaleString("en-CA")} / {LEAD_NOTE_MAX_LENGTH.toLocaleString("en-CA")}
                    </span>
                  </div>
                  <button
                    onClick={saveNote}
                    disabled={busy === "note" || preparingPhotos || (!noteText.trim() && notePhotos.length === 0)}
                    className="btn btn-primary btn-sm"
                  >
                    {busy === "note" ? "Saving..." : "Add note"}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)] mb-3">This lead has the maximum of {LEAD_NOTES_MAX} notes.</p>
            )}
            {notes.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No notes yet.</p>
            ) : (
              <ol className="relative border-l border-[var(--border-light)] ml-1.5 space-y-4">
                {notes.map((n, i) => (
                  <li key={`${n.at}-${i}`} className="pl-4 relative">
                    <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-[var(--accent-teal)] ring-2 ring-white" />
                    <p className="text-xs text-[var(--text-muted)]" title={formatDateTime(n.at)}>
                      {formatDateTime(n.at)}
                    </p>
                    {n.text && <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words">{n.text}</p>}
                    {Array.isArray(n.images) && n.images.length > 0 && <NotePhotos ids={n.images} />}
                  </li>
                ))}
              </ol>
            )}
            {previewPhoto && <PhotoViewer src={previewPhoto} onClose={() => setPreviewPhoto(null)} />}
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Contact">
            <dl>
              <Row label="Phone">{hasPhone(lead) ? lead.phone : <span className="text-[var(--text-muted)]">Not given</span>}</Row>
              <Row label="Email">{lead.email || <span className="text-[var(--text-muted)]">Not given</span>}</Row>
              <Row label="Prefers">{PREFERRED[lead.preferredContact] ?? lead.preferredContact}</Row>
            </dl>
          </Section>

          <Section title="Client">
            {lead.clientId ? (
              <div className="flex items-start gap-2 text-sm">
                <UserRoundCheck className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                <p className="text-[var(--text-primary)]">
                  Saved as client{clientName ? `: ${clientName}` : ""}.{" "}
                  <Link href="/admin/clients" className="font-medium text-[var(--accent-teal)] underline underline-offset-2">
                    Open Clients
                  </Link>
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs text-[var(--text-muted)] mb-3">
                  Adds this person to Clients so you can send an estimate or invoice. An existing client with the same
                  phone or email is reused.
                </p>
                <button onClick={saveAsClient} disabled={busy === "client"} className="btn btn-outline btn-sm w-full !h-11">
                  {busy === "client" ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  Save as client
                </button>
              </>
            )}
          </Section>

          {lead.leadRef && (
            <Section title="Invoice and estimate">
              <p className="text-xs text-[var(--text-muted)] mb-3">
                Made from this lead, they get the same id: invoice {leadInvoiceNumber(lead.leadRef)}, estimate{" "}
                {leadEstimateNumber(lead.leadRef)}.
              </p>
              <div className="space-y-2">
                {linked?.invoiceId ? (
                  <Link href={`/admin/invoices/view?id=${linked.invoiceId}`} className="btn btn-outline btn-sm w-full !h-11">
                    <FileText className="w-4 h-4" />
                    Open invoice {leadInvoiceNumber(lead.leadRef)}
                  </Link>
                ) : (
                  <Link href={`/admin/invoices/new?lead=${lead.id}`} className="btn btn-primary btn-sm w-full !h-11">
                    <FileText className="w-4 h-4" />
                    Create invoice
                  </Link>
                )}
                {linked?.estimateId ? (
                  <Link href={`/admin/estimates/view?id=${linked.estimateId}`} className="btn btn-outline btn-sm w-full !h-11">
                    <ClipboardList className="w-4 h-4" />
                    Open estimate {leadEstimateNumber(lead.leadRef)}
                  </Link>
                ) : (
                  <Link href={`/admin/estimates/new?lead=${lead.id}`} className="btn btn-outline btn-sm w-full !h-11">
                    <ClipboardList className="w-4 h-4" />
                    Create estimate
                  </Link>
                )}
              </div>
            </Section>
          )}

          <Section title="Where it came from" icon={<Bell className="w-4 h-4 text-[var(--text-muted)]" />}>
            <dl>
              <Row label="Origin">{originLabel(lead)}</Row>
              <Row label="Received">{formatDateTime(lead.createdAt)}</Row>
              <Row label="Alert">
                {botStatusText(lead.status)}
                {lead.status === "notified" && lead.notifiedAt && (
                  <span className="block text-xs text-[var(--text-muted)]">{formatDateTime(lead.notifiedAt)}</span>
                )}
              </Row>
              {lead.page && <Row label="Page">{lead.page}</Row>}
              {attribution.map(([k, v]) => (
                <Row key={k} label={ATTRIBUTION_LABELS[k] ?? k}>
                  <span className="break-all">{String(v)}</span>
                </Row>
              ))}
              {isManual && lead.createdBy && <Row label="Added by">{lead.createdBy}</Row>}
              {lead.updatedAt && <Row label="Last change">{formatDateTime(lead.updatedAt)}</Row>}
            </dl>
          </Section>

          <button
            onClick={() => setConfirmDelete(true)}
            className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete lead
          </button>
        </div>
      </div>

      {editOpen && (
        <LeadFormModal
          mode="edit"
          lead={lead}
          now={now}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            show("success", "Details saved");
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this lead?"
          message={
            <>
              <strong>{lead.name}</strong> and all its notes and photos will be removed. This cannot be undone.
              {!isManual && " To keep a record of a real customer instead, set the stage to Lost."}
            </>
          }
          confirmLabel="Delete"
          busy={busy === "delete"}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
