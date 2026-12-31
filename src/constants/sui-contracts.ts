// Auto-generated from contracts/deployments/testnet.json (zero secrets).

export type AnvilSuiNetwork = 'testnet';

export type AnvilSkuKindCode = 0 | 1 | 2 | 3 | 4;

export type AnvilDeepBookPoolKey = 'SUI_DBUSDC' | 'DEEP_SUI' | 'DEEP_DBUSDC';

export interface AnvilDeepBookPoolDefinition {
  readonly poolKey: AnvilDeepBookPoolKey;
  readonly poolId: string;
  readonly baseSymbol: 'SUI' | 'DEEP';
  readonly quoteSymbol: 'SUI' | 'DBUSDC';
  readonly baseCoinType: string;
  readonly quoteCoinType: string;
  readonly baseDecimals: number;
  readonly quoteDecimals: number;
}

export interface AnvilCommodityBridgeRef {
  readonly symbol: string;
  readonly coinType: string;
  readonly bridgeObjectId: string;
  readonly currencyObjectId: string;
}

export interface AnvilSkuSeed {
  readonly skuId: string;
  readonly title: string;
  readonly priceMist: bigint;
  readonly priceSui: string;
  readonly kind: AnvilSkuKindCode;
  readonly active: boolean;
  readonly buybackEligible: boolean;
  readonly durationMs: number;
  readonly assetKey: string;
  readonly editionCap: number;
}

export const ANVIL_SUI_NETWORK = 'testnet' as const satisfies AnvilSuiNetwork;

const DEFAULT_SUI_RPC_URL = 'https://fullnode.testnet.sui.io:443';

const DEFAULT_SUI_GRAPHQL_URL = 'https://graphql.testnet.sui.io/graphql';

function resolveHttpsEnvUrl(
  raw: string | undefined,
  fallback: string
): string {
  if (!raw) {
    return fallback;
  }

  const trimmed = raw.trim();

  if (trimmed.startsWith('https://') && trimmed.length > 'https://'.length) {
    return trimmed;
  }

  return fallback;
}

export const ANVIL_SUI_RPC_URL: string = resolveHttpsEnvUrl(
  process.env.EXPO_PUBLIC_SUI_RPC_URL,
  DEFAULT_SUI_RPC_URL
);

export const ANVIL_SUI_GRAPHQL_URL: string = resolveHttpsEnvUrl(
  process.env.EXPO_PUBLIC_SUI_GRAPHQL_URL,
  DEFAULT_SUI_GRAPHQL_URL
);

export const ANVIL_SUI_EXPLORER_TX_URL = 'https://suiscan.xyz/testnet/tx/' as const;

export const ANVIL_SUI_EXPLORER_OBJECT_URL = 'https://suiscan.xyz/testnet/object/' as const;

export const ANVIL_PACKAGE_ID =
  '0xb22078fe11ee6a05809c50931b4d4eb5abdbbba31e65f093c26e8352e40f7f58' as const;

export const ANVIL_CONTRACT_OBJECTS = {
  network: ANVIL_SUI_NETWORK,
  packageId: ANVIL_PACKAGE_ID,
  upgradeCapId: '0x9cdd881c0232edbe9dca931e12160ce1bb7a97769e485d07149b4685b581a94f',
  deployerAddress: '0x00f2fa01e6eae1c815cf3f190bdfe74bbbdc05f2630704c2feee1c33f56c8f31',
  catalogVersion: 25,
  feeScheduleId: '0x8449ab73f149347427e2f238091206f4aea96034c6b7758be9450b98f16fde99',
  feeVaultId: '0x4fbb19bf2a254114572ef291917f17948071867ad6cde063f1bd7f9af72e0647',
  treasuryPoolId: '0xbf0f0d8f5c225cad2b0aa52b8207145590b3d92949935e2d734fdae160b9be23',
  inventoryVaultId: '0xdccd100988c5406c0de51cdf93e9556923721a6867a1ca1087aae72dd44a3a79',
  storeCatalogId: '0x001cdac083e15fb330a5c1657d1e7d081943cd387e78ed862665b2a7f69d1e9b',
  storeStateId: '0xef6ad7fab334a288c43ce030ebe177a3cc3493e21294998348b858d7ed91452d',
  buybackConfigId: '0x1f54d21b8d52445061e8686b57ece536276134ff2fe3a53153a27e0f08f9c380',
  rewardPoolId: '0x71852baadc56a6ec3358f69f38ed8483a114952d2150638ff1136efdf8a45b50',
  transferPolicyId: '0x2fef88091217ce5bb472dd40105566f4808122529e760b03625f30c4bc33e4b6',
  collectibleDisplayId: '0x888dd3e699e740c8fca374469f65418bd816a2ebdf81e2f1aef8c3b4dea035c2',
  passDisplayId: '0xf24ff907ea2f5fd20a845bed6dbb84bd946a2e5c91f5ca206f2685f9226142bb',
  clockObjectId: '0x6',
} as const;

