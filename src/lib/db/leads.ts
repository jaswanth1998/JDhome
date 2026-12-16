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
 * - `stage`, `notes`, `followUpOn`, `clientId`, `updatedAt`, `leadRef`, `address` belong to the admin panel.
 */
import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { INQUIRY_SERVICES, type InquiryService } from "@/lib/inquiries/schema";
import { COLLECTIONS, clean, db, getAll, newId, nowIso } from "./core";
import type { Lead, LeadFoundVia, LeadImage, LeadNote, LeadSource, LeadStage } from "./types";

export const LEAD_STAGES: { value: LeadStage; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "quoted", label: "Quoted" },
  { value: "approved", label: "Approved" },
  { value: "booked", label: "Booked" },
  { value: "pending-payment", label: "Pending payment" },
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

/** "Source" dropdown on the Leads page (owner's list, 2026-12-13). */
export const LEAD_FOUND_VIA: { value: LeadFoundVia; label: string }[] = [
  { value: "wom", label: "WOM" },
  { value: "nextdoor", label: "Nextdoor" },
  { value: "garage-door-pro", label: "Garage Door Pro" },
  { value: "website", label: "Website" },
  { value: "facebook-marketplace", label: "Facebook Marketplace" },
  { value: "returning-customer", label: "Returning customer" },
];

export const LEAD_NOTE_MAX_LENGTH = 1000;
export const LEAD_NOTES_MAX = 50;
/** Photos per note (owner request 2026-12-15). Each one is its own `leadImages` doc. */
export const LEAD_NOTE_IMAGES_MAX = 4;
/** Longest accepted image data URL. A Firestore doc is 1 MiB max; the screen shrinks photos well below this. */
export const LEAD_IMAGE_MAX_CHARS = 900_000;
export const LEAD_ADDRESS_MAX_LENGTH = 200;
/** Shown (and stored) when a lead has no phone number; the rules require a value. */
export const NO_PHONE = "Not provided";
export const NOT_SPECIFIED = "Not specified";
/** Prefix the sister site (jdgaragedoors.ca) puts on `serviceLabel`. */
export const GARAGE_SITE_PREFIX = "[jdgaragedoors.ca]";

// ---------- Lead ids (owner request 2026-12-09) ----------
//
// Every lead gets a random 6-character code in `leadRef`, e.g. "7K2Q9X". It is
// shown as lead L7K2Q9X; the invoice made from that lead is I7K2Q9X and its
// estimate E7K2Q9X. Invoices and estimates made without a lead keep the
// INV-/EST-YYYYMM-NNN numbers. The code is assigned by the admin panel (the
// public form cannot write it), the first time a lead is listed or opened.

/** No 0/O, 1/I/L: the code is read out on the phone and typed by hand. */
const LEAD_REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LEAD_REF_LENGTH = 6;

function randomLeadRef(): string {
  const bytes = new Uint32Array(LEAD_REF_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => LEAD_REF_ALPHABET[b % LEAD_REF_ALPHABET.length]).join("");
}

/** Lead id as shown on screen: "L7K2Q9X" (empty until the code is assigned). */
export const leadIdLabel = (lead: Pick<Lead, "leadRef">) => (lead.leadRef ? `L${lead.leadRef}` : "");
/** Invoice number for an invoice made from this lead. */
export const leadInvoiceNumber = (leadRef: string) => `I${leadRef}`;
/** Estimate number for an estimate made from this lead. */
export const leadEstimateNumber = (leadRef: string) => `E${leadRef}`;

async function leadRefTaken(ref: string): Promise<boolean> {
  const snap = await getDocs(query(collection(db(), COLLECTIONS.inquiries), where("leadRef", "==", ref), limit(1)));
  return !snap.empty;
}

/**
 * Give one lead its code if it has none yet and return the code. Inside a
 * transaction, so two open tabs can never give the same lead two codes.
 * `taken` (codes already known to be in use) skips the uniqueness query.
 */
export async function ensureLeadRef(id: string, taken?: Set<string>): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = randomLeadRef();
    if (taken ? taken.has(candidate) : await leadRefTaken(candidate)) continue;
    const ref = await runTransaction(db(), async (tx) => {
      const leadDoc = doc(db(), COLLECTIONS.inquiries, id);
      const snap = await tx.get(leadDoc);
      if (!snap.exists()) throw new Error("This lead no longer exists.");
      const existing = snap.data().leadRef;
      if (typeof existing === "string" && existing) return existing;
      tx.update(leadDoc, { leadRef: candidate });
      return candidate;
    });
    taken?.add(ref);
    return ref;
  }
  throw new Error("Could not create a lead id. Try again.");
}

/**
 * Give every lead in the list that has no code one, and return the list with
 * the codes filled in. Leads that fail keep no code and are retried next time.
 */
