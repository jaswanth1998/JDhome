"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowDown, ArrowDownUp, ArrowUp, Check, Inbox, MapPin, Plus, RefreshCw, Search, X } from "lucide-react";
import {
  LEAD_STAGES,
  ensureLeadRef,
  ensureLeadRefs,
  leadIdLabel,
  leadStage,
  listLeads,
  updateLead,
  type Lead,
  type LeadFoundVia,
  type LeadStage,
} from "@/lib/db";
import {
  AdTag,
  ContactButtons,
  DEFAULT_LEAD_SORT,
  LEAD_SORT_OPTIONS,
  FollowUpChip,
  LeadFormModal,
  LeadFoundViaSelect,
  LeadStageSelect,
  OriginTag,
  Toast,
  defaultDir,
  dirLabel,
  displayService,
  formatDateTime,
  hasCity,
  hasPhone,
  isFollowUpDue,
  leadOrigin,
  localDay,
  sortLeads,
  stageLabel,
  timeAgo,
  useToast,
  type LeadOrigin,
  type LeadSort,
  type LeadSortKey,
} from "@/components/admin/leads";

type OriginFilter = "all" | LeadOrigin;

/** Stages ticked when the Leads page opens: everything still in progress. */
const DEFAULT_STAGES: LeadStage[] = ["new", "contacted", "quoted", "approved", "booked", "pending-payment"];

const ORIGIN_OPTIONS:{ value: OriginFilter; label: string }[] = [
  { value: "all", label: "All origins" },
  { value: "website", label: "Website" },
  { value: "garage", label: "Garage site" },
  { value: "manual", label: "Added by hand" },
];

/** Desktop table columns; each header sorts by its own value. */
const COLUMNS: { label: string; key: LeadSortKey }[] = [
  { label: "Lead", key: "name" },
  { label: "Source", key: "source" },
  { label: "Service", key: "service" },
  { label: "Received", key: "received" },
  { label: "Follow-up", key: "followUp" },
  { label: "Stage", key: "stage" },
  { label: "Contact", key: "contact" },
];

function SummaryFigure({
  label,
  value,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone?: "alert";
  active?: boolean;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={`text-left bg-white rounded-xl border p-3 sm:p-4 transition-shadow ${
        active ? "border-[var(--accent-teal)] ring-1 ring-[var(--accent-teal)]" : "border-[var(--border-light)]"
      } ${onClick ? "hover:shadow-md cursor-pointer" : ""}`}
      {...(onClick ? { "aria-pressed": !!active, type: "button" as const } : {})}
    >
      <p className="text-[11px] sm:text-xs font-medium text-[var(--text-muted)] leading-tight">{label}</p>
      <p
        className={`text-xl sm:text-2xl font-bold mt-1 ${
          tone === "alert" && value > 0 ? "text-red-600" : "text-[var(--text-primary)]"
        }`}
      >
        {value}
      </p>
    </Comp>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-2" aria-label="Loading leads" role="status">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-white rounded-lg border border-[var(--border-light)] p-4 animate-pulse">
          <div className="flex justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-1/3 rounded bg-[var(--neutral-light-gray)]" />
              <div className="h-3 w-1/2 rounded bg-[var(--neutral-light-gray)]" />
            </div>
            <div className="h-8 w-24 rounded-full bg-[var(--neutral-light-gray)]" />
          </div>
          <div className="h-3 w-1/4 rounded bg-[var(--neutral-light-gray)] mt-4" />
        </div>
      ))}
    </div>
  );
}

