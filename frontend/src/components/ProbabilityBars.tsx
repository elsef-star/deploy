import {
  CLASS_COLORS,
  HUMANITARIAN_CLASSES,
  displayLabel,
  percent,
  type ClassProbability,
  type HumanitarianClass,
} from "../types";

interface Props {
  textProbs: ClassProbability[];
  imageProbs: ClassProbability[];
  textTop: string;
  imageTop: string;
  textAvailable: boolean;
  imageAvailable: boolean;
  textBasis: string;
  imageBasis: string;
}

function findProbability(items: ClassProbability[], label: string): number {
  return items.find((item) => item.label === label)?.probability ?? 0;
}

function Bar({
  value,
  color,
  isTop,
}: {
  value: number;
  color: string;
  isTop: boolean;
}) {
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/80">
      <div
        className={`h-full rounded-full transition-all duration-700 ${isTop ? "ring-1 ring-white/30" : ""}`}
        style={{ width: `${Math.max(1.5, value * 100)}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function ProbabilityBars({
  textProbs,
  imageProbs,
  textTop,
  imageTop,
  textAvailable,
  imageAvailable,
  textBasis,
  imageBasis,
}: Props) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Modality comparison</h3>
          <p className="mt-1 text-xs text-slate-500">Softmax probabilities across all 5 humanitarian classes</p>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Text · BERTweet
            <span className="text-slate-600">({textAvailable ? textBasis : "estimate"})</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-fuchsia-400" /> Image · CLIP ViT-B/16
            <span className="text-slate-600">({imageAvailable ? imageBasis : "estimate"})</span>
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {HUMANITARIAN_CLASSES.map((label: HumanitarianClass) => {
          const textValue = findProbability(textProbs, label);
          const imageValue = findProbability(imageProbs, label);
          return (
            <div key={label} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:items-center">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: CLASS_COLORS[label] }} />
                <span className="text-xs font-medium text-slate-300">{displayLabel(label)}</span>
                {label === textTop && <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">T</span>}
                {label === imageTop && <span className="rounded bg-fuchsia-400/15 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-300">I</span>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <Bar value={textValue} color="#38bdf8" isTop={label === textTop} />
                  <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-sky-300">{percent(textValue)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Bar value={imageValue} color="#e879f9" isTop={label === imageTop} />
                  <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-fuchsia-300">{percent(imageValue)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
