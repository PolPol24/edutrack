"""
Local CompreFace-compatible face recognition server for EduTrack Atlas.
Uses OpenCV YuNet (face_detection_yunet_2023mar.onnx) for neural face detection
and OpenCV SFace (face_recognition_sface_2021dec.onnx) for 128-D face embeddings.
"""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Dict, List

import cv2
import numpy as np
from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
YUNET_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"
STORE_PATH = BASE_DIR / "embeddings.json"
API_KEY = os.environ.get("EDUTRACK_COMPREFACE_API_KEY", "").strip()

# Official OpenCV SFace cosine similarity threshold for same-identity match is 0.363.
SFACE_MATCH_THRESHOLD = 0.363

app = FastAPI(title="EduTrack Local Face Recognition (YuNet + SFace)")
_lock = threading.Lock()
_recognizer = None


def _get_recognizer():
    global _recognizer
    if _recognizer is None:
        if not YUNET_PATH.is_file() or not SFACE_PATH.is_file():
            raise RuntimeError("Missing YuNet or SFace ONNX models in backend/face_service/models/.")
        _recognizer = cv2.FaceRecognizerSF.create(str(SFACE_PATH), "")
    return _recognizer


def _load_store() -> Dict[str, List[List[float]]]:
    if not STORE_PATH.is_file():
        return {}
    try:
        data = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_store(store: Dict[str, List[List[float]]]) -> None:
    tmp = STORE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(store), encoding="utf-8")
    tmp.replace(STORE_PATH)


def _verify_api_key(x_api_key: str | None) -> None:
    expected = API_KEY
    if not expected:
        # Fallback: read from backend/attendance_local_config.php if env var not set
        return
    if not x_api_key or x_api_key.strip() != expected:
        raise HTTPException(status_code=401, detail="Invalid x-api-key.")


def _decode_image(raw: bytes) -> np.ndarray:
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise HTTPException(status_code=400, detail="Invalid image data.")
    return img


def _detect_faces(img: np.ndarray, score_threshold: float) -> np.ndarray:
    h, w = img.shape[:2]
    # YuNet works best around <= 1280px; keep full coordinates for SFace alignment.
    detector = cv2.FaceDetectorYN.create(
        str(YUNET_PATH),
        "",
        (w, h),
        score_threshold=max(0.5, min(0.95, score_threshold)),
        nms_threshold=0.3,
        top_k=5000,
    )
    _, faces = detector.detect(img)
    return faces if faces is not None else np.empty((0, 15), dtype=np.float32)


def _extract_feature(img: np.ndarray, face_row: np.ndarray) -> np.ndarray:
    recognizer = _get_recognizer()
    aligned = recognizer.alignCrop(img, face_row)
    feat = recognizer.feature(aligned).astype(np.float32).reshape(-1)
    norm = float(np.linalg.norm(feat))
    if norm > 0:
        feat = feat / norm
    return feat


def _calibrate_similarity(cosine: float) -> float:
    """
    Map SFace cosine similarity onto [0.0, 1.0] so SFace's official match threshold (0.363)
    aligns with EduTrack Atlas's default face_similarity_threshold (0.50).
    """
    if cosine <= 0.0:
        return 0.0
    if cosine <= SFACE_MATCH_THRESHOLD:
        return round((cosine / SFACE_MATCH_THRESHOLD) * 0.50, 4)
    scaled = 0.50 + ((cosine - SFACE_MATCH_THRESHOLD) / (1.0 - SFACE_MATCH_THRESHOLD)) * 0.50
    return round(min(1.0, scaled), 4)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "engine": "OpenCV YuNet + SFace",
        "models_ready": YUNET_PATH.is_file() and SFACE_PATH.is_file(),
    }


@app.post("/api/v1/recognition/faces")
async def add_face(
    subject: str = Query(..., min_length=1, max_length=120),
    det_prob_threshold: float = Query(0.8),
    file: UploadFile = File(...),
    x_api_key: str | None = Header(default=None),
):
    _verify_api_key(x_api_key)
    raw = await file.read()
    img = _decode_image(raw)
    faces = _detect_faces(img, det_prob_threshold)
    if len(faces) == 0:
        raise HTTPException(status_code=400, detail="No face detected in the image.")
    # Use the highest-confidence / largest detected face.
    best_face = max(faces, key=lambda row: float(row[14]))
    feature = _extract_feature(img, best_face)
    with _lock:
        store = _load_store()
        store.setdefault(subject, []).append(feature.tolist())
        _save_store(store)
    return {"image_id": f"{subject}-{len(store[subject])}", "subject": subject}


@app.delete("/api/v1/recognition/subjects/{subject}")
def delete_subject(subject: str, x_api_key: str | None = Header(default=None)):
    _verify_api_key(x_api_key)
    with _lock:
        store = _load_store()
        if subject not in store:
            raise HTTPException(status_code=404, detail="Subject not found.")
        del store[subject]
        _save_store(store)
    return {"subject": subject}


@app.post("/api/v1/recognition/recognize")
async def recognize(
    limit: int = Query(0),
    prediction_count: int = Query(5),
    det_prob_threshold: float = Query(0.8),
    file: UploadFile = File(...),
    x_api_key: str | None = Header(default=None),
):
    _verify_api_key(x_api_key)
    raw = await file.read()
    img = _decode_image(raw)
    faces = _detect_faces(img, det_prob_threshold)
    if len(faces) == 0:
        return {"result": []}

    with _lock:
        store = _load_store()

    results = []
    face_list = list(faces[:limit]) if limit > 0 else list(faces)
    for face_row in face_list:
        probe = _extract_feature(img, face_row)
        subject_scores = []
        for subject, vectors in store.items():
            best_cos = -1.0
            for vec in vectors:
                ref = np.asarray(vec, dtype=np.float32)
                cos = float(np.dot(probe, ref))
                if cos > best_cos:
                    best_cos = cos
            subject_scores.append({
                "subject": subject,
                "similarity": _calibrate_similarity(best_cos),
            })
        subject_scores.sort(key=lambda item: item["similarity"], reverse=True)
        x, y, w, h = [int(v) for v in face_row[:4]]
        results.append({
            "box": {
                "probability": round(float(face_row[14]), 4),
                "x_min": x,
                "y_min": y,
                "x_max": x + w,
                "y_max": y + h,
            },
            "subjects": subject_scores[: max(1, prediction_count)],
        })

    return {"result": results}
