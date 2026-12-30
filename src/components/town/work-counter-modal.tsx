import { Image, type ImageSource } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import type { TownVillagerProfile } from '@/game/town-villagers';
import {
  VILLAGER_ATLAS_HEIGHT,
  VILLAGER_ATLAS_WIDTH,
  VILLAGER_CELL_SIZE,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import {
  createWorkCounterTicket,
  getWorkCounterStation,
  matchWorkCounterRecipe,
  type StationBackdropKey,
  WORK_COUNTER_TICKET_DURATION_MS,
  type WorkCounterTicket,
} from '@/game/work-counter';
import {
  backendItemToClientIcon,
  clientIconToBackendItem,
} from '@/lib/anvil-live-sync';
import type {
  ClientShopSupplyState,
  ClientVipContractOffer,
} from '@/lib/sync/shop-supply-sync';

const VILLAGERS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/villagers-atlas.webp');

const STATION_BACKDROP_SOURCES: Readonly<
  Record<StationBackdropKey, ImageSource>
> = {
  bakery: require('@/assets/work-counter/compiled/station-bakery.webp'),
  forge: require('@/assets/work-counter/compiled/station-forge.webp'),
  mill: require('@/assets/work-counter/compiled/station-mill.webp'),
  apothecary: require('@/assets/work-counter/compiled/station-apothecary.webp'),
  civic: require('@/assets/work-counter/compiled/station-civic.webp'),
  timber: require('@/assets/work-counter/compiled/station-timber.webp'),
  builder: require('@/assets/work-counter/compiled/station-builder.webp'),
  greenhouse: require('@/assets/work-counter/compiled/station-greenhouse.webp'),
  ranch: require('@/assets/work-counter/compiled/station-ranch.webp'),
  fishing: require('@/assets/work-counter/compiled/station-fishing-winter.webp'),
  bank: require('@/assets/work-counter/compiled/station-bank.webp'),
  guard: require('@/assets/work-counter/compiled/station-guard.webp'),
  mine: require('@/assets/work-counter/compiled/station-mine.webp'),
};

export interface WorkCounterModalProps {
  readonly visible: boolean;
  readonly buildingId: string;
  readonly buildingKind: string;
  readonly role: VillagerRoleKey;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly villagers: readonly TownVillagerProfile[];
  readonly shopSupply: ClientShopSupplyState | null;
  readonly vipContracts: readonly ClientVipContractOffer[];
  readonly onServeTicket: (input: {
    readonly customerNpcId: string;
    readonly customerName: string;
    readonly slotIcons: readonly [GameIconKey, GameIconKey];
    readonly outputIcon: GameIconKey;
    readonly usesShopStockpile: boolean;
    readonly streakCount: number;
  }) => Promise<{
    readonly ok: boolean;
    readonly earnedFc?: number;
    readonly approvalBoosted?: boolean;
  }>;
  readonly onFulfillVipContract: (contractId: string) => void;
  readonly onOpenMarketplace: () => void;
  readonly onClose: () => void;
}

function CustomerPortrait({
  roleRow,
  size = 44,
}: {
  readonly roleRow: number;
  readonly size?: number;
}) {
  const scale = size / VILLAGER_CELL_SIZE;

  return (
    <View
      style={[
        styles.portraitCircle,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Image
        source={VILLAGERS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: VILLAGER_ATLAS_WIDTH * scale,
          height: VILLAGER_ATLAS_HEIGHT * scale,
          left: 0,
          top: -roleRow * VILLAGER_CELL_SIZE * scale,
        }}
      />
    </View>
  );
}

export function WorkCounterModal({
  visible,
  role,
  coins,
  pouchEntries,
  villagers,
  shopSupply,
  vipContracts,
  onServeTicket,
  onFulfillVipContract,
  onOpenMarketplace,
  onClose,
}: WorkCounterModalProps) {
  const station = getWorkCounterStation(role);
  const seedCounterRef = useRef<number>(4);
  const craftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [tickets, setTickets] = useState<readonly WorkCounterTicket[]>(() => {
    const startNow = Date.now();
    const initial: WorkCounterTicket[] = [];

    for (let i = 0; i < 3; i += 1) {
      initial.push(
        createWorkCounterTicket(station, villagers, i + 1, startNow)
      );
    }

    return initial;
  });

  const [slotA, setSlotA] = useState<GameIconKey | null>(null);
  const [slotB, setSlotB] = useState<GameIconKey | null>(null);
  const [readyOutput, setReadyOutput] = useState<GameIconKey | null>(null);
  const [isCrafting, setIsCrafting] = useState<boolean>(false);
  const [isServing, setIsServing] = useState<boolean>(false);
  const [streak, setStreak] = useState<number>(0);
  const [popBadge, setPopBadge] = useState<string | null>(null);

  const craftProgress = useSharedValue(0);

  const craftFillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: craftProgress.get() }],
  }));

  useEffect(() => {
    return () => {
      if (craftTimerRef.current !== null) {
        clearTimeout(craftTimerRef.current);
      }
    };
  }, []);

  const applyWorkbenchSlots = (
    nextA: GameIconKey | null,
    nextB: GameIconKey | null
  ): void => {
    if (craftTimerRef.current !== null) {
      clearTimeout(craftTimerRef.current);
      craftTimerRef.current = null;
    }

    setSlotA(nextA);
    setSlotB(nextB);

    const matched = matchWorkCounterRecipe(station, nextA, nextB);

    if (matched === null) {
      setReadyOutput(null);
      setIsCrafting(false);
      craftProgress.set(0);

      return;
    }

    setIsCrafting(true);
    setReadyOutput(null);
    craftProgress.set(0);
    craftProgress.set(withTiming(1, { duration: matched.craftMs }));

    craftTimerRef.current = setTimeout(() => {
      craftTimerRef.current = null;
      setIsCrafting(false);
      setReadyOutput(matched.outputIcon);
    }, matched.craftMs);
  };

  useEffect(() => {
    if (!visible) {
      return;
    }

    const timer = setInterval(() => {
      const ts = Date.now();
      setNowMs(ts);

      setTickets((prev) => {
        let changed = false;
        const next: WorkCounterTicket[] = [];

        for (let i = 0; i < prev.length; i += 1) {
          const t = prev[i];

          if (ts >= t.expiresAtMs) {
            changed = true;
            const nextSeed = seedCounterRef.current;
            seedCounterRef.current += 1;
            next.push(
              createWorkCounterTicket(station, villagers, nextSeed, ts)
            );
          } else {
            next.push(t);
          }
        }

        if (changed) {
          setStreak(0);

          return next;
        }

        return prev;
      });
    }, 500);

    return () => {
      clearInterval(timer);
    };
  }, [visible, station, villagers]);

  if (!visible) {
    return null;
  }

  const isVirtualDesk = role === 'banker' || role === 'police';

  const getAvailableCount = (icon: GameIconKey): number => {
    if (isVirtualDesk) {
      return 99;
    }

    const backendId = clientIconToBackendItem(icon);

    const inShop =
      backendId !== null && shopSupply !== null
        ? (shopSupply.stockpile[backendId] ?? 0)
        : 0;

    const inPouch = getPouchQty(pouchEntries, icon);

    const reserved = (slotA === icon ? 1 : 0) + (slotB === icon ? 1 : 0);

    return Math.max(0, inShop + inPouch - reserved);
  };

  const handleTapIngredient = (icon: GameIconKey): void => {
    if (getAvailableCount(icon) <= 0) {
      return;
    }

    if (slotA === null) {
      applyWorkbenchSlots(icon, slotB);
    } else if (slotB === null) {
      applyWorkbenchSlots(slotA, icon);
    } else {
      applyWorkbenchSlots(icon, null);
    }
  };

  const handleQuickLoadRecipe = (
    pair: readonly [GameIconKey, GameIconKey]
  ): void => {
    const [first, second] = pair;
    const needSame = first === second ? 2 : 1;

    const totalFirst = isVirtualDesk
      ? 99
      : (() => {
          const bid = clientIconToBackendItem(first);

          const s =
            bid !== null && shopSupply !== null
              ? (shopSupply.stockpile[bid] ?? 0)
              : 0;

          return s + getPouchQty(pouchEntries, first);
        })();

    const totalSecond = isVirtualDesk
      ? 99
      : (() => {
          const bid = clientIconToBackendItem(second);

          const s =
            bid !== null && shopSupply !== null
              ? (shopSupply.stockpile[bid] ?? 0)
              : 0;

          return s + getPouchQty(pouchEntries, second);
        })();

    if (totalFirst >= needSame && totalSecond >= 1) {
      applyWorkbenchSlots(first, second);
    }
  };

  const tipMult =
    streak + 1 >= 4
      ? 2.0
      : streak + 1 === 3
        ? 1.5
        : streak + 1 === 2
          ? 1.25
          : 1.0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close work counter"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.sheet}>
          {/* ILLUSTRATED WORKPLACE SCENE + WALK-UP CUSTOMERS */}
          <View style={styles.sceneBox}>
            <Image
              source={STATION_BACKDROP_SOURCES[station.backdrop]}
              cachePolicy="memory-disk"
              contentFit="cover"
              style={styles.sceneImage}
            />
            <View style={styles.sceneScrim} />

            {/* Top HUD Pills */}
            <View style={styles.sceneTopRow}>
              <View style={styles.titlePill}>
                <Text style={styles.titlePillText} numberOfLines={1}>
                  {station.title}
                </Text>
              </View>

              <View style={styles.topRightRow}>
                {streak > 0 && (
                  <View style={styles.streakPill}>
                    <Text style={styles.streakPillText}>
                      {tipMult.toFixed(2).replace(/\.00$/, '')}× STREAK
                    </Text>
                  </View>
                )}

                <View style={styles.coinPill}>
                  <AtlasIconSprite iconKey="frostCoin" size={16} />
                  <Text style={styles.coinPillText}>{coins}</Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close station"
                  onPress={onClose}
                  style={styles.closeBtn}
                >
                  <Text style={styles.closeBtnText}>✕</Text>
                </Pressable>
              </View>
            </View>

            {popBadge !== null && (
              <View style={styles.popToastPill}>
                <Text style={styles.popToastText}>{popBadge}</Text>
              </View>
            )}

            {/* 3 Walk-Up Yeti Customer Tickets with Icon Speech Bubbles */}
            <View style={styles.customersRow}>
              {tickets.map((t) => {
                const remMs = Math.max(0, t.expiresAtMs - nowMs);

                const frac = Math.min(
                  1,
                  remMs / WORK_COUNTER_TICKET_DURATION_MS
                );

                const canServe =
                  !isServing &&
                  readyOutput !== null &&
                  readyOutput === t.recipe.outputIcon &&
                  slotA !== null &&
                  slotB !== null;

                const estPay = Math.round(t.baseTipFc * tipMult);

                return (
                  <Pressable
                    key={t.ticketId}
                    accessibilityRole="button"
                    onPress={() => {
                      if (!canServe || slotA === null || slotB === null) {
                        handleQuickLoadRecipe(t.recipe.slotIcons);

                        return;
                      }

                      const nextStreak = streak + 1;

                      const pair: readonly [GameIconKey, GameIconKey] = [
                        slotA,
                        slotB,
                      ];

                      setIsServing(true);

                      void onServeTicket({
                        customerNpcId: t.customerNpcId,
                        customerName: t.customerName,
                        slotIcons: pair,
                        outputIcon: t.recipe.outputIcon,
                        usesShopStockpile:
                          !isVirtualDesk && station.usesShopStockpile,
                        streakCount: nextStreak,
                      })
                        .then((res) => {
                          if (!res.ok) {
                            return;
                          }

                          setStreak(nextStreak);
                          applyWorkbenchSlots(null, null);
                          setPopBadge(
                            `+${res.earnedFc ?? estPay} FC · +Approval ${t.customerName}`
                          );

                          setTickets((prev) =>
                            prev.map((item) => {
                              if (item.ticketId !== t.ticketId) {
                                return item;
                              }

                              const nextSeed = seedCounterRef.current;
                              seedCounterRef.current += 1;

                              return createWorkCounterTicket(
                                station,
                                villagers,
                                nextSeed,
                                Date.now()
                              );
                            })
                          );
                        })
                        .finally(() => {
                          setIsServing(false);
                        });
                    }}
                    style={[
                      styles.customerCard,
                      canServe && styles.customerCardReady,
                    ]}
                  >
                    {/* Floating Icon Order Bubble */}
                    <View
                      style={[
                        styles.orderBubble,
                        canServe && styles.orderBubbleReady,
                      ]}
                    >
                      <AtlasIconSprite
                        iconKey={t.recipe.outputIcon}
                        size={28}
                      />
                      <View style={styles.tipTag}>
                        <Text style={styles.tipTagText}>+{estPay}</Text>
                      </View>
                    </View>

                    {/* Timer Bar */}
                    <View style={styles.timerTrack}>
                      <View
                        style={[
                          styles.timerFill,
                          {
                            width: `${Math.round(frac * 100)}%`,
                            backgroundColor:
                              frac > 0.45
                                ? WOOD_THEME.progressGood
                                : frac > 0.2
                                  ? WOOD_THEME.progressWarn
                                  : WOOD_THEME.ctaDangerBg,
                          },
                        ]}
                      />
                    </View>

                    {/* Yeti Portrait + Serve Badge */}
                    <View style={styles.customerFooter}>
                      <CustomerPortrait roleRow={t.customerRoleRow} size={38} />
                      <Text style={styles.customerName} numberOfLines={1}>
                        {canServe ? 'SERVE!' : t.customerName}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* VISUAL COMBINING WORKBENCH */}
          <View style={styles.workbenchCard}>
            <View style={styles.slotsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  applyWorkbenchSlots(null, slotB);
                }}
                style={[styles.slotBox, slotA !== null && styles.slotBoxFilled]}
              >
                {slotA !== null ? (
                  <AtlasIconSprite iconKey={slotA} size={36} />
                ) : (
                  <Text style={styles.slotPlaceholder}>+</Text>
                )}
              </Pressable>

              <Text style={styles.plusGlyph}>+</Text>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  applyWorkbenchSlots(slotA, null);
                }}
                style={[styles.slotBox, slotB !== null && styles.slotBoxFilled]}
              >
                {slotB !== null ? (
                  <AtlasIconSprite iconKey={slotB} size={36} />
                ) : (
                  <Text style={styles.slotPlaceholder}>+</Text>
                )}
              </Pressable>

              <View style={styles.arrowTrackWrap}>
                <View style={styles.arrowProgressTrack}>
                  <Animated.View
                    style={[styles.arrowProgressFill, craftFillStyle]}
                  />
                </View>
                <Text style={styles.arrowGlyph}>➔</Text>
              </View>

              <View
                style={[
                  styles.outputBox,
                  readyOutput !== null && styles.outputBoxReady,
                ]}
              >
                {readyOutput !== null ? (
                  <AtlasIconSprite iconKey={readyOutput} size={40} />
                ) : (
                  <Text style={styles.outputPlaceholder}>
                    {isCrafting ? '…' : '?'}
                  </Text>
                )}
              </View>
            </View>

            {/* Visual Recipe Icon Strip (1-tap quick load!) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recipeIconStrip}
            >
              {station.recipes.map((r) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  onPress={() => {
                    handleQuickLoadRecipe(r.slotIcons);
                  }}
                  style={styles.recipeChip}
                >
                  <AtlasIconSprite iconKey={r.slotIcons[0]} size={20} />
                  <Text style={styles.recipeMiniSymbol}>+</Text>
                  <AtlasIconSprite iconKey={r.slotIcons[1]} size={20} />
                  <Text style={styles.recipeMiniSymbol}>➔</Text>
                  <AtlasIconSprite iconKey={r.outputIcon} size={22} />
                </Pressable>
              ))}
            </ScrollView>

            {/* Tappable Ingredient Tiles */}
            <View style={styles.trayRow}>
              {station.paletteIcons.map((icon) => {
                const count = getAvailableCount(icon);
                const empty = count <= 0;

                return (
                  <Pressable
                    key={icon}
                    accessibilityRole="button"
                    disabled={empty}
                    onPress={() => {
                      handleTapIngredient(icon);
                    }}
                    style={[styles.trayTile, empty && styles.trayTileEmpty]}
                  >
                    <AtlasIconSprite iconKey={icon} size={32} />
                    {!isVirtualDesk && (
                      <View
                        style={[
                          styles.trayCountBadge,
                          empty && styles.trayCountBadgeZero,
                        ]}
                      >
                        <Text style={styles.trayCountText}>×{count}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}

              {!isVirtualDesk && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    onOpenMarketplace();
                  }}
                  style={styles.marketShortcutTile}
                >
                  <AtlasIconSprite iconKey="frostCoin" size={24} />
                  <Text style={styles.marketShortcutText}>Market</Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* VIP PATRON CONTRACTS (Unlocked on 3x Streak) */}
          {vipContracts.length > 0 && (
            <View style={styles.vipRow}>
              {vipContracts.slice(0, 1).map((c) => {
                const icon =
                  backendItemToClientIcon(c.itemId) ?? 'artisanBread';

                const have = getPouchQty(pouchEntries, icon);
                const canDeliver = have >= c.qty;

                return (
                  <View key={c.contractId} style={styles.vipCard}>
                    <View style={styles.vipTag}>
                      <Text style={styles.vipTagText}>VIP</Text>
                    </View>
                    <AtlasIconSprite iconKey={icon} size={28} />
                    <Text style={styles.vipQtyText}>
                      ×{c.qty} · {c.patronName}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      disabled={!canDeliver}
                      onPress={() => {
                        onFulfillVipContract(c.contractId);
                      }}
                      style={[
                        styles.vipDeliverBtn,
                        !canDeliver && styles.trayTileEmpty,
                      ]}
                    >
                      <Text style={styles.vipDeliverText}>
                        +{c.payoutFc} FC · +Vote
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: WOOD_THEME.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 22,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: 'hidden',
    gap: 10,
    paddingBottom: 12,
  },
  sceneBox: {
    width: '100%',
    height: 214,
    justifyContent: 'space-between',
    padding: 10,
  },
  sceneImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sceneScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20, 12, 6, 0.28)',
  },
  sceneTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  titlePill: {
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.dockBorder,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
    flexShrink: 1,
  },
  titlePillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: '900',
  },
  topRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakPill: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  streakPillText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '900',
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.dockBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  coinPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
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
  popToastPill: {
    alignSelf: 'center',
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  popToastText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
    fontWeight: '900',
  },
  customersRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  customerCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 249, 236, 0.94)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 6,
    alignItems: 'center',
    gap: 5,
  },
  customerCardReady: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
  },
  orderBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  orderBubbleReady: {
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  tipTag: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  tipTagText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 10.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  timerTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  timerFill: {
    height: '100%',
    borderRadius: 999,
  },
  customerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  portraitCircle: {
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.sheetBorder,
  },
  customerName: {
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '900',
  },
  workbenchCard: {
    marginHorizontal: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 10,
    gap: 10,
  },
  slotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  slotBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: WOOD_THEME.sheetInnerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBoxFilled: {
    borderStyle: 'solid',
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  slotPlaceholder: {
    color: WOOD_THEME.inkMuted,
    fontSize: 20,
    fontWeight: '800',
  },
  plusGlyph: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 18,
    fontWeight: '900',
  },
  arrowTrackWrap: {
    width: 44,
    alignItems: 'center',
    gap: 2,
  },
  arrowProgressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  arrowProgressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    transformOrigin: 'left',
  },
  arrowGlyph: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
  },
  outputBox: {
    width: 62,
    height: 62,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outputBoxReady: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.ctaGoldBg,
  },
  outputPlaceholder: {
    color: WOOD_THEME.inkMuted,
    fontSize: 18,
    fontWeight: '900',
  },
  recipeIconStrip: {
    gap: 6,
  },
  recipeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  recipeMiniSymbol: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '900',
  },
  trayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  trayTile: {
    width: 54,
    height: 54,
    borderRadius: 13,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trayTileEmpty: {
    opacity: 0.4,
  },
  trayCountBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  trayCountBadgeZero: {
    backgroundColor: WOOD_THEME.inkMuted,
  },
  trayCountText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 9.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  marketShortcutTile: {
    width: 54,
    height: 54,
    borderRadius: 13,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetInnerBorder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  marketShortcutText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 9.5,
    fontWeight: '900',
  },
  vipRow: {
    marginHorizontal: 10,
  },
  vipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  vipTag: {
    backgroundColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  vipTagText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 10,
    fontWeight: '900',
  },
  vipQtyText: {
    flex: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '800',
  },
  vipDeliverBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  vipDeliverText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
    fontWeight: '900',
  },
});
