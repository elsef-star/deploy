import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  GitBranch,
  ListChecks,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { batchPredictCsv, getHealth } from "./api";
import { ReviewQueue } from "./components/ReviewQueue";
import { SinglePairAnalyzer } from "./components/SinglePairAnalyzer";
import type {
  HealthResponse,
  PairPrediction,
  ReviewItem,
  ReviewStatus,
} from "./types";

type Tab = "analyzer" | "queue";
const STORAGE_KEY = "crisisalign-review-queue";

function loadQueue(): ReviewItem[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ReviewItem[]) : [];
  } catch {
    return [];
  }
}

function csvCell(value: string | number | boolean | null): string {
  const text = value === null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function newUid(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("analyzer");
  const [queue, setQueue] = useState<ReviewItem[]>(loadQueue);
  const [budget, setBudget] = useState(60);
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "all">("all");
  const [autoAdd, setAutoAdd] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  }, [queue]);

  const refreshHealth = async () => {
    setHealthError(null);
    try {
      setHealth(await getHealth());
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "Backend unreachable");
    }
  };

  useEffect(() => {
    void refreshHealth();
  }, []);

  const sortedQueue = useMemo(
    () =>
      [...queue].sort(
        (a, b) =>
          b.prediction.disagreement_score - a.prediction.disagreement_score || b.addedAt - a.addedAt,
      ),
    [queue],
  );

  const addToQueue = (
    prediction: PairPrediction,
    meta: { text: string; imageName: string | null; preview: string | null },
  ) => {
    const item: ReviewItem = {
      uid: newUid(),
      prediction,
      text: meta.text,
      imageName: meta.imageName,
      preview: meta.preview,
      status: "pending",
      addedAt: Date.now(),
    };
    setQueue((current) => [item, ...current]);
    setNotice(`Queued “${prediction.disagreement_score.toFixed(3)}” disagreement pair for review.`);
  };

  const handleAct = (uid: string, status: ReviewStatus) => {
    setQueue((current) => current.map((item) => (item.uid === uid ? { ...item, status } : item)));
  };

  const removeItem = (uid: string) => {
    setQueue((current) => current.filter((item) => item.uid !== uid));
  };

  const handleBatchCsv = async (csv: File, images: File[]) => {
    setBatchBusy(true);
    setNotice(null);
    try {
      const response = await batchPredictCsv(csv, images);
      const now = Date.now();
      const additions: ReviewItem[] = response.ranked.map((prediction, index) => ({
        uid: newUid(),
        prediction,
        text: prediction.text,
        imageName: prediction.image_name,
        preview: null,
        status: "pending",
        addedAt: now + index,
      }));
      setQueue((current) => [...current, ...additions]);
      setNotice(
        `Ranked ${response.count} batch pairs${response.errors.length ? ` · ${response.errors.length} skipped` : ""}.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Batch inference failed");
    } finally {
      setBatchBusy(false);
    }
  };

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      reviewBudgetPercent: budget,
      labels: health?.labels ?? [],
      items: sortedQueue,
    };
    download(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), "crisisalign-review-queue.json");
  };

  const exportCsv = () => {
    const header = [
      "rank", "id", "status", "text", "image_name", "disagreement_score", "risk_level",
      "is_conflict", "text_label", "image_label", "score_method", "in_budget",
    ];
    const capacity = Math.ceil((sortedQueue.length * budget) / 100);
    const rows = sortedQueue.map((item, index) =>
      [
        index + 1,
        item.prediction.id,
        item.status,
        item.text,
        item.imageName,
        item.prediction.disagreement_score.toFixed(6),
        item.prediction.risk_level,
        item.prediction.is_conflict,
        item.prediction.text_label,
        item.prediction.image_label,
        item.prediction.score_method,
        index + 1 <= capacity,
      ]
        .map(csvCell)
        .join(","),
    );
    download(new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" }), "crisisalign-review-queue.csv");
  };

  return (
    <div className="min-h-screen bg-[#050914] text-slate-200">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_-10%,rgba(34,211,238,0.12),transparent_45%),radial-gradient(circle_at_85%_0%,rgba(217,70,239,0.09),transparent_40%)]" />

      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#050914]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2">
              <ShieldAlert className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wide text-white sm:text-base">CrisisAlign Triage Studio</h1>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Multimodal humanitarian verification</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex rounded-lg border border-slate-800 bg-slate-900/70 p-1">
              <button
                type="button"
                onClick={() => setTab("analyzer")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === "analyzer" ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
                }`}
              >
                <Activity className="h-3.5 w-3.5" /> Analyzer
              </button>
              <button
                type="button"
                onClick={() => setTab("queue")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === "queue" ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" /> Review queue
                {sortedQueue.length > 0 && (
                  <span className={`rounded px-1.5 text-[10px] ${tab === "queue" ? "bg-slate-950/20" : "bg-slate-700 text-slate-300"}`}>
                    {sortedQueue.length}
                  </span>
                )}
              </button>
            </nav>

            <button
              type="button"
              onClick={() => void refreshHealth()}
              title="Refresh model status"
              className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300 transition hover:border-slate-600"
            >
              <span className={`h-2 w-2 rounded-full ${health?.model_loaded ? "bg-emerald-400" : "bg-rose-400"}`} />
              {health?.model_loaded ? `Model ready · ${health.device}` : healthError ? "Backend offline" : "Loading model…"}
              <RefreshCw className="h-3 w-3 text-slate-500" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {health?.error && (
          <div className="mb-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            Model startup error: {health.error}
          </div>
        )}
        {notice && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <span className="flex items-center gap-2"><Check className="h-3.5 w-3.5" /> {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-emerald-300/70 hover:text-white">×</button>
          </div>
        )}

        {tab === "analyzer" ? (
          <SinglePairAnalyzer
            autoAdd={autoAdd}
            onAutoAddChange={setAutoAdd}
            onAdd={addToQueue}
            disabled={health?.model_loaded === false}
          />
        ) : (
          <ReviewQueue
            items={sortedQueue}
            budget={budget}
            onBudgetChange={setBudget}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            onAct={handleAct}
            onRemove={removeItem}
            onClear={() => setQueue([])}
            onExportJson={exportJson}
            onExportCsv={exportCsv}
            onBatchCsv={(csv, images) => void handleBatchCsv(csv, images)}
            batchBusy={batchBusy}
          />
        )}
      </main>

      <footer className="relative border-t border-slate-800/70 px-4 py-5 text-center text-[11px] text-slate-600">
        <p className="mx-auto flex max-w-3xl items-center justify-center gap-2">
          <GitBranch className="h-3.5 w-3.5 shrink-0" />
          CrisisAlign v5 seed-43 · disagreement ranks review priority; label mismatch is not proof of misinformation.
        </p>
      </footer>
    </div>
  );
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
