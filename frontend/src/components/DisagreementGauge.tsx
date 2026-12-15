import { AlertTriangle, CheckCircle2, GitCompareArrows, TrendingUp } from "lucide-react";
import { displayLabel, percent, type PairPrediction, type RiskLevel } from "../types";

interface Props {
  prediction: PairPrediction;
}

const STYLES: Record<RiskLevel, { text: string; ring: string; bg: string; label: string }> = {
  low: {
    text: "text-emerald-300",
    ring: "stroke-emerald-400",
    bg: "bg-emerald-400/10 border-emerald-400/40",
    label: "Low conflict",
  },
  moderate: {
    text: "text-amber-300",
    ring: "stroke-amber-400",
    bg: "bg-amber-400/10 border-amber-400/40",
    label: "Moderate conflict",
  },
  high: {
    text: "text-rose-300",
    ring: "stroke-rose-400",
    bg: "bg-rose-400/10 border-rose-400/40",
    label: "High conflict",
  },
};

export function DisagreementGauge({ prediction }: Props) {
  const style = STYLES[prediction.risk_level];
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const score = Math.min(1, Math.max(0, prediction.disagreement_score));
  const Icon = prediction.risk_level === "high" ? AlertTriangle : prediction.is_conflict ? TrendingUp : CheckCircle2;

  return (
    <div className={`rounded-xl border p-5 ${style.bg}`}>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle cx="64" cy="64" r={radius} className="fill-none stroke-slate-700/70" strokeWidth="10" />
            <circle
              cx="64"
              cy="64"
              r={radius}
              className={`fill-none ${style.ring} transition-all duration-700`}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${score * circumference} ${circumference}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold tabular-nums ${style.text}`}>{percent(score)}</span>
            <span className="text-[10px] uppercase tracking-widest text-slate-400">disagreement</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${style.bg} ${style.text}`}>
            <Icon className="h-3.5 w-3.5" />
            {style.label}
          </div>
          <p className="mt-3 text-sm font-medium text-slate-200">
            Text: <span className="text-cyan-300">{displayLabel(prediction.text_top_label)}</span>
          </p>
          <p className="mt-1 text-sm font-medium text-slate-200">
            Image: <span className="text-fuchsia-300">{displayLabel(prediction.image_top_label)}</span>
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="flex items-center gap-1 rounded-md bg-slate-800/70 px-2 py-1">
              <GitCompareArrows className="h-3 w-3" />
              {prediction.score_method === "label_derived" ? "1 − cosine(dot) of class probs" : "learned agreement head"}
            </span>
            <span className="rounded-md bg-slate-800/70 px-2 py-1">
              agreement {percent(prediction.agreement_probability)}
            </span>
            {prediction.is_conflict && (
              <span className="rounded-md bg-rose-500/15 px-2 py-1 text-rose-300">conflict flag active</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