export const ANVIL_MOVE_TYPES = {
  collectible: `${ANVIL_PACKAGE_ID}::anvil_collectible::AnvilCollectible`,
  pass: `${ANVIL_PACKAGE_ID}::anvil_pass::AnvilPass`,
  achievementBadge: `${ANVIL_PACKAGE_ID}::anvil_achievements::AchievementBadge`,
  rewardVoucher: `${ANVIL_PACKAGE_ID}::anvil_achievements::RewardVoucher`,
  purchaseEvent: `${ANVIL_PACKAGE_ID}::anvil_store::PurchaseEvent`,
  bundleCollectibleMintedEvent: `${ANVIL_PACKAGE_ID}::anvil_store::BundleCollectibleMintedEvent`,
  buybackEvent: `${ANVIL_PACKAGE_ID}::anvil_buyback::BuybackEvent`,
  feeCollectedEvent: `${ANVIL_PACKAGE_ID}::anvil_fees::FeeCollectedEvent`,
  feeWithdrawnEvent: `${ANVIL_PACKAGE_ID}::anvil_fees::FeeWithdrawnEvent`,
  treasuryDepositEvent: `${ANVIL_PACKAGE_ID}::anvil_treasury::TreasuryDepositEvent`,
  treasuryWithdrawEvent: `${ANVIL_PACKAGE_ID}::anvil_treasury::TreasuryWithdrawEvent`,
  commodityDepositMintEvent: `${ANVIL_PACKAGE_ID}::anvil_commodity::CommodityDepositMintEvent`,
  commodityWithdrawBurnEvent: `${ANVIL_PACKAGE_ID}::anvil_commodity::CommodityWithdrawBurnEvent`,
  rewardClaimedEvent: `${ANVIL_PACKAGE_ID}::anvil_achievements::RewardClaimedEvent`,
  voucherRedeemedEvent: `${ANVIL_PACKAGE_ID}::anvil_achievements::VoucherRedeemedEvent`,
  kioskMarketSaleEvent: `${ANVIL_PACKAGE_ID}::anvil_kiosk_market::KioskMarketSaleEvent`,
  marketRouterFeeEvent: `${ANVIL_PACKAGE_ID}::anvil_market_router::MarketRouterFeeEvent`,
  orderWrapperFeeEvent: `${ANVIL_PACKAGE_ID}::anvil_order_wrapper::OrderWrapperFeeEvent`,
} as const;

export const ANVIL_FEE_DEFAULTS = {
  bpsDenominator: 10_000,
  storeFeeBps: 1_500,
  buybackRateBps: 2_000,
  buybackFeeBps: 1_000,
  marketSwapFeeBps: 100,
  orderWrapperFeeBps: 50,
  kioskPlatformFeeBps: 500,
  kioskRoyaltyBps: 500,
  bridgeDepositFeeBps: 25,
  bridgeWithdrawFeeBps: 50,
} as const;

const DEEPBOOK_TESTNET_SUI_COIN_TYPE =
  '0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI' as const;

const DEEPBOOK_TESTNET_DEEP_COIN_TYPE =
  '0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP' as const;

const DEEPBOOK_TESTNET_DBUSDC_COIN_TYPE =
  '0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDC::DBUSDC' as const;

