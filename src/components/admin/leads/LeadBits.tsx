"use client";

import { CalendarClock, Globe, Mail, MessageSquare, PenLine, Phone, Warehouse } from "lucide-react";
import type { Lead } from "@/lib/db";
import {
  adTag,
  followUpState,
  formatDay,
  hasPhone,
  leadOrigin,
  originLabel,
  phoneHref,
} from "./leadDisplay";

const tagBase =
  "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap";

export function OriginTag({ lead }: { lead: Lead }) {
  const origin = leadOrigin(lead);
  const Icon = origin === "manual" ? PenLine : origin === "garage" ? Warehouse : Globe;
  return (
    <span
      className={`${tagBase} bg-[var(--neutral-light-gray)] text-[var(--text-secondary)]`}
      title={origin === "manual" ? "Added by hand" : undefined}
    >
      <Icon className="w-3 h-3" />
      {originLabel(lead)}
    </span>
  );
}

export function AdTag({ lead }: { lead: Lead }) {
  const tag = adTag(lead);
  if (!tag) return null;
  return (
    <span className={`${tagBase} bg-[var(--gold-100)] text-[var(--gold-700)]`} title="How this visitor found the site">
      {tag}
    </span>
  );
}

export function FollowUpChip({
  lead,
  today,
  now,
  wrap = false,
}: {
  lead: Lead;
  today: string;
  now: number;
  /** Let the text break onto two lines (narrow table column). */
  wrap?: boolean;
}) {
  const state = followUpState(lead, today);
  if (!state || !lead.followUpOn) return null;
  const day = formatDay(lead.followUpOn, now);
  const config = {
    overdue: { cls: "bg-red-50 text-red-700 ring-1 ring-red-200", text: `Overdue · ${day}` },
    today: { cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", text: "Follow up today" },
    upcoming: { cls: "bg-[var(--neutral-light-gray)] text-[var(--text-secondary)]", text: `Follow up ${day}` },
    closed: { cls: "bg-[var(--neutral-light-gray)] text-[var(--text-muted)]", text: `Follow-up ${day}` },
  }[state];
  return (
    <span className={`${wrap ? tagBase.replace("whitespace-nowrap", "whitespace-normal") : tagBase} ${config.cls}`}>
      <CalendarClock className="w-3 h-3 shrink-0" />
      {config.text}
    </span>
  );
}

const iconBtn =
  "inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-lg border border-[var(--border-light)] bg-white text-[var(--text-secondary)] hover:text-[var(--accent-teal)] hover:border-[var(--accent-teal)] active:bg-[var(--neutral-light-gray)] transition-colors";

/** Tap-to-call / text / email; renders only what the lead has. */
export function ContactButtons({ lead, className = "" }: { lead: Lead; className?: string }) {
  const phone = hasPhone(lead) ? phoneHref(lead.phone) : null;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      {phone && (
        <>
          <a href={`tel:${phone}`} onClick={stop} className={iconBtn} aria-label={`Call ${lead.name}`} title="Call">
            <Phone className="w-4 h-4" />
          </a>
          <a href={`sms:${phone}`} onClick={stop} className={iconBtn} aria-label={`Text ${lead.name}`} title="Text">
            <MessageSquare className="w-4 h-4" />
          </a>
        </>
      )}
      {lead.email && (
        <a href={`mailto:${lead.email}`} onClick={stop} className={iconBtn} aria-label={`Email ${lead.name}`} title="Email">
          <Mail className="w-4 h-4" />
        </a>
      )}
    </div>
  );
}
