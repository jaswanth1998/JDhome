"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  TODO_GROUPS,
  TODO_PEOPLE,
  addTodoItem,
  deleteTodoItem,
  ensureTodoSeeded,
  setTodoDone,
  setTodoNote,
  subscribeTodo,
  todoProgress,
  type TodoDoc,
  type TodoItem,
  type TodoPerson,
} from "@/lib/db";
import { ConfirmDialog, Toast, useToast } from "@/components/admin/leads";
import { AddTaskForm, TaskRow, formatDay } from "@/components/admin/todo";

type WhoFilter = "all" | TodoPerson;

const WHO_KEY = "jdh-admin-todo-who";
const HIDE_DONE_KEY = "jdh-admin-todo-hide-done";

function readWho(): WhoFilter {
  if (typeof window === "undefined") return "all";
  const v = window.localStorage.getItem(WHO_KEY);
  return v && (TODO_PEOPLE as readonly string[]).includes(v) ? (v as TodoPerson) : "all";
}

function readHideDone(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(HIDE_DONE_KEY) === "1";
}

const byOrder = (a: TodoItem, b: TodoItem) =>
  Number(a.done) - Number(b.done) || a.order - b.order || a.createdAt.localeCompare(b.createdAt);

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function TodoContent() {
  const { profile, user } = useAuth();
  const me = profile?.username || profile?.email || user?.email || "";

  const [todo, setTodo] = useState<TodoDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [who, setWho] = useState<WhoFilter>(readWho);
  const [hideDone, setHideDone] = useState<boolean>(readHideDone);
  const [toDelete, setToDelete] = useState<TodoItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast, show, dismiss } = useToast();

  // Live document + one-time seeding (creates settings/todo, or adds missing seed tasks).
  useEffect(() => {
    let cancelled = false;
    let seeded = false;
    const unsubscribe = subscribeTodo(
      (data) => {
        if (cancelled) return;
        if (data) {
          setTodo(data);
          setLoadError(null);
          setLoading(false);
        }
      },
      (err) => {
        if (cancelled) return;
        setLoadError(errorText(err));
        setLoading(false);
      },
    );
    ensureTodoSeeded()
      .then(() => {
        seeded = true;
      })
      .catch((err) => {
        if (cancelled || seeded) return;
        setLoadError(errorText(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const chooseWho = (value: WhoFilter) => {
    setWho(value);
    try {
      window.localStorage.setItem(WHO_KEY, value);
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  };

  const toggleHideDone = (value: boolean) => {
    setHideDone(value);
    try {
      window.localStorage.setItem(HIDE_DONE_KEY, value ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const items = useMemo(() => todo?.items ?? {}, [todo]);
  const all = useMemo(() => Object.values(items), [items]);
  const progress = todoProgress(todo);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  const openCount = useCallback(
    (w: WhoFilter) => all.filter((i) => !i.done && (w === "all" || i.who.includes(w))).length,
    [all],
  );

  // Firestore applies the change locally at once (latency compensation) and
  // reverts it if the server refuses, so the tick is optimistic and rolls back
  // by itself; we only add the message.
  const toggle = async (item: TodoItem, done: boolean) => {
    try {
      await setTodoDone(item.id, done, me);
    } catch (e) {
      show("error", `Could not save the tick, it was undone: ${errorText(e)}`);
    }
  };

  const saveNote = async (item: TodoItem, note: string) => {
    try {
      await setTodoNote(item.id, note);
      show("success", note.trim() ? "Note saved" : "Note removed");
      return true;
    } catch (e) {
      show("error", `Could not save the note: ${errorText(e)}`);
      return false;
    }
  };

  const addTask = async (group: TodoItem["group"], input: { title: string; who: TodoPerson[]; needs: string }) => {
    try {
      await addTodoItem({ group, ...input }, todo);
      show("success", "Task added");
      return true;
    } catch (e) {
      show("error", `Could not add the task: ${errorText(e)}`);
      return false;
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteTodoItem(toDelete);
      show("success", "Task deleted");
      setToDelete(null);
    } catch (e) {
      show("error", `Could not delete the task: ${errorText(e)}`);
    }
    setDeleting(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24" role="status" aria-label="Loading the to-do list">
        <Loader2 className="w-8 h-8 text-[var(--accent-teal)] animate-spin" />
      </div>
    );
  }

  if (loadError && !todo) {
    return (
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-4">To-do</h1>
        <p className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3" role="alert">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Could not read the to-do list. {loadError}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header + progress */}
      <div className="bg-white rounded-xl border border-[var(--border-light)] p-4 sm:p-5 mb-4">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">To-do</h1>
          {todo?.weekOf && <span className="text-sm text-[var(--text-muted)]">Groups A to D: week of {formatDay(todo.weekOf)}</span>}
        </div>
        <div
          className="mt-3 h-3 rounded-full bg-[var(--neutral-light-gray)] overflow-hidden"
          role="progressbar"
          aria-label="Tasks done"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
        >
          <div
            className="h-full rounded-full bg-[var(--accent-teal)] transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-[var(--text-secondary)]" aria-live="polite">
          <span className="font-semibold text-[var(--text-primary)]">
            {progress.done} of {progress.total}
          </span>{" "}
          done
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4" role="group" aria-label="Show tasks for">
        {(["all", ...TODO_PEOPLE] as WhoFilter[]).map((w) => {
          const active = who === w;
          return (
            <button
              key={w}
              type="button"
              onClick={() => chooseWho(w)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-full border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-teal)] ${
                active
                  ? "border-[var(--accent-teal)] bg-[var(--accent-teal)] text-white font-medium"
                  : "border-[var(--border-light)] bg-white text-[var(--text-secondary)] hover:border-[var(--accent-teal)]"
              }`}
            >
              {w === "all" ? "Everyone" : w}
              <span className={`text-xs tabular-nums ${active ? "text-white/80" : "text-[var(--text-muted)]"}`}>
                {openCount(w)}
                <span className="sr-only"> open</span>
              </span>
            </button>
          );
        })}
        <label className="ml-auto inline-flex items-center gap-2 min-h-10 px-1 text-sm text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => toggleHideDone(e.target.checked)}
            className="w-5 h-5 accent-[var(--accent-teal)] cursor-pointer"
          />
          Hide done
        </label>
      </div>

      {/* Groups */}
      <div className="space-y-4">
        {TODO_GROUPS.map((group) => {
          const inGroup = all.filter((i) => i.group === group.id && (who === "all" || i.who.includes(who)));
          const doneInGroup = inGroup.filter((i) => i.done).length;
          const shown = inGroup.filter((i) => !hideDone || !i.done).sort(byOrder);
          return (
            <section
              key={group.id}
              aria-labelledby={`todo-group-${group.id}`}
              className="bg-white rounded-xl border border-[var(--border-light)] p-4 sm:p-5"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 id={`todo-group-${group.id}`} className="text-base font-semibold text-[var(--text-primary)]">
                  <span className="text-[var(--text-muted)] mr-1">{group.id.toUpperCase()}.</span>
                  {group.title}
                </h2>
                <span className="shrink-0 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                  {doneInGroup} of {inGroup.length}
                </span>
              </div>
              {group.note && <p className="text-xs text-[var(--text-muted)] mt-0.5">{group.note}</p>}

              {shown.length > 0 ? (
                <ul className="mt-2">
                  {shown.map((item) => (
                    <TaskRow
                      key={item.id}
                      item={item}
                      items={items}
                      onToggle={toggle}
                      onSaveNote={saveNote}
                      onDelete={setToDelete}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[var(--text-muted)] mt-3">
                  {inGroup.length > 0 ? "All done here." : who === "all" ? "No tasks yet." : `Nothing for ${who} here.`}
                </p>
              )}

              <AddTaskForm group={group.id} onAdd={(input) => addTask(group.id, input)} />
            </section>
          );
        })}
      </div>

      {toDelete && (
        <ConfirmDialog
          title="Delete this task?"
          message={
            <>
              <p className="font-medium text-[var(--text-primary)]">{toDelete.title}</p>
              <p className="mt-2">It is removed for everyone. This cannot be undone.</p>
            </>
          }
          confirmLabel="Delete task"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
