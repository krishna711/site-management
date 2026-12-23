"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  ListChecks,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";

interface Project {
  id: number;
  name: string;
  domain: string;
}

interface RecurringTask {
  id: number;
  title: string;
  description: string | null;
  scope: "all_sites" | "single_site";
  projectId: number | null;
  projectName: string | null;
  frequency: "daily" | "weekly" | "biweekly" | "monthly" | "once";
  nextDueDate: string;
  lastCompletedAt: string | null;
  lastCompletedBy: string | null;
  lastComment: string | null;
  isActive: boolean;
}

const STARTER_TASKS = [
  {
    title: "Check WordPress & Plugin Updates",
    description:
      "Review WordPress core, theme, and plugin updates (SEOPress, WP Rocket, Code Snippets) across all sites and verify no broken layouts.",
    frequency: "weekly" as const,
  },
  {
    title: "Google Search Console Weekly Check",
    description:
      "Check indexing errors, coverage issues, Core Web Vitals warnings, and top query drops across all projects.",
    frequency: "weekly" as const,
  },
  {
    title: "Analytics Weekly Check",
    description:
      "Review GA4 organic traffic trends, conversions, and any unusual drops across all added projects.",
    frequency: "weekly" as const,
  },
];

function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function RecurringTasksPage() {
  const [tasks, setTasks] = useState<RecurringTask[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [today, setToday] = useState(todayLocalDate);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Add form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<"all_sites" | "single_site">("all_sites");
  const [projectId, setProjectId] = useState("");
  const [frequency, setFrequency] =
    useState<RecurringTask["frequency"]>("weekly");
  const [nextDueDate, setNextDueDate] = useState(todayLocalDate);
  const [saving, setSaving] = useState(false);

  // Active tab for Group by Task Title
  const [activeTab, setActiveTab] = useState<string>("all");

  // Edit inline state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFrequency, setEditFrequency] =
    useState<RecurringTask["frequency"]>("weekly");
  const [editDueDate, setEditDueDate] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Complete / Close inline comment state
  const [closingId, setClosingId] = useState<number | null>(null);
  const [closeComment, setCloseComment] = useState("");
  const [completing, setCompleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [taskRes, projRes] = await Promise.all([
        fetch("/api/recurring-tasks"),
        fetch("/api/projects"),
      ]);
      const taskJson = await taskRes.json();
      const projJson = await projRes.json();
      setTasks(taskJson.tasks ?? []);
      setToday(taskJson.today || todayLocalDate());
      const loadedProjects: Project[] = projJson.projects ?? [];
      setProjects(loadedProjects);
      if (loadedProjects.length > 0 && !projectId) {
        setProjectId(String(loadedProjects[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const dueTasks = useMemo(
    () => tasks.filter((t) => t.isActive && t.nextDueDate <= today),
    [tasks, today]
  );

  // Group tasks by normalized title; only titles with 2+ tasks become named tabs; single tasks go into "Others"
  const { titleGroups, otherTasks } = useMemo(() => {
    const map = new Map<string, { label: string; items: RecurringTask[] }>();
    for (const t of tasks) {
      const key = t.title.trim().toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(t);
      } else {
        map.set(key, { label: t.title.trim(), items: [t] });
      }
    }

    const grouped: { key: string; label: string; items: RecurringTask[] }[] = [];
    const others: RecurringTask[] = [];
    for (const [key, value] of map.entries()) {
      if (value.items.length >= 2) {
        grouped.push({ key, label: value.label, items: value.items });
      } else {
        others.push(...value.items);
      }
    }
    grouped.sort((a, b) => a.label.localeCompare(b.label));
    return { titleGroups: grouped, otherTasks: others };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    if (activeTab === "all") return tasks;
    if (activeTab === "others") return otherTasks;
    const found = titleGroups.find((g) => g.key === activeTab);
    return found ? found.items : tasks;
  }, [activeTab, tasks, otherTasks, titleGroups]);

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/recurring-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description || null,
          scope,
          projectId:
            scope === "single_site" && projectId ? Number(projectId) : null,
          frequency,
          nextDueDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create task");
      setTitle("");
      setDescription("");
      setBanner({ type: "ok", text: "Recurring task added." });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to add task",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(taskId: number) {
    if (!editTitle.trim()) return;
    setSavingEdit(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/recurring-tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription || null,
          frequency: editFrequency,
          nextDueDate: editDueDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update task");
      setEditingId(null);
      setBanner({ type: "ok", text: "Task updated." });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Update failed",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddStarters() {
    setSaving(true);
    setBanner(null);
    try {
      const existingTitles = new Set(tasks.map((t) => t.title.toLowerCase()));
      let added = 0;
      for (const preset of STARTER_TASKS) {
        if (existingTitles.has(preset.title.toLowerCase())) continue;
        await fetch("/api/recurring-tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: preset.title,
            description: preset.description,
            scope: "all_sites",
            frequency: preset.frequency,
            nextDueDate: today,
          }),
        });
        added++;
      }
      setBanner({
        type: "ok",
        text:
          added > 0
            ? `Added ${added} starter weekly tasks.`
            : "All starter weekly tasks already exist.",
      });
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleCompleteTask(taskId: number) {
    setCompleting(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/recurring-tasks/${taskId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: closeComment }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to close task");
      setClosingId(null);
      setCloseComment("");
      setBanner({
        type: "ok",
        text: json.nextDueDate
          ? `Task closed & logged to Activity Report. Next due: ${json.nextDueDate}.`
          : "One-time task closed & logged to Activity Report.",
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to close task",
      });
    } finally {
      setCompleting(false);
    }
  }

  async function handleDelete(task: RecurringTask) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    await fetch(`/api/recurring-tasks/${task.id}`, { method: "DELETE" });
    await loadData();
  }

  return (
    <div className="mx-auto w-[95%] py-8 lg:w-[80%]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <button
          type="button"
          onClick={handleAddStarters}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          <Plus className="h-4 w-4" />
          Add Starter Weekly Tasks (WP, GSC, Analytics)
        </button>
      </div>

      <header className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <ListChecks className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Recurring Tasks
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Regular maintenance checks (WordPress updates, GSC, Analytics) with
            due-date reminders &amp; Activity Report logging
          </p>
        </div>
      </header>

      {dueTasks.length > 0 && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-base text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <Bell className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>{dueTasks.length}</strong>{" "}
            {dueTasks.length === 1 ? "task is" : "tasks are"} due today or
            overdue!
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`mb-6 flex items-center justify-between rounded-lg border px-4 py-3 text-base ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="ml-4 text-sm font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Task Form */}
      <form
        onSubmit={handleAddTask}
        className="mb-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Add Recurring Task
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            required
            placeholder="Task Title (e.g. Check WP & Plugin Updates)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2"
          />
          <select
            value={frequency}
            onChange={(e) =>
              setFrequency(e.target.value as RecurringTask["frequency"])
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="biweekly">Every 2 Weeks</option>
            <option value="monthly">Monthly</option>
            <option value="once">One-time</option>
          </select>
          <input
            type="date"
            required
            value={nextDueDate}
            onChange={(e) => setNextDueDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <select
            value={scope}
            onChange={(e) =>
              setScope(e.target.value as "all_sites" | "single_site")
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all_sites">All Sites</option>
            <option value="single_site">Single Site</option>
          </select>
          {scope === "single_site" && (
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <input
            placeholder="Optional checklist / description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
              scope === "single_site" ? "sm:col-span-2" : "sm:col-span-3"
            }`}
          />
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add Task
          </button>
        </div>
      </form>

      {/* Group by Task Title Tabs (2+ same-title tasks grouped; single-title tasks under Others) */}
      {tasks.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              activeTab === "all"
                ? "bg-indigo-600 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            All ({tasks.length})
          </button>
          {titleGroups.map((group) => (
            <button
              key={group.key}
              type="button"
              onClick={() => setActiveTab(group.key)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === group.key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {group.label} ({group.items.length})
            </button>
          ))}
          {otherTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("others")}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === "others"
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              Others ({otherTasks.length})
            </button>
          )}
        </div>
      )}

      {/* Task List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading tasks...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-base text-slate-600 dark:text-slate-400">
            No recurring tasks in this view.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTasks.map((task) => {
            const isOverdue = task.isActive && task.nextDueDate < today;
            const isDueToday = task.isActive && task.nextDueDate === today;

            return (
              <div
                key={task.id}
                className={`rounded-xl border p-5 shadow-sm ${
                  isOverdue
                    ? "border-rose-300 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20"
                    : isDueToday
                      ? "border-amber-300 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20"
                      : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                {editingId === task.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveEdit(task.id);
                    }}
                    className="space-y-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Task Title"
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2"
                      />
                      <select
                        value={editFrequency}
                        onChange={(e) =>
                          setEditFrequency(
                            e.target.value as RecurringTask["frequency"]
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="biweekly">Every 2 Weeks</option>
                        <option value="monthly">Monthly</option>
                        <option value="once">One-time</option>
                      </select>
                      <input
                        type="date"
                        required
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <input
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Optional description"
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2 lg:col-span-4"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit || !editTitle.trim()}
                        className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        {savingEdit ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {!task.isActive ? (
                          <span className="rounded-md bg-slate-200 px-2.5 py-1 text-xs font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Completed
                          </span>
                        ) : isOverdue ? (
                          <span className="rounded-md bg-rose-100 px-2.5 py-1 text-xs font-semibold uppercase text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                            Overdue
                          </span>
                        ) : isDueToday ? (
                          <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold uppercase text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                            Due Today
                          </span>
                        ) : (
                          <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-semibold uppercase text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Upcoming
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <Repeat className="h-3.5 w-3.5" />
                          {task.frequency}
                        </span>

                        <span className="rounded-md bg-indigo-50 px-3 py-1 text-base font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {task.scope === "all_sites"
                            ? "All Sites"
                            : task.projectName || "Single Site"}
                        </span>

                        <span className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 dark:text-slate-200">
                          <Calendar className="h-4 w-4 text-slate-500" />
                          Due: <strong>{task.nextDueDate}</strong>
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {task.title}
                      </h3>
                      {task.description && (
                        <p className="text-base text-slate-600 dark:text-slate-300">
                          {task.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {task.isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setClosingId(task.id);
                            setCloseComment("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Close / Mark Done
                        </button>
                      )}
                      <button
                        type="button"
                        title="Edit Task"
                        onClick={() => {
                          setEditingId(task.id);
                          setEditTitle(task.title);
                          setEditDescription(task.description ?? "");
                          setEditFrequency(task.frequency);
                          setEditDueDate(task.nextDueDate);
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(task)}
                        title="Delete Task"
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {closingId === task.id && editingId !== task.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCompleteTask(task.id);
                    }}
                    className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30"
                  >
                    <input
                      type="text"
                      placeholder="Optional comment (e.g. Updated WP & plugins on all 15 sites)..."
                      value={closeComment}
                      onChange={(e) => setCloseComment(e.target.value)}
                      className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={completing}
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {completing ? "Saving..." : "Confirm Close"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setClosingId(null)}
                      className="rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-200/60 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {task.lastCompletedAt && editingId !== task.id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <span>
                      Last done:{" "}
                      {new Date(task.lastCompletedAt).toLocaleDateString()}
                      {task.lastCompletedBy ? ` by ${task.lastCompletedBy}` : ""}
                    </span>
                    {task.lastComment && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {task.lastComment}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
