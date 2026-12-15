"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";

interface Project {
  id: number;
  name: string;
  domain: string;
}

interface TrackedKeyword {
  id: number;
  projectId: number;
  projectName: string | null;
  projectDomain: string | null;
  keyword: string;
  locationCode: number;
  languageCode: string;
  lastRank: number | null;
  previousRank: number | null;
  matchedUrl: string | null;
  aiOverviewPresent: boolean;
  aiOverviewCited: boolean;
  lastCheckedAt: string | null;
}

export default function TrackingPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [keywords, setKeywords] = useState<TrackedKeyword[]>([]);
  const [dataForSeoConfigured, setDataForSeoConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const [addProjectId, setAddProjectId] = useState<string>("");
  const [keywordsText, setKeywordsText] = useState("");
  const [adding, setAdding] = useState(false);
  const [loadingGsc, setLoadingGsc] = useState(false);

  const [checkingRanks, setCheckingRanks] = useState(false);
  const [checkingRegressions, setCheckingRegressions] = useState(false);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        selectedProjectId !== "all" ? `?projectId=${selectedProjectId}` : "";
      const [projRes, kwRes] = await Promise.all([
        fetch("/api/projects"),
        fetch(`/api/tracking/keywords${qs}`),
      ]);
      const projJson = await projRes.json();
      const kwJson = await kwRes.json();

      const loadedProjects: Project[] = projJson.projects ?? [];
      setProjects(loadedProjects);
      setKeywords(kwJson.keywords ?? []);
      setDataForSeoConfigured(Boolean(kwJson.dataForSeoConfigured));

      if (loadedProjects.length > 0 && !addProjectId) {
        setAddProjectId(String(loadedProjects[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, addProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleLoadGscKeywords() {
    if (!addProjectId) return;
    setLoadingGsc(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/tracking/suggest-gsc?projectId=${addProjectId}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fetch GSC queries");

      const queries: {
        query: string;
        clicks: number;
        impressions: number;
      }[] = json.queries ?? [];
      if (queries.length === 0) {
        setBanner({
          type: "err",
          text:
            json.gscError ||
            "No new GSC queries found for this site (or all top queries are already tracked).",
        });
        return;
      }

      const lines = queries.map((q) => q.query).join("\n");
      setKeywordsText((prev) => (prev.trim() ? `${prev.trim()}\n${lines}` : lines));
      setBanner({
        type: "ok",
        text: `Loaded ${queries.length} top GSC queries (${json.source === "gsc_api" ? "Live GSC" : "Cached Scans"}). Review and click "+ Add Keywords".`,
      });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load GSC queries",
      });
    } finally {
      setLoadingGsc(false);
    }
  }

  async function handleAddKeywords(e: React.FormEvent) {
    e.preventDefault();
    if (!addProjectId || !keywordsText.trim()) return;
    const list = keywordsText
      .split(/\r?\n/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (list.length === 0) return;

    setAdding(true);
    setBanner(null);
    try {
      const res = await fetch("/api/tracking/keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: Number(addProjectId),
          keywords: list,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add keywords");
      setKeywordsText("");
      setBanner({ type: "ok", text: `Added ${json.added} tracked keywords.` });
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to add keywords",
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleCheckRanks() {
    setCheckingRanks(true);
    setBanner(null);
    try {
      const payload =
        selectedProjectId !== "all"
          ? { projectId: Number(selectedProjectId) }
          : {};
      const res = await fetch("/api/tracking/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Rank check failed");
      const errs: string[] = json.errors ?? [];
      if (json.checked === 0 && errs.length > 0) {
        setBanner({
          type: "err",
          text: `DataForSEO error: ${errs[0]}`,
        });
      } else {
        setBanner({
          type: errs.length > 0 ? "err" : "ok",
          text: `Checked ${json.checked} keywords · Cited in AI Overview: ${json.citedCount} · DataForSEO cost: $${json.totalCost}${errs.length > 0 ? ` · ${errs.length} failed (${errs[0]})` : ""}`,
        });
      }
      await loadData();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Rank check failed",
      });
    } finally {
      setCheckingRanks(false);
    }
  }

  async function handleCheckRegressions() {
    setCheckingRegressions(true);
    setBanner(null);
    try {
      const payload =
        selectedProjectId !== "all"
          ? { projectId: Number(selectedProjectId), limit: 25 }
          : { limit: 25 };
      const res = await fetch("/api/tasks/verify-regressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Regression check failed");
      setBanner({
        type: json.regressed > 0 ? "err" : "ok",
        text: `Re-verified ${json.checked} verified tasks: ${json.passed} still passing, ${json.regressed} regressed (marked failed).`,
      });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Regression check failed",
      });
    } finally {
      setCheckingRegressions(false);
    }
  }

  async function handleDeleteKeyword(id: number) {
    await fetch(`/api/tracking/keywords?id=${id}`, { method: "DELETE" });
    await loadData();
  }

  return (
    <div className="mx-auto w-[95%] max-w-[1400px] py-8 lg:w-[80%]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-base font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCheckRegressions}
            disabled={checkingRegressions}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {checkingRegressions ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            )}
            Check Verified Regressions
          </button>
          <button
            onClick={handleCheckRanks}
            disabled={checkingRanks || !dataForSeoConfigured || keywords.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-base font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {checkingRanks ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Check Ranks &amp; AI Overview
          </button>
        </div>
      </div>

      <header className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <TrendingUp className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            Rank, GEO Citation &amp; Regression Tracking
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Track Google organic rankings, AI Overview citations (DataForSEO), and live task regressions
          </p>
        </div>
      </header>

      {!dataForSeoConfigured && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          <strong>DataForSEO not configured yet:</strong> Add{" "}
          <code>DATAFORSEO_LOGIN</code> and <code>DATAFORSEO_PASSWORD</code> in
          cPanel Application Manager to enable live SERP &amp; AI Overview rank checks. You can still add keywords and run <strong>Check Verified Regressions</strong> right now.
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

      {/* Add Keywords Form */}
      <form
        onSubmit={handleAddKeywords}
        className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Add Keywords to Track
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={addProjectId}
              onChange={(e) => setAddProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.domain})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleLoadGscKeywords}
              disabled={loadingGsc || !addProjectId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950"
            >
              {loadingGsc ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Load Top GSC Keywords
            </button>
          </div>
        </div>
        <textarea
          rows={3}
          placeholder={"Enter target keywords (one per line), e.g.\noil change dallas\nbrake repair richardson tx"}
          value={keywordsText}
          onChange={(e) => setKeywordsText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={adding || !addProjectId || !keywordsText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-base font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600"
          >
            {adding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add Keywords
          </button>
        </div>
      </form>

      {/* Filter */}
      <div className="mb-4 flex items-center justify-between">
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Projects ({keywords.length} keywords)</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Keywords Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading tracked keywords...
        </div>
      ) : keywords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-base text-slate-600 dark:text-slate-400">
            No tracked keywords yet. Add target keywords above.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Keyword</th>
                <th className="px-4 py-3">Site</th>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">AI Overview (GEO)</th>
                <th className="px-4 py-3">Matched URL</th>
                <th className="px-4 py-3">Last Checked</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {keywords.map((kw) => {
                const delta =
                  kw.lastRank !== null && kw.previousRank !== null
                    ? kw.previousRank - kw.lastRank
                    : null;
                return (
                  <tr key={kw.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {kw.keyword}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {kw.projectName}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {kw.lastRank !== null ? `#${kw.lastRank}` : "—"}
                        </span>
                        {delta !== null && delta !== 0 && (
                          <span
                            className={`inline-flex items-center text-xs font-semibold ${
                              delta > 0 ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {delta > 0 ? (
                              <ArrowUp className="h-3 w-3" />
                            ) : (
                              <ArrowDown className="h-3 w-3" />
                            )}
                            {Math.abs(delta)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {kw.aiOverviewCited ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Cited
                        </span>
                      ) : kw.aiOverviewPresent ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          Present (Not Cited)
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3">
                      {kw.matchedUrl ? (
                        <a
                          href={kw.matchedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {kw.matchedUrl}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      {kw.lastCheckedAt
                        ? new Date(kw.lastCheckedAt).toLocaleDateString()
                        : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDeleteKeyword(kw.id)}
                        title="Delete Keyword"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
