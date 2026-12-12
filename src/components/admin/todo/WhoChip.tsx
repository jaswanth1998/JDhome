import type { TodoPerson } from "@/lib/db";

const TONE: Record<string, string> = {
  Jaswanth: "bg-[var(--navy-800)]/10 text-[var(--navy-800)]",
  Jay: "bg-[var(--gold-100)] text-[var(--accent-orange)]",
  Claude: "bg-violet-50 text-violet-700",
};

export function WhoChip({ who }: { who: TodoPerson | string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        TONE[who] ?? "bg-[var(--neutral-light-gray)] text-[var(--text-secondary)]"
      }`}
    >
      {who}
    </span>
  );
}
