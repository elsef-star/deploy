import type { BatchResponse, HealthResponse, PairPrediction } from "./types";

export const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      detail = (await response.text()) || detail;
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export async function getHealth(): Promise<HealthResponse> {
  return parseResponse<HealthResponse>(await fetch(`${API_BASE}/api/health`));
}

export async function predictPair(text: string, image: File | null): Promise<PairPrediction> {
  const form = new FormData();
  if (image) form.append("image", image);
  if (text.trim()) form.append("text", text);
  return parseResponse<PairPrediction>(
    await fetch(`${API_BASE}/api/predict`, { method: "POST", body: form }),
  );
}

export interface BatchInputItem {
  id: string;
  text?: string | null;
  image?: File | null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function batchPredict(items: BatchInputItem[]): Promise<BatchResponse> {
  const payload = await Promise.all(
    items.map(async (item) => ({
      id: item.id,
      text: item.text ?? null,
      image_base64: item.image ? await fileToBase64(item.image) : null,
    })),
  );
  return parseResponse<BatchResponse>(
    await fetch(`${API_BASE}/api/batch-predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: payload }),
    }),
  );
}

export async function batchPredictCsv(csv: File, images: File[]): Promise<BatchResponse> {
  const form = new FormData();
  form.append("csv", csv);
  images.forEach((image) => form.append("images", image));
  return parseResponse<BatchResponse>(
    await fetch(`${API_BASE}/api/batch-predict`, { method: "POST", body: form }),
  );
}
