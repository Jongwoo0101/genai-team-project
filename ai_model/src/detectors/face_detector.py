from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from .model_assets import (
    FACE_LANDMARKER_FILENAME,
    FACE_LANDMARKER_URL,
    ensure_model_asset,
)


@dataclass(frozen=True)
class FaceDetection:
    face_detected: bool
    eyes_closed: bool = False
    looking_away: bool = False
    multiple_faces: bool = False
    confidence: float = 0.0


class FaceDetector:
    def __init__(self, model_path: Optional[str] = None) -> None:
        self.model_path = model_path
        self._landmarker = None

    def _get_landmarker(self):
        if self._landmarker is None:
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision

            resolved_path = ensure_model_asset(
                self.model_path,
                default_filename=FACE_LANDMARKER_FILENAME,
                download_url=FACE_LANDMARKER_URL,
            )
            options = vision.FaceLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=resolved_path),
                running_mode=vision.RunningMode.IMAGE,
                num_faces=3,
                min_face_detection_confidence=0.5,
                min_face_presence_confidence=0.5,
                min_tracking_confidence=0.5,
            )
            self._landmarker = vision.FaceLandmarker.create_from_options(options)
        return self._landmarker

    def detect(self, frame: object) -> FaceDetection:
        import cv2
        import mediapipe as mp

        landmarker = self._get_landmarker()
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = landmarker.detect(mp_image)
        if not result.face_landmarks:
            return FaceDetection(face_detected=False)

        landmarks = result.face_landmarks[0]
        eyes_closed = self._eyes_closed(landmarks)
        looking_away = self._looking_away(landmarks)
        multiple_faces = len(result.face_landmarks) > 1
        return FaceDetection(
            face_detected=True,
            eyes_closed=eyes_closed,
            looking_away=looking_away,
            multiple_faces=multiple_faces,
            confidence=0.9,
        )

    def close(self) -> None:
        if self._landmarker is not None:
            self._landmarker.close()
            self._landmarker = None

    @staticmethod
    def _eyes_closed(landmarks: object) -> bool:
        left_gap = abs(landmarks[159].y - landmarks[145].y)
        right_gap = abs(landmarks[386].y - landmarks[374].y)
        return (left_gap + right_gap) / 2.0 < 0.012

    @staticmethod
    def _looking_away(landmarks: object) -> bool:
        nose_x = landmarks[1].x
        left_cheek_x = landmarks[234].x
        right_cheek_x = landmarks[454].x
        face_width = max(0.001, right_cheek_x - left_cheek_x)
        normalized_nose = (nose_x - left_cheek_x) / face_width
        return normalized_nose < 0.35 or normalized_nose > 0.65
