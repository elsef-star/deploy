import { useRef, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Flag,
  Inbox,
  Loader2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  displayLabel,
  percent,
  type ReviewItem,
  type ReviewStatus,
} from "../types";

interface Props {
  items: ReviewItem[];
  budget: number;
  onBudgetChange: (value: number) => void;
  statusFilter: ReviewStatus | "all";
  onStatusFilterChange: (value: ReviewStatus | "all") => void;
  onAct: (uid: string, status: ReviewStatus) => void;
  onRemove: (uid: string) => void;
  onClear: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onBatchCsv: (csv: File, images: File[]) => void;
  batchBusy: boolean;
}

const STATUS_STYLES: Record<ReviewStatus, string> = {
  pending: "bg-slate-700/60 text-slate-300 border-slate-600",
  approved: "bg-emerald-500/10 text-emerald-300 border-emerald-500/40",
  flagged: "bg-rose-500/10 text-rose-300 border-rose-500/40",
  escalated: "bg-amber-500/10 text-amber-300 border-amber-500/40",
};

const RISK_STYLES: Record<string, string> = {
  low: "bg-emerald-500/10 text-emerald-300",
  moderate: "bg-amber-500/10 text-amber-300",
  high: "bg-rose-500/10 text-rose-300",
};

const FILTERS: (ReviewStatus | "all")[] = ["all", "pending", "approved", "flagged", "escalated"];

