import { describe, expect, test } from "bun:test";

import {
  computeCottageRentalDisplaySummary,
  formatPerformedActionTag,
  formatTownChannelCategoryLabel,
  mapItemLabelToGameIcon,
} from "@/game/npc-ui-mappers";
import {
  resolveVillagerPortraitRoleRow,
  TOWN_VILLAGERS,
} from "@/game/town-villagers";
import { VILLAGER_ROLE_ROW } from "@/game/villager-atlas";
import type {
  PerformedChatActionPayload,
  TownChannelCategory,
} from "@/lib/anvil-live-sync";

const ALL_PERFORMED_ACTION_TOOLS: readonly PerformedChatActionPayload["tool"][] =
  [
    "CHANGE_OCCUPATION",
    "SEND_MONEY_TO_NPC",
    "SEND_MONEY_TO_PLAYER",
    "JOIN_MOVEMENT",
    "INSPECT_SELF",
    "INSPECT_NPC",
    "START_RELATIONSHIP",
    "PROPOSE_MARRIAGE",
    "HAVE_OFFSPRING",
    "COMMISSION_BUILDER",
    "MESSAGE_AGENT",
    "APPROACH_AND_CHAT",
    "REQUEST_FROM_PLAYER",
    "MINE_ECHO_CAVE",
    "COMBINE_AND_SELL",
    "FARM_VALLEY_CROP",
    "TRADE_ON_MARKETPLACE",
    "PROPOSE_BARTER_SWAP",
    "POST_JOB_OFFER",
    "COMMIT_HEIST",
    "DECLARE_MAYOR_CANDIDACY",
    "CAMPAIGN_TO_NEIGHBOR",
    "ANNOUNCE_TO_TOWN",
    "ORGANIZE_PROTEST",
    "MANAGE_BUSINESS_STAFF",
    "MANAGE_COTTAGE_RENTAL",
    "ENACT_MAYOR_GOVERNANCE",
    "LEAD_MINING_EXPEDITION",
    "REPAIR_PICKAXE",
    "PICKPOCKET_TARGET",
    "PAY_CRIME_BAIL",
    "VALLEY_BANK_LOAN",
    "BUY_FROM_MARKETPLACE",
    "ADJUST_SELLING_PRICE",
    "INSPECT_ALL_NPCS",
    "INSPECT_MARKET_GOODS",
    "REQUEST_PERSONAL_LOAN",
    "ASK_FOR_ADVICE",
    "MAKE_FRIEND",
  ];

const ALL_CHANNEL_CATEGORIES: readonly TownChannelCategory[] = [
  "CANDIDACY",
  "CAMPAIGN",
  "PROTEST",
  "CONSTRUCTION",
  "WEDDING_INVITE",
  "CULT_INVITE",
  "OCCUPATION_CHANGE",
  "ELECTION_RESULT",
  "TOWN_DECREE",
  "OBITUARY",
  "JOB_OFFER",
  "WANTED_ALERT",
  "MARKET_TRADE",
  "GENERAL",
];

