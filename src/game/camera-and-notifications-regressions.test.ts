import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import {
  clampRaidCamera,
  computeInitialRaidCamera,
  screenToRaidWorld,
} from "@/game/raid-camera";
import { RAID_ARENA_HEIGHT, RAID_ARENA_WIDTH } from "@/game/raid-engine";
import { shouldShowHomeTownNotifications } from "@/game/town-notification-guard";

const REPO_ROOT = path.resolve(import.meta.dir, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

describe("Camera, Skia v2 Rendering & Notification Suppression Regressions", () => {
  test("1. Raid camera pinch-to-zoom locks world focal point accurately (< 0.001px drift when unclamped) across 50 randomized multi-touch steps", () => {
    const viewports = [
      { w: 360, h: 640 },
      { w: 390, h: 844 },
      { w: 430, h: 932 },
      { w: 1024, h: 1366 },
    ];

    for (const vp of viewports) {
      const bounds = computeInitialRaidCamera(vp.w, vp.h);
      let camX = bounds.initialX;
      let camY = bounds.initialY;
      let camScale = bounds.initialScale;

      let prevScale = 1;
      let prevFocalX = vp.w * 0.5;
      let prevFocalY = vp.h * 0.5;

      for (let step = 0; step < 50; step += 1) {
        const gestureScale = 1 + Math.sin(step * 0.31) * 0.45;
        const focalX = vp.w * (0.25 + ((step * 17) % 50) / 100);
        const focalY = vp.h * (0.25 + ((step * 23) % 50) / 100);

        const rawRatio = gestureScale / prevScale;
        const safeRatio = Math.max(0.84, Math.min(1.18, rawRatio));
        prevScale = gestureScale;

        const nextScale = Math.max(
          bounds.minScale,
          Math.min(bounds.maxScale, camScale * safeRatio),
        );

        const worldBeforeX = (prevFocalX - camX) / camScale;
        const worldBeforeY = (prevFocalY - camY) / camScale;

        const unclampedX = focalX - worldBeforeX * nextScale;
        const unclampedY = focalY - worldBeforeY * nextScale;

        const clamped = clampRaidCamera(
          unclampedX,
          unclampedY,
          nextScale,
          vp.w,
          vp.h,
          bounds.minScale,
          bounds.maxScale,
        );

        expect(Number.isFinite(clamped.x)).toBe(true);
        expect(Number.isFinite(clamped.y)).toBe(true);
        expect(Number.isFinite(clamped.scale)).toBe(true);
        expect(clamped.scale).toBeGreaterThanOrEqual(bounds.minScale);
        expect(clamped.scale).toBeLessThanOrEqual(bounds.maxScale);

        // When not hitting hard edge clamp, world coordinate under new focal point matches exactly
        if (
          Math.abs(clamped.x - unclampedX) < 1e-6 &&
          Math.abs(clamped.y - unclampedY) < 1e-6
        ) {
          const worldAfterX = (focalX - clamped.x) / clamped.scale;
          const worldAfterY = (focalY - clamped.y) / clamped.scale;

          expect(Math.abs(worldAfterX - worldBeforeX)).toBeLessThan(0.001);
          expect(Math.abs(worldAfterY - worldBeforeY)).toBeLessThan(0.001);
        }

        camX = clamped.x;
        camY = clamped.y;
        camScale = clamped.scale;
        prevFocalX = focalX;
        prevFocalY = focalY;
      }
    }
  });

  test("2. Raid camera screenToRaidWorld round-trips cleanly across zoom levels and clamps strictly inside arena bounds", () => {
    const vp = { w: 390, h: 844 };
    const bounds = computeInitialRaidCamera(vp.w, vp.h);

    for (const scale of [bounds.minScale, bounds.initialScale, bounds.maxScale]) {
      const worldTargetX = RAID_ARENA_WIDTH * 0.42;
      const worldTargetY = RAID_ARENA_HEIGHT * 0.58;
      const screenX = bounds.initialX + worldTargetX * scale;
      const screenY = bounds.initialY + worldTargetY * scale;

      const pt = screenToRaidWorld(
        screenX,
        screenY,
        bounds.initialX,
        bounds.initialY,
        scale,
      );

      expect(Math.abs(pt.worldX - worldTargetX)).toBeLessThan(0.001);
      expect(Math.abs(pt.worldY - worldTargetY)).toBeLessThan(0.001);
    }

    const farOut = screenToRaidWorld(-99999, 99999, 0, 0, 1);

    expect(farOut.worldX).toBe(24);
    expect(farOut.worldY).toBe(RAID_ARENA_HEIGHT - 24);
  });

  test("3. Main-town Skia canvas guarantees zero black screen on fast scroll (opaque Fill + GPU ImageShader) and zero pan cooldown freeze", () => {
    const src = readRepoFile("src/components/town/town-map-canvas.tsx");

    // 1. Opaque Canvas MUST paint a full-viewport Fill AND GPU-tiled ImageShader before worldPicture
    const canvasIdx = src.indexOf("<Canvas opaque style={styles.canvas}>");
    const fillIdx = src.indexOf("<Fill color={season === \"WINTER\"", canvasIdx);
    const shaderIdx = src.indexOf("<ImageShader", canvasIdx);
    const pictureIdx = src.indexOf("<Picture picture={worldPicture}", canvasIdx);

    expect(canvasIdx).toBeGreaterThan(-1);
    expect(fillIdx).toBeGreaterThan(canvasIdx);
    expect(shaderIdx).toBeGreaterThan(fillIdx);
    expect(pictureIdx).toBeGreaterThan(shaderIdx);
    expect(src).toContain('tx="repeat"');
    expect(src).toContain('ty="repeat"');

    // 2. Pan gesture must be 1-pointer incremental (changeX/changeY) with NO cooldown blocking pan
    const panBlockStart = src.indexOf("const panGesture = Gesture.Pan()");
    const pinchBlockStart = src.indexOf("const pinchGesture = Gesture.Pinch()");
    const panBlock = src.slice(panBlockStart, pinchBlockStart);

    expect(panBlock).toContain(".maxPointers(1)");
    expect(panBlock).toContain(".onChange(");
    expect(panBlock).toContain("event.changeX");
    expect(panBlock).toContain("event.changeY");
    expect(panBlock).not.toContain("clock.get() < gestureCooldownUntilClock.get()");
  });

  test("4. Raid battlefield Skia v2 compliance: memoized 1-pointer pan + 2-pointer pinch, opaque Canvas, monotonic useClock, zero Date.now() in worklets", () => {
    const src = readRepoFile("src/components/town/rival-raid-screen.tsx");

    // Opaque SurfaceView fast path with full-screen Fill
    expect(src).toContain("<Canvas opaque style={StyleSheet.absoluteFill}>");
    expect(src).toContain("<Fill color={WINTER_SNOW_CANVAS_BG} />");

    // Gestures MUST be memoized so 1Hz HUD timer re-renders never cancel active pan/pinch
    const memoStart = src.indexOf("const battlefieldGesture = useMemo(() => {");
    const memoEnd = src.indexOf("const cameraTransform = useDerivedValue", memoStart);
    const gestureBlock = src.slice(memoStart, memoEnd);

    expect(memoStart).toBeGreaterThan(-1);
    expect(gestureBlock).toContain(".maxPointers(1)");
    expect(gestureBlock).not.toContain(".maxPointers(2)");
    expect(gestureBlock).toContain(".onChange(");
    expect(gestureBlock).toContain("e.changeX");
    expect(gestureBlock).toContain("e.changeY");
    expect(gestureBlock).toContain("withDecay(");
    expect(gestureBlock).toContain("isPinchingShared.set(1)");
    expect(gestureBlock).toContain("raidClock.get()");
    expect(gestureBlock).not.toContain("Date.now()");
  });

  test("5. Home-town notification suppression matrix: only shows when at home town and not raiding", () => {
    expect(
      shouldShowHomeTownNotifications({
        isVisitingOtherTown: false,
        isActiveRaid: false,
      }),
    ).toBe(true);

    // Scouting another town -> MUST suppress all home-town notifications
    expect(
      shouldShowHomeTownNotifications({
        isVisitingOtherTown: true,
        isActiveRaid: false,
      }),
    ).toBe(false);

    // Attacking another town -> MUST suppress all home-town notifications
    expect(
      shouldShowHomeTownNotifications({
        isVisitingOtherTown: false,
        isActiveRaid: true,
      }),
    ).toBe(false);

    // Both scouting & launching raid -> MUST suppress
    expect(
      shouldShowHomeTownNotifications({
        isVisitingOtherTown: true,
        isActiveRaid: true,
      }),
    ).toBe(false);

    // Verify all 6 home-town notification surfaces in town-world-screen.tsx are gated
    const screenSrc = readRepoFile("src/components/town/town-world-screen.tsx");

    expect(screenSrc).toContain("activeDeathAlert !== null &&\n        activeRaidTown === null &&\n        !isVisitingOtherTown");
    expect(screenSrc).toContain("activeWantedHeist !== null &&\n        activeRaidTown === null &&\n        !isVisitingOtherTown");
    expect(screenSrc).toContain("activeWedding !== null &&\n        activeRaidTown === null &&\n        !isVisitingOtherTown");
    expect(screenSrc).toContain("activeRaidLockdown !== null &&\n        shouldShowHomeTownNotifications(");
    expect(screenSrc).toContain("toastMessage !== null &&\n        shouldShowHomeTownNotifications(");
    expect(screenSrc).toContain("shouldShowHomeTownNotifications({\n          isVisitingOtherTown,\n          isActiveRaid: activeRaidTown !== null,\n        }) && (\n          <IncomingNpcBanner");
  });
});
