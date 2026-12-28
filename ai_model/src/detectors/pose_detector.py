from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from .model_assets import (
    POSE_LANDMARKER_FILENAME,
    POSE_LANDMARKER_URL,
    ensure_model_asset,
)


@dataclass(frozen=True)
class PoseDetection:
    pose_detected: bool
    confidence: float = 0.0


class PoseDetector:
    def __init__(self, model_path: Optional[str] = None) -> None:
        self.model_path = model_path
        self._landmarker = None

    def _get_landmarker(self):
        if self._landmarker is None:
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision

            resolved_path = ensure_model_asset(
                self.model_path,
                default_filename=POSE_LANDMARKER_FILENAME,
                download_url=POSE_LANDMARKER_URL,
            )
            options = vision.PoseLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=resolved_path),
                running_mode=vision.RunningMode.IMAGE,
                num_poses=1,
                min_pose_detection_confidence=0.5,
                min_pose_presence_confidence=0.5,
                min_tracking_confidence=0.5,
            )
            self._landmarker = vision.PoseLandmarker.create_from_options(options)
        return self._landmarker

    def detect(self, frame: object) -> PoseDetection:
        import cv2
        import mediapipe as mp

        landmarker = self._get_landmarker()
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = landmarker.detect(mp_image)
        if not result.pose_landmarks:
            return PoseDetection(pose_detected=False)

        landmarks = result.pose_landmarks[0]
        visible = [
            landmark.visibility
            for landmark in landmarks
            if getattr(landmark, "visibility", 0.0) >= 0.5
        ]
        confidence = sum(visible) / len(visible) if visible else 0.5
        return PoseDetection(pose_detected=True, confidence=confidence)

    def close(self) -> None:
        if self._landmarker is not None:
            self._landmarker.close()
            self._landmarker = None