const DEEPBOOK_TESTNET_ORIGINAL_PACKAGE_ID =
  '0xfb28c4cbc6865bd1c897d26aecbe1f8792d1509a20ffec692c800660cbec6982' as const;

export const ANVIL_DEEPBOOK_TESTNET = {
  packageId:
    '0x4b1c2a827983d8fa73f6dc366cfab23636ae52e81e499d8724b71408fe6a00a4',
  originalPackageId: DEEPBOOK_TESTNET_ORIGINAL_PACKAGE_ID,
  balanceManagerType: `${DEEPBOOK_TESTNET_ORIGINAL_PACKAGE_ID}::balance_manager::BalanceManager`,
  suiCoinType: DEEPBOOK_TESTNET_SUI_COIN_TYPE,
  deepCoinType: DEEPBOOK_TESTNET_DEEP_COIN_TYPE,
  dbusdcCoinType: DEEPBOOK_TESTNET_DBUSDC_COIN_TYPE,
  floatScalar: 1_000_000_000n,
  pools: {
    SUI_DBUSDC: {
      poolKey: 'SUI_DBUSDC',
      poolId:
        '0x1c19362ca52b8ffd7a33cee805a67d40f31e6ba303753fd3a4cfdfacea7163a5',
      baseSymbol: 'SUI',
      quoteSymbol: 'DBUSDC',
      baseCoinType: DEEPBOOK_TESTNET_SUI_COIN_TYPE,
      quoteCoinType: DEEPBOOK_TESTNET_DBUSDC_COIN_TYPE,
      baseDecimals: 9,
      quoteDecimals: 6,
    },
    DEEP_SUI: {
      poolKey: 'DEEP_SUI',
      poolId:
        '0x48c95963e9eac37a316b7ae04a0deb761bcdcc2b67912374d6036e7f0e9bae9f',
      baseSymbol: 'DEEP',
      quoteSymbol: 'SUI',
      baseCoinType: DEEPBOOK_TESTNET_DEEP_COIN_TYPE,
      quoteCoinType: DEEPBOOK_TESTNET_SUI_COIN_TYPE,
      baseDecimals: 6,
      quoteDecimals: 9,
    },
    DEEP_DBUSDC: {
      poolKey: 'DEEP_DBUSDC',
      poolId:
        '0xe86b991f8632217505fd859445f9803967ac84a9d4a1219065bf191fcb74b622',
      baseSymbol: 'DEEP',
      quoteSymbol: 'DBUSDC',
      baseCoinType: DEEPBOOK_TESTNET_DEEP_COIN_TYPE,
      quoteCoinType: DEEPBOOK_TESTNET_DBUSDC_COIN_TYPE,
      baseDecimals: 6,
      quoteDecimals: 6,
    },
  } satisfies { readonly [K in AnvilDeepBookPoolKey]: AnvilDeepBookPoolDefinition },
} as const;

export const ANVIL_COMMODITY_BRIDGES: readonly AnvilCommodityBridgeRef[] = [
  {
    symbol: 'TROUT',
    coinType: `${ANVIL_PACKAGE_ID}::anvil_commodity::LAKE_TROUT`,
    bridgeObjectId: '0xce9ed84cd28084f03c7464c31bfe0cbd523e89bd7d68426c884e5711f1daa390',
    currencyObjectId: '0xc4d2f7a158ea49c885c0499365240566ed9558933d212c80554a54bf6cdd45d9',
  },
  {
    symbol: 'WOOD',
    coinType: `${ANVIL_PACKAGE_ID}::anvil_commodity::FIREWOOD`,
    bridgeObjectId: '0x5e59bb1bf73f11fc260760acb48a3bd75512ffaaba6fce4bc2e1a7917a8ed6bb',
    currencyObjectId: '0x89e6458542a5549b05954e08a5f6db1e9ec4343b5015a27bf5245c15c6632e5d',
  },
  {
    symbol: 'STONE',
    coinType: `${ANVIL_PACKAGE_ID}::anvil_commodity::STONE`,
    bridgeObjectId: '0xa6f325624eb527e4546693be67bcc1f5a683e05b2433947548f3801e1b7ce92b',
    currencyObjectId: '0x120eebcecdb08d4709db0a339f615f3a35547c757c482045ee7767e0976bb99c',
  },
  {
    symbol: 'IRON',
    coinType: `${ANVIL_PACKAGE_ID}::anvil_commodity::IRON_ORE`,
    bridgeObjectId: '0x70b477f4a800a6636f965506afba5d2a270c97f75555b5efa2f01c2c36cff3b6',
    currencyObjectId: '0xa6dc64b917e3eb442fde7e4221ee9c6c477ae71af92c683cdb12f3fda78b8c7e',
  },
  {
    symbol: 'WHEAT',
    coinType: `${ANVIL_PACKAGE_ID}::anvil_commodity::WHEAT`,
    bridgeObjectId: '0xc2aea5008876bd2facbc3456e8d9b3567270ef5aa2757e769b73fb23415adac0',
    currencyObjectId: '0xbf6d6ca826541b7a78a143b4a2415afbe05dceb2a01e018ca7a62e25494acca0',
  },
];

