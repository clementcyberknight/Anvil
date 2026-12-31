import {
  getV3AssetUrl,
  type V3AssetId,
} from '@/constants/v3-asset-manifest';

export type AchievementCategory =
  | 'Builder'
  | 'Raider'
  | 'Politics'
  | 'Trade'
  | 'Survival'
  | 'Special';

export const ACHIEVEMENT_CATEGORIES: readonly ('All' | AchievementCategory)[] = [
  'All',
  'Builder',
  'Raider',
  'Politics',
  'Trade',
  'Survival',
  'Special',
] as const;

export interface AchievementBadgeSeed {
  readonly achievementId: string;
  readonly assetId: V3AssetId;
  readonly title: string;
  readonly description: string;
  readonly category: AchievementCategory;
  readonly targetProgress: number;
  readonly voucherRewardMist: bigint;
  readonly imageUrl: string;
}

export const ANVIL_ACHIEVEMENT_CATALOG: readonly AchievementBadgeSeed[] = [
  {
    achievementId: '01_apprentice_mason',
    assetId: '01_apprentice_mason',
    title: 'Apprentice Mason',
    description: 'Construct your first 3 buildings in Frostpeak Valley.',
    category: 'Builder',
    targetProgress: 3,
    voucherRewardMist: 50_000_000n,
    imageUrl: getV3AssetUrl('01_apprentice_mason', 'thumbnail'),
  },
  {
    achievementId: '02_master_builder',
    assetId: '02_master_builder',
    title: 'Master Builder',
    description: 'Upgrade 10 structures across your growing settlement.',
    category: 'Builder',
    targetProgress: 10,
    voucherRewardMist: 150_000_000n,
    imageUrl: getV3AssetUrl('02_master_builder', 'thumbnail'),
  },
  {
    achievementId: '03_valley_architect',
    assetId: '03_valley_architect',
    title: 'Valley Architect',
    description: 'Reach full district expansion with 25 completed buildings.',
    category: 'Builder',
    targetProgress: 25,
    voucherRewardMist: 300_000_000n,
    imageUrl: getV3AssetUrl('03_valley_architect', 'thumbnail'),
  },
  {
    achievementId: '04_first_raid_victory',
    assetId: '04_first_raid_victory',
    title: 'First Raid Victory',
    description: 'Win your first raid against a rival Frostpeak town.',
    category: 'Raider',
    targetProgress: 1,
    voucherRewardMist: 75_000_000n,
    imageUrl: getV3AssetUrl('04_first_raid_victory', 'thumbnail'),
  },
  {
    achievementId: '05_hall_breaker',
    assetId: '05_hall_breaker',
    title: 'Hall Breaker',
    description: 'Breach 5 rival Town Halls during live raids.',
    category: 'Raider',
    targetProgress: 5,
    voucherRewardMist: 200_000_000n,
    imageUrl: getV3AssetUrl('05_hall_breaker', 'thumbnail'),
  },
  {
    achievementId: '06_warbringer',
    assetId: '06_warbringer',
    title: 'Warbringer',
    description: 'Claim 25 victorious raids across a single season.',
    category: 'Raider',
    targetProgress: 25,
    voucherRewardMist: 400_000_000n,
    imageUrl: getV3AssetUrl('06_warbringer', 'thumbnail'),
  },
  {
    achievementId: '07_campaigner',
    assetId: '07_campaigner',
    title: 'Campaigner',
    description: 'Deliver a speech or host a rally in an active election.',
    category: 'Politics',
    targetProgress: 1,
    voucherRewardMist: 50_000_000n,
    imageUrl: getV3AssetUrl('07_campaigner', 'thumbnail'),
  },
  {
    achievementId: '08_mayor_of_frostpeak',
    assetId: '08_mayor_of_frostpeak',
    title: 'Mayor of Frostpeak',
    description: 'Win a contested Summer election and hold the Seal.',
    category: 'Politics',
    targetProgress: 1,
    voucherRewardMist: 250_000_000n,
    imageUrl: getV3AssetUrl('08_mayor_of_frostpeak', 'thumbnail'),
  },
  {
    achievementId: '09_voice_of_the_valley',
    assetId: '09_voice_of_the_valley',
    title: 'Voice of the Valley',
    description: 'Maintain 80%+ citizen approval through a Winter cycle.',
    category: 'Politics',
    targetProgress: 80,
    voucherRewardMist: 300_000_000n,
    imageUrl: getV3AssetUrl('09_voice_of_the_valley', 'thumbnail'),
  },
  {
    achievementId: '10_market_trader',
    assetId: '10_market_trader',
    title: 'Market Trader',
    description: 'Complete 5 trades through the escrowed order book.',
    category: 'Trade',
    targetProgress: 5,
    voucherRewardMist: 50_000_000n,
    imageUrl: getV3AssetUrl('10_market_trader', 'thumbnail'),
  },
  {
    achievementId: '11_caravan_master',
    assetId: '11_caravan_master',
    title: 'Caravan Master',
    description: 'Bridge 50 commodity units to or from Sui Testnet.',
    category: 'Trade',
    targetProgress: 50,
    voucherRewardMist: 150_000_000n,
    imageUrl: getV3AssetUrl('11_caravan_master', 'thumbnail'),
  },
  {
    achievementId: '12_exchange_magnate',
    assetId: '12_exchange_magnate',
    title: 'Exchange Magnate',
    description: 'Reach 250 filled commodity orders on Frostpeak Exchange.',
    category: 'Trade',
    targetProgress: 250,
    voucherRewardMist: 350_000_000n,
    imageUrl: getV3AssetUrl('12_exchange_magnate', 'thumbnail'),
  },
  {
    achievementId: '13_frost_survivor',
    assetId: '13_frost_survivor',
    title: 'Frost Survivor',
    description: 'Survive a full Winter freeze without being downed.',
    category: 'Survival',
    targetProgress: 1,
    voucherRewardMist: 100_000_000n,
    imageUrl: getV3AssetUrl('13_frost_survivor', 'thumbnail'),
  },
  {
    achievementId: '14_deep_delver',
    assetId: '14_deep_delver',
    title: 'Deep Delver',
    description: 'Complete 15 mining expeditions in the Frostpeak caverns.',
    category: 'Survival',
    targetProgress: 15,
    voucherRewardMist: 125_000_000n,
    imageUrl: getV3AssetUrl('14_deep_delver', 'thumbnail'),
  },
  {
    achievementId: '15_master_angler',
    assetId: '15_master_angler',
    title: 'Master Angler',
    description: 'Reel in 30 Lake Trout from the frozen valley pond.',
    category: 'Survival',
    targetProgress: 30,
    voucherRewardMist: 100_000_000n,
    imageUrl: getV3AssetUrl('15_master_angler', 'thumbnail'),
  },
  {
    achievementId: '16_first_settler',
    assetId: '16_first_settler',
    title: 'First Settler',
    description: 'Establish your founding hearth on Frostpeak Testnet.',
    category: 'Special',
    targetProgress: 1,
    voucherRewardMist: 50_000_000n,
    imageUrl: getV3AssetUrl('16_first_settler', 'thumbnail'),
  },
  {
    achievementId: '17_heirloom_collector',
    assetId: '17_heirloom_collector',
    title: 'Heirloom Collector',
    description: 'Hold 3 perpetual Anvil collectible NFTs in your wallet.',
    category: 'Special',
    targetProgress: 3,
    voucherRewardMist: 250_000_000n,
    imageUrl: getV3AssetUrl('17_heirloom_collector', 'thumbnail'),
  },
  {
    achievementId: '18_season_champion',
    assetId: '18_season_champion',
    title: 'Season Champion',
    description: 'Finish a seasonal cycle in the top tier of Frostpeak mayors.',
    category: 'Special',
    targetProgress: 1,
    voucherRewardMist: 500_000_000n,
    imageUrl: getV3AssetUrl('18_season_champion', 'thumbnail'),
  },
] as const;

