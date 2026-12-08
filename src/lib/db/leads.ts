"use client";

/**
 * Leads = documents in the `inquiries` collection.
 *
 * Website quote requests are created by the public form (src/lib/inquiries/submit.ts);
 * the owner adds phone/text/walk-in leads by hand here. Both share one shape so the
 * Leads screen, firestore.rules and the n8n lead bot see the same thing.
 *
 * Ownership:
 * - `status`, `notifiedAt`, `telegramMessageId` belong to the n8n lead bot, which alerts
 *   on `status == "new"` and then sets "notified". The admin panel never writes them on
 *   an existing lead. Leads added by hand are created with `status: "manual"` so the
 *   bot does not send a Telegram alert for something the owner typed in.
 * - `stage`, `notes`, `followUpOn`, `clientId`, `updatedAt` belong to the admin panel.
 */
import { Timestamp, arrayUnion, deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { INQUIRY_SERVICES, type InquiryService } from "@/lib/inquiries/schema";
import { COLLECTIONS, clean, db, getAll, newId, nowIso } from "./core";
import type { Lead, LeadNote, LeadSource, LeadStage } from "./types";

export const LEAD_STAGES: { value: LeadStage; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "quoted", label: "Quoted" },
  { value: "booked", label: "Booked" },
  { value: "done", label: "Done" },
  { value: "lost", label: "Lost" },
];

export const LEAD_SOURCES: { value: LeadSource; label: string }[] = [
  { value: "phone-call", label: "Phone call" },
  { value: "text-message", label: "Text message" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "google-profile", label: "Google profile" },
  { value: "social", label: "Social media" },
  { value: "referral", label: "Referral" },
  { value: "walk-in", label: "Walk-in" },
  { value: "other", label: "Other" },
];

export const LEAD_NOTE_MAX_LENGTH = 1000;
export const LEAD_NOTES_MAX = 50;
/** Shown (and stored) when a lead has no phone number; the rules require a value. */
export const NO_PHONE = "Not provided";
export const NOT_SPECIFIED = "Not specified";
/** Prefix the sister site (jdgaragedoors.ca) puts on `serviceLabel`. */
export const GARAGE_SITE_PREFIX = "[jdgaragedoors.ca]";

/** Missing stage (older documents) = "new". */
export const leadStage = (lead: Pick<Lead, "stage">): LeadStage => lead.stage ?? "new";

/** Firestore Timestamp, ISO string, millis or missing → ISO string or null. */
function toIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === "number") return new Date(value).toISOString();
  if (typeof value === "object" && value !== null && "toDate" in value && typeof value.toDate === "function") {
    return (value.toDate() as Date).toISOString();
  }
  return null;
}

function normalise(raw: Record<string, unknown> & { id: string }): Lead {
  return {
    ...(raw as unknown as Lead),
    service: String(raw.service ?? "other"),
    serviceLabel: String(raw.serviceLabel ?? ""),
    details: (raw.details as Record<string, unknown>) ?? {},
    city: String(raw.city ?? NOT_SPECIFIED),
    timing: String(raw.timing ?? NOT_SPECIFIED),
    message: String(raw.message ?? ""),
    name: String(raw.name ?? ""),
    phone: String(raw.phone ?? NO_PHONE),
    email: String(raw.email ?? ""),
    preferredContact: String(raw.preferredContact ?? "phone"),
    page: String(raw.page ?? ""),
    status: String(raw.status ?? ""),
    createdAt: toIso(raw.createdAt),
    notifiedAt: toIso(raw.notifiedAt),
    notes: Array.isArray(raw.notes) ? (raw.notes as LeadNote[]) : [],
  };
}

const createdMillis = (lead: Lead) => (lead.createdAt ? Date.parse(lead.createdAt) : 0);

/** Every lead, newest first. Sorted in memory: `createdAt` types differ across old docs. */
export async function listLeads(): Promise<Lead[]> {
  const rows = await getAll<Record<string, unknown> & { id: string }>(COLLECTIONS.inquiries);
  return rows.map(normalise).sort((a, b) => createdMillis(b) - createdMillis(a));
}

export async function getLead(id: string): Promise<Lead | null> {
  const snap = await getDoc(doc(db(), COLLECTIONS.inquiries, id));
  return snap.exists() ? normalise({ id: snap.id, ...snap.data() }) : null;
}

export function serviceLabelFor(service: string): string {
  return INQUIRY_SERVICES.find((s) => s.value === service)?.label ?? "Something else";
}

export type ManualLeadInput = {
  name: string;
  phone?: string;
  email?: string;
  service: InquiryService;
  source: LeadSource;
  city?: string;
  message?: string;
  /** When the call/text came in; defaults to now. */
  receivedAt?: Date;
  firstNote?: string;
  followUpOn?: string | null;
};

