"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { LEAD_FOUND_VIA, LEAD_STAGES, type LeadFoundVia, type LeadStage } from "@/lib/db";
import { STAGE_STYLES, stageLabel } from "./leadDisplay";

export function LeadStageBadge({ stage }: { stage: LeadStage }) {
  const style = STAGE_STYLES[stage];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${style.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {stageLabel(stage)}
    </span>
  );
}

/**
 * Coloured pill that is also a native select (best on phones). Saving is the
 * caller's job; `saving` shows a spinner and disables it.
 */
export function LeadStageSelect({
  stage,
  onChange,
  saving = false,
  size = "sm",
  label = "Stage",
}: {
  stage: LeadStage;
  onChange: (stage: LeadStage) => void;
  saving?: boolean;
  size?: "sm" | "md";
  label?: string;
}) {
  const style = STAGE_STYLES[stage];
  return (
    <span
      className={`relative inline-flex items-center rounded-full font-semibold ${style.pill} ${
        size === "md" ? "h-11 text-sm" : "h-9 text-xs"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <span className={`absolute left-3 w-1.5 h-1.5 rounded-full pointer-events-none ${style.dot}`} />
      <select
        aria-label={label}
        value={stage}
        disabled={saving}
        onChange={(e) => onChange(e.target.value as LeadStage)}
        className={`appearance-none bg-transparent rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)] disabled:cursor-wait h-full ${
          size === "md" ? "pl-7 pr-9" : "pl-6 pr-8"
        }`}
      >
        {LEAD_STAGES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {saving ? (
        <Loader2 className="absolute right-2.5 w-3.5 h-3.5 animate-spin pointer-events-none" />
      ) : (
        <ChevronDown className="absolute right-2.5 w-3.5 h-3.5 pointer-events-none opacity-70" />
      )}
    </span>
  );
}

/**
 * "Source" drop-down (where the customer heard of us). Unset until the owner
 * picks one; once set it cannot go back to blank. Saving is the caller's job.
 */
export function LeadFoundViaSelect({
  value,
  onChange,
  saving = false,
  label = "Source",
}: {
  value: LeadFoundVia | undefined;
  onChange: (value: LeadFoundVia) => void;
  saving?: boolean;
  label?: string;
}) {
  return (
    <span
      className={`relative inline-flex items-center h-9 text-xs rounded-full border border-[var(--border-light)] bg-white ${
        value ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-muted)]"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <select
        aria-label={label}
        value={value ?? ""}
        disabled={saving}
        onChange={(e) => e.target.value && onChange(e.target.value as LeadFoundVia)}
        className="appearance-none bg-transparent rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)] disabled:cursor-wait h-full pl-3 pr-8"
      >
        {!value && (
          <option value="" disabled>
            Pick source
          </option>
        )}
        {LEAD_FOUND_VIA.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {saving ? (
        <Loader2 className="absolute right-2.5 w-3.5 h-3.5 animate-spin pointer-events-none" />
      ) : (
        <ChevronDown className="absolute right-2.5 w-3.5 h-3.5 pointer-events-none opacity-70" />
      )}
    </span>
  );
}
