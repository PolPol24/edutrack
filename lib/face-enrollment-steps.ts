export type EnrollmentPoseKey = "forward" | "left" | "right" | "up" | "down";

export type EnrollmentStep = {
  key: EnrollmentPoseKey;
  shortLabel: string;
  title: string;
  instruction: string;
};

export const ENROLLMENT_STEPS: readonly EnrollmentStep[] = [
  {
    key: "forward",
    shortLabel: "Forward",
    title: "Face forward",
    instruction: "Center your face inside the oval, look straight ahead, then blink once to confirm.",
  },
  {
    key: "left",
    shortLabel: "Left",
    title: "Turn slightly left",
    instruction: "Turn your face slightly to the left inside the oval, then blink once to confirm.",
  },
  {
    key: "right",
    shortLabel: "Right",
    title: "Turn slightly right",
    instruction: "Turn your face slightly to the right inside the oval, then blink once to confirm.",
  },
  {
    key: "up",
    shortLabel: "Up",
    title: "Tilt slightly upward",
    instruction: "Tilt your face slightly upward inside the oval, then blink once to confirm.",
  },
  {
    key: "down",
    shortLabel: "Down",
    title: "Tilt slightly downward",
    instruction: "Tilt your face slightly downward inside the oval, then blink once to confirm.",
  },
] as const;

export type DetectedFaceLike = {
  score?: number;
  boxScore?: number;
  faceScore?: number;
  boxRaw?: [number, number, number, number];
  real?: number;
  live?: number;
  rotation?: {
    angle?: {
      roll?: number;
      yaw?: number;
      pitch?: number;
    };
  } | null;
};

export type FrameEvaluation = {
  zoneState: "idle" | "warn" | "ready";
  poseMatched: boolean;
  blinkDetected: boolean;
  message: string;
  real: number;
  live: number;
};

let lightingCanvas: HTMLCanvasElement | null = null;

export function checkFaceZoneLighting(
  video: HTMLVideoElement,
  boxRaw?: [number, number, number, number],
): { ok: boolean; reason?: string } {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return { ok: false, reason: "Waiting for camera video…" };

  if (!lightingCanvas) {
    lightingCanvas = document.createElement("canvas");
    lightingCanvas.width = 48;
    lightingCanvas.height = 48;
  }
  const ctx = lightingCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ok: true };

  const [bx, by, bw, bh] = boxRaw ?? [0.25, 0.2, 0.5, 0.6];
  const sx = Math.max(0, Math.floor(bx * vw));
  const sy = Math.max(0, Math.floor(by * vh));
  const sw = Math.max(16, Math.min(vw - sx, Math.floor(bw * vw)));
  const sh = Math.max(16, Math.min(vh - sy, Math.floor(bh * vh)));

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 48, 48);
  const data = ctx.getImageData(0, 0, 48, 48).data;
  const count = 48 * 48;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += lum;
    sumSq += lum * lum;
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const stdDev = Math.sqrt(variance);

  if (mean < 55) {
    return { ok: false, reason: "Lighting is too dark. Move to a brighter area and face the light." };
  }
  if (mean > 235) {
    return { ok: false, reason: "Lighting is too bright or overexposed. Avoid direct glare." };
  }
  if (stdDev < 15) {
    return { ok: false, reason: "Lighting contrast is too low. Improve lighting so your face is clearly visible." };
  }
  return { ok: true };
}