export function ReviewQueue({
  items,
  budget,
  onBudgetChange,
  statusFilter,
  onStatusFilterChange,
  onAct,
  onRemove,
  onClear,
  onExportJson,
  onExportCsv,
  onBatchCsv,
  batchBusy,
}: Props) {
  const csvRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<HTMLInputElement>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);

  const capacity = items.length ? Math.max(1, Math.ceil((items.length * budget) / 100)) : 0;
  const visible = items.filter((item) => statusFilter === "all" || item.status === statusFilter);
  const highCount = items.filter((item) => item.prediction.risk_level === "high").length;
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const average = items.length
    ? items.reduce((sum, item) => sum + item.prediction.disagreement_score, 0) / items.length
    : 0;

  const runBatch = () => {
    if (!csvFile) return;
    onBatchCsv(csvFile, imageFiles);
    setCsvFile(null);
    setImageFiles([]);
    if (csvRef.current) csvRef.current.value = "";
    if (imagesRef.current) imagesRef.current.value = "";
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Pairs in queue", value: String(items.length), tone: "text-cyan-300" },
          { label: "High conflict", value: String(highCount), tone: "text-rose-300" },
          { label: "Pending review", value: String(pendingCount), tone: "text-amber-300" },
          { label: "Mean disagreement", value: percent(average), tone: "text-fuchsia-300" },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">{card.label}</p>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" /> Review workload budget
            </h2>
            <p className="mt-1 max-w-xl text-xs text-slate-500">
              Moderators review the top-ranked pairs only. Items inside the shaded capacity are your priority slice
              (paper-style budget@{budget}% evaluation).
            </p>
          </div>
          <div className="text-right">
            <span className="text-2xl font-bold tabular-nums text-cyan-300">{budget}%</span>
            <p className="text-[11px] text-slate-500">{capacity} of {items.length} pairs</p>
          </div>
        </div>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={budget}
          onChange={(event) => onBudgetChange(Number(event.target.value))}
          className="mt-5 w-full accent-cyan-500"
          aria-label="Review workload budget"
        />
        <div className="mt-1 flex justify-between text-[10px] text-slate-600">
          <span>10% capacity</span>
          <span>60% default</span>
          <span>100% capacity</span>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => onStatusFilterChange(filter)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
                  statusFilter === filter
                    ? "border-cyan-500/60 bg-cyan-500/10 text-cyan-300"
                    : "border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onExportJson} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-cyan-500 hover:text-cyan-300">
              <FileJson className="h-3.5 w-3.5" /> JSON
            </button>
            <button type="button" onClick={onExportCsv} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-cyan-500 hover:text-cyan-300">
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" onClick={onClear} disabled={!items.length} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 transition hover:border-rose-500 hover:text-rose-300 disabled:opacity-40">
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Batch CSV + images → ranked queue</p>
            <input
              ref={csvRef}
              type="file"
              accept=".csv,text/csv"
              className="w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-1.5 file:text-xs file:text-slate-200"
              onChange={(event) => setCsvFile(event.target.files?.[0] ?? null)}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Images (optional)</p>
            <input
              ref={imagesRef}
              type="file"
              accept="image/*"
              multiple
              className="w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-1.5 file:text-xs file:text-slate-200"
              onChange={(event) => setImageFiles(Array.from(event.target.files ?? []))}
            />
          </div>
          <button
            type="button"
            onClick={runBatch}
            disabled={!csvFile || batchBusy}
            className="flex items-center gap-2 rounded-lg bg-violet-500/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            {batchBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 rotate-180" />}
            Rank batch
          </button>
        </div>
      </section>

      <section className="space-y-3">
        {!items.length && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center">
            <Inbox className="h-9 w-9 text-slate-700" />
            <p className="mt-3 text-sm text-slate-400">Review queue is empty</p>
            <p className="mt-1 text-xs text-slate-600">Analyzed pairs are ranked here automatically by disagreement.</p>
          </div>
        )}

        {items.length > 0 && !visible.length && (
          <p className="rounded-lg border border-slate-800 bg-slate-900/40 p-6 text-center text-sm text-slate-500">
            No pairs with status “{statusFilter}”.
          </p>
        )}

        {visible.map((item) => {
          const rank = items.findIndex((entry) => entry.uid === item.uid) + 1;
          const inBudget = rank <= capacity;
          const prediction = item.prediction;
          return (
            <article
              key={item.uid}
              className={`relative overflow-hidden rounded-xl border p-4 transition ${
                inBudget ? "border-cyan-500/40 bg-cyan-500/[0.04]" : "border-slate-800 bg-slate-900/40 opacity-70"
              }`}
            >
              {inBudget && <div className="absolute inset-y-0 left-0 w-1 bg-cyan-400" />}
              <div className="flex flex-wrap items-start gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-800">
                  {item.preview ? (
                    <img src={item.preview} alt="pair" className="h-full w-full object-cover" />
                  ) : (
                    <Inbox className="h-5 w-5 text-slate-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">#{rank}</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${RISK_STYLES[prediction.risk_level]}`}>
                      {prediction.risk_level}
                    </span>
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[item.status]}`}>
                      {item.status}
                    </span>
                    {inBudget ? (
                      <span className="rounded bg-cyan-400/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">in budget</span>
                    ) : (
                      <span className="rounded bg-slate-700/50 px-2 py-0.5 text-[10px] text-slate-400">out of budget</span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-200">
                    {item.text || <span className="italic text-slate-500">Image-only pair · {item.imageName ?? "upload"}</span>}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="text-cyan-300">T: {displayLabel(prediction.text_top_label)}</span>
                    <span className="text-fuchsia-300">I: {displayLabel(prediction.image_top_label)}</span>
                    {prediction.is_conflict && <span className="text-rose-300">mismatch</span>}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <div className="text-right">
                    <p className="text-xl font-bold tabular-nums text-slate-100">{percent(prediction.disagreement_score)}</p>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">disagreement</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <button type="button" onClick={() => onAct(item.uid, "approved")} title="Approve pair" className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-300 transition hover:bg-emerald-500/20">
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onAct(item.uid, "flagged")} title="Flag misleading / mismatch" className="rounded-md border border-rose-500/40 bg-rose-500/10 p-2 text-rose-300 transition hover:bg-rose-500/20">
                      <Flag className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onAct(item.uid, "escalated")} title="Escalate" className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-300 transition hover:bg-amber-500/20">
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onRemove(item.uid)} title="Remove" className="rounded-md border border-slate-700 p-2 text-slate-400 transition hover:border-rose-500 hover:text-rose-300">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
