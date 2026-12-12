import { TODO_SHORT_TITLES, type TodoItem } from "@/lib/db";

/** "2026-12-14" → "14 Dec" (local date, no timezone shift). */
export function formatDay(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** ISO timestamp → "14 Dec" in the browser's timezone. */
export function formatDoneAt(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export type NeedPart =
  | { kind: "task"; id: string; label: string; done: boolean }
  | { kind: "text"; text: string };

/**
 * Split a task's "Needs" into pills. Ids of other tasks ("b1") become links to
 * that task (done = no longer blocking); anything else stays as text.
 * "Nothing" or empty = no blocker.
 */
export function needParts(needs: string, items: Record<string, TodoItem>): NeedPart[] {
  const trimmed = needs.trim();
  if (!trimmed || /^nothing$/i.test(trimmed)) return [];
  return trimmed
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((part): NeedPart => {
      const ref = items[part.toLowerCase()];
      if (ref && ref.id !== undefined) {
        return { kind: "task", id: ref.id, label: shortTitle(ref), done: ref.done };
      }
      return { kind: "text", text: part };
    });
}

export function shortTitle(item: Pick<TodoItem, "id" | "title">): string {
  const known = TODO_SHORT_TITLES[item.id];
  if (known) return known;
  if (item.title.length <= 28) return item.title;
  const cut = item.title.slice(0, 28);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 10 ? cut.lastIndexOf(" ") : 28)}…`;
}

/** Still blocked = some need is text or a task that is not done. */
export const isBlocked = (parts: NeedPart[]) => parts.some((p) => p.kind === "text" || !p.done);
