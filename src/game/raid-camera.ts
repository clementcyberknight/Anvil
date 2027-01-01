import { RAID_ARENA_HEIGHT, RAID_ARENA_WIDTH } from '@/game/raid-engine';

export interface RaidCameraBounds {
  readonly minScale: number;
  readonly maxScale: number;
  readonly initialScale: number;
  readonly initialX: number;
  readonly initialY: number;
}

export interface RaidCameraState {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export interface RaidWorldPoint {
  readonly worldX: number;
  readonly worldY: number;
}

export function computeInitialRaidCamera(
  viewportWidth: number,
  viewportHeight: number
): RaidCameraBounds {
  'worklet';
  const safeW = Math.max(240, viewportWidth);
  const safeH = Math.max(320, viewportHeight);

  const fitScale = Math.min(
    safeW / RAID_ARENA_WIDTH,
    (safeH * 0.86) / RAID_ARENA_HEIGHT
  );

  const minScale = Math.max(0.28, fitScale * 0.88);
  const maxScale = Math.max(minScale * 2.6, 1.85);
  const initialScale = Math.max(minScale, Math.min(maxScale, fitScale * 1.06));
  const initialX = (safeW - RAID_ARENA_WIDTH * initialScale) * 0.5;
  const initialY = (safeH - RAID_ARENA_HEIGHT * initialScale) * 0.44;

  return {
    minScale,
    maxScale,
    initialScale,
    initialX,
    initialY,
  };
}

export function clampRaidCamera(
  x: number,
  y: number,
  scale: number,
  viewportWidth: number,
  viewportHeight: number,
  minScale: number,
  maxScale: number
): RaidCameraState {
  'worklet';
  const clampedScale = Math.max(minScale, Math.min(maxScale, scale));
  const contentW = RAID_ARENA_WIDTH * clampedScale;
  const contentH = RAID_ARENA_HEIGHT * clampedScale;

  const padX = Math.max(64, viewportWidth * 0.22);
  const padY = Math.max(96, viewportHeight * 0.24);

  let clampedX: number;

  if (contentW <= viewportWidth) {
    const centeredX = (viewportWidth - contentW) * 0.5;
    clampedX = Math.max(centeredX - padX, Math.min(centeredX + padX, x));
  } else {
    const minX = viewportWidth - contentW - padX * 0.6;
    const maxX = padX * 0.6;
    clampedX = Math.max(minX, Math.min(maxX, x));
  }

  let clampedY: number;

  if (contentH <= viewportHeight) {
    const centeredY = (viewportHeight - contentH) * 0.44;
    clampedY = Math.max(centeredY - padY, Math.min(centeredY + padY, y));
  } else {
    const minY = viewportHeight - contentH - padY * 0.7;
    const maxY = padY * 0.7;
    clampedY = Math.max(minY, Math.min(maxY, y));
  }

  return {
    scale: clampedScale,
    x: clampedX,
    y: clampedY,
  };
}

export function screenToRaidWorld(
  tapX: number,
  tapY: number,
  camX: number,
  camY: number,
  camScale: number
): RaidWorldPoint {
  'worklet';
  const safeScale = Math.max(0.1, camScale);
  const rawX = (tapX - camX) / safeScale;
  const rawY = (tapY - camY) / safeScale;

  return {
    worldX: Math.max(24, Math.min(RAID_ARENA_WIDTH - 24, rawX)),
    worldY: Math.max(24, Math.min(RAID_ARENA_HEIGHT - 24, rawY)),
  };
}

export function formatRaidTimer(remainingSecInt: number): string {
  const safe = Math.max(0, Math.floor(remainingSecInt));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;

  if (mins <= 0) {
    return `${secs}s`;
  }

  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;

  return `${mins}:${paddedSecs}`;
}