export const ANVIL_INITIAL_SKUS: readonly AnvilSkuSeed[] = [
  {
    skuId: 'hearth_stew_pack',
    title: 'Emergency Hearth & Stew Pack',
    priceMist: 100_000_000n,
    priceSui: '0.10',
    kind: 0,
    active: true,
    buybackEligible: false,
    durationMs: 0,
    assetKey: 'emergency_hearth_stew_pack',
    editionCap: 0,
  },
  {
    skuId: 'instant_rush_pickaxe',
    title: 'Instant Rush & Pickaxe Reforge',
    priceMist: 250_000_000n,
    priceSui: '0.25',
    kind: 0,
    active: true,
    buybackEligible: false,
    durationMs: 0,
    assetKey: 'instant_rush_pickaxe_reforge',
    editionCap: 0,
  },
  {
    skuId: 'peace_shield_24h',
    title: '24h Sovereign Peace Shield',
    priceMist: 500_000_000n,
    priceSui: '0.50',
    kind: 1,
    active: true,
    buybackEligible: false,
    durationMs: 86_400_000,
    assetKey: 'sovereign_peace_shield_24h',
    editionCap: 0,
  },
  {
    skuId: 'royal_yeti_pass_30d',
    title: '30-Day Royal Yeti Pass',
    priceMist: 3_000_000_000n,
    priceSui: '3.00',
    kind: 2,
    active: true,
    buybackEligible: false,
    durationMs: 2_592_000_000,
    assetKey: 'royal_yeti_pass_30d_store',
    editionCap: 0,
  },
  {
    skuId: 'war_marshal_crate',
    title: 'War Marshal Ration Crate',
    priceMist: 1_000_000_000n,
    priceSui: '1.00',
    kind: 0,
    active: true,
    buybackEligible: false,
    durationMs: 0,
    assetKey: 'war_marshal_ration_crate',
    editionCap: 0,
  },
  {
    skuId: 'plaza_campaign_feast',
    title: 'Plaza Campaign Feast',
    priceMist: 2_000_000_000n,
    priceSui: '2.00',
    kind: 0,
    active: true,
    buybackEligible: false,
    durationMs: 0,
    assetKey: 'plaza_campaign_feast',
    editionCap: 0,
  },
  {
    skuId: 'town_steward_7d',
    title: '7-Day Town Steward + 2nd Build Slot',
    priceMist: 5_000_000_000n,
    priceSui: '5.00',
    kind: 2,
    active: true,
    buybackEligible: false,
    durationMs: 604_800_000,
    assetKey: 'town_steward_7d_store',
    editionCap: 0,
  },
  {
    skuId: 'founders_golden_citadel',
    title: "Founder's Golden Citadel Bundle",
    priceMist: 10_000_000_000n,
    priceSui: '10.00',
    kind: 4,
    active: true,
    buybackEligible: true,
    durationMs: 2_592_000_000,
    assetKey: 'founders_golden_citadel',
    editionCap: 0,
  },
] as const;
