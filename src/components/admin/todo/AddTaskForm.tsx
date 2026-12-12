"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { TODO_NEEDS_MAX_LENGTH, TODO_PEOPLE, TODO_TITLE_MAX_LENGTH, type TodoGroupId, type TodoPerson } from "@/lib/db";

type Props = {
  group: TodoGroupId;
  onAdd: (input: { title: string; who: TodoPerson[]; needs: string }) => Promise<boolean>;
};

/** "Add a task" at the bottom of a group: a button that opens a small inline form. */
export function AddTaskForm({ group, onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [who, setWho] = useState<TodoPerson[]>([]);
  const [needs, setNeeds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setTitle("");
    setWho([]);
    setNeeds("");
    setError(null);
    setOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Write what the task is.");
      return;
    }
    setBusy(true);
    const ok = await onAdd({ title, who, needs });
    setBusy(false);
    if (ok) reset();
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 inline-flex items-center gap-1.5 min-h-11 px-2 -ml-2 text-sm font-medium text-[var(--accent-teal)] rounded-lg hover:bg-[var(--neutral-light-gray)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)]"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        Add a task
      </button>
    );
  }

  const fid = (k: string) => `todo-add-${group}-${k}`;

  return (
    <form onSubmit={submit} className="mt-3 rounded-lg border border-[var(--border-light)] bg-[var(--neutral-light-gray)]/60 p-3 space-y-3">
      <div>
        <label htmlFor={fid("title")} className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
          Task
        </label>
        <input
          id={fid("title")}
          type="text"
          autoFocus
          value={title}
          maxLength={TODO_TITLE_MAX_LENGTH}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? fid("error") : undefined}
          className="input !h-11 text-sm"
          placeholder="What needs doing?"
        />
        {error && (
          <p id={fid("error")} className="text-xs text-red-600 mt-1">
            {error}
          </p>
        )}
      </div>
      <fieldset>
        <legend className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Who</legend>
        <div className="flex flex-wrap gap-2">
          {TODO_PEOPLE.map((p) => {
            const on = who.includes(p);
            return (
              <label
                key={p}
                className={`inline-flex items-center gap-2 min-h-10 px-3 rounded-full border text-sm cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent-teal)] ${
                  on
                    ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/10 text-[var(--accent-teal)] font-medium"
                    : "border-[var(--border-light)] bg-white text-[var(--text-secondary)]"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() => setWho((cur) => (on ? cur.filter((x) => x !== p) : [...cur, p]))}
                />
                {p}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div>
        <label htmlFor={fid("needs")} className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
          Needs <span className="font-normal text-[var(--text-muted)]">(optional, e.g. b1 or &quot;owner&apos;s OK&quot;)</span>
        </label>
        <input
          id={fid("needs")}
          type="text"
          value={needs}
          maxLength={TODO_NEEDS_MAX_LENGTH}
          onChange={(e) => setNeeds(e.target.value)}
          className="input !h-11 text-sm"
        />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={reset} className="btn btn-outline btn-sm">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
          {busy ? "Adding..." : "Add task"}
        </button>
      </div>
    </form>
  );
}
