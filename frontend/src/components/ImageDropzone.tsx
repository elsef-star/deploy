import { useRef, useState } from "react";
import { ImagePlus, UploadCloud, X } from "lucide-react";

interface Props {
  file: File | null;
  preview: string | null;
  onFile: (file: File | null) => void;
}

export function ImageDropzone({ file, preview, onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const accept = (incoming: File | undefined) => {
    if (!incoming) return;
    if (!incoming.type.startsWith("image/")) return;
    onFile(incoming);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        accept(event.dataTransfer.files[0]);
      }}
      className={`group relative flex min-h-64 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-all ${
        dragging
          ? "border-cyan-400 bg-cyan-400/10"
          : "border-slate-700 bg-slate-900/60 hover:border-cyan-500/70 hover:bg-slate-800/60"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => accept(event.target.files?.[0])}
      />
      {preview ? (
        <>
          <img src={preview} alt="Uploaded preview" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-950/85 px-3 py-2">
            <span className="flex min-w-0 items-center gap-2 text-xs text-slate-200">
              <ImagePlus className="h-4 w-4 shrink-0 text-cyan-400" />
              <span className="truncate">{file?.name}</span>
            </span>
            <button
              type="button"
              className="rounded-md p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
              onClick={(event) => {
                event.stopPropagation();
                onFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              aria-label="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 px-6 text-center">
          <UploadCloud className="h-10 w-10 text-slate-500 transition-colors group-hover:text-cyan-400" />
          <div>
            <p className="text-sm font-semibold text-slate-200">Drop a tweet image here</p>
            <p className="mt-1 text-xs text-slate-500">or click to browse · JPG, PNG, WEBP</p>
          </div>
        </div>
      )}
    </div>
  );
}