describe("Mobile UI Verification for NPC Tools, Wanted Alerts, Weddings & Cottage Rentals", () => {
  test("1. VillagerChatModal action badge formatter maps all 31 performedAction tools without falling into MOVEMENT", () => {
    for (let i = 0; i < ALL_PERFORMED_ACTION_TOOLS.length; i += 1) {
      const tool = ALL_PERFORMED_ACTION_TOOLS[i];
      const badge = formatPerformedActionTag(tool);

      expect(badge.length).toBeGreaterThan(0);

      if (tool !== "JOIN_MOVEMENT") {
        expect(badge).not.toBe("MOVEMENT");
      }
    }

    expect(formatPerformedActionTag("MINE_ECHO_CAVE")).toBe("MINING");
    expect(formatPerformedActionTag("LEAD_MINING_EXPEDITION")).toBe(
      "EXPEDITION",
    );
    expect(formatPerformedActionTag("REPAIR_PICKAXE")).toBe("TOOL REPAIR");
    expect(formatPerformedActionTag("MANAGE_BUSINESS_STAFF")).toBe("STAFFING");
    expect(formatPerformedActionTag("MANAGE_COTTAGE_RENTAL")).toBe("LANDLORD");
    expect(formatPerformedActionTag("ENACT_MAYOR_GOVERNANCE")).toBe(
      "MAYOR DECREE",
    );
    expect(formatPerformedActionTag("COMMIT_HEIST")).toBe("HEIST");
    expect(formatPerformedActionTag("PICKPOCKET_TARGET")).toBe("PICKPOCKET");
    expect(formatPerformedActionTag("PAY_CRIME_BAIL")).toBe("BAIL PAID");
    expect(formatPerformedActionTag("POST_JOB_OFFER")).toBe("JOB OFFER");
    expect(formatPerformedActionTag("TRADE_ON_MARKETPLACE")).toBe(
      "MARKETPLACE",
    );
    expect(formatPerformedActionTag("BUY_FROM_MARKETPLACE")).toBe("MARKET BUY");
    expect(formatPerformedActionTag("ADJUST_SELLING_PRICE")).toBe(
      "PRICE UPDATE",
    );
    expect(formatPerformedActionTag("INSPECT_ALL_NPCS")).toBe("TOWN ROSTER");
    expect(formatPerformedActionTag("INSPECT_MARKET_GOODS")).toBe(
      "MARKET SCAN",
    );
    expect(formatPerformedActionTag("REQUEST_PERSONAL_LOAN")).toBe(
      "LOAN REQUEST",
    );
    expect(formatPerformedActionTag("ASK_FOR_ADVICE")).toBe("ADVICE");
    expect(formatPerformedActionTag("MAKE_FRIEND")).toBe("FRIENDS");
  });

  test("2. Barter & Gift item icon mapper resolves every NPC-mined, farmed, and crafted commodity", () => {
    expect(mapItemLabelToGameIcon("Ice Crystal")).toBe("iceCrystal");
    expect(mapItemLabelToGameIcon("Silver Ore")).toBe("silverOre");
    expect(mapItemLabelToGameIcon("Gold Ore")).toBe("goldOre");
    expect(mapItemLabelToGameIcon("Iron Ingot")).toBe("ironIngot");
    expect(mapItemLabelToGameIcon("Gold Ingot")).toBe("goldIngot");
    expect(mapItemLabelToGameIcon("Winter Cabbage")).toBe("winterCabbage");
    expect(mapItemLabelToGameIcon("Alpine Pumpkin")).toBe("alpinePumpkin");
    expect(mapItemLabelToGameIcon("Butter Churn")).toBe("churnedButter");
    expect(mapItemLabelToGameIcon("Artisan Bread")).toBe("artisanBread");
    expect(mapItemLabelToGameIcon("Fish Stew")).toBe("fishStew");
    expect(mapItemLabelToGameIcon("Snow Turnip")).toBe("snowTurnip");
  });

  test("3. Town Channel feed badge formatter covers WANTED_ALERT, JOB_OFFER, MARKET_TRADE, and all 14 categories", () => {
    for (let i = 0; i < ALL_CHANNEL_CATEGORIES.length; i += 1) {
      const cat = ALL_CHANNEL_CATEGORIES[i];
      const label = formatTownChannelCategoryLabel(cat);

      expect(label.length).toBeGreaterThan(0);
    }

    expect(formatTownChannelCategoryLabel("WANTED_ALERT")).toBe("WANTED");
    expect(formatTownChannelCategoryLabel("JOB_OFFER")).toBe("JOB OFFER");
    expect(formatTownChannelCategoryLabel("MARKET_TRADE")).toBe("MARKET");
    expect(formatTownChannelCategoryLabel("WEDDING_INVITE")).toBe("WEDDING");
    expect(formatTownChannelCategoryLabel("TOWN_DECREE")).toBe("DECREE");
  });

  test("4. Portrait resolver maps Wanted outlaws, Mayors, Miners, and live villager cast names accurately", () => {
    expect(resolveVillagerPortraitRoleRow("OUTLAW")).toBe(
      VILLAGER_ROLE_ROW.criminal,
    );
    expect(resolveVillagerPortraitRoleRow("MAYOR")).toBe(
      VILLAGER_ROLE_ROW.mayor,
    );
    expect(resolveVillagerPortraitRoleRow("MINER")).toBe(
      VILLAGER_ROLE_ROW.miner,
    );
    expect(resolveVillagerPortraitRoleRow("TOWN_GUARD")).toBe(
      VILLAGER_ROLE_ROW.police,
    );

    const sampleVillager = TOWN_VILLAGERS[0];

    expect(
      resolveVillagerPortraitRoleRow(
        "CITIZEN",
        TOWN_VILLAGERS,
        sampleVillager.name,
      ),
    ).toBe(sampleVillager.roleRow);
  });

  test("5. BuildingFocusCard cottage rental summary displays live NPC landlord lease, tenant count, and cycle rent", () => {
    const summary = computeCottageRentalDisplaySummary({
      playerOwned: false,
      playerRentedOut: false,
      localRentPerTenantFc: 18,
      fallbackOwnerDisplay: "Town Citizen",
      residentTenantCount: 0,
      totalOccupantCount: 1,
      serverLease: {
        buildingId: "town_1_cottage_1",
        townId: "town_1",
        landlordNpcId: "town_1_npc_4",
        landlordName: "Ailis",
        rentPerTenantFc: 15,
        tenantNpcIds: ["town_1_npc_8", "town_1_npc_9"],
        lastCollectedAtMs: 1000,
      },
    });

    expect(summary.badgeLabel).toBe("NPC LEASED");
    expect(summary.ownerName).toBe("Ailis");
    expect(summary.effectiveTenants).toBe(2);
    expect(summary.rentPerTenantFc).toBe(15);
    expect(summary.totalCycleRentFc).toBe(30);
  });
});
