import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import { formatGreenhouseCountdown } from '@/game/greenhouse-farm';
import {
  getRanchPenProgress,
  type LivestockRanchState,
  RANCH_ANIMAL_DEFINITIONS,
  RANCH_ANIMAL_KINDS,
  RANCH_MAX_ANIMALS_PER_PEN,
  RANCH_MAX_FEED_QUEUE,
  type RanchAnimalKind,
} from '@/game/livestock-ranch';
import type { Season } from '@/game/types';

const RANCH_STATION_ART = require('@/assets/work-counter/compiled/station-ranch.webp');

export interface LivestockRanchModalProps {
  readonly visible: boolean;
  readonly season: Season;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly ranchState: LivestockRanchState;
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
              {season === 'WINTER'
                ? 'Heated barn · Buy livestock, raise Babies → Adults, Breed & Sell'
                : 'Sunlit pasture · Buy livestock, raise Babies → Adults, Breed & Sell'}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.coinPill}>
              <Text style={styles.coinPillText}>{coins} FC</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close livestock homestead"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>
        </View>

        <Image
          source={RANCH_STATION_ART}
          cachePolicy="memory-disk"
          contentFit="cover"
          style={styles.stationBanner}
        />

        <View style={styles.feedBanner}>
          <AtlasIconSprite iconKey="fertilizerBag" size={22} />
          <Text style={styles.feedBannerText} numberOfLines={1}>
            Animal Feed: ×{animalFeedQty} (Buy at Market/Mill or craft from
            Maize)
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.penList}
        >
          {RANCH_ANIMAL_KINDS.map((kind) => {
            const def = RANCH_ANIMAL_DEFINITIONS[kind];
            const pen = ranchState.pens[kind];
            const prog = getRanchPenProgress(pen, nowMs);

            const totalInPen =
              prog.effectiveAdultCount + prog.effectiveBabyCount;

            const pouchLivestockQty = getPouchQty(
              pouchEntries,
              def.livestockItemId
            );

            const canPlace =
              pouchLivestockQty > 0 && totalInPen < RANCH_MAX_ANIMALS_PER_PEN;

            const canFeed =
              prog.effectiveAdultCount >= 1 &&
              animalFeedQty > 0 &&
              pen.feedQueued < RANCH_MAX_FEED_QUEUE;

            const canBreed =
              prog.effectiveAdultCount >= 2 &&
              totalInPen < RANCH_MAX_ANIMALS_PER_PEN &&
              animalFeedQty > 0 &&
              prog.breedCooldownSec <= 0;

            const pctWidth = `${Math.round(prog.progress * 100)}%` as const;

            return (
              <View key={kind} style={styles.penCard}>
                <View style={styles.penTopRow}>
                  <View style={styles.iconBox}>
                    <AtlasIconSprite iconKey={def.iconKey} size={28} />
                  </View>

                  <View style={styles.penInfoCol}>
                    <Text style={styles.penTitle} numberOfLines={1}>
                      {def.penLabel} ({totalInPen}/{RANCH_MAX_ANIMALS_PER_PEN})
                    </Text>
                    <Text style={styles.stageLine} numberOfLines={1}>
                      Adults: {prog.effectiveAdultCount} · {def.babyStageLabel}
                      : {prog.effectiveBabyCount}
                      {prog.effectiveBabyCount > 0
                        ? ` (${formatGreenhouseCountdown(prog.nextBabyMatureSec)})`
                        : ''}
                    </Text>
                    <Text style={styles.feedHint} numberOfLines={1}>
                      In pouch: ×{pouchLivestockQty} · Produces{' '}
                      {def.produceLabel}
                    </Text>
                  </View>

                  <View style={styles.produceIconBox}>
                    <AtlasIconSprite iconKey={def.produceIconKey} size={24} />
                  </View>
                </View>

                {prog.isProducing && (
                  <View style={styles.progressRow}>
                    <View style={styles.progressTrack}>
                      <View
                        style={[styles.progressFill, { width: pctWidth }]}
                      />
                    </View>
                    <Text style={styles.timerText} numberOfLines={1}>
                      {formatGreenhouseCountdown(prog.remainingSec)}
                    </Text>
                  </View>
                )}

                <View style={styles.actionsWrap}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!canPlace}
                    onPress={() => {
                      onPlaceAnimal(kind);
                    }}
                    style={[
                      styles.secondaryActionBtn,
                      !canPlace && styles.btnDisabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.secondaryActionText,
                        !canPlace && styles.textDisabled,
                      ]}
                      numberOfLines={1}
                    >
                      Place +1
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={!canFeed}
                    onPress={() => {
                      onFeedAnimal(kind);
                    }}
                    style={[styles.feedBtn, !canFeed && styles.btnDisabled]}
                  >
                    <Text
                      style={[
                        styles.feedBtnText,
                        !canFeed && styles.textDisabled,
                      ]}
                      numberOfLines={1}
                    >
                      Feed
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={!canBreed}
                    onPress={() => {
                      onBreedAnimal(kind);
                    }}
                    style={[
                      styles.secondaryActionBtn,
                      !canBreed && styles.btnDisabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.secondaryActionText,
                        !canBreed && styles.textDisabled,
                      ]}
                      numberOfLines={1}
                    >
                      {prog.breedCooldownSec > 0
                        ? `Breed ${prog.breedCooldownSec}s`
                        : 'Breed'}
                    </Text>
                  </Pressable>

                  {prog.effectiveAdultCount >= 1 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        onSellAdult(kind);
                      }}
                      style={styles.sellBtn}
                    >
                      <Text style={styles.sellBtnText} numberOfLines={1}>
                        Sell +{def.adultSellFc} FC
                      </Text>
                    </Pressable>
                  )}

                  {prog.effectiveAdultCount >= 1 &&
                    (def.butcherMeatQty > 0 || def.butcherLeatherQty > 0) && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          onButcherAdult(kind);
                        }}
                        style={styles.butcherBtn}
                      >
                        <Text style={styles.butcherBtnText} numberOfLines={1}>
                          {def.butcherLeatherQty > 0
                            ? `Butcher (${def.butcherMeatQty} Meat, ${def.butcherLeatherQty} Leather)`
                            : `Butcher (${def.butcherMeatQty} Meat)`}
                        </Text>
                      </Pressable>
                    )}

                  {prog.effectiveReadyCount > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        onCollectAnimal(kind);
                      }}
                      style={styles.collectBtn}
                    >
                      <Text style={styles.collectBtnText} numberOfLines={1}>
                        Collect ×
                        {prog.effectiveReadyCount * def.produceQtyPerAdult}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            onOpenMarketplace();
          }}
          style={styles.marketBtn}
        >
          <Text style={styles.marketBtnText} numberOfLines={1}>
            Buy Livestock &amp; Animal Feed at Marketplace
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
    fontSize: 16.5,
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
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '900',
  },
  feedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  feedBannerText: {
    flex: 1,
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '800',
  },
  penList: {
    gap: 9,
    paddingBottom: 4,
  },
  penCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  penTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  produceIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  penInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  penTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  stageLine: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
  },
  feedHint: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    backgroundColor: WOOD_THEME.progressTrack,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: WOOD_THEME.progressGood,
    borderRadius: 4,
  },
  timerText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '800',
    minWidth: 36,
    textAlign: 'right',
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  secondaryActionBtn: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  secondaryActionText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  feedBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  feedBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '900',
  },
  sellBtn: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  sellBtnText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
  },
  butcherBtn: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  butcherBtnText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11,
    fontWeight: '800',
  },
  collectBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  collectBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '900',
  },
  btnDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  textDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  marketBtn: {
    minHeight: 38,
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
  stationBanner: {
    width: '100%',
    height: 108,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    marginBottom: 8,
  },
});
