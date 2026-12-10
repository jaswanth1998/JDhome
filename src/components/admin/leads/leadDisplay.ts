/**
 * Display helpers for leads (pure functions, no Firebase). Pass `now` in rather than
 * reading the clock so components stay pure during render.
 */
import {
  GARAGE_SITE_PREFIX,
  LEAD_SOURCES,
  LEAD_STAGES,
  NO_PHONE,
  NOT_SPECIFIED,
  leadStage,
  type Lead,
  type LeadStage,
} from "@/lib/db";

export type LeadOrigin = "website" | "garage" | "manual";

export function leadOrigin(lead: Lead): LeadOrigin {
  if (lead.status === "manual") return "manual";
  if (lead.serviceLabel.startsWith(GARAGE_SITE_PREFIX)) return "garage";
  return "website";
}

export function originLabel(lead: Lead): string {
  const origin = leadOrigin(lead);
  if (origin === "manual") {
    return LEAD_SOURCES.find((s) => s.value === lead.source)?.label ?? "Added by hand";
  }
  return origin === "garage" ? "Garage site" : "Website";
}

/** The service as people should read it (garage-site prefix removed). */
export function displayService(lead: Lead): string {
  const label = lead.serviceLabel.startsWith(GARAGE_SITE_PREFIX)
    ? lead.serviceLabel.slice(GARAGE_SITE_PREFIX.length).trim()
    : lead.serviceLabel.trim();
  return label || "Something else";
}

/** "Google Ads" when an ad click id is present, else the UTM source, else null. */
export function adTag(lead: Lead): string | null {
  const a = lead.attribution;
  if (!a) return null;
  if (a.gclid || a.gbraid || a.wbraid) return "Google Ads";
  return a.utm_source ?? null;
}

export const stageLabel = (stage: LeadStage) =>
  LEAD_STAGES.find((s) => s.value === stage)?.label ?? "New";

export const STAGE_STYLES: Record<LeadStage, { pill: string; dot: string }> = {
  new: { pill: "bg-blue-100 text-blue-800", dot: "bg-blue-500" },
  contacted: { pill: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  quoted: { pill: "bg-violet-100 text-violet-800", dot: "bg-violet-500" },
  approved: { pill: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  booked: { pill: "bg-cyan-100 text-cyan-800", dot: "bg-cyan-600" },
  "pending-payment": { pill: "bg-orange-100 text-orange-800", dot: "bg-orange-500" },
  done: { pill: "bg-green-100 text-green-800", dot: "bg-green-600" },
  lost: { pill: "bg-gray-100 text-gray-600", dot: "bg-gray-400" },
};

export const hasPhone = (lead: Pick<Lead, "phone">) =>
  !!lead.phone && lead.phone !== NO_PHONE && lead.phone.replace(/\D/g, "").length >= 7;

/** `tel:`/`sms:` target: digits and a leading +. */
export const phoneHref = (phone: string) => phone.replace(/[^\d+]/g, "");

export const hasCity = (lead: Pick<Lead, "city">) => !!lead.city && lead.city !== NOT_SPECIFIED;

/** Last 10 digits, for matching the same phone number written differently. */
export const phoneKey = (phone: string | null | undefined) => {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : "";
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Unknown";
  return new Date(iso).toLocaleString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** `YYYY-MM-DD` → "Tue, Dec 9" (adds the year when it is not this year). */
export function formatDay(day: string, now: number): string {
  const d = new Date(day + "T00:00:00");
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function timeAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return "Date unknown";
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-CA", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

/** `YYYY-MM-DD` for a timestamp in the browser's timezone. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type FollowUpState = "overdue" | "today" | "upcoming" | "closed";

export function followUpState(lead: Lead, today: string): FollowUpState | null {
  if (!lead.followUpOn) return null;
  const stage = leadStage(lead);
  if (stage === "done" || stage === "lost") return "closed";
  if (lead.followUpOn < today) return "overdue";
  if (lead.followUpOn === today) return "today";
  return "upcoming";
}

/** Due today or overdue, on a lead that is still open. */
export const isFollowUpDue = (lead: Lead, today: string) => {
  const s = followUpState(lead, today);
  return s === "overdue" || s === "today";
};

/** Value for `<input type="datetime-local">` in the browser's timezone. */
export function toLocalInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${localDay(ms)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function botStatusText(status: string): string {
  if (status === "notified") return "Alert sent to Telegram";
  if (status === "new") return "Waiting for alert";
  if (status === "manual") return "Added by hand (no alert)";
  return status || "Unknown";
}
