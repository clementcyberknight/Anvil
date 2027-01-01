import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { RanchPenPanel } from '@/components/town/ranch-pen-panel';
import { RanchPenTabs } from '@/components/town/ranch-pen-tabs';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  getRanchPenProgress,
  type LivestockRanchState,
  RANCH_ANIMAL_DEFINITIONS,
  type RanchAnimalKind,
} from '@/game/livestock-ranch';
import { buildRanchPenView } from '@/game/livestock-ranch-view';
import type { Season } from '@/game/types';

const RANCH_STATION_ART = require('@/assets/work-counter/compiled/station-ranch.webp');

export interface LivestockRanchModalProps {
  readonly visible: boolean;
  readonly season: Season;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly ranchState: LivestockRanchState;
  readonly showSellAction: boolean;
  readonly onClose: () => void;
  readonly onPlaceAnimal: (animalKind: RanchAnimalKind) => void;
  readonly onFeedAnimal: (animalKind: RanchAnimalKind) => void;
  readonly onBreedAnimal: (animalKind: RanchAnimalKind) => void;
  readonly onSellAdult: (animalKind: RanchAnimalKind) => void;
  readonly onButcherAdult: (animalKind: RanchAnimalKind) => void;
  readonly onCollectAnimal: (animalKind: RanchAnimalKind) => void;
  readonly onOpenMarketplace: () => void;
}

export function LivestockRanchModal({
  visible,
  season,
  coins,
  pouchEntries,
  ranchState,
  showSellAction,
  onClose,
  onPlaceAnimal,
  onFeedAnimal,
  onBreedAnimal,
  onSellAdult,
  onButcherAdult,
  onCollectAnimal,
  onOpenMarketplace,
}: LivestockRanchModalProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedKind, setSelectedKind] = useState<RanchAnimalKind>('cow');

  useEffect(() => {
    if (!visible) {
      return;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1_000);

    return () => {
      clearInterval(timer);
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const animalFeedQty = getPouchQty(pouchEntries, 'fertilizerBag');
  const selectedDefinition = RANCH_ANIMAL_DEFINITIONS[selectedKind];
  const selectedPen = ranchState.pens[selectedKind];
  const selectedProgress = getRanchPenProgress(selectedPen, nowMs);

  const selectedPouchQty = getPouchQty(
    pouchEntries,
    selectedDefinition.livestockItemId,
  );

  const view = buildRanchPenView({
    kind: selectedKind,
    pen: selectedPen,
    progress: selectedProgress,
    animalFeedQty,
    pouchLivestockQty: selectedPouchQty,
    showSellAction,
  });

  return (
    <View style={styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close livestock homestead"
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <View style={styles.headerTitleCol}>
            <Text style={styles.title} numberOfLines={1}>
              Alpine Livestock Homestead
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {season === 'WINTER' ? 'Heated barn' : 'Sunlit pasture'} · Raise,
              breed and sell
            </Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.coinPill}>
              <Text style={styles.coinPillText}>{coins} FC</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close livestock homestead"
              hitSlop={6}
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>×</Text>
            </Pressable>
          </View>
        </View>

        <Image
          source={RANCH_STATION_ART}
          cachePolicy="memory-disk"
          contentFit="cover"
          accessibilityLabel="Alpine livestock station"
          style={styles.stationBanner}
        />

        <View style={styles.resourceStrip}>
          <View style={styles.resourceLeft}>
            <AtlasIconSprite iconKey="fertilizerBag" size={20} />
            <Text style={styles.resourceLabel}>Animal Feed</Text>
          </View>
          <Text style={styles.resourceValue}>×{animalFeedQty}</Text>
        </View>

        <RanchPenTabs
          ranchState={ranchState}
          selectedKind={selectedKind}
          nowMs={nowMs}
          onSelect={setSelectedKind}
        />

        <ScrollView
          style={styles.penScroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.penList}
        >
          <RanchPenPanel
            view={view}
            onPlace={() => {
              onPlaceAnimal(selectedKind);
            }}
            onFeed={() => {
              onFeedAnimal(selectedKind);
            }}
            onBreed={() => {
              onBreedAnimal(selectedKind);
            }}
            onSell={() => {
              onSellAdult(selectedKind);
            }}
            onButcher={() => {
              onButcherAdult(selectedKind);
            }}
            onCollect={() => {
              onCollectAnimal(selectedKind);
            }}
          />
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the Marketplace to buy livestock and animal feed"
          onPress={() => {
            onClose();
            onOpenMarketplace();
          }}
          style={styles.marketBtn}
        >
          <Text style={styles.marketBtnText} numberOfLines={1}>
            Buy Livestock &amp; Animal Feed
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 24,
    zIndex: 60,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 22,
    padding: 14,
    gap: 9,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  subtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  coinPill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  coinPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 18,
  },
  stationBanner: {
    width: '100%',
    height: 86,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  resourceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  resourceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  resourceLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
  },
  resourceValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  penScroll: {
    flexShrink: 1,
  },
  penList: {
    paddingBottom: 4,
  },
  marketBtn: {
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  marketBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '800',
  },
});