export async function ensureLeadRefs(leads: Lead[]): Promise<Lead[]> {
  const missing = leads.filter((l) => !l.leadRef);
  if (missing.length === 0) return leads;
  const taken = new Set(leads.map((l) => l.leadRef).filter((r): r is string => !!r));
  const assigned = new Map<string, string>();
  for (const lead of missing) {
    try {
      assigned.set(lead.id, await ensureLeadRef(lead.id, taken));
    } catch {
      /* retried on the next load */
    }
  }
  return leads.map((l) => (assigned.has(l.id) ? { ...l, leadRef: assigned.get(l.id) } : l));
}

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
    leadRef: typeof raw.leadRef === "string" && raw.leadRef ? raw.leadRef : undefined,
    address: typeof raw.address === "string" ? raw.address : "",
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
  /** Job address; copied into invoices and estimates made from the lead. */
  address?: string;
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
  // The address goes in a second write: the create rule for hand-added leads
  // lists its fields exactly and has no `address`, while admin updates may set it.
  const address = input.address?.trim().slice(0, LEAD_ADDRESS_MAX_LENGTH) ?? "";
  if (address) {
    try {
      await updateDoc(doc(db(), COLLECTIONS.inquiries, id), { address });
    } catch {
      return normalise({ id, ...data, createdAt });
    }
  }
  return normalise({ id, ...data, createdAt, ...(address ? { address } : {}) });
}

export type LeadPatch = Partial<{
  name: string;
  phone: string;
  email: string;
  service: InquiryService;
  city: string;
  address: string;
  message: string;
  stage: LeadStage;
  followUpOn: string | null;
  clientId: string | null;
  source: LeadSource;
  foundVia: LeadFoundVia;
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
  if (patch.address !== undefined) out.address = patch.address.trim().slice(0, LEAD_ADDRESS_MAX_LENGTH);
  if (patch.message !== undefined) out.message = patch.message.trim();
  if (patch.stage !== undefined) out.stage = patch.stage;
  if (patch.followUpOn !== undefined) out.followUpOn = patch.followUpOn || null;
  if (patch.clientId !== undefined) out.clientId = patch.clientId || null;
  if (patch.source !== undefined) out.source = patch.source;
  if (patch.foundVia !== undefined) out.foundVia = patch.foundVia;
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
 * Append a note, optionally with photos (JPEG data URLs, already shrunk by the screen).
 * One atomic batch: each photo goes to its own `leadImages/{id}` doc (the lead doc stays
 * small) and the note, holding the photo ids, is appended with `arrayUnion`, so a note
 * saved while another field of the same lead is being changed can never be lost. The
 * 50-note cap is enforced by the screen (it hides the box) and by firestore.rules.
 */
export async function addLeadNote(id: string, text: string, images: string[] = []): Promise<LeadNote> {
  const trimmed = text.trim();
  if (!trimmed && images.length === 0) throw new Error("Write a note or add a photo first.");
  if (trimmed.length > LEAD_NOTE_MAX_LENGTH) {
    throw new Error(`Keep notes under ${LEAD_NOTE_MAX_LENGTH.toLocaleString("en-CA")} characters.`);
  }
  if (images.length > LEAD_NOTE_IMAGES_MAX) throw new Error(`Add at most ${LEAD_NOTE_IMAGES_MAX} photos to one note.`);
  if (images.some((d) => !d.startsWith("data:image/") || d.length > LEAD_IMAGE_MAX_CHARS)) {
    throw new Error("One of the photos is too large. Try a smaller photo.");
  }
  const at = nowIso();
  const batch = writeBatch(db());
  const imageIds = images.map((data) => {
    const imageId = newId();
    const record: Omit<LeadImage, "id"> = { leadId: id, data, createdAt: at };
    batch.set(doc(db(), COLLECTIONS.leadImages, imageId), record);
    return imageId;
  });
  const note: LeadNote = imageIds.length ? { at, text: trimmed, images: imageIds } : { at, text: trimmed };
  batch.update(doc(db(), COLLECTIONS.inquiries, id), { notes: arrayUnion(note), updatedAt: at });
  await batch.commit();
  return note;
}

/** The data URL of one note photo, or null if it was removed. */
export async function getLeadImage(imageId: string): Promise<string | null> {
  const snap = await getDoc(doc(db(), COLLECTIONS.leadImages, imageId));
  const data = snap.exists() ? snap.data().data : null;
  return typeof data === "string" ? data : null;
}

/** Delete a lead (website or added by hand) and its note photos. This cannot be undone. */
export async function deleteLead(id: string): Promise<void> {
  const ref = doc(db(), COLLECTIONS.inquiries, id);
  const snap = await getDoc(ref);
  const notes = Array.isArray(snap.data()?.notes) ? (snap.data()?.notes as LeadNote[]) : [];
  const imageIds = notes.flatMap((n) => (Array.isArray(n.images) ? n.images : []));
  const batch = writeBatch(db());
  for (const imageId of imageIds) batch.delete(doc(db(), COLLECTIONS.leadImages, imageId));
  batch.delete(ref);
  await batch.commit();
}
