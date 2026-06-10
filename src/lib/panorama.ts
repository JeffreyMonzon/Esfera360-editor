import type { CameraState, PolygonPoint } from "@/types/domain";

export interface PanoramaViewState {
  yaw: number;
  pitch: number;
  hfov: number;
  width: number;
  height: number;
  roll?: number;
}

export interface ProjectedPanoramaPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface PanoramaSegmentSampleOptions {
  closed?: boolean;
  maxStepDegrees?: number;
}

export function yawPitchToNormalized(yaw: number, pitch: number): PolygonPoint {
  const wrappedYaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
  return {
    x: (wrappedYaw + 180) / 360,
    y: (90 - pitch) / 180,
  };
}

export function normalizedToYawPitch(point: PolygonPoint) {
  return {
    yaw: point.x * 360 - 180,
    pitch: 90 - point.y * 180,
  };
}

function wrapYawDelta(delta: number) {
  let wrapped = delta;
  while (wrapped > 180) wrapped -= 360;
  while (wrapped < -180) wrapped += 360;
  return wrapped;
}

export function projectPanoramaAngles(yaw: number, pitch: number, view: PanoramaViewState) {
  if (!view.width || !view.height) return null;

  const pointPitch = (pitch * Math.PI) / 180;
  const viewPitch = (view.pitch * Math.PI) / 180;
  const yawDelta = (wrapYawDelta(view.yaw - yaw) * Math.PI) / 180;

  const sinPointPitch = Math.sin(pointPitch);
  const cosPointPitch = Math.cos(pointPitch);
  const sinViewPitch = Math.sin(viewPitch);
  const cosViewPitch = Math.cos(viewPitch);
  const cosYawDelta = Math.cos(yawDelta);
  const projectionDenominator = sinPointPitch * sinViewPitch + cosPointPitch * cosYawDelta * cosViewPitch;

  if (!Number.isFinite(projectionDenominator) || projectionDenominator <= 1e-6) {
    return { x: 0, y: 0, visible: false };
  }

  const sinYawDelta = Math.sin(yawDelta);
  const fovFactor = Math.tan((view.hfov * Math.PI) / 360);
  const width = view.width;
  const height = view.height;
  const roll = ((view.roll || 0) * Math.PI) / 180;

  let projectedX = (-width / fovFactor) * sinYawDelta * cosPointPitch / projectionDenominator / 2;
  let projectedY =
    (-width / fovFactor) * (sinPointPitch * cosViewPitch - cosPointPitch * cosYawDelta * sinViewPitch) / projectionDenominator / 2;

  if (roll) {
    const sinRoll = Math.sin(roll);
    const cosRoll = Math.cos(roll);
    const rotatedX = projectedX * cosRoll - projectedY * sinRoll;
    const rotatedY = projectedX * sinRoll + projectedY * cosRoll;
    projectedX = rotatedX;
    projectedY = rotatedY;
  }

  return {
    x: projectedX + width / 2,
    y: projectedY + height / 2,
    visible: true,
  };
}

export function projectPanoramaPoint(point: PolygonPoint, view: PanoramaViewState) {
  const angles = normalizedToYawPitch(point);
  return projectPanoramaAngles(angles.yaw, angles.pitch, view);
}

export function samplePanoramaSegment(
  start: PolygonPoint,
  end: PolygonPoint,
  maxStepDegrees = 4
): PolygonPoint[] {
  const startAngles = normalizedToYawPitch(start);
  const endAngles = normalizedToYawPitch(end);
  const yawDelta = wrapYawDelta(endAngles.yaw - startAngles.yaw);
  const pitchDelta = endAngles.pitch - startAngles.pitch;
  const segmentDegrees = Math.max(Math.abs(yawDelta), Math.abs(pitchDelta));
  const steps = Math.max(1, Math.ceil(segmentDegrees / Math.max(1, maxStepDegrees)));
  const points: PolygonPoint[] = [];

  for (let index = 0; index <= steps; index += 1) {
    const progress = index / steps;
    const yaw = startAngles.yaw + yawDelta * progress;
    const pitch = startAngles.pitch + pitchDelta * progress;
    points.push(yawPitchToNormalized(yaw, pitch));
  }

  return points;
}

export function samplePanoramaPath(points: PolygonPoint[], options: PanoramaSegmentSampleOptions = {}) {
  if (points.length < 2) return points;

  const { closed = false, maxStepDegrees = 4 } = options;
  const sampled: PolygonPoint[] = [];
  const lastIndex = closed ? points.length : points.length - 1;

  for (let index = 0; index < lastIndex; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const segment = samplePanoramaSegment(current, next, maxStepDegrees);

    if (sampled.length > 0) {
      segment.shift();
    }

    sampled.push(...segment);
  }

  return sampled;
}

export function createPanoramaProjector(view: PanoramaViewState) {
  if (!view.width || !view.height) {
    return (_point: PolygonPoint) => null;
  }

  return (point: PolygonPoint) => projectPanoramaPoint(point, view);
}

export function cameraStateToPanoramaView(camera: CameraState, width: number, height: number): PanoramaViewState {
  return {
    yaw: camera.yaw,
    pitch: camera.pitch,
    hfov: camera.fov,
    width,
    height,
    roll: 0,
  };
}
