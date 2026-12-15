import { useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Sparkles, Zap } from "lucide-react";
import { predictPair } from "../api";
import { SAMPLE_PRESETS, sampleToFile, type SamplePreset } from "../lib/samples";
import type { PairPrediction } from "../types";
import { DisagreementGauge } from "./DisagreementGauge";
import { ImageDropzone } from "./ImageDropzone";
import { ProbabilityBars } from "./ProbabilityBars";

interface Props {
  autoAdd: boolean;
  onAutoAddChange: (value: boolean) => void;
  onAdd: (
    prediction: PairPrediction,
    meta: { text: string; imageName: string | null; preview: string | null },
  ) => void;
  disabled: boolean;
}

export function SinglePairAnalyzer({ autoAdd, onAutoAddChange, onAdd, disabled }: Props) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<PairPrediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [presetBusy, setPresetBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const applyPreset = async (preset: SamplePreset) => {
    setPresetBusy(preset.id);
    setError(null);
    try {
      const image = await sampleToFile(preset);
      setFile(image);
      setText(preset.caption);
      setResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample image");
    } finally {
      setPresetBusy(null);
    }
  };

  const analyze = async () => {
    if (!text.trim() && !file) {
      setError("Add a caption, an image, or both before analyzing.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const prediction = await predictPair(text, file);
      setResult(prediction);
      if (autoAdd) {
        onAdd(prediction, { text, imageName: file?.name ?? null, preview });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setText("");
    setFile(null);
    setResult(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Pair input</h2>
              <p className="mt-1 text-xs text-slate-500">One tweet image + caption, inferred together.</p>
            </div>
            <button
              type="button"
              onClick={reset}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>

          <ImageDropzone file={file} preview={preview} onFile={(incoming) => { setFile(incoming); setResult(null); }} />

          <label className="mt-4 block text-xs font-medium uppercase tracking-wider text-slate-500" htmlFor="caption">
            Tweet / caption
          </label>
          <textarea
            id="caption"
            value={text}
            onChange={(event) => { setText(event.target.value); setResult(null); }}
            rows={4}
            placeholder="e.g. Bridges collapsed after the flood, families waiting for rescue on rooftops…"
            className="mt-2 w-full resize-y rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40"
          />

          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Quick samples
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={presetBusy === preset.id}
                  onClick={() => void applyPreset(preset)}
                  className="rounded-lg border border-slate-700 bg-slate-800/50 p-2.5 text-left transition hover:border-cyan-500/60 hover:bg-slate-800 disabled:opacity-50"
                >
                  <span className="block text-xs font-semibold text-slate-200">{preset.title}</span>
                  <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">{preset.subtitle}</span>
                  <span className="mt-1.5 block text-[9px] font-medium uppercase tracking-wide text-cyan-400/80">
                    {preset.expected}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={analyze}
              disabled={loading || disabled}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              {loading ? "Running inference…" : "Analyze pair"}
            </button>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={autoAdd}
                onChange={(event) => onAutoAddChange(event.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
              Auto-add to queue
            </label>
          </div>
          {disabled && (
            <p className="mt-3 text-xs text-amber-400">Model is not loaded — start the backend and check health.</p>
          )}
          {error && <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Analysis results</h2>
            {result && (
              <button
                type="button"
                onClick={() => onAdd(result, { text, imageName: file?.name ?? null, preview })}
                className="flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20"
              >
                <Plus className="h-3.5 w-3.5" /> Add to review queue
              </button>
            )}
          </div>

          {result ? (
            <>
              <DisagreementGauge prediction={result} />
              <ProbabilityBars
                textProbs={result.text_probs}
                imageProbs={result.image_probs}
                textTop={result.text_top_label}
                imageTop={result.image_top_label}
                textAvailable={result.text_available}
                imageAvailable={result.image_available}
                textBasis={result.text_prediction_basis}
                imageBasis={result.image_prediction_basis}
              />
            </>
          ) : (
            <div className="flex min-h-[18rem] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-6 text-center">
              <Zap className="h-8 w-8 text-slate-700" />
              <p className="mt-3 text-sm text-slate-400">Results will appear here</p>
              <p className="mt-1 text-xs text-slate-600">Run the model on a pair to compare both modalities.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
