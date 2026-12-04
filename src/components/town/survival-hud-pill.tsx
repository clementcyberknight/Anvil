import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SurvivalAtlasSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { SurvivalIconKey } from '@/game/survival-atlas';
import type {
  PlayerSurvivalPayload,
  TownDayCyclePayload,
} from '@/lib/sync/survival-sync';

interface SurvivalHudPillProps {
  readonly survival: PlayerSurvivalPayload;
  readonly dayCycle: TownDayCyclePayload;
  readonly onPressHospital: () => void;
}

const HEART_INDICES = [0, 1, 2, 3, 4] as const;

function resolveHeartKey(hp: number, slotIndex: number): SurvivalIconKey {
  const minForHalf = slotIndex * 20 + 5;
  const minForFull = slotIndex * 20 + 15;

  if (hp >= minForFull) {
    return 'heartFull';
  }

  if (hp >= minForHalf) {
    return 'heartHalf';
  }

  return 'heartEmpty';
}

function getPhaseLabel(phase: TownDayCyclePayload['phase']): string {
  switch (phase) {
    case 'DAY':
      return 'Day';
    case 'DUSK':
      return 'Dusk';
    case 'NIGHT':
      return 'Night';
    case 'DAWN':
      return 'Dawn';
  }
}

export const DayPhaseChip = memo(function DayPhaseChip({
  dayCycle,
}: {
  readonly dayCycle: TownDayCyclePayload;
}) {
  return (
    <View
      style={[
        styles.phasePill,
        dayCycle.isNight ? styles.phaseNight : styles.phaseDay,
      ]}
    >
      <SurvivalAtlasSprite
        iconKey={dayCycle.isNight ? 'nightMoon' : 'daySun'}
        size={16}
      />
      <Text
        style={[
          styles.phaseText,
          dayCycle.isNight ? styles.phaseTextNight : styles.phaseTextDay,
        ]}
      >
        {getPhaseLabel(dayCycle.phase)}
      </Text>
    </View>
  );
});

export const SurvivalHudPill = memo(function SurvivalHudPill({
  survival,
  onPressHospital,
}: SurvivalHudPillProps) {
  const hpClamped = Math.max(0, Math.min(100, Math.round(survival.hp)));
  const hungerClamped = Math.max(0, Math.min(100, Math.round(survival.hunger)));
  const starving = hungerClamped <= 15;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open Town Hospital and Survival stats"
      onPress={onPressHospital}
      style={({ pressed }) => [styles.framelessStack, pressed && styles.pressed]}
    >
      <View style={styles.heartsRow}>
        {HEART_INDICES.map((idx) => (
          <SurvivalAtlasSprite
            key={idx}
            iconKey={resolveHeartKey(hpClamped, idx)}
            size={18}
          />
        ))}
      </View>

      <View style={styles.hungerWrap}>
        <SurvivalAtlasSprite
          iconKey={starving ? 'starvingAlert' : 'hungerDrumstick'}
          size={16}
        />
        <View style={styles.hungerTrack}>
          <View
            style={[
              styles.hungerFill,
              {
                width: `${hungerClamped}%`,
                backgroundColor: starving ? '#DC2626' : '#F59E0B',
              },
            ]}
          />
        </View>
        <Text style={[styles.hungerText, starving && styles.hungerTextAlert]}>
          {hungerClamped}%
        </Text>
      </View>

      {survival.hospitalDebtFc > 0 && (
        <Text style={styles.debtNote}>
          Debt: {survival.hospitalDebtFc} FC
        </Text>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  framelessStack: {
    gap: 3,
    paddingVertical: 1,
  },
  pressed: {
    opacity: 0.82,
  },
  heartsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  hungerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  hungerTrack: {
    width: 68,
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(20, 14, 10, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    overflow: 'hidden',
  },
  hungerFill: {
    height: '100%',
    borderRadius: 999,
  },
  hungerText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  hungerTextAlert: {
    color: '#FCA5A5',
  },
  phasePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  phaseDay: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderColor: WOOD_THEME.sheetBorder,
  },
  phaseNight: {
    backgroundColor: 'rgba(18, 24, 48, 0.88)',
    borderColor: '#60A5FA',
  },
  phaseText: {
    fontSize: 11,
    fontWeight: '800',
  },
  phaseTextDay: {
    color: '#92400E',
  },
  phaseTextNight: {
    color: '#DBEAFE',
  },
  debtNote: {
    color: '#FCA5A5',
    fontSize: 10,
    fontWeight: '900',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
