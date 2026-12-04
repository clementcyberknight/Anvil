import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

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

export const SurvivalHudPill = memo(function SurvivalHudPill({
  survival,
  dayCycle,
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
      style={({ pressed }) => [
        styles.container,
        starving && styles.containerAlert,
        pressed && styles.pressed,
      ]}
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

      <View style={styles.metaRow}>
        <View style={styles.hungerWrap}>
          <SurvivalAtlasSprite
            iconKey={starving ? 'starvingAlert' : 'hungerDrumstick'}
            size={15}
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

        <View
          style={[
            styles.phasePill,
            dayCycle.isNight ? styles.phaseNight : styles.phaseDay,
          ]}
        >
          <SymbolView
            name={
              dayCycle.isNight
                ? { ios: 'moon.stars.fill', android: 'dark_mode', web: 'dark_mode' }
                : { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' }
            }
            size={12}
            tintColor={dayCycle.isNight ? '#C0CEF5' : '#F59E0B'}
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
      </View>

      {survival.hospitalDebtFc > 0 && (
        <Text style={styles.debtNote}>
          Hospital Debt: {survival.hospitalDebtFc} FC
        </Text>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.dockBorder,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 5,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  containerAlert: {
    borderColor: '#DC2626',
  },
  pressed: {
    opacity: 0.85,
  },
  heartsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hungerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hungerTrack: {
    width: 52,
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  hungerFill: {
    height: '100%',
    borderRadius: 999,
  },
  hungerText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 10.5,
    fontWeight: '800',
  },
  hungerTextAlert: {
    color: '#FCA5A5',
  },
  phasePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  phaseDay: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  phaseNight: {
    backgroundColor: 'rgba(64, 167, 252, 0.24)',
  },
  phaseText: {
    fontSize: 10,
    fontWeight: '800',
  },
  phaseTextDay: {
    color: '#FDE68A',
  },
  phaseTextNight: {
    color: '#C0CEF5',
  },
  debtNote: {
    color: '#FCA5A5',
    fontSize: 10,
    fontWeight: '800',
  },
});
