"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Loader2,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";

interface NoteRow {
  id: number;
  content: string;
  noteDate: string;
  createdAt: string;
  updatedAt: string;
}

function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function autoResize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export default function NotesPage() {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [noteDate, setNoteDate] = useState(todayLocalDate);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const newNoteRef = useRef<HTMLTextAreaElement | null>(null);
  const editNoteRef = useRef<HTMLTextAreaElement | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notes");
      const json = await res.json();
      setNotes(json.notes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    autoResize(newNoteRef.current);
  }, [content]);

  useEffect(() => {
    autoResize(editNoteRef.current);
  }, [editContent, editingId]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, NoteRow[]>();
    for (const note of notes) {
      const list = groups.get(note.noteDate) ?? [];
      list.push(note);
      groups.set(note.noteDate, list);
    }
    return Array.from(groups.entries());
  }, [notes]);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, noteDate }),
      });
      if (res.ok) {
        setContent("");
        if (newNoteRef.current) newNoteRef.current.style.height = "auto";
        await loadNotes();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(noteId: number) {
    if (!editContent.trim()) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent }),
      });
      if (res.ok) {
        setEditingId(null);
        setEditContent("");
        await loadNotes();
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(noteId: number) {
    if (!window.confirm("Delete this note?")) return;
    const res = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
    if (res.ok) {
      await loadNotes();
    }
  }

  return (
    <div className="mx-auto w-[95%] max-w-[1200px] py-8 lg:w-[80%]">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <header className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <StickyNote className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Notes
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Daily multiline notes grouped by date
          </p>
        </div>
      </header>

      {/* Add Note Editor */}
      <form
        onSubmit={handleAddNote}
        className="mb-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label className="text-base font-semibold text-slate-800 dark:text-slate-200">
            Notes
          </label>
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            <Calendar className="h-4 w-4 text-slate-500" />
            <input
              type="date"
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="bg-transparent outline-none"
            />
          </label>
        </div>

        <textarea
          ref={newNoteRef}
          rows={3}
          required
          placeholder="Write your note here... (auto-expands as you type)"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onInput={(e) => autoResize(e.currentTarget)}
          className="w-full resize-none overflow-hidden rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base leading-relaxed text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />

        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={saving || !content.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Save Note
              </>
            )}
          </button>
        </div>
      </form>

      {/* Notes Grouped by Date */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500 dark:text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading notes...
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-base text-slate-600 dark:text-slate-400">
            No notes yet. Add your first note above.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([date, dayNotes]) => (
            <section key={date} className="space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {date}
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {dayNotes.length} {dayNotes.length === 1 ? "note" : "notes"}
                </span>
              </div>

              <div className="space-y-3">
                {dayNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    {editingId === note.id ? (
                      <div className="space-y-3">
                        <textarea
                          ref={editNoteRef}
                          rows={2}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          onInput={(e) => autoResize(e.currentTarget)}
                          className="w-full resize-none overflow-hidden rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base leading-relaxed text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit || !editContent.trim()}
                            onClick={() => handleSaveEdit(note.id)}
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600"
                          >
                            {savingEdit ? "Saving..." : "Save"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-800 dark:text-slate-100">
                            {note.content}
                          </p>
                          <p className="mt-2 text-sm text-slate-400">
                            {new Date(note.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            title="Edit Note"
                            onClick={() => {
                              setEditingId(note.id);
                              setEditContent(note.content);
                            }}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Delete Note"
                            onClick={() => handleDelete(note.id)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
