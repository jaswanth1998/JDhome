"use client";

import { useState } from "react";
import { Check, StickyNote, Trash2 } from "lucide-react";
import { TODO_NOTE_MAX_LENGTH, type TodoItem } from "@/lib/db";
import { formatDoneAt, needParts } from "./todoDisplay";
import { WhoChip } from "./WhoChip";

type Props = {
  item: TodoItem;
  items: Record<string, TodoItem>;
  onToggle: (item: TodoItem, done: boolean) => void;
  onSaveNote: (item: TodoItem, note: string) => Promise<boolean>;
  onDelete: (item: TodoItem) => void;
};

export function TaskRow({ item, items, onToggle, onSaveNote, onDelete }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.note);
  const [saving, setSaving] = useState(false);
  const titleId = `todo-title-${item.id}`;
  const needs = needParts(item.needs, items);

  const openEditor = () => {
    setDraft(item.note);
    setEditing(true);
  };

  const save = async () => {
    if (saving) return;
    if (draft.trim() === item.note.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await onSaveNote(item, draft);
    setSaving(false);
    if (ok) setEditing(false);
  };

  return (
    <li
      id={`todo-${item.id}`}
      className={`flex gap-2 sm:gap-3 py-3 border-t border-[var(--border-light)] first:border-t-0 ${item.done ? "opacity-60" : ""}`}
    >
      {/* 44px touch target around a real checkbox */}
      <label className="relative shrink-0 w-11 h-11 -ml-1.5 flex items-center justify-center cursor-pointer rounded-lg">
        <input
          type="checkbox"
          checked={item.done}
          onChange={(e) => onToggle(item, e.target.checked)}
          aria-labelledby={titleId}
          className="peer appearance-none w-7 h-7 rounded-md border-2 border-[var(--line-strong)] bg-white checked:bg-[var(--accent-teal)] checked:border-[var(--accent-teal)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)] focus-visible:ring-offset-2"
        />
        <Check
          aria-hidden="true"
          className="pointer-events-none absolute w-5 h-5 text-white opacity-0 peer-checked:opacity-100"
          strokeWidth={3}
        />
      </label>

      <div className="flex-1 min-w-0 pt-2">
        <div className="flex items-start gap-2">
          <p
            id={titleId}
            className={`flex-1 min-w-0 text-[15px] leading-snug font-medium break-words ${
              item.done ? "line-through text-[var(--text-muted)]" : "text-[var(--text-primary)]"
            }`}
          >
            {item.title}
          </p>
          {item.custom && (
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label={`Delete task: ${item.title}`}
              className="shrink-0 -mt-2 -mr-2 w-10 h-10 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {item.who.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {item.who.map((w) => (
              <WhoChip key={w} who={w} />
            ))}
          </div>
        )}

        {item.why && <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">Why: {item.why}</p>}

        {needs.length > 0 && !item.done && (
          <div className="flex flex-wrap items-center gap-1 mt-1.5">
            <span className="text-xs text-[var(--text-muted)]">Needs:</span>
            {needs.map((n, i) =>
              n.kind === "task" ? (
                n.done ? (
                  <a
                    key={i}
                    href={`#todo-${n.id}`}
                    className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700"
                    title="Done"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span className="line-through">{n.id}</span> {n.label}
                    <span className="sr-only">(done)</span>
                  </a>
                ) : (
                  <a
                    key={i}
                    href={`#todo-${n.id}`}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
                  >
                    {n.id} · {n.label}
                  </a>
                )
              ) : (
                <span
                  key={i}
                  className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
                >
                  {n.text}
                </span>
              ),
            )}
          </div>
        )}

        {item.done && (
          <p className="text-xs text-[var(--text-muted)] mt-1.5">
            Done{item.doneBy ? ` by ${item.doneBy}` : ""}
            {item.doneAt ? `, ${formatDoneAt(item.doneAt)}` : ""}
          </p>
        )}

        {/* Note */}
        {editing ? (
          <div className="mt-2 flex gap-2 items-start">
            <label htmlFor={`todo-note-${item.id}`} className="sr-only">
              Note for: {item.title}
            </label>
            <input
              id={`todo-note-${item.id}`}
              type="text"
              autoFocus
              value={draft}
              maxLength={TODO_NOTE_MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={(e) => {
                // Leaving the field for the Save button: let the click save.
                if ((e.relatedTarget as HTMLElement | null)?.dataset?.noteSave === item.id) return;
                void save();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void save();
                } else if (e.key === "Escape") {
                  setDraft(item.note);
                  setEditing(false);
                }
              }}
              placeholder="Add a note"
              className="input !h-10 !py-2 text-sm flex-1 min-w-0"
            />
            <button
              type="button"
              data-note-save={item.id}
              onClick={() => void save()}
              disabled={saving}
              className="btn btn-primary btn-sm shrink-0 !h-10"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        ) : item.note ? (
          <button
            type="button"
            onClick={openEditor}
            className="mt-2 flex items-start gap-1.5 text-left text-sm text-[var(--text-secondary)] rounded-md bg-[var(--neutral-light-gray)] px-2.5 py-1.5 w-full hover:bg-[var(--gold-100)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)]"
            aria-label={`Edit note: ${item.note}`}
          >
            <StickyNote className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="break-words min-w-0">{item.note}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={openEditor}
            className="mt-1 -ml-1 inline-flex items-center gap-1 min-h-9 px-1 text-xs font-medium text-[var(--accent-teal)] rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)]"
          >
            <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
            Add note
          </button>
        )}
      </div>
    </li>
  );
}
