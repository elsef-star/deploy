"""CrisisAlign Triage Studio API."""

from __future__ import annotations

import base64
import binascii
import csv
import gc
import io
import logging
import os
import traceback
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import torch
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.datastructures import UploadFile as FormUploadFile

from crisisalign.config import CLASSES
from crisisalign.inference import CrisisAlign
from setup_assets import ensure_bundle

torch.set_num_threads(1)

logger = logging.getLogger("crisisalign.studio")

BASE_DIR = Path(__file__).resolve().parent
BUNDLE_DIR = Path(os.getenv("CRISISALIGN_BUNDLE", BASE_DIR / "model_bundle")).expanduser().resolve()
DEVICE = os.getenv("CRISISALIGN_DEVICE", "cpu")
AUTO_SETUP = os.getenv("CRISISALIGN_AUTO_SETUP", "1").lower() not in {"0", "false", "no"}
STRICT_STARTUP = os.getenv("CRISISALIGN_STRICT_STARTUP", "0").lower() not in {"0", "false", "no"}
MAX_UPLOAD_BYTES = int(os.getenv("CRISISALIGN_MAX_UPLOAD_BYTES", str(20 * 1024 * 1024)))
MAX_IMAGE_PIXELS = 30_000_000
CONFLICT_THRESHOLD = float(os.getenv("CRISISALIGN_CONFLICT_THRESHOLD", "0.5"))
MODERATE_THRESHOLD = 0.25

predictor: CrisisAlign | None = None
startup_error: str | None = None


def _half_precision_supported() -> bool:
    try:
        probe = torch.zeros(1, dtype=torch.float16, device=DEVICE)
        return probe.dtype == torch.float16
    except (RuntimeError, TypeError):
        return False


def _model_modules(model: CrisisAlign) -> list[torch.nn.Module]:
    modules: list[torch.nn.Module] = []
    if isinstance(model, torch.nn.Module):
        modules.extend(model.modules())
    for value in vars(model).values():
        if isinstance(value, torch.nn.Module):
            modules.extend(value.modules())
    return list(dict.fromkeys(modules))


def _optimize_model_memory(model: CrisisAlign) -> None:
    half_enabled = os.getenv("CRISISALIGN_HALF", "0").lower() not in {"0", "false", "no"}
    if half_enabled and _half_precision_supported():
        modules = _model_modules(model)
        try:
            for module in modules:
                module.half()
            return
        except (RuntimeError, TypeError, AttributeError):
            for module in modules:
                module.float()
    gc.collect()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global predictor, startup_error
    try:
        if AUTO_SETUP:
            logger.info("Checking CrisisAlign bundle at %s", BUNDLE_DIR)
            ensure_bundle(BUNDLE_DIR)
        logger.info("Loading CrisisAlign model on %s", DEVICE)
        predictor = CrisisAlign(BUNDLE_DIR, device=DEVICE)
        _optimize_model_memory(predictor)
        logger.info("CrisisAlign model loaded")
    except Exception as exc:
        startup_error = f"{type(exc).__name__}: {exc}"
        logger.error("CrisisAlign startup failed: %s", startup_error)
        traceback.print_exc()
        if STRICT_STARTUP:
            raise
    yield
    predictor = None


