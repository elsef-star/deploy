"""Ensure the verified CrisisAlign seed-43 bundle exists in backend/model_bundle."""

from __future__ import annotations

import argparse
import gc
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

import torch

from crisisalign.config import MANIFEST, verify_bundle, verify_file

torch.set_num_threads(1)

CHECKPOINT_NAME = "crisisalign-v5-seed43.pt"
CHECKPOINT_SHA256 = "421a117a0ba2c0c49b7e339b0284a7c3f9c37c2f08593873cebab70e3a2322fc"
RELEASE_TAG = "v1.0.0"
REPOSITORY = "Oghuz20/CrisisAlign"
RELEASE_ASSET = "best.pt"
RELEASE_URL = f"https://github.com/{REPOSITORY}/releases/download/{RELEASE_TAG}/{RELEASE_ASSET}"
NAMED_URL = f"https://github.com/{REPOSITORY}/releases/download/{RELEASE_TAG}/{CHECKPOINT_NAME}"
CHUNK_SIZE = 1024 * 1024
CHECKPOINT_HASH_FILE = f"{CHECKPOINT_NAME}.sha256"


def _checkpoint_hash_file(bundle: Path) -> Path:
    return bundle / CHECKPOINT_HASH_FILE


def _expected_checkpoint_hash(bundle: Path) -> str:
    sidecar = _checkpoint_hash_file(bundle)
    if sidecar.is_file():
        return sidecar.read_text(encoding="utf-8").strip()
    return CHECKPOINT_SHA256


def _sync_manifest(bundle: Path) -> None:
    MANIFEST["checkpoint_sha256"] = _expected_checkpoint_hash(bundle)


def _sync_bundle_hashes() -> None:
    bundle = Path(
        os.getenv("CRISISALIGN_BUNDLE", Path(__file__).parent / "model_bundle")
    ).expanduser().resolve()
    _sync_manifest(bundle)


_sync_bundle_hashes()

BERTWEET_CONFIG = {
    "architectures": ["RobertaForMaskedLM"],
    "attention_probs_dropout_prob": 0.1,
    "bos_token_id": 0,
    "eos_token_id": 2,
    "gradient_checkpointing": False,
    "hidden_act": "gelu",
    "hidden_dropout_prob": 0.1,
    "hidden_size": 768,
    "initializer_range": 0.02,
    "intermediate_size": 3072,
    "layer_norm_eps": 1e-05,
    "max_position_embeddings": 130,
    "model_type": "roberta",
    "num_attention_heads": 12,
    "num_hidden_layers": 12,
    "pad_token_id": 1,
    "tokenizer_class": "BertweetTokenizer",
    "type_vocab_size": 1,
    "vocab_size": 64001,
}

MIRRORS = {
    ("text", "bpe.codes"): ["cardiffnlp/bertweet-base-sentiment"],
    ("text", "vocab.txt"): ["cardiffnlp/bertweet-base-sentiment"],
    ("text", "tokenizer.json"): ["emilys/BERTweet-CoNLL"],
}


