import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { memo, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AtlasIconSprite,
  HeroOutfitPortrait,
} from '@/components/town/atlas-sprite';
import { PlayerNameplateBanner } from '@/components/town/cosmetic-skins-panel';
import {
  isCosmeticOwned,
  isV3HeroOutfitKey,
  loadEquippedCosmetics,
  subscribeEquippedCosmetics,
  type EquippedCosmetics,
  type NameplateKey,
} from '@/game/cosmetic-skins';
import {
  HERO_OUTFIT_OPTIONS,
  type HeroOutfitKey,
} from '@/game/hero-outfit-atlas';
import { ensureCosmeticStorageRegistered } from '@/lib/cosmetic-storage';
import type { TownHallTab } from '@/components/town/town-hall-modal';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  formatReligionDisplayName,
  type TownReligionSnapshot,
} from '@/lib/sync/religion-sync';
import {
  canCraftRecipe,
  CRAFT_RECIPES,
  CROP_DEFINITIONS,
  type CropKind,
  getEconomyItem,
  getLiveItemBuyPrice,
  getLiveItemSellPrice,
  getMobileFoodNutrition,
  getPouchQty,
  type PouchEntry,
} from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import { resolvePlayerShortRoleBadge } from '@/game/labor-market';
import type { SeasonalClockState } from '@/game/town-db';
import {
  computeProjectedApproval,
  getRaidCommandRules,
  getTotalWarbandCount,
  OFFICE_HOLDER_META,
  type TownGovernanceState,
} from '@/game/town-governance';
import {
  VILLAGER_ROLE_LABEL,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import type { TownSocialSnapshotPayload } from '@/lib/anvil-live-sync';
import { isLegacyOrWalletUsername } from '@/lib/sync/player-username';

export type HeldTool =
  | { readonly kind: 'HAND' }
  | { readonly kind: 'FISHING_ROD' }
  | { readonly kind: 'SHOVEL' }
  | { readonly kind: 'BROOM' }
  | { readonly kind: 'SEED'; readonly seed: CropKind | 'pine' };

interface HeroPouchHudProps {
  readonly playerName: string;
  readonly playerOutfit?: HeroOutfitKey;
  readonly equippedNameplate?: NameplateKey | null;
  readonly onRenamePlayer?: (nextName: string) => void;
  readonly onSelectPlayerOutfit?: (outfit: HeroOutfitKey) => void;
  readonly onOpenGreenhouse?: () => void;
  readonly seasonalClock: SeasonalClockState;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly workPouchEntries?: readonly PouchEntry[];
  readonly workPouchEmployerLabel?: string | null;
  readonly isWorkHours?: boolean;
  readonly isEmployedNonOwner?: boolean;
  readonly onDepositWorkPouch?: () => void;
  readonly onStartWorking?: () => void;
  readonly governance: TownGovernanceState;
  readonly playerOccupation?: VillagerRoleKey;
  readonly heldTool: HeldTool;
  readonly citizenCount: number;
  readonly buildingCount: number;
  readonly socialSnapshot?: TownSocialSnapshotPayload | null;
  readonly religionSnapshot?: TownReligionSnapshot | null;
  readonly visible: boolean;
  readonly onSelectHeldTool: (tool: HeldTool) => void;
  readonly onCraftRecipe: (recipeId: string) => void;
  readonly onSellItem: (itemId: GameIconKey) => void;
  readonly onEatItem?: (itemId: GameIconKey) => void;
  readonly onBuySeed: (seedItemId: GameIconKey) => void;
  readonly onOpenTownHall: (tab: TownHallTab) => void;
  readonly onOpenBank: () => void;
  readonly onOpenWalletSettings: () => void;
  readonly onOpenStore?: () => void;
  readonly onSheetOpenChange?: (open: boolean) => void;
}

type ActiveModal = 'NONE' | 'PROFILE' | 'POUCH';

type ProfileTab = 'FOUNDER' | 'SEASON' | 'STATS';

type PouchTab = 'ITEMS' | 'BUSINESS' | 'CRAFT' | 'SEEDS';

interface SeedChoiceOption {
  readonly seedKey: CropKind | 'pine';
  readonly seedItemId: GameIconKey;
  readonly label: string;
  readonly winterHardy: boolean;
  readonly hint: string;
}

const SEED_OPTIONS: readonly SeedChoiceOption[] = [
  {
    seedKey: 'turnip',
    seedItemId: 'seedTurnip',
    label: 'Snow Turnip',
    winterHardy: true,
    hint: 'Winter-hardy! Grows in 28s',
  },
  {
    seedKey: 'pine',
    seedItemId: 'seedPinecone',
    label: 'Pine Sapling',
    winterHardy: true,
    hint: 'All-season timber (24s)',
  },
  {
    seedKey: 'maize',
    seedItemId: 'seedMaize',
    label: 'Maize',
    winterHardy: false,
    hint: 'Summer crop (withers in Winter)',
  },
  {
    seedKey: 'wheat',
    seedItemId: 'seedWheat',
    label: 'Wheat',
    winterHardy: false,
    hint: 'Summer crop for Flour & Bread',
  },
  {
    seedKey: 'potato',
    seedItemId: 'seedPotato',
    label: 'Frost Potato',
    winterHardy: false,
    hint: 'Summer root crop (30s)',
  },
  {
    seedKey: 'pumpkin',
    seedItemId: 'seedPumpkin',
    label: 'Alpine Pumpkin',
    winterHardy: false,
    hint: 'High-value Summer crop (40s)',
  },
  {
    seedKey: 'barley',
    seedItemId: 'seedBarley',
    label: 'Barley',
    winterHardy: false,
    hint: 'Brew Barley Spiced Ale (30s)',
  },
  {
    seedKey: 'cabbage',
    seedItemId: 'seedCabbage',
    label: 'Winter Cabbage',
    winterHardy: true,
    hint: 'Winter-hardy leafy harvest (29s)',
  },
  {
    seedKey: 'berry',
    seedItemId: 'seedBerryCutting',
    label: 'Berry Cutting',
    winterHardy: true,
    hint: 'Grows Mountain Berries for Pie (34s)',
  },
  {
    seedKey: 'apple',
    seedItemId: 'seedAppleSapling',
    label: 'Apple Sapling',
    winterHardy: false,
    hint: 'Summer orchard apples (38s)',
  },
];

function formatCountdown(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
}

function GameAtlasIcon({
  iconKey,
  size,
}: {
  readonly atlas?: null;
  readonly iconKey: GameIconKey;
  readonly size: number;
}) {
  return <AtlasIconSprite iconKey={iconKey} size={size} />;
}

interface HeldToolDisplay {
  readonly iconKey: GameIconKey;
  readonly pillLabel: string;
}

function resolveHeldToolDisplay(
  tool: HeldTool,
  pouchEntries: readonly PouchEntry[]
): HeldToolDisplay {
  if (tool.kind === 'FISHING_ROD') {
    return { iconKey: 'fishingRod', pillLabel: 'Fish' };
  }

  if (tool.kind === 'SHOVEL') {
    return { iconKey: 'ironShovel', pillLabel: 'Path' };
  }

  if (tool.kind === 'BROOM') {
    return { iconKey: 'clearBroom', pillLabel: 'Clear' };
  }

  if (tool.kind === 'SEED') {
    if (tool.seed === 'pine') {
      const qty = getPouchQty(pouchEntries, 'seedPinecone');

      return { iconKey: 'seedPinecone', pillLabel: `Pine ×${qty}` };
    }

    const def = CROP_DEFINITIONS[tool.seed];
    const qty = getPouchQty(pouchEntries, def.seedItemId);
    const shortName = def.name.split(' ')[0];

    return { iconKey: def.seedItemId, pillLabel: `${shortName} ×${qty}` };
  }

  return { iconKey: 'yetiHand', pillLabel: 'Hand' };
}

const PRIEST_SANCTUARY_ICON_SOURCE = require('@/assets/resource-asset/compiled/icon-priest-sanctuary.webp');

function resolveOccupationWorkIcon(role?: VillagerRoleKey): GameIconKey {
  switch (role) {
    case 'lumberjack':
      return 'hatchet';
    case 'miner':
      return 'pickaxe';
    case 'angler':
      return 'fishingRod';
    case 'baker':
      return 'bakingPeel';
    case 'miller':
      return 'flourSack';
    case 'blacksmith':
      return 'forgeTongs';
    case 'builder':
      return 'builderHammer';
    case 'farmer':
      return 'wateringCan';
    case 'rancher':
      return 'milkPail';
    case 'apothecary':
    case 'doctor':
      return 'mortarPestle';
    case 'criminal':
      return 'battleAxe';
    case 'police':
    case 'shieldguard':
      return 'kiteShield';
    case 'archer':
      return 'rallyHorn';
    case 'priest':
      return 'frostMistPotion';
    case 'banker':
      return 'frostCoin';
    case 'mayor':
      return 'mayorCrown';
    default:
      return 'workGloves';
  }
}

export const HeroPouchHud = memo(function HeroPouchHud({
  playerName,
  playerOutfit = 'explorer',
  equippedNameplate,
  onRenamePlayer,
  onSelectPlayerOutfit,
  onOpenGreenhouse,
  seasonalClock,
  coins,
  pouchEntries,
  workPouchEntries = [],
  workPouchEmployerLabel = null,
  isWorkHours = false,
  isEmployedNonOwner = false,
  onDepositWorkPouch,
  onStartWorking,
  governance,
  playerOccupation = 'citizen',
  heldTool,
  citizenCount,
  buildingCount,
  socialSnapshot,
  religionSnapshot,
  visible,
  onSelectHeldTool,
  onCraftRecipe,
  onSellItem,
  onEatItem,
  onBuySeed,
  onOpenTownHall,
  onOpenBank,
  onOpenWalletSettings,
  onOpenStore,
  onSheetOpenChange,
}: HeroPouchHudProps) {
  const [activeModal, setActiveModal] = useState<ActiveModal>('NONE');
  const [toolDrawerOpen, setToolDrawerOpen] = useState<boolean>(false);
  const [profileTab, setProfileTab] = useState<ProfileTab>('FOUNDER');
  const [pouchTab, setPouchTab] = useState<PouchTab>('ITEMS');
  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>(playerName);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [persistedCosmetics, setPersistedCosmetics] =
    useState<EquippedCosmetics>(() => {
      ensureCosmeticStorageRegistered();

      return loadEquippedCosmetics();
    });

  useEffect(() => {
    ensureCosmeticStorageRegistered();

    return subscribeEquippedCosmetics((next) => {
      setPersistedCosmetics(next);
    });
  }, []);

  const activeNameplateKey: NameplateKey | null =
    equippedNameplate !== undefined
      ? equippedNameplate
      : persistedCosmetics.nameplate;

  const iconsAtlas = null;

  useEffect(() => {
    onSheetOpenChange?.(visible && activeModal !== 'NONE');
  }, [visible, activeModal, onSheetOpenChange]);

  if (!visible) {
    return null;
  }

  const countdownLabel = formatCountdown(seasonalClock.remainingMs);
  const isFirstFreeze = seasonalClock.season === 'WINTER';
  const isPlayerMayor = governance.officeHolder === 'PLAYER';

  const playerBadgeLabel = resolvePlayerShortRoleBadge(
    isPlayerMayor,
    playerOccupation
  );

  const holderMeta = OFFICE_HOLDER_META[governance.officeHolder];
  const commandRules = getRaidCommandRules(governance.officeHolder);
  const totalArmy = getTotalWarbandCount(governance.warband);

  const liveApproval = isPlayerMayor
    ? computeProjectedApproval(governance, seasonalClock.season)
    : governance.approvalPct;

  const heldDisplay = resolveHeldToolDisplay(heldTool, pouchEntries);

  let totalPouchItems = 0;

  for (let i = 0; i < pouchEntries.length; i += 1) {
    totalPouchItems += Math.max(0, pouchEntries[i].qty);
  }

  let totalWorkPouchItems = 0;

  for (let i = 0; i < workPouchEntries.length; i += 1) {
    totalWorkPouchItems += Math.max(0, workPouchEntries[i].qty);
  }

  const showBusinessPouchTab =
    (isEmployedNonOwner && isWorkHours) || totalWorkPouchItems > 0;

  const activePouchTab: PouchTab =
    pouchTab === 'BUSINESS' && !showBusinessPouchTab ? 'ITEMS' : pouchTab;

  const businessEmployerName = workPouchEmployerLabel ?? 'Workplace';

  const pouchTabOptions: readonly { readonly key: PouchTab; readonly label: string }[] =
    showBusinessPouchTab
      ? [
          { key: 'ITEMS', label: `Items (${totalPouchItems})` },
          {
            key: 'BUSINESS',
            label:
              totalWorkPouchItems > 0
                ? `Work (${totalWorkPouchItems})`
                : 'Work',
          },
          { key: 'CRAFT', label: 'Craft' },
          { key: 'SEEDS', label: 'Seeds' },
        ]
      : [
          { key: 'ITEMS', label: `Items (${totalPouchItems})` },
          { key: 'CRAFT', label: 'Craft' },
          { key: 'SEEDS', label: 'Seeds' },
        ];

  return (
    <>
      {/* Wooden Quick-Equip Tool & Seed Drawer popped open beside the Held-Item Floater */}
      {toolDrawerOpen && (
        <View style={styles.toolDrawerWrap} pointerEvents="box-none">
          <View style={styles.toolDrawer}>
            <View style={styles.toolDrawerHeader}>
              <Text style={styles.toolDrawerTitle}>Holding Tool</Text>
              <Pressable
                onPress={() => {
                  setToolDrawerOpen(false);
                }}
                style={styles.toolDrawerClose}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.toolGrid}>
              {(
                [
                  { kind: 'HAND', icon: 'yetiHand', label: 'Hand' },
                  { kind: 'FISHING_ROD', icon: 'fishingRod', label: 'Fish' },
                  { kind: 'BROOM', icon: 'clearBroom', label: 'Clear' },
                  { kind: 'SHOVEL', icon: 'ironShovel', label: 'Shovel (Path)' },
                ] as const
              ).map((t) => {
                const active = heldTool.kind === t.kind;

                return (
                  <Pressable
                    key={t.kind}
                    onPress={() => {
                      onSelectHeldTool({ kind: t.kind });
                      setToolDrawerOpen(false);
                    }}
                    style={[
                      styles.toolChoiceBtn,
                      active && styles.toolChoiceActive,
                    ]}
                  >
                    <GameAtlasIcon
                      atlas={iconsAtlas}
                      iconKey={t.icon}
                      size={30}
                    />
                    <Text style={styles.toolChoiceText}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.toolSectionLabel}>TREES &amp; GREENHOUSE</Text>
            <View style={styles.seedChipRow}>
              <Pressable
                onPress={() => {
                  onSelectHeldTool({ kind: 'SEED', seed: 'pine' });
                  setToolDrawerOpen(false);
                }}
                style={[
                  styles.seedQuickChip,
                  heldTool.kind === 'SEED' &&
                    heldTool.seed === 'pine' &&
                    styles.toolChoiceActive,
                ]}
              >
                <GameAtlasIcon
                  atlas={iconsAtlas}
                  iconKey="seedPinecone"
                  size={24}
                />
                <Text style={styles.seedQuickText}>
                  Pine ×{getPouchQty(pouchEntries, 'seedPinecone')}
                </Text>
              </Pressable>

              {onOpenGreenhouse !== undefined && (
                <Pressable
                  onPress={() => {
                    setToolDrawerOpen(false);
                    onOpenGreenhouse();
                  }}
                  style={styles.seedQuickChip}
                >
                  <GameAtlasIcon
                    atlas={iconsAtlas}
                    iconKey="seedTurnip"
                    size={24}
                  />
                  <Text style={styles.seedQuickText}>Open Greenhouse</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      )}

      {/* Clean bottom-right floating dock: uniform Pouch-style wooden floaters */}
      <View style={styles.floatingDock} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Player Profile"
          onPress={() => {
            setToolDrawerOpen(false);
            onOpenTownHall('PROFILE');
          }}
          style={styles.dockFloater}
        >
          <View style={styles.heroPortraitClip}>
            <HeroOutfitPortrait outfit={playerOutfit} size={50} />
          </View>
          <View
            style={[
              styles.floatPill,
              !isPlayerMayor && styles.floatPillPrivateer,
            ]}
          >
            <Text
              style={[
                styles.floatPillText,
                !isPlayerMayor && styles.floatPillTextPrivateer,
              ]}
            >
              {playerBadgeLabel}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open My Pouch (${totalPouchItems} items)`}
          onPress={() => {
            setToolDrawerOpen(false);
            setActiveModal('POUCH');
          }}
          style={styles.dockFloater}
        >
          <View style={styles.pouchIconWrap}>
            <GameAtlasIcon atlas={iconsAtlas} iconKey="founderPouch" size={46} />
            <View style={styles.pouchCountBadge}>
              <Text style={styles.pouchCountBadgeText}>{totalPouchItems}</Text>
            </View>
          </View>
          <View style={styles.floatPill}>
            <Text style={styles.floatPillText} numberOfLines={1}>
              Pouch
            </Text>
          </View>
        </Pressable>

        {onStartWorking !== undefined && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Active Work Station"
            onPress={() => {
              setToolDrawerOpen(false);
              onStartWorking();
            }}
            style={styles.dockFloater}
          >
            {playerOccupation === 'priest' ? (
              <Image
                source={PRIEST_SANCTUARY_ICON_SOURCE}
                cachePolicy="memory-disk"
                contentFit="contain"
                style={{ width: 42, height: 42 }}
              />
            ) : (
              <GameAtlasIcon
                atlas={iconsAtlas}
                iconKey={resolveOccupationWorkIcon(playerOccupation)}
                size={42}
              />
            )}
            <View style={styles.floatPill}>
              <Text style={styles.floatPillText} numberOfLines={1}>
                Work
              </Text>
            </View>
          </Pressable>
        )}

        {isPlayerMayor && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scout and Raid Live Players"
            onPress={() => {
              setToolDrawerOpen(false);
              onOpenTownHall('WAR_ROOM');
            }}
            style={styles.dockFloater}
          >
            <GameAtlasIcon
              atlas={iconsAtlas}
              iconKey="raidAxesShield"
              size={42}
            />
            <View style={styles.floatPill}>
              <Text style={styles.floatPillText} numberOfLines={1}>
                Raid
              </Text>
            </View>
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch Held Tool or Seed"
          onPress={() => {
            setToolDrawerOpen((prev) => !prev);
          }}
          style={[
            styles.dockFloater,
            toolDrawerOpen && styles.dockFloaterActive,
          ]}
        >
          <GameAtlasIcon
            atlas={iconsAtlas}
            iconKey={heldDisplay.iconKey}
            size={42}
          />
          <View style={styles.floatPill}>
            <Text style={styles.floatPillText} numberOfLines={1}>
              {heldDisplay.pillLabel}
            </Text>
          </View>
        </Pressable>
      </View>

      {/* FOUNDER PROFILE OVERLAY (zero OS Modal stall, only evaluated when open) */}
      {activeModal === 'PROFILE' && (
        <View style={styles.modalBackdrop}>
          <View style={styles.profileSheet}>
            <View style={styles.profileHeader}>
              <Text style={styles.profileHeaderTitle}>Player Profile</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close profile"
                onPress={() => {
                  setActiveModal('NONE');
                }}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.tabRow}>
              <Pressable
                onPress={() => {
                  setProfileTab('FOUNDER');
                }}
                style={[
                  styles.tabPill,
                  profileTab === 'FOUNDER' && styles.tabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    profileTab === 'FOUNDER' && styles.tabPillTextActive,
                  ]}
                >
                  Player
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setProfileTab('SEASON');
                }}
                style={[
                  styles.tabPill,
                  profileTab === 'SEASON' && styles.tabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    profileTab === 'SEASON' && styles.tabPillTextActive,
                  ]}
                >
                  2h Season
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setProfileTab('STATS');
                }}
                style={[
                  styles.tabPill,
                  profileTab === 'STATS' && styles.tabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    profileTab === 'STATS' && styles.tabPillTextActive,
                  ]}
                >
                  Town Hall
                </Text>
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.profileBody}
            >
              <View style={styles.identityCard}>
                <View style={styles.profileAvatarBox}>
                  <HeroOutfitPortrait outfit={playerOutfit} size={74} />
                </View>
                <View style={styles.identityInfo}>
                  {isEditingName ? (
                    <View style={styles.renameWrap}>
                      <View style={styles.renameRow}>
                        <TextInput
                          value={nameDraft}
                          onChangeText={(next) => {
                            setRenameError(null);
                            setNameDraft(next);
                          }}
                          placeholder="Your Yeti name"
                          placeholderTextColor={WOOD_THEME.inkMuted}
                          maxLength={28}
                          autoCapitalize="words"
                          returnKeyType="done"
                          onSubmitEditing={() => {
                            const clean = nameDraft.trim().slice(0, 28);

                            if (
                              clean.length < 2 ||
                              isLegacyOrWalletUsername(clean)
                            ) {
                              setRenameError(
                                "Use a real name (not 'Founder' or a wallet address)."
                              );

                              return;
                            }

                            setRenameError(null);
                            onRenamePlayer?.(clean);
                            setIsEditingName(false);
                          }}
                          style={styles.renameInput}
                        />
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            const clean = nameDraft.trim().slice(0, 28);

                            if (
                              clean.length < 2 ||
                              isLegacyOrWalletUsername(clean)
                            ) {
                              setRenameError(
                                "Use a real name (not 'Founder' or a wallet address)."
                              );

                              return;
                            }

                            setRenameError(null);
                            onRenamePlayer?.(clean);
                            setIsEditingName(false);
                          }}
                          style={styles.renameSaveBtn}
                        >
                          <Text style={styles.renameSaveBtnText}>Save</Text>
                        </Pressable>
                      </View>
                      {renameError !== null && (
                        <Text style={styles.renameErrorText}>
                          {renameError}
                        </Text>
                      )}
                    </View>
                  ) : (
                    <View style={styles.nameHeaderRow}>
                      {activeNameplateKey !== null ? (
                        <View style={styles.nameplateSlot}>
                          <PlayerNameplateBanner
                            nameplateKey={activeNameplateKey}
                            playerName={playerName}
                            subtitle={
                              isPlayerMayor
                                ? 'Mayor & Marshal'
                                : VILLAGER_ROLE_LABEL[playerOccupation]
                            }
                            height={42}
                          />
                        </View>
                      ) : (
                        <Text style={styles.founderName} numberOfLines={1}>
                          {playerName} ·{' '}
                          {isPlayerMayor
                            ? 'Mayor & Marshal'
                            : VILLAGER_ROLE_LABEL[playerOccupation]}
                        </Text>
                      )}
                      {onRenamePlayer !== undefined && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setRenameError(null);
                            setNameDraft(playerName);
                            setIsEditingName(true);
                          }}
                          style={styles.renamePill}
                        >
                          <Text style={styles.renamePillText}>Rename</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  <Text style={styles.founderSub}>
                    {commandRules.modeLabel} · Rank #{governance.authorityRank}
                  </Text>
                  <View style={styles.coinChip}>
                    <GameAtlasIcon
                      atlas={iconsAtlas}
                      iconKey="frostCoin"
                      size={18}
                    />
                    <Text style={styles.coinChipText}>
                      {coins} Frost Coins
                    </Text>
                  </View>
                </View>
              </View>

              {profileTab === 'FOUNDER' && (
                <>
                  {onSelectPlayerOutfit !== undefined && (
                    <View style={styles.wardrobeCard}>
                      <Text style={styles.wardrobeTitle}>WARDROBE</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.wardrobeRow}
                      >
                        {HERO_OUTFIT_OPTIONS.map((opt) => {
                          const active = opt.id === playerOutfit;
                          const owned = isCosmeticOwned(opt.id);

                          if (isV3HeroOutfitKey(opt.id) && !owned) {
                            return null;
                          }

                          return (
                            <Pressable
                              key={opt.id}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => {
                                onSelectPlayerOutfit(opt.id);
                              }}
                              style={[
                                styles.wardrobeChip,
                                active && styles.wardrobeChipActive,
                              ]}
                            >
                              <HeroOutfitPortrait outfit={opt.id} size={42} />
                              <Text
                                style={[
                                  styles.wardrobeChipText,
                                  active && styles.wardrobeChipTextActive,
                                ]}
                                numberOfLines={1}
                              >
                                {opt.shortLabel}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}

                  <View style={styles.rankGrid}>
                    <View style={styles.rankCard}>
                      <Text style={styles.rankLabel}>APPROVAL</Text>
                      <Text style={styles.rankValue}>{liveApproval}%</Text>
                    </View>
                    <View style={styles.rankCard}>
                      <Text style={styles.rankLabel}>CITIZENS</Text>
                      <Text style={styles.rankValue}>{citizenCount}</Text>
                    </View>
                    <View style={styles.rankCard}>
                      <Text style={styles.rankLabel}>STRUCTURES</Text>
                      <Text style={styles.rankValue}>{buildingCount}</Text>
                    </View>
                  </View>

                  {(() => {
                    const rel = socialSnapshot?.relationships.find(
                      (r) => r.partnerAId === 'PLAYER' || r.partnerBId === 'PLAYER'
                    );

                    const partnerName =
                      rel === undefined
                        ? null
                        : rel.partnerAId === 'PLAYER'
                          ? rel.partnerBName
                          : rel.partnerAName;

                    const kids =
                      socialSnapshot?.offspring.filter(
                        (k) => k.parentAId === 'PLAYER' || k.parentBId === 'PLAYER'
                      ) ?? [];

                    return (
                      <>
                        <View style={styles.seasonCard}>
                          <Text style={styles.seasonBadge}>
                            FAITH & RELIGION
                          </Text>
                          <Text style={styles.seasonTimer}>
                            {formatReligionDisplayName(
                              religionSnapshot?.playerReligionId
                            )}
                          </Text>
                          <Text style={styles.seasonDesc}>
                            {religionSnapshot?.playerReligionId
                              ? 'Visit your Valley Altar to give offerings or change faith.'
                              : 'Visit a Valley Altar to join a fellowship or accept a Priest invitation.'}
                          </Text>
                        </View>

                        <View style={styles.seasonCard}>
                          <Text style={styles.seasonBadge}>
                            FAMILY & HOUSEHOLD
                          </Text>
                          <Text style={styles.seasonTimer}>
                            {rel === undefined
                              ? 'Single · Talk with neighbors to start dating'
                              : rel.status === 'MARRIED'
                                ? `Married to ${partnerName ?? 'Spouse'} · Joint Credit ${rel.jointCreditScore}`
                                : `Dating ${partnerName ?? 'Partner'} (Own a cottage to marry)`}
                          </Text>
                          <Text style={styles.seasonDesc}>
                            {kids.length > 0
                              ? `Offspring (${kids.length}): ${kids.map((k) => k.childName).join(', ')}`
                              : 'Offspring: None yet (Marry & own a home first)'}
                          </Text>
                        </View>
                      </>
                    );
                  })()}
                </>
              )}

              {profileTab === 'SEASON' && (
                <View style={styles.seasonCard}>
                  <Text style={styles.seasonBadge}>
                    {isFirstFreeze ? 'DEAD WINTER (ACT I)' : 'SUMMER THAW'}
                  </Text>
                  <Text style={styles.seasonTimer}>
                    {countdownLabel} until{' '}
                    {seasonalClock.nextSeason === 'SUMMER'
                      ? 'First Great Thaw'
                      : 'Next Blizzard'}
                  </Text>
                  <Text style={styles.seasonDesc}>
                    {isFirstFreeze
                      ? 'Tap the Ice-Fishing Hole, Pine Deadfall, Mushrooms, and North Ridge Ore Veins. Plant Winter-hardy Snow Turnips on cleared soil — Maize & Wheat wait for Summer.'
                      : 'The mountain pass has thawed! Maize, Wheat, Potatoes, and Alpine Pumpkins thrive across cleared valley soil.'}
                  </Text>
                </View>
              )}

              {profileTab === 'STATS' && (
                <View style={styles.seasonCard}>
                  <Text style={styles.seasonBadge}>
                    INCUMBENT: {holderMeta.name.toUpperCase()}
                  </Text>
                  <Text style={styles.seasonTimer}>
                    {governance.townTreasuryFc} FC Treasury ·{' '}
                    {governance.taxRatePct}% Tax
                  </Text>
                  <Text style={styles.seasonDesc}>
                    Warband Ready: {totalArmy}/{commandRules.maxArmyCount} Yetis
                    · Raids Won: {governance.raidsWon}
                  </Text>
                </View>
              )}

              <View style={styles.quickActionRow}>
                <Pressable
                  onPress={() => {
                    setActiveModal('NONE');
                    onOpenTownHall('POLICY');
                  }}
                  style={styles.quickBtn}
                >
                  <GameAtlasIcon
                    atlas={iconsAtlas}
                    iconKey="mayorCrown"
                    size={18}
                  />
                  <Text style={styles.quickBtnText}>Town Hall</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setActiveModal('NONE');
                    onOpenTownHall('WAR_ROOM');
                  }}
                  style={[styles.quickBtn, styles.quickBtnWar]}
                >
                  <GameAtlasIcon
                    atlas={iconsAtlas}
                    iconKey="raidAxesShield"
                    size={18}
                  />
                  <Text style={styles.quickBtnWarText}>War Room</Text>
                </Pressable>
              </View>

              <View style={styles.quickActionRow}>
                <Pressable
                  onPress={() => {
                    setActiveModal('NONE');
                    onOpenBank();
                  }}
                  style={styles.walletProfileBtn}
                >
                  <Text style={styles.walletProfileBtnText}>
                    Valley Bank & Credit
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setActiveModal('NONE');
                    onOpenWalletSettings();
                  }}
                  style={styles.walletProfileBtn}
                >
                  <Text style={styles.walletProfileBtnText}>⚙ Settings</Text>
                </Pressable>
              </View>

              {onOpenStore !== undefined && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Hearth and Crown Store"
                  onPress={() => {
                    setActiveModal('NONE');
                    onOpenStore();
                  }}
                  style={styles.storeShortcutBtn}
                >
                  <SymbolView
                    name={{
                      ios: 'bag.fill',
                      android: 'storefront',
                      web: 'storefront',
                    }}
                    tintColor={WOOD_THEME.inkPrimary}
                    size={16}
                  />
                  <Text style={styles.storeShortcutBtnText}>
                    Hearth &amp; Crown Store
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      {/* INTERACTIVE FOUNDER POUCH: ITEMS+SELL / CRAFT / SEEDS */}
      {activeModal === 'POUCH' && (
        <View style={styles.modalBackdrop}>
          <View style={styles.pouchSheet}>
            <View style={styles.pouchHeader}>
              <View style={styles.pouchTitleRow}>
                <GameAtlasIcon
                  atlas={iconsAtlas}
                  iconKey="founderPouch"
                  size={24}
                />
                <Text style={styles.pouchHeaderTitle}>My Pouch</Text>
                <View style={styles.seasonMiniPill}>
                  <Text style={styles.seasonMiniText}>
                    {totalPouchItems} {totalPouchItems === 1 ? 'Item' : 'Items'}
                  </Text>
                </View>
                <View style={styles.seasonMiniPill}>
                  <Text style={styles.seasonMiniText}>{coins} FC</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close pouch"
                onPress={() => {
                  setActiveModal('NONE');
                }}
                style={styles.pouchCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.tabRow}>
              {pouchTabOptions.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => {
                    setPouchTab(t.key);
                  }}
                  style={[
                    styles.tabPill,
                    activePouchTab === t.key && styles.tabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabPillText,
                      activePouchTab === t.key && styles.tabPillTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.pouchScrollBody}
            >
              {activePouchTab === 'BUSINESS' && (
                <>
                  <View style={styles.businessBanner}>
                    <Text style={styles.businessBannerTitle}>
                      Business Pouch · {businessEmployerName}
                    </Text>
                    <Text style={styles.businessBannerBody}>
                      Items gathered during your shift (07:00–18:00) belong to{' '}
                      {businessEmployerName}. Deposit them before 18:00 to earn
                      your full shift pay — they cannot be sold, eaten, crafted,
                      or traded.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      disabled={
                        totalWorkPouchItems === 0 ||
                        onDepositWorkPouch === undefined
                      }
                      onPress={() => {
                        onDepositWorkPouch?.();
                      }}
                      style={[
                        styles.depositAllBtn,
                        (totalWorkPouchItems === 0 ||
                          onDepositWorkPouch === undefined) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.depositAllBtnText}>
                        Deposit All at {businessEmployerName}
                      </Text>
                    </Pressable>
                  </View>

                  {workPouchEntries.length === 0 ? (
                    <Text style={styles.emptyNotice}>
                      Your Business Pouch is empty — gather timber or fish
                      during shift hours to fill it.
                    </Text>
                  ) : (
                    workPouchEntries.map((entry) => {
                      const spec = getEconomyItem(entry.itemId);

                      if (spec === null) {
                        return null;
                      }

                      return (
                        <View key={entry.itemId} style={styles.listRow}>
                          <View style={styles.itemThumb}>
                            <GameAtlasIcon
                              atlas={iconsAtlas}
                              iconKey={entry.itemId}
                              size={36}
                            />
                          </View>
                          <View style={styles.flexOne}>
                            <Text style={styles.rowTitle}>
                              {spec.name} ×{entry.qty}
                            </Text>
                            <Text style={styles.rowSub}>
                              Employer-locked · Deposit at {businessEmployerName}
                            </Text>
                          </View>
                          <View style={styles.lockedTag}>
                            <Text style={styles.lockedTagText}>Shift</Text>
                          </View>
                        </View>
                      );
                    })
                  )}
                </>
              )}

              {activePouchTab === 'ITEMS' && (
                <>
                  {pouchEntries.length === 0 ? (
                    <Text style={styles.emptyNotice}>
                      Pouch is empty — tap the Ice-Fishing Hole, Deadfall Logs,
                      or North Ridge Ore Veins to gather!
                    </Text>
                  ) : (
                    pouchEntries.map((entry) => {
                      const spec = getEconomyItem(entry.itemId);

                      if (spec === null) {
                        return null;
                      }

                      const nutrition = getMobileFoodNutrition(entry.itemId);

                      return (
                        <View key={entry.itemId} style={styles.listRow}>
                          <View style={styles.itemThumb}>
                            <GameAtlasIcon
                              atlas={iconsAtlas}
                              iconKey={entry.itemId}
                              size={36}
                            />
                          </View>
                          <View style={styles.flexOne}>
                            <Text style={styles.rowTitle}>
                              {spec.name} ×{entry.qty}
                            </Text>
                            <Text style={styles.rowSub}>
                              {nutrition !== null
                                ? `${nutrition.isRaw ? 'Raw' : 'Cooked'} · +${nutrition.hungerRestore}% Food · +${nutrition.hpRestore} HP`
                                : `Tier ${spec.tier} · Trade Bid ${getLiveItemSellPrice(entry.itemId)} FC`}
                            </Text>
                          </View>
                          {nutrition !== null && onEatItem !== undefined && (
                            <Pressable
                              onPress={() => {
                                onEatItem(entry.itemId);
                              }}
                              style={styles.eatBtn}
                            >
                              <Text style={styles.eatBtnText}>Eat</Text>
                            </Pressable>
                          )}
                          <Pressable
                            disabled={isPlayerMayor}
                            onPress={() => {
                              onSellItem(entry.itemId);
                            }}
                            style={[
                              styles.sellBtn,
                              isPlayerMayor && { opacity: 0.55 },
                            ]}
                          >
                            <Text style={styles.sellBtnText}>
                              {isPlayerMayor
                                ? 'Mayor Law'
                                : `+${getLiveItemSellPrice(entry.itemId)} FC`}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </>
              )}

              {activePouchTab === 'CRAFT' &&
                CRAFT_RECIPES.map((recipe) => {
                  const craftable = canCraftRecipe(pouchEntries, recipe);
                  const outSpec = getEconomyItem(recipe.outputItemId);

                  const ingSummary = recipe.ingredients
                    .map((ing) => {
                      const s = getEconomyItem(ing.itemId);
                      const have = getPouchQty(pouchEntries, ing.itemId);

                      return `${have}/${ing.qty} ${s !== null ? s.name : ing.itemId}`;
                    })
                    .join(' · ');

                  return (
                    <View key={recipe.id} style={styles.listRow}>
                      <View style={styles.itemThumb}>
                        <GameAtlasIcon
                          atlas={iconsAtlas}
                          iconKey={recipe.outputItemId}
                          size={36}
                        />
                      </View>
                      <View style={styles.flexOne}>
                        <Text style={styles.rowTitle}>
                          {recipe.name} ×{recipe.outputQty}
                        </Text>
                        <Text style={styles.rowSub}>{ingSummary}</Text>
                        <Text style={styles.rowStation}>
                          {recipe.stationLabel}
                          {outSpec !== null
                            ? ` · Sells ${getLiveItemSellPrice(outSpec.id)} FC`
                            : ''}
                        </Text>
                      </View>
                      <Pressable
                        disabled={!craftable}
                        onPress={() => {
                          onCraftRecipe(recipe.id);
                        }}
                        style={[
                          styles.craftBtn,
                          !craftable && styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.craftBtnText}>Craft</Text>
                      </Pressable>
                    </View>
                  );
                })}

              {activePouchTab === 'SEEDS' && (
                <>
                  <Text style={styles.seedBanner}>
                    Tap the Sun Glass Greenhouse in your valley to grow any of
                    the 9 crops year-round — or equip Pine Sapling for timber.
                  </Text>
                  {SEED_OPTIONS.map((opt) => {
                    const spec = getEconomyItem(opt.seedItemId);
                    const qty = getPouchQty(pouchEntries, opt.seedItemId);

                    const buyPrice =
                      spec !== null ? getLiveItemBuyPrice(opt.seedItemId) : 5;

                    const isPine = opt.seedKey === 'pine';

                    const isSelected =
                      isPine &&
                      heldTool.kind === 'SEED' &&
                      heldTool.seed === 'pine';

                    return (
                      <View
                        key={opt.seedKey}
                        style={[
                          styles.listRow,
                          isSelected && styles.seedRowSelected,
                        ]}
                      >
                        <View style={styles.itemThumb}>
                          <GameAtlasIcon
                            atlas={iconsAtlas}
                            iconKey={opt.seedItemId}
                            size={36}
                          />
                        </View>
                        <View style={styles.flexOne}>
                          <Text style={styles.rowTitle}>
                            {opt.label} ({qty} owned)
                          </Text>
                          <Text style={styles.rowSub}>
                            {isPine
                              ? opt.hint
                              : 'Grows year-round inside the Sun Glass Greenhouse'}
                          </Text>
                        </View>
                        <View style={styles.seedActionCol}>
                          <Pressable
                            onPress={() => {
                              if (isPine) {
                                onSelectHeldTool({
                                  kind: 'SEED',
                                  seed: 'pine',
                                });
                                setActiveModal('NONE');
                              } else {
                                setActiveModal('NONE');
                                onOpenGreenhouse?.();
                              }
                            }}
                            style={[
                              styles.selectSeedBtn,
                              isSelected && styles.selectSeedBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.selectSeedText,
                                isSelected && styles.selectSeedTextActive,
                              ]}
                            >
                              {isPine
                                ? isSelected
                                  ? 'Holding'
                                  : 'Hold'
                                : 'Farm'}
                            </Text>
                          </Pressable>
                          <Pressable
                            disabled={coins < buyPrice}
                            onPress={() => {
                              onBuySeed(opt.seedItemId);
                            }}
                            style={[
                              styles.buySeedBtn,
                              coins < buyPrice && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.buySeedText}>
                              Buy {buyPrice} FC
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      )}
    </>
  );
});

const styles = StyleSheet.create({
  floatingDock: {
    position: 'absolute',
    right: 14,
    bottom: 20,
    alignItems: 'center',
    gap: 12,
  },
  dockFloater: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.dockBorder,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.38,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  dockFloaterActive: {
    borderColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2.5,
  },
  toolDrawerWrap: {
    position: 'absolute',
    right: 84,
    bottom: 20,
    left: 14,
    alignItems: 'flex-end',
  },
  toolDrawer: {
    width: '100%',
    maxWidth: 276,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 12,
    gap: 8,
    shadowColor: '#2E1A0B',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  toolDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolDrawerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '800',
  },
  toolDrawerClose: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolChoiceBtn: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  toolChoiceActive: {
    borderColor: WOOD_THEME.sheetInnerBorder,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  toolChoiceText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 1,
  },
  toolSectionLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  seedChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  seedQuickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  seedQuickText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  heroPortraitClip: {
    width: 52,
    height: 52,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatPill: {
    position: 'absolute',
    bottom: -7,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 999,
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.inkPrimary,
  },
  floatPillPrivateer: {
    backgroundColor: WOOD_THEME.ctaDangerBg,
  },
  floatPillText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10,
    fontWeight: '900',
  },
  floatPillTextPrivateer: {
    color: '#FFFFFF',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 43,
    backgroundColor: WOOD_THEME.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 24,
  },
  profileSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: '#F5ECD8',
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#8B5A2B',
    padding: 16,
    gap: 12,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileHeaderTitle: {
    color: '#4A2C14',
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#8B4513',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: '#E7D8BA',
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1.5,
    borderColor: '#C5923E',
  },
  tabPillText: {
    color: '#7A5434',
    fontSize: 11.5,
    fontWeight: '700',
  },
  tabPillTextActive: {
    color: '#3F230D',
  },
  profileBody: {
    gap: 12,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF9EC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DEC9A4',
  },
  profileAvatarBox: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetInnerBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  nameHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  renamePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  renamePillText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '800',
  },
  renameWrap: {
    gap: 4,
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  renameErrorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 10.5,
    fontWeight: '700',
  },
  renameInput: {
    flex: 1,
    minHeight: 32,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  renameSaveBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  renameSaveBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  founderName: {
    flex: 1,
    color: '#2E1A0B',
    fontSize: 15,
    fontWeight: '800',
  },
  founderSub: {
    color: '#7C5836',
    fontSize: 12,
    fontWeight: '600',
  },
  coinChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#EAB308',
  },
  coinChipText: {
    color: '#78350F',
    fontSize: 12,
    fontWeight: '700',
  },
  rankGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  wardrobeCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 7,
  },
  wardrobeTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  wardrobeRow: {
    flexDirection: 'row',
    gap: 7,
  },
  wardrobeChip: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 11,
    paddingVertical: 5,
    paddingHorizontal: 4,
    gap: 2,
  },
  wardrobeChipActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  wardrobeChipText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  wardrobeChipTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  rankCard: {
    flex: 1,
    backgroundColor: '#FFF9EC',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#DEC9A4',
  },
  rankLabel: {
    color: '#8C6746',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  rankValue: {
    color: '#2E1A0B',
    fontSize: 17,
    fontWeight: '800',
  },
  seasonCard: {
    backgroundColor: '#FFF9EC',
    borderRadius: 14,
    padding: 13,
    gap: 5,
    borderWidth: 1,
    borderColor: '#DEC9A4',
  },
  seasonBadge: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  seasonTimer: {
    color: '#2E1A0B',
    fontSize: 16,
    fontWeight: '800',
  },
  seasonDesc: {
    color: '#644428',
    fontSize: 12.5,
    lineHeight: 18,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 12,
    paddingVertical: 11,
  },
  quickBtnWar: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderColor: WOOD_THEME.sheetBorder,
  },
  quickBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  quickBtnWarText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '800',
  },
  pouchSheet: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '86%',
    backgroundColor: '#F5ECD8',
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#8B5A2B',
    padding: 15,
    gap: 10,
  },
  pouchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pouchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pouchHeaderTitle: {
    color: '#4A2C14',
    fontSize: 17,
    fontWeight: '800',
  },
  seasonMiniPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#EAB308',
  },
  seasonMiniText: {
    color: '#78350F',
    fontSize: 11,
    fontWeight: '800',
  },
  pouchCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#8B4513',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pouchScrollBody: {
    gap: 8,
    paddingBottom: 6,
  },
  emptyNotice: {
    color: '#7A5434',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF9EC',
    borderRadius: 14,
    padding: 9,
    borderWidth: 1,
    borderColor: '#DEC9A4',
  },
  seedRowSelected: {
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderWidth: 2,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F3E8D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: '#2E1A0B',
    fontSize: 13.5,
    fontWeight: '800',
  },
  rowSub: {
    color: '#7C5836',
    fontSize: 11,
    fontWeight: '600',
  },
  rowStation: {
    color: WOOD_THEME.sheetBorder,
    fontSize: 10.5,
    fontWeight: '700',
  },
  sellBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sellBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  eatBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  eatBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  craftBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  craftBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  seedBanner: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '700',
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    padding: 9,
  },
  seedActionCol: {
    gap: 5,
    alignItems: 'flex-end',
  },
  selectSeedBtn: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectSeedBtnActive: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  selectSeedText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  selectSeedTextActive: {
    color: WOOD_THEME.inkOnDark,
  },
  buySeedBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  buySeedText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  walletProfileBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  walletProfileBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  storeShortcutBtn: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  storeShortcutBtnText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 12.5,
    fontWeight: '900',
  },
  pouchIconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pouchCountBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBg,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pouchCountBadgeText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  businessBanner: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  businessBannerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '900',
  },
  businessBannerBody: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  depositAllBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  depositAllBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
  },
  lockedTag: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  lockedTagText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '800',
  },
  nameplateSlot: {
    flex: 1,
    minWidth: 0,
  },
});