function matchesTargetPose(
  stepKey: EnrollmentPoseKey,
  face: DetectedFaceLike,
  gestures: string[],
): { matched: boolean; hint: string } {
  const yaw = face.rotation?.angle?.yaw ?? 0;
  const pitch = face.rotation?.angle?.pitch ?? 0;
  const hasGesture = (label: string) => gestures.includes(label);

  switch (stepKey) {
    case "forward": {
      const ok = Math.abs(yaw) <= 0.22 && Math.abs(pitch) <= 0.22;
      return { matched: ok, hint: "Face forward — look straight ahead inside the oval." };
    }
    case "left": {
      const ok = hasGesture("facing left") || (yaw <= -0.12 && yaw >= -0.75);
      return { matched: ok, hint: "Turn your head slightly to the left (stay inside the oval)." };
    }
    case "right": {
      const ok = hasGesture("facing right") || (yaw >= 0.12 && yaw <= 0.75);
      return { matched: ok, hint: "Turn your head slightly to the right (stay inside the oval)." };
    }
    case "up": {
      const ok = hasGesture("head up") || (pitch <= -0.09 && pitch >= -0.65);
      return { matched: ok, hint: "Tilt your head slightly upward (stay inside the oval)." };
    }
    case "down": {
      const ok = hasGesture("head down") || (pitch >= 0.09 && pitch <= 0.65);
      return { matched: ok, hint: "Tilt your head slightly downward (stay inside the oval)." };
    }
  }
}

export function evaluateEnrollmentFrame(
  video: HTMLVideoElement,
  faces: DetectedFaceLike[] | undefined,
  gestureList: { gesture: string }[] | undefined,
  stepKey: EnrollmentPoseKey,
): FrameEvaluation {
  if (!faces || faces.length === 0) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: "No face detected. Position your face inside the oval guide.",
      real: 0,
      live: 0,
    };
  }
  if (faces.length > 1) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: "Multiple faces detected. Make sure only your face is in the frame.",
      real: 0,
      live: 0,
    };
  }

  const face = faces[0];
  const detScore = face.boxScore ?? face.score ?? 0;
  if (detScore < 0.72) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: "Face is not clearly recognizable. Hold still inside the oval.",
      real: face.real ?? 0,
      live: face.live ?? 0,
    };
  }

  const box = face.boxRaw;
  if (box) {
    const [x, y, w, h] = box;
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (w < 0.17 || h < 0.20) {
      return {
        zoneState: "warn",
        poseMatched: false,
        blinkDetected: false,
        message: "Move closer so your face fills the oval zone.",
        real: face.real ?? 0,
        live: face.live ?? 0,
      };
    }
    if (w > 0.80 || h > 0.88 || x < 0.03 || y < 0.02 || x + w > 0.97 || y + h > 0.98) {
      return {
        zoneState: "warn",
        poseMatched: false,
        blinkDetected: false,
        message: "Move back slightly so your full face stays inside the oval zone.",
        real: face.real ?? 0,
        live: face.live ?? 0,
      };
    }
    if (cx < 0.28 || cx > 0.72 || cy < 0.24 || cy > 0.76) {
      return {
        zoneState: "warn",
        poseMatched: false,
        blinkDetected: false,
        message: "Center your face inside the oval face zone.",
        real: face.real ?? 0,
        live: face.live ?? 0,
      };
    }
  }

  const lighting = checkFaceZoneLighting(video, box);
  if (!lighting.ok) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: lighting.reason ?? "Improve lighting before continuing.",
      real: face.real ?? 0,
      live: face.live ?? 0,
    };
  }

  const real = face.real ?? 0;
  const live = face.live ?? 0;
  if (real < 0.6 || live < 0.6) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: "Lighting or face clarity is insufficient. Face a light source and hold still.",
      real,
      live,
    };
  }

  const gestures = (gestureList ?? []).map((g) => g.gesture);
  const blinkDetected = gestures.some((g) => g.startsWith("blink "));
  const pose = matchesTargetPose(stepKey, face, gestures);

  if (!pose.matched) {
    return {
      zoneState: "warn",
      poseMatched: false,
      blinkDetected: false,
      message: pose.hint,
      real,
      live,
    };
  }

  return {
    zoneState: "ready",
    poseMatched: true,
    blinkDetected,
    message: blinkDetected ? "Blink detected! Capturing step…" : "Good! Hold this pose and blink once to confirm.",
    real,
    live,
  };
}

export function captureVideoFrame(video: HTMLVideoElement, mirror = false): string {
  const srcW = video.videoWidth;
  const srcH = video.videoHeight;
  if (!srcW || !srcH) {
    throw new Error("Camera frame is unavailable.");
  }
  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to capture frame from camera.");
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.88);
}