export default function LeadsContent() {
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /** Page clock, refreshed on each load (keeps render pure). */
  const [now, setNow] = useState(0);

  // Stages shown; empty = all. Several can be picked at once (owner request 2026-12-09).
  // Opens on the open stages, without Done and Lost (owner request 2026-12-10).
  const [stages, setStages] = useState<LeadStage[]>(DEFAULT_STAGES);
  const [search, setSearch] = useState("");
  const [origin, setOrigin] = useState<OriginFilter>("all");
  const [dueOnly, setDueOnly] = useState(false);
  const [sort, setSort] = useState<LeadSort>(DEFAULT_LEAD_SORT);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [addOpenedAt, setAddOpenedAt] = useState<number | null>(null);
  const { toast, show, dismiss } = useToast();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listLeads();
        if (cancelled) return;
        setLeads(rows);
        setLoadError(null);
        // Leads without an id (website leads, older leads) get one in the background.
        if (rows.some((r) => !r.leadRef)) {
          void ensureLeadRefs(rows).then((withRefs) => {
            if (cancelled) return;
            const refs = new Map(withRefs.map((r) => [r.id, r.leadRef]));
            setLeads((current) => current.map((r) => (r.leadRef ? r : { ...r, leadRef: refs.get(r.id) })));
          });
        }
      } catch (e) {
        if (cancelled) return;
        setLoadError(e instanceof Error ? e.message : String(e));
      }
      if (cancelled) return;
      setNow(Date.now());
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const today = now ? localDay(now) : "";
  const thisMonth = today.slice(0, 7);

  const summary = useMemo(
    () => ({
      fresh: leads.filter((l) => leadStage(l) === "new").length,
      due: leads.filter((l) => isFollowUpDue(l, today)).length,
      month: leads.filter((l) => l.createdAt && localDay(Date.parse(l.createdAt)).slice(0, 7) === thisMonth).length,
    }),
    [leads, today, thisMonth],
  );

  // Search + origin + "due" filters first; tab counts reflect them.
  const narrowed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return leads.filter((l) => {
      if (origin !== "all" && leadOrigin(l) !== origin) return false;
      if (dueOnly && !isFollowUpDue(l, today)) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        leadIdLabel(l).toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q) ||
        (l.address ?? "").toLowerCase().includes(q) ||
        l.message.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && l.phone.replace(/\D/g, "").includes(qDigits))
      );
    });
  }, [leads, search, origin, dueOnly, today]);

  const counts = useMemo(() => {
    const c: Record<"all" | LeadStage, number> = { all: narrowed.length, new: 0, contacted: 0, quoted: 0, approved: 0, booked: 0, "pending-payment": 0, done: 0, lost: 0 };
    for (const l of narrowed) c[leadStage(l)] += 1;
    return c;
  }, [narrowed]);

  const visible = useMemo(
    () => sortLeads(stages.length === 0 ? narrowed : narrowed.filter((l) => stages.includes(leadStage(l))), sort),
    [narrowed, stages, sort],
  );

  /** Header click: same column flips the direction, a new column starts at its natural one. */
  const sortBy = (key: LeadSortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: defaultDir(key) }));
  const filtersOn = search.trim() !== "" || origin !== "all" || dueOnly || stages.length > 0;
  const onlyNew = stages.length === 1 && stages[0] === "new";

  /** Tapping a stage adds it to or removes it from the selection. */
  const toggleStage = (stage: LeadStage) =>
    setStages((current) => {
      const next = current.includes(stage) ? current.filter((s) => s !== stage) : [...current, stage];
      // Every stage picked is the same as "All".
      return next.length === LEAD_STAGES.length ? [] : next;
    });

  function clearFilters() {
    setSearch("");
    setOrigin("all");
    setDueOnly(false);
    setStages([]);
  }

  async function changeStage(lead: Lead, stage: LeadStage) {
    const previous = lead.stage;
    setSavingId(lead.id);
    setLeads((rows) => rows.map((r) => (r.id === lead.id ? { ...r, stage } : r)));
    try {
      await updateLead(lead.id, { stage });
      show("success", `${lead.name}: ${stageLabel(stage)}`);
    } catch {
      setLeads((rows) => rows.map((r) => (r.id === lead.id ? { ...r, stage: previous } : r)));
      show("error", "Could not save the stage. Check your connection and try again.");
    } finally {
      setSavingId(null);
    }
  }

  /** "Source" column (owner request 2026-12-13). */
  async function changeFoundVia(lead: Lead, foundVia: LeadFoundVia) {
    const previous = lead.foundVia;
    setSavingId(lead.id);
    setLeads((rows) => rows.map((r) => (r.id === lead.id ? { ...r, foundVia } : r)));
    try {
      await updateLead(lead.id, { foundVia });
      show("success", `${lead.name}: source saved`);
    } catch {
      setLeads((rows) => rows.map((r) => (r.id === lead.id ? { ...r, foundVia: previous } : r)));
      show("error", "Could not save the source. Check your connection and try again.");
    } finally {
      setSavingId(null);
    }
  }

  const open = (lead: Lead) => router.push(`/admin/leads/view?id=${lead.id}`);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Leads</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Quote requests and calls in one place</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[var(--border-light)] bg-white text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-60"
            aria-label="Refresh"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={() => setAddOpenedAt(Date.now())} className="btn btn-primary btn-sm !h-10">
            <Plus className="w-4 h-4" />
            Add lead
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-5">
        <SummaryFigure
          label="New"
          value={summary.fresh}
          active={onlyNew && !dueOnly}
          onClick={() => {
            setDueOnly(false);
            setStages(onlyNew ? DEFAULT_STAGES : ["new"]);
          }}
        />
        <SummaryFigure
          label="Follow-ups due"
          value={summary.due}
          tone="alert"
          active={dueOnly}
          onClick={() => setDueOnly((d) => !d)}
        />
        <SummaryFigure label="This month" value={summary.month} />
      </div>

      {/* Stage filter: "All", or any mix of stages */}
      <div
        className="flex flex-wrap lg:flex-nowrap gap-1 bg-[var(--neutral-light-gray)] rounded-lg p-1 lg:overflow-x-auto no-scrollbar mb-1"
        role="group"
        aria-label="Show stages"
      >
        {(["all", ...LEAD_STAGES.map((s) => s.value)] as const).map((t) => {
          const on = t === "all" ? stages.length === 0 : stages.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => (t === "all" ? setStages([]) : toggleStage(t))}
              className={`px-3 h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                on ? "bg-white text-[var(--text-primary)] shadow-sm" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t !== "all" && (
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded border inline-flex items-center justify-center ${
                    on ? "bg-[var(--navy-800)] border-[var(--navy-800)] text-white" : "border-[var(--border-light)] bg-white"
                  }`}
                >
                  {on && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                </span>
              )}
              {t === "all" ? "All" : stageLabel(t)}
              <span className={`min-w-5 px-1 rounded-full text-[10px] leading-4 ${on ? "bg-[var(--neutral-light-gray)]" : "bg-white/60"}`}>
                {counts[t]}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[var(--text-muted)] mb-3">Tap more than one stage to see them together.</p>

      {/* Search + origin */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <input
            type="search"
            className="input !h-10 !py-0 text-sm !pl-9"
            placeholder="Search name, lead id, phone, email, city..."
            aria-label="Search leads"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input !h-10 !py-0 text-sm sm:!w-auto"
          value={origin}
          onChange={(e) => setOrigin(e.target.value as OriginFilter)}
          aria-label="Where the lead came from"
        >
          {ORIGIN_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            className="input !h-10 !py-0 text-sm flex-1 sm:flex-none sm:!w-auto"
            value={sort.key}
            onChange={(e) => {
              const key = e.target.value as LeadSortKey;
              setSort({ key, dir: defaultDir(key) });
            }}
            aria-label="Sort leads by"
          >
            {LEAD_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                Sort: {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSort((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }))}
            className="inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border border-[var(--border-light)] bg-white text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors"
            aria-label={`Sort order: ${dirLabel(sort.key, sort.dir)}. Click to reverse.`}
          >
            <ArrowDownUp className="w-4 h-4" />
            {dirLabel(sort.key, sort.dir)}
          </button>
        </div>
        {dueOnly && (
          <button
            onClick={() => setDueOnly(false)}
            className="inline-flex items-center gap-1 self-start sm:self-center px-3 h-8 rounded-full text-xs font-medium bg-red-50 text-red-700 ring-1 ring-red-200"
          >
            Follow-ups due
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Body */}
      {loading && leads.length === 0 ? (
        <LoadingSkeleton />
      ) : loadError ? (
        <div className="text-center py-12 px-4 bg-white rounded-lg border border-[var(--border-light)]">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <p className="font-medium text-[var(--text-primary)]">Leads could not be loaded</p>
          <p className="text-sm text-[var(--text-muted)] mt-1 mb-4">Check your connection, then try again.</p>
          <button onClick={reload} className="btn btn-primary btn-sm">
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-14 px-4 bg-white rounded-lg border border-[var(--border-light)]">
          <Inbox className="w-12 h-12 text-[var(--text-muted)] mx-auto mb-3 opacity-40" />
          {leads.length === 0 ? (
            <>
              <p className="text-[var(--text-muted)] mb-4 max-w-xs mx-auto">
                No leads yet. Website quote requests show up here, or add one by hand.
              </p>
              <button onClick={() => setAddOpenedAt(Date.now())} className="btn btn-primary btn-sm">
                <Plus className="w-4 h-4" />
                Add lead
              </button>
            </>
          ) : (
            <>
              <p className="text-[var(--text-muted)] mb-4">No leads match these filters.</p>
              {filtersOn && (
                <button onClick={clearFilters} className="btn btn-outline btn-sm">
                  Clear filters
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {/* Desktop table (xl and up, where all seven columns fit side by side) */}
          <div className="hidden xl:block bg-white rounded-lg border border-[var(--border-light)] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-light)] bg-[var(--neutral-lightest-gray)]">
                  {COLUMNS.map(({ label, key }, i) => {
                    const active = sort.key === key;
                    const Arrow = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowDownUp;
                    return (
                      <th
                        key={key}
                        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                        className={`px-3 py-3 font-semibold text-xs uppercase tracking-wider whitespace-nowrap ${
                          i === COLUMNS.length - 1 ? "text-right" : "text-left"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => sortBy(key)}
                          title={`Sort by ${label.toLowerCase()}`}
                          className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-[var(--text-primary)] transition-colors ${
                            active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                          }`}
                        >
                          {label}
                          <Arrow className={`w-3.5 h-3.5 ${active ? "" : "opacity-40"}`} aria-hidden="true" />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visible.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => open(lead)}
                    className="border-b border-[var(--border-light)] last:border-b-0 hover:bg-[var(--neutral-lightest-gray)] cursor-pointer transition-colors align-top"
                  >
                    <td className="px-3 py-3 min-w-36">
                      <p className="font-semibold text-[var(--text-primary)] break-words">{lead.name}</p>
                      <p className="text-xs text-[var(--text-muted)] break-words">
                        {lead.leadRef && <span className="font-mono">{leadIdLabel(lead)} · </span>}
                        {hasPhone(lead) ? lead.phone : lead.email}
                        {hasCity(lead) && ` · ${lead.city}`}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <LeadFoundViaSelect
                        value={lead.foundVia}
                        saving={savingId === lead.id}
                        onChange={(v) => changeFoundVia(lead, v)}
                        label={`Source for ${lead.name}`}
                      />
                    </td>
                    <td className="px-3 py-3 min-w-32">
                      <p className="text-[var(--text-secondary)]">{displayService(lead)}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        <OriginTag lead={lead} />
                        <AdTag lead={lead} />
                      </div>
                    </td>
                    <td className="px-3 py-3 min-w-24">
                      <time dateTime={lead.createdAt ?? undefined} title={formatDateTime(lead.createdAt)} className="text-[var(--text-secondary)] whitespace-nowrap">
                        {timeAgo(lead.createdAt, now)}
                      </time>
                      {lead.createdAt && <p className="text-xs text-[var(--text-muted)]">{formatDateTime(lead.createdAt)}</p>}
                    </td>
                    <td className="px-3 py-3 min-w-24">
                      {lead.followUpOn ? (
                        <FollowUpChip lead={lead} today={today} now={now} wrap />
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <LeadStageSelect
                        stage={leadStage(lead)}
                        saving={savingId === lead.id}
                        onChange={(s) => changeStage(lead, s)}
                        label={`Stage for ${lead.name}`}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end">
                        <ContactButtons lead={lead} className="flex-wrap justify-end max-w-20" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone / tablet cards */}
          <ul className="xl:hidden space-y-2">
            {visible.map((lead) => (
              <li
                key={lead.id}
                onClick={() => open(lead)}
                className="bg-white rounded-lg border border-[var(--border-light)] p-3.5 cursor-pointer active:bg-[var(--neutral-lightest-gray)] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">{lead.name}</p>
                    <p className="text-sm text-[var(--text-secondary)] truncate">{displayService(lead)}</p>
                    {lead.leadRef && <p className="text-xs font-mono text-[var(--text-muted)]">{leadIdLabel(lead)}</p>}
                  </div>
                  <LeadStageSelect
                    stage={leadStage(lead)}
                    saving={savingId === lead.id}
                    onChange={(s) => changeStage(lead, s)}
                    label={`Stage for ${lead.name}`}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <LeadFoundViaSelect
                    value={lead.foundVia}
                    saving={savingId === lead.id}
                    onChange={(v) => changeFoundVia(lead, v)}
                    label={`Source for ${lead.name}`}
                  />
                  <OriginTag lead={lead} />
                  <AdTag lead={lead} />
                  {hasCity(lead) && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <MapPin className="w-3 h-3" />
                      {lead.city}
                    </span>
                  )}
                  <FollowUpChip lead={lead} today={today} now={now} />
                </div>
                <div className="flex items-end justify-between gap-3 mt-3">
                  <div className="min-w-0 text-xs">
                    <time dateTime={lead.createdAt ?? undefined} className="font-medium text-[var(--text-secondary)]">
                      {timeAgo(lead.createdAt, now)}
                    </time>
                    {lead.createdAt && <p className="text-[var(--text-muted)] truncate">{formatDateTime(lead.createdAt)}</p>}
                  </div>
                  <ContactButtons lead={lead} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {addOpenedAt !== null && (
        <LeadFormModal
          mode="add"
          now={addOpenedAt}
          onClose={() => setAddOpenedAt(null)}
          onSaved={(created) => {
            setAddOpenedAt(null);
            if (created) {
              setLeads((rows) =>
                [created, ...rows].sort((a, b) => Date.parse(b.createdAt ?? "0") - Date.parse(a.createdAt ?? "0")),
              );
              show("success", `Lead saved: ${created.name}`);
              void ensureLeadRef(created.id)
                .then((leadRef) => setLeads((rows) => rows.map((r) => (r.id === created.id ? { ...r, leadRef } : r))))
                .catch(() => {
                  /* assigned on the next load */
                });
            }
          }}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