/** Save a lead the owner typed in (phone call, text, walk-in…). */
export async function createManualLead(input: ManualLeadInput): Promise<Lead> {
  const id = newId();
  const now = nowIso();
  const phone = input.phone?.trim() ?? "";
  const email = input.email?.trim() ?? "";
  const note = input.firstNote?.trim().slice(0, LEAD_NOTE_MAX_LENGTH);
  const received = input.receivedAt && !Number.isNaN(input.receivedAt.getTime()) ? input.receivedAt : new Date();
  const data = clean({
    service: input.service,
    serviceLabel: serviceLabelFor(input.service),
    details: {},
    city: input.city?.trim() || NOT_SPECIFIED,
    timing: NOT_SPECIFIED,
    message: input.message?.trim() ?? "",
    name: input.name.trim(),
    phone: phone || NO_PHONE,
    email,
    preferredContact: phone ? "phone" : "email",
    page: "",
    // "manual", never "new": the lead bot only alerts on "new".
    status: "manual",
    stage: "new" as LeadStage,
    notes: note ? [{ at: now, text: note }] : [],
    followUpOn: input.followUpOn || null,
    source: input.source,
    createdBy: getFirebaseAuth().currentUser?.email ?? "",
    updatedAt: now,
  });
  // Added after clean(): clean() would flatten the Timestamp into a plain map.
  const createdAt = Timestamp.fromDate(received);
  await setDoc(doc(db(), COLLECTIONS.inquiries, id), { ...data, createdAt });
  return normalise({ id, ...data, createdAt });
}

export type LeadPatch = Partial<{
  name: string;
  phone: string;
  email: string;
  service: InquiryService;
  city: string;
  message: string;
  stage: LeadStage;
  followUpOn: string | null;
  clientId: string | null;
  source: LeadSource;
}>;

/**
 * Update admin-editable fields. Never touches `status`, `notifiedAt`,
 * `telegramMessageId` or `createdAt` (the rules refuse those too).
 */
export async function updateLead(id: string, patch: LeadPatch): Promise<void> {
  const out: Record<string, unknown> = { updatedAt: nowIso() };
  if (patch.name !== undefined) out.name = patch.name.trim();
  if (patch.phone !== undefined) out.phone = patch.phone.trim() || NO_PHONE;
  if (patch.email !== undefined) out.email = patch.email.trim();
  if (patch.city !== undefined) out.city = patch.city.trim() || NOT_SPECIFIED;
  if (patch.message !== undefined) out.message = patch.message.trim();
  if (patch.stage !== undefined) out.stage = patch.stage;
  if (patch.followUpOn !== undefined) out.followUpOn = patch.followUpOn || null;
  if (patch.clientId !== undefined) out.clientId = patch.clientId || null;
  if (patch.source !== undefined) out.source = patch.source;
  if (patch.service !== undefined) {
    out.service = patch.service;
    // Keep the garage-site prefix so the lead's origin does not change.
    const current = await getDoc(doc(db(), COLLECTIONS.inquiries, id));
    const label = String(current.data()?.serviceLabel ?? "");
    const prefix = label.startsWith(GARAGE_SITE_PREFIX) ? `${GARAGE_SITE_PREFIX} ` : "";
    out.serviceLabel = `${prefix}${serviceLabelFor(patch.service)}`;
  }
  await updateDoc(doc(db(), COLLECTIONS.inquiries, id), clean(out));
}

/**
 * Append a note. One atomic write (`arrayUnion`), so a note saved while another
 * field of the same lead is being changed can never be lost. The 50-note cap is
 * enforced by the screen (it hides the box) and by firestore.rules.
 */
export async function addLeadNote(id: string, text: string): Promise<LeadNote> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Write a note first.");
  if (trimmed.length > LEAD_NOTE_MAX_LENGTH) {
    throw new Error(`Keep notes under ${LEAD_NOTE_MAX_LENGTH.toLocaleString("en-CA")} characters.`);
  }
  const note: LeadNote = { at: nowIso(), text: trimmed };
  await updateDoc(doc(db(), COLLECTIONS.inquiries, id), { notes: arrayUnion(note), updatedAt: note.at });
  return note;
}

/** Delete a lead added by hand. Website leads are never deleted; mark them "Lost". */
export async function deleteLead(id: string): Promise<void> {
  const lead = await getLead(id);
  if (!lead) return;
  if (lead.status !== "manual") {
    throw new Error("Website leads cannot be deleted. Set the stage to Lost instead.");
  }
  await deleteDoc(doc(db(), COLLECTIONS.inquiries, id));
}
