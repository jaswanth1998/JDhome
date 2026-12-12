"use client";

/**
 * The admin To-do list (`/admin/todo`): ONE document, `settings/todo`.
 *
 * Why `settings`: firestore.rules already lets admins (and only admins) read and
 * write `settings/{id}`, so the page needed no rules change.
 *
 * Shape: { version, weekOf, items: { [id]: TodoItem }, updatedAt }.
 * `items` is a map keyed by task id and every change is a field-level update of
 * `items.<id>.<field>` (never a rewrite of the whole map), so two admins ticking
 * different tasks at the same moment do not overwrite each other.
 *
 * Default tasks live in ./todoSeed.ts. Opening the page creates the document from
 * the seed, or adds only the seed ids it is missing (never resets done/note).
 */
import {
  FieldPath,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  updateDoc,
  type DocumentReference,
} from "firebase/firestore";
import { COLLECTIONS, clean, db, newId, nowIso } from "./core";
import {
  TODO_SEED,
  TODO_SEED_VERSION,
  TODO_WEEK_OF,
  type TodoGroupId,
  type TodoPerson,
  type TodoSeedTask,
} from "./todoSeed";

export const TODO_DOC_ID = "todo";
export const TODO_TITLE_MAX_LENGTH = 200;
export const TODO_NEEDS_MAX_LENGTH = 120;
export const TODO_NOTE_MAX_LENGTH = 1000;

export type TodoItem = {
  id: string;
  group: TodoGroupId;
  order: number;
  title: string;
  who: TodoPerson[];
  why: string;
  needs: string;
  done: boolean;
  doneBy: string | null;
  doneAt: string | null;
  note: string;
  /** true = added in the admin (can be deleted); false = from the seed. */
  custom: boolean;
  createdAt: string;
};

export type TodoDoc = {
  version: number;
  weekOf: string;
  items: Record<string, TodoItem>;
  updatedAt: string;
};

const todoRef = (): DocumentReference => doc(db(), COLLECTIONS.settings, TODO_DOC_ID);

function itemFromSeed(task: TodoSeedTask, at: string): TodoItem {
  return {
    ...task,
    who: [...task.who],
    done: false,
    doneBy: null,
    doneAt: null,
    note: "",
    custom: false,
    createdAt: at,
  };
}

/** Tolerate partial/old items so one odd field never breaks the page. */
function normalize(data: Partial<TodoDoc> | undefined): TodoDoc {
  const items: Record<string, TodoItem> = {};
  for (const [id, raw] of Object.entries(data?.items ?? {})) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Partial<TodoItem>;
    items[id] = {
      id,
      group: (r.group ?? "d") as TodoGroupId,
      order: Number(r.order ?? 999),
      title: String(r.title ?? ""),
      who: Array.isArray(r.who) ? (r.who as TodoPerson[]) : [],
      why: String(r.why ?? ""),
      needs: String(r.needs ?? ""),
      done: Boolean(r.done),
      doneBy: r.doneBy ?? null,
      doneAt: r.doneAt ?? null,
      note: String(r.note ?? ""),
      custom: Boolean(r.custom),
      createdAt: String(r.createdAt ?? ""),
    };
  }
  return {
    version: Number(data?.version ?? 0),
    weekOf: String(data?.weekOf ?? TODO_WEEK_OF),
    items,
    updatedAt: String(data?.updatedAt ?? ""),
  };
}

/**
 * Create `settings/todo` from the seed, or add the seed tasks it lacks.
 * Runs in a transaction so two admins opening the page at once cannot clash.
 * Returns how many tasks were added (0 when nothing was missing).
 */
let seeding: Promise<number> | null = null;

export function ensureTodoSeeded(): Promise<number> {
  // One call at a time per tab (React dev mounts effects twice; a second
  // concurrent transaction would only be aborted and retried).
  seeding ??= seedOnce().finally(() => {
    seeding = null;
  });
  return seeding;
}