app = FastAPI(
    title="CrisisAlign Triage Studio API",
    version="1.0.0",
    description="Multimodal humanitarian crisis triage using the CrisisAlign v5 seed-43 model.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ClassProbability(BaseModel):
    label: str
    probability: float


class PairPrediction(BaseModel):
    id: str | None = None
    text: str | None = None
    image_name: str | None = None
    text_label: str
    image_label: str
    text_top_label: str
    image_top_label: str
    text_probs: list[ClassProbability]
    image_probs: list[ClassProbability]
    disagreement_score: float
    agreement_probability: float
    learned_disagreement_score: float
    label_derived_disagreement_score: float | None = None
    score_method: str
    risk_level: str
    is_conflict: bool
    text_available: bool
    image_available: bool
    text_prediction_basis: str
    image_prediction_basis: str


class BatchResponse(BaseModel):
    count: int
    ranked: list[PairPrediction]
    errors: list[dict[str, Any]] = Field(default_factory=list)


def require_model() -> CrisisAlign:
    if predictor is None:
        detail = "CrisisAlign model is not loaded."
        if startup_error:
            detail += f" {startup_error}"
        raise HTTPException(status_code=503, detail=detail)
    return predictor


def risk_level(score: float) -> str:
    if score >= CONFLICT_THRESHOLD:
        return "high"
    if score >= MODERATE_THRESHOLD:
        return "moderate"
    return "low"


def format_prediction(
    raw: dict[str, Any],
    *,
    text: str | None = None,
    item_id: str | None = None,
    image_name: str | None = None,
) -> PairPrediction:
    text_label = raw["text_label"]
    image_label = raw["image_label"]
    score = float(raw["disagreement_score"])
    return PairPrediction(
        id=item_id,
        text=text,
        image_name=image_name,
        text_label=text_label,
        image_label=image_label,
        text_top_label=text_label,
        image_top_label=image_label,
        text_probs=[
            ClassProbability(label=name, probability=float(raw["text_probabilities"][name]))
            for name in CLASSES
        ],
        image_probs=[
            ClassProbability(label=name, probability=float(raw["image_probabilities"][name]))
            for name in CLASSES
        ],
        disagreement_score=score,
        agreement_probability=float(raw["agreement_probability"]),
        learned_disagreement_score=float(raw["learned_disagreement_score"]),
        label_derived_disagreement_score=(
            float(raw["label_derived_disagreement_score"])
            if raw["label_derived_disagreement_score"] is not None
            else None
        ),
        score_method=raw["score_method"],
        risk_level=risk_level(score),
        is_conflict=(text_label != image_label) or score >= CONFLICT_THRESHOLD,
        text_available=bool(raw["text_available"]),
        image_available=bool(raw["image_available"]),
        text_prediction_basis=raw["text_prediction_basis"],
        image_prediction_basis=raw["image_prediction_basis"],
    )


def validate_image_bytes(image: bytes) -> None:
    if len(image) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413, detail=f"Image exceeds the {MAX_UPLOAD_BYTES} byte limit"
        )
    from PIL import Image

    try:
        with Image.open(io.BytesIO(image)) as parsed:
            width, height = parsed.size
            parsed.verify()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {exc}") from exc
    if width * height > MAX_IMAGE_PIXELS:
        raise HTTPException(status_code=400, detail="Image dimensions are too large")


async def predict_pair(text: Any, image: bytes | None) -> dict[str, Any]:
    model = require_model()
    if text is not None and not isinstance(text, str):
        raise HTTPException(status_code=400, detail="text must be a string")
    if image is not None:
        validate_image_bytes(image)
    if (text is None or not text.strip()) and image is None:
        raise HTTPException(status_code=400, detail="Provide an image, a caption, or both")
    try:
        return await run_in_threadpool(model.predict, text, image)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Inference failed")
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok" if predictor is not None else "degraded",
        "model_loaded": predictor is not None,
        "device": DEVICE,
        "labels": list(CLASSES),
        "bundle": str(BUNDLE_DIR),
        "conflict_threshold": CONFLICT_THRESHOLD,
        "error": startup_error,
    }


@app.post("/api/predict", response_model=PairPrediction)
async def predict(
    image: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
) -> PairPrediction:
    image_bytes = await image.read() if image is not None else None
    raw = await predict_pair(text, image_bytes)
    return format_prediction(raw, text=text, image_name=image.filename if image else None)