export type CollectibleSeries = 'Founders' | 'Anvil Heirlooms Series 1';

export type CollectibleKind = 'Building Skin' | 'Hero Outfit' | 'Nameplate';

export interface CollectibleCatalogSeed {
  readonly assetKey: V3AssetId;
  readonly name: string;
  readonly series: CollectibleSeries;
  readonly kind: CollectibleKind;
  readonly referencePriceMist: bigint;
  readonly buybackEligible: boolean;
  readonly cardImageUrl: string;
}

export const ANVIL_COLLECTIBLE_CATALOG: readonly CollectibleCatalogSeed[] = [
  {
    assetKey: 'golden_bear_town_hall',
    name: 'Golden Bear Town Hall',
    series: 'Founders',
    kind: 'Building Skin',
    referencePriceMist: 2_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('golden_bear_town_hall', 'thumbnail'),
  },
  {
    assetKey: 'golden_watchtower',
    name: 'Golden Watchtower',
    series: 'Founders',
    kind: 'Building Skin',
    referencePriceMist: 2_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('golden_watchtower', 'thumbnail'),
  },
  {
    assetKey: 'golden_sovereign_outfit',
    name: 'Golden Sovereign Yeti Outfit',
    series: 'Founders',
    kind: 'Hero Outfit',
    referencePriceMist: 2_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('golden_sovereign_outfit', 'thumbnail'),
  },
  {
    assetKey: 'vip_gold_nameplate',
    name: 'VIP Gold Nameplate',
    series: 'Founders',
    kind: 'Nameplate',
    referencePriceMist: 2_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('vip_gold_nameplate', 'thumbnail'),
  },
  {
    assetKey: 'froststone_town_hall',
    name: 'Froststone Town Hall',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Building Skin',
    referencePriceMist: 3_000_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('froststone_town_hall', 'thumbnail'),
  },
  {
    assetKey: 'great_pine_lodge',
    name: 'Great Pine Lodge',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Building Skin',
    referencePriceMist: 2_200_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('great_pine_lodge', 'thumbnail'),
  },
  {
    assetKey: 'aurora_spire',
    name: 'Aurora Spire',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Building Skin',
    referencePriceMist: 2_800_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('aurora_spire', 'thumbnail'),
  },
  {
    assetKey: 'pine_crown_watchtower',
    name: 'Pine Crown Watchtower',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Building Skin',
    referencePriceMist: 1_800_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('pine_crown_watchtower', 'thumbnail'),
  },
  {
    assetKey: 'frost_ranger_outfit',
    name: 'Frost Ranger Outfit',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Hero Outfit',
    referencePriceMist: 1_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('frost_ranger_outfit', 'thumbnail'),
  },
  {
    assetKey: 'hearth_keeper_outfit',
    name: 'Hearth Keeper Outfit',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Hero Outfit',
    referencePriceMist: 1_500_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('hearth_keeper_outfit', 'thumbnail'),
  },
  {
    assetKey: 'ice_delver_outfit',
    name: 'Ice Delver Outfit',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Hero Outfit',
    referencePriceMist: 1_600_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('ice_delver_outfit', 'thumbnail'),
  },
  {
    assetKey: 'alpine_councillor_outfit',
    name: 'Alpine Councillor Outfit',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Hero Outfit',
    referencePriceMist: 1_800_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('alpine_councillor_outfit', 'thumbnail'),
  },
  {
    assetKey: 'hearthlight_nameplate',
    name: 'Hearthlight Nameplate',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Nameplate',
    referencePriceMist: 800_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('hearthlight_nameplate', 'thumbnail'),
  },
  {
    assetKey: 'frostpine_nameplate',
    name: 'Frostpine Nameplate',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Nameplate',
    referencePriceMist: 800_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('frostpine_nameplate', 'thumbnail'),
  },
  {
    assetKey: 'aurora_nameplate',
    name: 'Aurora Nameplate',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Nameplate',
    referencePriceMist: 1_000_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('aurora_nameplate', 'thumbnail'),
  },
  {
    assetKey: 'old_guard_nameplate',
    name: 'Old Guard Nameplate',
    series: 'Anvil Heirlooms Series 1',
    kind: 'Nameplate',
    referencePriceMist: 1_000_000_000n,
    buybackEligible: true,
    cardImageUrl: getV3AssetUrl('old_guard_nameplate', 'thumbnail'),
  },
] as const;

