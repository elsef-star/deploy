export const HUMANITARIAN_CLASSES = [
  "affected_individuals",
  "infrastructure_and_utility_damage",
  "not_humanitarian",
  "other_relevant_information",
  "rescue_volunteering_or_donation_effort",
] as const;

export type HumanitarianClass = (typeof HUMANITARIAN_CLASSES)[number];

export const CLASS_LABELS: Record<HumanitarianClass, string> = {
  affected_individuals: "Affected individuals",
  infrastructure_and_utility_damage: "Infrastructure & utility damage",
  not_humanitarian: "Not humanitarian",
  other_relevant_information: "Other relevant information",
  rescue_volunteering_or_donation_effort: "Rescue, volunteering or donation effort",
};

export const CLASS_COLORS: Record<HumanitarianClass, string> = {
  affected_individuals: "#f472b6",
  infrastructure_and_utility_damage: "#fb923c",
  not_humanitarian: "#94a3b8",
  other_relevant_information: "#38bdf8",
  rescue_volunteering_or_donation_effort: "#34d399",
};

export interface ClassProbability {
  label: string;
  probability: number;
}

export type RiskLevel = "low" | "moderate" | "high";

export interface PairPrediction {
  id: string | null;
  text: string | null;
  image_name: string | null;
  text_label: string;
  image_label: string;
  text_top_label: string;
  image_top_label: string;
  text_probs: ClassProbability[];
  image_probs: ClassProbability[];
  disagreement_score: number;
  agreement_probability: number;
  learned_disagreement_score: number;
  label_derived_disagreement_score: number | null;
  score_method: string;
  risk_level: RiskLevel;
  is_conflict: boolean;
  text_available: boolean;
  image_available: boolean;
  text_prediction_basis: string;
  image_prediction_basis: string;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  model_loaded: boolean;
  device: string;
  labels: string[];
  bundle: string;
  conflict_threshold: number;
  error: string | null;
}

export interface BatchResponse {
  count: number;
  ranked: PairPrediction[];
  errors: { id: string; error: string }[];
}

export type ReviewStatus = "pending" | "approved" | "flagged" | "escalated";

export interface ReviewItem {
  uid: string;
  prediction: PairPrediction;
  text: string | null;
  imageName: string | null;
  preview: string | null;
  status: ReviewStatus;
  addedAt: number;
}

export function displayLabel(label: string): string {
  return CLASS_LABELS[label as HumanitarianClass] ?? label.replaceAll("_", " ");
}

export function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}