def decode_image_field(value: Any) -> bytes | None:
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise ValueError("image must be a base64 encoded string")
    payload = value
    if payload.startswith("data:"):
        if ";base64," not in payload:
            raise ValueError("data URI must be base64 encoded")
        payload = payload.split(";base64,", 1)[1]
    try:
        return base64.b64decode(payload + "=" * (-len(payload) % 4), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError(f"invalid base64 image: {exc}") from exc


async def batch_from_json(payload: Any) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    items = payload.get("items") if isinstance(payload, dict) else payload
    if not isinstance(items, list):
        raise HTTPException(status_code=400, detail="JSON body must be a list or contain 'items'")
    prepared: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            raise HTTPException(status_code=400, detail=f"Item {index} must be an object")
        item_id = str(item.get("id") or f"item-{index + 1}")
        prepared.append(
            {
                "id": item_id,
                "text": item.get("text"),
                "image_bytes": decode_image_field(item.get("image_base64") or item.get("image")),
                "image_name": item.get("image_name") or item.get("filename"),
            }
        )
    return prepared, []


async def batch_from_form(request: Request) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    form = await request.form()
    uploads = [value for value in form.getlist("images") if isinstance(value, FormUploadFile)]
    uploads += [
        value
        for key, value in form.multi_items()
        if isinstance(value, FormUploadFile) and key not in {"images", "csv", "file"}
    ]
    by_name = {upload.filename.lower(): upload for upload in uploads if upload.filename}
    prepared: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    csv_upload = form.get("csv") or form.get("file")
    if isinstance(csv_upload, FormUploadFile):
        content = (await csv_upload.read()).decode("utf-8-sig", errors="replace")
        rows = list(csv.DictReader(io.StringIO(content)))
        if not rows:
            raise HTTPException(status_code=400, detail="CSV contains no rows")
        for index, row in enumerate(rows):
            lowered = {str(key).lower(): (value or "") for key, value in row.items()}
            item_id = lowered.get("id") or lowered.get("tweet_id") or f"item-{index + 1}"
            image_ref = lowered.get("image") or lowered.get("image_file") or lowered.get("filename")
            upload = by_name.get(str(image_ref).lower()) if image_ref else None
            if upload is None and len(uploads) == len(rows):
                upload = uploads[index]
            prepared.append(
                {
                    "id": str(item_id),
                    "text": lowered.get("text") or lowered.get("caption") or None,
                    "image_bytes": await upload.read() if upload is not None else None,
                    "image_name": upload.filename if upload is not None else str(image_ref or None),
                }
            )
        return prepared, errors

    raw_items = form.get("items")
    if isinstance(raw_items, str):
        import json

        try:
            payload = json.loads(raw_items)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid items JSON: {exc}") from exc
        return await batch_from_json(payload)

    for index, upload in enumerate(uploads):
        prepared.append(
            {
                "id": Path(upload.filename or f"item-{index + 1}").stem,
                "text": None,
                "image_bytes": await upload.read(),
                "image_name": upload.filename,
            }
        )
    if not prepared:
        raise HTTPException(status_code=400, detail="No CSV, items JSON, or images were provided")
    return prepared, errors


@app.post("/api/batch-predict", response_model=BatchResponse)
async def batch_predict(request: Request) -> BatchResponse:
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        try:
            payload = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON body") from exc
        items, errors = await batch_from_json(payload)
    elif "multipart/form-data" in content_type:
        items, errors = await batch_from_form(request)
    else:
        raise HTTPException(
            status_code=415, detail="Use application/json or multipart/form-data"
        )

    ranked: list[PairPrediction] = []
    for item in items:
        try:
            raw = await predict_pair(item["text"], item["image_bytes"])
            ranked.append(
                format_prediction(
                    raw,
                    text=item["text"],
                    item_id=item["id"],
                    image_name=item["image_name"],
                )
            )
        except HTTPException as exc:
            errors.append({"id": item["id"], "error": exc.detail})
        except Exception as exc:
            errors.append({"id": item["id"], "error": str(exc)})

    ranked.sort(key=lambda prediction: prediction.disagreement_score, reverse=True)
    return BatchResponse(count=len(ranked), ranked=ranked, errors=errors)
