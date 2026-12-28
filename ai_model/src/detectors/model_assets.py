from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Optional
from urllib import request

from ..ssl_utils import get_ssl_context

logger = logging.getLogger(__name__)

DEFAULT_MODELS_DIR = Path(__file__).resolve().parents[2] / "models"

FACE_LANDMARKER_FILENAME = "face_landmarker.task"
FACE_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "face_landmarker/face_landmarker/float16/latest/face_landmarker.task"
)

POSE_LANDMARKER_FILENAME = "pose_landmarker_lite.task"
POSE_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
)


def ensure_model_asset(
    model_path: Optional[str],
    default_filename: str,
    download_url: str,
    timeout_seconds: float = 60.0,
) -> str:
    """Resolve a MediaPipe .task model file, downloading it over verified TLS if missing."""
    target = Path(model_path) if model_path else (DEFAULT_MODELS_DIR / default_filename)
    if target.is_file():
        return str(target)

    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(target.suffix + ".tmp")
    logger.info("Downloading MediaPipe model asset to %s", target)
    try:
        req = request.Request(download_url, method="GET")
        with request.urlopen(req, timeout=timeout_seconds, context=get_ssl_context()) as resp:
            with tmp_path.open("wb") as out_file:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    out_file.write(chunk)
        os.replace(tmp_path, target)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise

    return str(target)