export interface CommodityDisplayMeta {
  readonly symbol: string;
  readonly name: string;
  readonly unitLabel: string;
  readonly iconUrl: string;
}

export const ANVIL_COMMODITY_DISPLAY: readonly CommodityDisplayMeta[] = [
  {
    symbol: 'TROUT',
    name: 'Frostpeak Lake Trout',
    unitLabel: '1:1 Lake Trout',
    iconUrl: getV3AssetUrl('token_lake_trout', 'icon'),
  },
  {
    symbol: 'WOOD',
    name: 'Frostpeak Firewood',
    unitLabel: '1:1 Firewood',
    iconUrl: getV3AssetUrl('token_firewood', 'icon'),
  },
  {
    symbol: 'STONE',
    name: 'Frostpeak Stone',
    unitLabel: '1:1 Stone',
    iconUrl: getV3AssetUrl('token_stone', 'icon'),
  },
  {
    symbol: 'IRON',
    name: 'Frostpeak Iron Ore',
    unitLabel: '1:1 Iron Ore',
    iconUrl: getV3AssetUrl('token_iron_ore', 'icon'),
  },
  {
    symbol: 'WHEAT',
    name: 'Frostpeak Wheat',
    unitLabel: '1:1 Wheat',
    iconUrl: getV3AssetUrl('token_wheat', 'icon'),
  },
] as const;

export const TREASURY_EMBLEM_URLS = {
  feeVault: getV3AssetUrl('emblem_fee_vault', 'icon'),
  treasuryLiquidityPool: getV3AssetUrl('emblem_treasury_liquidity_pool', 'icon'),
  rewardPool: getV3AssetUrl('emblem_reward_pool', 'icon'),
  rewardVoucher: getV3AssetUrl('reward_voucher', 'thumbnail'),
} as const;
