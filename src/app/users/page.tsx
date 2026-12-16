"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Plus, Shield, Trash2, Users } from "lucide-react";

interface UserRow {
  id: number;
  username: string;
  role: "admin" | "member";
  createdAt: string;
}

export default function UsersPage() {
  const [primaryAdmin, setPrimaryAdmin] = useState("admin");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users");
      const json = await res.json();
      setPrimaryAdmin(json.primaryAdmin || "admin");
      setUsers(json.users ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add user");
      setUsername("");
      setPassword("");
      setRole("member");
      setBanner({ type: "ok", text: `User "${username}" added.` });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to add user",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUser(u: UserRow) {
    if (!window.confirm(`Delete user "${u.username}"?`)) return;
    setBanner(null);
    const res = await fetch(`/api/users?id=${u.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: json.error || "Delete failed" });
      return;
    }
    setBanner({ type: "ok", text: `Deleted user "${u.username}".` });
    await loadUsers();
  }

  return (
    <div className="mx-auto w-[95%] max-w-[1000px] py-8 lg:w-[80%]">
      <div className="mb-6">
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
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Team Users
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Add team logins so each update &amp; verification is tracked by user
            in the Activity Report
          </p>
        </div>
      </header>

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

      <form
        onSubmit={handleCreateUser}
        className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Add User
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <input
            required
            placeholder="Username (e.g. john)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            required
            type="password"
            placeholder="Password (min 4 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "member" | "admin")}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add User
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Active Accounts
        </h2>
        {loading ? (
          <div className="flex items-center justify-center py-8 text-base text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading users...
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <div className="flex items-center justify-between py-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {primaryAdmin}
                </span>
                <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Primary Admin (.env)
                </span>
              </div>
            </div>
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {u.username}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {u.role}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteUser(u)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
