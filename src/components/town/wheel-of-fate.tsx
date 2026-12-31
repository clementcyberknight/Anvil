import { Canvas, Circle, Path } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { HeroOutfitPortrait } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { HeroOutfitKey } from '@/game/hero-outfit-atlas';
import {
  computeWheelLandingRotationDeg,
  pickRandomFateSliceIndex,
  WHEEL_OF_FATE_SLICES,
  type WheelOfFateSlice,
} from '@/game/wheel-of-fate';

const WHEEL_SIZE = 264;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = WHEEL_SIZE / 2 - 8;
const LABEL_RADIUS = WHEEL_RADIUS * 0.65;
const SLICE_COUNT = WHEEL_OF_FATE_SLICES.length;
const SLICE_SWEEP_DEG = 360 / SLICE_COUNT;
const SPIN_EASING = Easing.bezier(0.16, 1, 0.3, 1);

const WEDGE_SVG_PATHS: readonly string[] = WHEEL_OF_FATE_SLICES.map((_, idx) => {
  const startRad = ((-90 + idx * SLICE_SWEEP_DEG) * Math.PI) / 180;
  const endRad = ((-90 + (idx + 1) * SLICE_SWEEP_DEG) * Math.PI) / 180;
  const x1 = WHEEL_CENTER + Math.cos(startRad) * WHEEL_RADIUS;
  const y1 = WHEEL_CENTER + Math.sin(startRad) * WHEEL_RADIUS;
  const x2 = WHEEL_CENTER + Math.cos(endRad) * WHEEL_RADIUS;
  const y2 = WHEEL_CENTER + Math.sin(endRad) * WHEEL_RADIUS;

  return `M ${WHEEL_CENTER} ${WHEEL_CENTER} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
});

interface WheelOfFateProps {
  readonly playerName: string;
  readonly playerOutfit: HeroOutfitKey;
  readonly selectedFate: WheelOfFateSlice | null;
  readonly onFateRevealed: (fate: WheelOfFateSlice) => void;
}

export function WheelOfFate({
  playerName,
  playerOutfit,
  selectedFate,
  onFateRevealed,
}: WheelOfFateProps) {
  const reducedMotion = useReducedMotion();
  const [isSpinning, setIsSpinning] = useState(false);
  const rotationDeg = useSharedValue(0);

  const wheelAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotationDeg.get()}deg` }],
  }));

  const handleFinishSpin = (sliceIndex: number): void => {
    const landed = WHEEL_OF_FATE_SLICES[sliceIndex] ?? WHEEL_OF_FATE_SLICES[0];

    setIsSpinning(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onFateRevealed(landed);
  };

  const handleSpin = (): void => {
    if (isSpinning || selectedFate !== null) {
      return;
    }

    const chosenIndex = pickRandomFateSliceIndex();

    const targetAngle = computeWheelLandingRotationDeg(
      chosenIndex,
      reducedMotion ? 0 : 5
    );

    setIsSpinning(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    rotationDeg.set(
      withTiming(
        targetAngle,
        {
          duration: reducedMotion ? 180 : 3400,
          easing: SPIN_EASING,
        },
        (finished) => {
          'worklet';

          if (finished === true) {
            scheduleOnRN(handleFinishSpin, chosenIndex);
          }
        }
      )
    );
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.wheelStage}>
        <View style={styles.pointerWrap} pointerEvents="none">
          <View style={styles.pointerTriangle} />
        </View>

        <Animated.View style={[styles.wheelFrame, wheelAnimatedStyle]}>
          <Canvas style={styles.canvas}>
            <Circle
              cx={WHEEL_CENTER}
              cy={WHEEL_CENTER}
              r={WHEEL_RADIUS + 5}
              color={WOOD_THEME.sheetBorder}
            />
            {WHEEL_OF_FATE_SLICES.map((slice, idx) => (
              <Path
                key={slice.id}
                path={WEDGE_SVG_PATHS[idx]}
                color={slice.color}
                style="fill"
              />
            ))}
            {WHEEL_OF_FATE_SLICES.map((slice, idx) => (
              <Path
                key={`${slice.id}_stroke`}
                path={WEDGE_SVG_PATHS[idx]}
                color={WOOD_THEME.sheetBg}
                style="stroke"
                strokeWidth={2}
              />
            ))}
            <Circle
              cx={WHEEL_CENTER}
              cy={WHEEL_CENTER}
              r={26}
              color={WOOD_THEME.sheetBg}
            />
            <Circle
              cx={WHEEL_CENTER}
              cy={WHEEL_CENTER}
              r={21}
              color={WOOD_THEME.ctaGoldBg}
            />
          </Canvas>

          {WHEEL_OF_FATE_SLICES.map((slice, idx) => {
            const midDeg = idx * SLICE_SWEEP_DEG + SLICE_SWEEP_DEG / 2;
            const rad = ((midDeg - 90) * Math.PI) / 180;
            const x = WHEEL_CENTER + Math.cos(rad) * LABEL_RADIUS - 32;
            const y = WHEEL_CENTER + Math.sin(rad) * LABEL_RADIUS - 10;

            return (
              <View
                key={`${slice.id}_label`}
                pointerEvents="none"
                style={[
                  styles.sliceLabelBox,
                  {
                    left: x,
                    top: y,
                    transform: [{ rotate: `${midDeg}deg` }],
                  },
                ]}
              >
                <Text style={styles.sliceLabelText} numberOfLines={1}>
                  {slice.shortLabel}
                </Text>
              </View>
            );
          })}

          <View style={styles.hubLabelWrap} pointerEvents="none">
            <Text style={styles.hubLabelText}>FATE</Text>
          </View>
        </Animated.View>
      </View>

      {selectedFate === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Spin the Wheel of Fate"
          disabled={isSpinning}
          onPress={handleSpin}
          style={({ pressed }) => [
            styles.spinBtn,
            isSpinning && styles.spinBtnDisabled,
            pressed && !isSpinning && styles.spinBtnPressed,
          ]}
        >
          <Text style={styles.spinBtnText}>
            {isSpinning ? 'Spinning Fate…' : 'Spin the Wheel of Fate'}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <View style={styles.resultPortraitBox}>
              <HeroOutfitPortrait outfit={playerOutfit} size={50} />
            </View>
            <View style={styles.resultTextCol}>
              <Text style={styles.resultEyebrow}>DESTINY SEALED</Text>
              <Text style={styles.resultTitle} numberOfLines={1}>
                {playerName} · {selectedFate.title}
              </Text>
              <Text style={styles.resultSalary}>
                {selectedFate.salaryFc} FC / 20m · Paid automatically
              </Text>
            </View>
          </View>
          <Text style={styles.resultSummary}>{selectedFate.summary}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: 16,
  },
  wheelStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 14,
  },
  pointerWrap: {
    position: 'absolute',
    top: 2,
    zIndex: 4,
    alignItems: 'center',
  },
  pointerTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderTopWidth: 20,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#0A0A0A',
  },
  wheelFrame: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    position: 'relative',
  },
  canvas: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
  },
  sliceLabelBox: {
    position: 'absolute',
    width: 64,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliceLabelText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  hubLabelWrap: {
    position: 'absolute',
    left: WHEEL_CENTER - 22,
    top: WHEEL_CENTER - 10,
    width: 44,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubLabelText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  spinBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  spinBtnDisabled: {
    opacity: 0.65,
  },
  spinBtnPressed: {
    transform: [{ scale: 0.97 }],
  },
  spinBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  resultCard: {
    width: '100%',
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 10,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultPortraitBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: '#E8F1FD',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  resultTextCol: {
    flex: 1,
    gap: 2,
  },
  resultEyebrow: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  resultTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: '900',
  },
  resultSalary: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  resultSummary: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
});
