/**
 * Sorting for the leads list (pure functions, no Firebase). Every sortable value can be
 * empty (no follow-up date, no city, email-only lead...); empty values always go last,
 * whichever direction is chosen.
 */
import { LEAD_FOUND_VIA, LEAD_STAGES, leadStage, type Lead } from "@/lib/db";
import { displayService, hasCity, hasPhone, originLabel } from "./leadDisplay";

export type LeadSortKey = "received" | "name" | "source" | "service" | "origin" | "city" | "followUp" | "stage" | "contact";
export type SortDir = "asc" | "desc";
export type LeadSort = { key: LeadSortKey; dir: SortDir };

/** Newest first, the order the list has always used. */
export const DEFAULT_LEAD_SORT: LeadSort = { key: "received", dir: "desc" };

export const LEAD_SORT_OPTIONS: { value: LeadSortKey; label: string }[] = [
  { value: "received", label: "Received" },
  { value: "name", label: "Name" },
  { value: "source", label: "Source" },
  { value: "service", label: "Service" },
  { value: "origin", label: "Where from" },
  { value: "city", label: "City" },
  { value: "followUp", label: "Follow-up date" },
  { value: "stage", label: "Stage" },
  { value: "contact", label: "Phone / email" },
];

/** Direction used when a column is first picked: dates newest first, follow-ups soonest first. */
export const defaultDir = (key: LeadSortKey): SortDir => (key === "received" ? "desc" : "asc");

/** Short words for the direction button, so "asc"/"desc" never shows. */
export function dirLabel(key: LeadSortKey, dir: SortDir): string {
  if (key === "received") return dir === "desc" ? "Newest first" : "Oldest first";
  if (key === "followUp") return dir === "asc" ? "Soonest first" : "Latest first";
  if (key === "stage") return dir === "asc" ? "New to Lost" : "Lost to New";
  return dir === "asc" ? "A to Z" : "Z to A";
}

const stageOrder = new Map(LEAD_STAGES.map((s, i) => [s.value, i]));

function sortValue(lead: Lead, key: LeadSortKey): string | number | null {
  switch (key) {
    case "received": {
      const ms = lead.createdAt ? Date.parse(lead.createdAt) : NaN;
      return Number.isNaN(ms) ? null : ms;
    }
    case "name":
      return lead.name.trim() || null;
    case "source":
      return LEAD_FOUND_VIA.find((s) => s.value === lead.foundVia)?.label ?? null;
    case "service":
      return displayService(lead);
    case "origin":
      return originLabel(lead);
    case "city":
      return hasCity(lead) ? lead.city.trim() : null;
    case "followUp":
      return lead.followUpOn || null;
    case "stage":
      return stageOrder.get(leadStage(lead)) ?? 0;
    case "contact":
      return hasPhone(lead) ? lead.phone.replace(/\D/g, "") : lead.email.trim() || null;
  }
}

const collator = new Intl.Collator("en-CA", { sensitivity: "base", numeric: true });

/** A sorted copy; ties keep the newest lead first. */
export function sortLeads(leads: readonly Lead[], { key, dir }: LeadSort): Lead[] {
  const sign = dir === "asc" ? 1 : -1;
  const received = (l: Lead) => (l.createdAt ? Date.parse(l.createdAt) || 0 : 0);
  return leads
    .map((lead) => ({ lead, v: sortValue(lead, key) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) {
        if (a.v !== b.v) return a.v === null ? 1 : -1;
      } else {
        const c =
          typeof a.v === "number" && typeof b.v === "number"
            ? a.v - b.v
            : collator.compare(String(a.v), String(b.v));
        if (c !== 0) return c * sign;
      }
      return received(b.lead) - received(a.lead);
    })
    .map((x) => x.lead);
}