async function seedOnce(): Promise<number> {
  const ref = todoRef();
  return runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    const at = nowIso();
    if (!snap.exists()) {
      const items = Object.fromEntries(TODO_SEED.map((t) => [t.id, itemFromSeed(t, at)]));
      tx.set(ref, clean({ version: TODO_SEED_VERSION, weekOf: TODO_WEEK_OF, items, updatedAt: at }));
      return TODO_SEED.length;
    }
    const existing = (snap.data()?.items ?? {}) as Record<string, unknown>;
    const missing = TODO_SEED.filter((t) => !(t.id in existing));
    const version = Number(snap.data()?.version ?? 0);
    if (missing.length === 0 && version >= TODO_SEED_VERSION) return 0;
    const patch: Record<string, unknown> = { updatedAt: at };
    if (version < TODO_SEED_VERSION) patch.version = TODO_SEED_VERSION;
    for (const t of missing) patch[`items.${t.id}`] = clean(itemFromSeed(t, at));
    tx.update(ref, patch);
    return missing.length;
  });
}

/** Live updates of the list (a tick on one phone shows on the other). */
export function subscribeTodo(
  onData: (todo: TodoDoc | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    todoRef(),
    (snap) => onData(snap.exists() ? normalize(snap.data() as Partial<TodoDoc>) : null),
    (err) => onError(err),
  );
}

/** One-off read (dashboard card). null = the document does not exist yet. */
export async function getTodo(): Promise<TodoDoc | null> {
  const snap = await getDoc(todoRef());
  return snap.exists() ? normalize(snap.data() as Partial<TodoDoc>) : null;
}

/** Field-level update of one task (`items.<id>.<field>`) + `updatedAt`. */
async function updateItemFields(id: string, fields: Partial<Omit<TodoItem, "id">>): Promise<void> {
  const pairs: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    pairs.push(new FieldPath("items", id, k), v);
  }
  pairs.push(new FieldPath("updatedAt"), nowIso());
  const [first, firstValue, ...rest] = pairs;
  await updateDoc(todoRef(), first as FieldPath, firstValue, ...rest);
}

export async function setTodoDone(id: string, done: boolean, by: string): Promise<void> {
  await updateItemFields(id, done ? { done, doneBy: by || null, doneAt: nowIso() } : { done, doneBy: null, doneAt: null });
}

export async function setTodoNote(id: string, note: string): Promise<void> {
  await updateItemFields(id, { note: note.trim().slice(0, TODO_NOTE_MAX_LENGTH) });
}

export type NewTodoInput = {
  group: TodoGroupId;
  title: string;
  who: TodoPerson[];
  needs?: string;
};

/** Add a custom task at the end of its group. */
export async function addTodoItem(input: NewTodoInput, current: TodoDoc | null): Promise<TodoItem> {
  const id = `t${newId().replace(/-/g, "").slice(0, 10)}`;
  const orders = Object.values(current?.items ?? {})
    .filter((i) => i.group === input.group)
    .map((i) => i.order);
  const item: TodoItem = {
    id,
    group: input.group,
    order: (orders.length ? Math.max(...orders) : 0) + 1,
    title: input.title.trim().slice(0, TODO_TITLE_MAX_LENGTH),
    who: input.who,
    why: "",
    needs: (input.needs ?? "").trim().slice(0, TODO_NEEDS_MAX_LENGTH),
    done: false,
    doneBy: null,
    doneAt: null,
    note: "",
    custom: true,
    createdAt: nowIso(),
  };
  await updateDoc(todoRef(), new FieldPath("items", id), clean(item), new FieldPath("updatedAt"), nowIso());
  return item;
}

/** Delete a custom task. Seeded tasks cannot be deleted (they would come back). */
export async function deleteTodoItem(item: Pick<TodoItem, "id" | "custom">): Promise<void> {
  if (!item.custom) throw new Error("Tasks from the weekly list cannot be deleted.");
  await updateDoc(todoRef(), new FieldPath("items", item.id), deleteField(), new FieldPath("updatedAt"), nowIso());
}

/** Done / total over every task (seed + custom). */
export function todoProgress(todo: TodoDoc | null): { done: number; total: number } {
  if (!todo) return { done: 0, total: TODO_SEED.length };
  const items = Object.values(todo.items);
  return { done: items.filter((i) => i.done).length, total: items.length };
}