def sha256_of(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _download(url: str, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    request = Request(url, headers={"User-Agent": "CrisisAlign-Triage-Studio/1.0"})
    with urlopen(request, timeout=120) as response, tempfile.NamedTemporaryFile(
        dir=target.parent, prefix=f".{target.name}.", suffix=".part", delete=False
    ) as temporary:
        temporary_path = Path(temporary.name)
        total = int(response.headers.get("Content-Length", 0))
        downloaded = 0
        try:
            while True:
                chunk = response.read(CHUNK_SIZE)
                if not chunk:
                    break
                temporary.write(chunk)
                downloaded += len(chunk)
                if total:
                    percent = downloaded * 100 // total
                    print(
                        f"\rDownloading {CHECKPOINT_NAME}: {percent}% "
                        f"({downloaded / (1024 * 1024):.1f} MB)",
                        end="",
                        flush=True,
                    )
            print()
        except BaseException:
            temporary_path.unlink(missing_ok=True)
            raise
    os.replace(temporary_path, target)


def ensure_checkpoint(bundle: Path) -> Path:
    target = bundle / CHECKPOINT_NAME
    expected = _expected_checkpoint_hash(bundle)
    if target.exists():
        actual = sha256_of(target)
        if actual == expected:
            print(f"Checkpoint verified: {target}")
            return target
        raise ValueError(
            f"SHA-256 mismatch for {target}. Expected {expected}, got {actual}"
        )

    local_source = os.getenv("CRISISALIGN_CHECKPOINT")
    if local_source:
        source = Path(local_source).expanduser().resolve()
        if not source.is_file():
            raise FileNotFoundError(f"CRISISALIGN_CHECKPOINT does not exist: {source}")
        actual = sha256_of(source)
        if actual != expected:
            raise ValueError(
                f"SHA-256 mismatch for {source}. Expected {expected}, got {actual}"
            )
        bundle.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        print(f"Copied verified checkpoint from {source} to {target}")
        return target

    override = os.getenv("CRISISALIGN_CHECKPOINT_URL")
    urls = [override] if override else [RELEASE_URL, NAMED_URL]
    last_error: Exception | None = None
    for url in urls:
        try:
            print(f"Downloading released checkpoint from {url}")
            _download(url, target)
            actual = sha256_of(target)
            if actual != expected:
                raise ValueError(
                    f"SHA-256 mismatch for downloaded checkpoint. Expected "
                    f"{expected}, got {actual}"
                )
            print(f"Checkpoint downloaded and verified: {target}")
            return target
        except Exception as exc:
            last_error = exc
            target.unlink(missing_ok=True)
            if override:
                break
    raise RuntimeError(f"Could not download the verified checkpoint: {last_error}") from last_error


def asset_is_valid(path: Path, digest: str) -> bool:
    if not path.is_file():
        return False
    try:
        verify_file(path, digest)
    except (ValueError, OSError):
        return False
    return True


def download_asset(url: str, target: Path, digest: str) -> None:
    data = urlopen(
        Request(url, headers={"User-Agent": "CrisisAlign-Triage-Studio/1.0"}), timeout=180
    ).read()
    actual = hashlib.sha256(data).hexdigest()
    if actual != digest:
        raise ValueError(f"SHA-256 mismatch for {url}: expected {digest}, got {actual}")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


def fallback_metadata(bundle: Path) -> None:
    for kind, asset in MANIFEST["assets"].items():
        for filename, digest in asset["sha256"].items():
            target = bundle / kind / filename
            if asset_is_valid(target, digest):
                continue
            if kind == "text" and filename == "config.json":
                data = (json.dumps(BERTWEET_CONFIG, indent=2, sort_keys=True) + "\n").encode()
                if hashlib.sha256(data).hexdigest() != digest:
                    raise RuntimeError("Reconstructed BERTweet config failed verification")
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                print(f"Reconstructed verified config: {target}")
                continue
            urls = [
                f"https://huggingface.co/{asset['repo']}/resolve/{asset['revision']}/{filename}"
            ]
            urls += [
                f"https://huggingface.co/{repo}/resolve/main/{filename}"
                for repo in MIRRORS.get((kind, filename), [])
            ]
            last_error: Exception | None = None
            for url in urls:
                try:
                    download_asset(url, target, digest)
                    print(f"Downloaded verified asset: {target}")
                    break
                except Exception as exc:
                    last_error = exc
                    target.unlink(missing_ok=True)
            else:
                raise RuntimeError(f"Could not fetch verified {kind}/{filename}: {last_error}")


def ensure_metadata(bundle: Path) -> None:
    bundle.mkdir(parents=True, exist_ok=True)
    if all(
        asset_is_valid(bundle / kind / filename, digest)
        for kind, asset in MANIFEST["assets"].items()
        for filename, digest in asset["sha256"].items()
    ):
        print("Metadata assets already verified")
        return
    command = [sys.executable, "-m", "crisisalign.fetch_assets", str(bundle)]
    print("Fetching pinned text/image metadata with crisisalign.fetch_assets")
    try:
        subprocess.run(command, check=True)
    except subprocess.CalledProcessError as exc:
        print(f"crisisalign.fetch_assets failed (exit {exc.returncode}); using verified mirrors")
        fallback_metadata(bundle)
    verify_bundle(bundle)
    print("All bundle files verified")


def quantize_checkpoint(bundle: Path) -> Path:
    from crisisalign.model import LateFusion

    target = bundle / CHECKPOINT_NAME
    sidecar = _checkpoint_hash_file(bundle)
    if (
        target.is_file()
        and sidecar.is_file()
        and sha256_of(target) == sidecar.read_text(encoding="utf-8").strip()
    ):
        print(f"Quantized checkpoint already verified: {target}")
        return target

    loaded = torch.load(target, map_location="cpu", weights_only=False)
    model = loaded if isinstance(loaded, torch.nn.Module) else None
    if model is None:
        model = LateFusion(bundle)
        model.load_state_dict(loaded, strict=True)
        del loaded
    quantized = torch.ao.quantization.quantize_dynamic(
        model.eval(), {torch.nn.Linear}, dtype=torch.qint8
    )
    del model
    temporary = target.with_name(f".{target.name}.quantized.tmp")
    try:
        torch.save(quantized, temporary)
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise
    finally:
        del quantized
    os.replace(temporary, target)
    digest = sha256_of(target)
    sidecar.write_text(digest + "\n", encoding="utf-8")
    MANIFEST["checkpoint_sha256"] = digest
    gc.collect()
    print(f"Quantized checkpoint saved: {target}")
    return target


def ensure_bundle(bundle: Path | None = None) -> Path:
    bundle = Path(bundle or os.getenv("CRISISALIGN_BUNDLE", Path(__file__).parent / "model_bundle"))
    bundle = bundle.expanduser().resolve()
    ensure_checkpoint(bundle)
    _sync_manifest(bundle)
    ensure_metadata(bundle)
    quantize_checkpoint(bundle)
    gc.collect()
    return bundle


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "directory",
        nargs="?",
        type=Path,
        default=Path(__file__).parent / "model_bundle",
    )
    ensure_bundle(parser.parse_args().directory)


if __name__ == "__main__":
    main()
