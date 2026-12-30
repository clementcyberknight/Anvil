import { Pressable, StyleSheet, Text, View } from "react-native";

import { AtlasIconSprite } from "@/components/town/atlas-sprite";
import { WOOD_THEME } from "@/components/town/wood-theme";
import type { GameIconKey } from "@/game/icon-atlas";
import { mapItemLabelToGameIcon } from "@/game/npc-ui-mappers";
import type { VillagerChatOffer } from "@/lib/anvil-live-sync";

export type BarterProposalOffer = Extract<
  VillagerChatOffer,
  { readonly kind: "BARTER_PROPOSAL" }
>;

export type BarterCardStatus =
  | "AWAITING_AGENT"
  | "AWAITING_PLAYER"
  | "AGENT_ACCEPTED"
  | "AGENT_COUNTERED"
  | "AGENT_DECLINED"
  | "PLAYER_ACCEPTED"
  | "PLAYER_DECLINED";

interface BarterOfferCardProps {
  readonly offer: BarterProposalOffer;
  readonly villagerName: string;
  readonly initiator: "player" | "npc";
  readonly status: BarterCardStatus;
  readonly onAccept?: () => void;
  readonly onDecline?: () => void;
}

function resolveLegIcon(
  itemName: string | null,
  itemQty: number,
  coinsFc: number,
): GameIconKey {
  if (itemName !== null && itemQty > 0) {
    return mapItemLabelToGameIcon(itemName) ?? "frostCoin";
  }

  if (coinsFc > 0) {
    return "frostCoin";
  }

  return "frostCoin";
}

function formatLegPrimary(
  itemName: string | null,
  itemQty: number,
  coinsFc: number,
): string {
  if (itemName !== null && itemQty > 0) {
    return `${itemQty}× ${itemName}`;
  }

  if (coinsFc > 0) {
    return `${coinsFc} FC`;
  }

  return "Nothing";
}

function formatLegSecondary(
  itemName: string | null,
  itemQty: number,
  coinsFc: number,
): string | null {
  if (itemName !== null && itemQty > 0 && coinsFc > 0) {
    return `+ ${coinsFc} FC`;
  }

  return null;
}

interface StatusBadgeMeta {
  readonly label: string;
  readonly bg: string;
  readonly border: string;
  readonly text: string;
}

function getStatusBadgeMeta(
  status: BarterCardStatus,
  villagerName: string,
): StatusBadgeMeta {
  switch (status) {
    case "AWAITING_AGENT":
      return {
        label: `WAITING FOR ${villagerName.toUpperCase()}`,
        bg: WOOD_THEME.badgeGoldBg,
        border: WOOD_THEME.badgeGoldBorder,
        text: WOOD_THEME.badgeGoldText,
      };
    case "AWAITING_PLAYER":
      return {
        label: "OFFER OPEN",
        bg: WOOD_THEME.badgeGoldBg,
        border: WOOD_THEME.badgeGoldBorder,
        text: WOOD_THEME.badgeGoldText,
      };
    case "AGENT_ACCEPTED":
      return {
        label: `${villagerName.toUpperCase()} ACCEPTED`,
        bg: WOOD_THEME.ctaGreenBg,
        border: WOOD_THEME.ctaGreenBg,
        text: WOOD_THEME.inkOnDark,
      };
    case "PLAYER_ACCEPTED":
      return {
        label: "ACCEPTED · SETTLED",
        bg: WOOD_THEME.ctaGreenBg,
        border: WOOD_THEME.ctaGreenBg,
        text: WOOD_THEME.inkOnDark,
      };
    case "AGENT_COUNTERED":
      return {
        label: "COUNTERED",
        bg: WOOD_THEME.badgeGoldBg,
        border: WOOD_THEME.ctaGoldBorder,
        text: WOOD_THEME.badgeGoldText,
      };
    case "AGENT_DECLINED":
      return {
        label: `${villagerName.toUpperCase()} DECLINED`,
        bg: WOOD_THEME.ctaDangerSoftBg,
        border: WOOD_THEME.ctaDangerBg,
        text: WOOD_THEME.ctaDangerText,
      };
    case "PLAYER_DECLINED":
      return {
        label: "DECLINED",
        bg: WOOD_THEME.tabInactiveBg,
        border: WOOD_THEME.cardBorder,
        text: WOOD_THEME.inkMuted,
      };
  }
}

/**
 * Interactive two-sided Barter Swap Card rendered inside VillagerChatModal.
 * Clearly separates YOU GIVE vs YOU RECEIVE with sprite icons, live status pills,
 * and 44px tactile Accept / Decline controls when awaiting player action.
 */
export function BarterOfferCard({
  offer,
  villagerName,
  initiator,
  status,
  onAccept,
  onDecline,
}: BarterOfferCardProps) {
  const badge = getStatusBadgeMeta(status, villagerName);

  const giveIcon = resolveLegIcon(
    offer.playerGivesItem,
    offer.playerGivesQty,
    offer.playerGivesCoinsFc,
  );

  const givePrimary = formatLegPrimary(
    offer.playerGivesItem,
    offer.playerGivesQty,
    offer.playerGivesCoinsFc,
  );

  const giveSecondary = formatLegSecondary(
    offer.playerGivesItem,
    offer.playerGivesQty,
    offer.playerGivesCoinsFc,
  );

  const receiveIcon = resolveLegIcon(
    offer.npcGivesItem,
    offer.npcGivesQty,
    offer.npcGivesCoinsFc,
  );

  const receivePrimary = formatLegPrimary(
    offer.npcGivesItem,
    offer.npcGivesQty,
    offer.npcGivesCoinsFc,
  );

  const receiveSecondary = formatLegSecondary(
    offer.npcGivesItem,
    offer.npcGivesQty,
    offer.npcGivesCoinsFc,
  );

  const cardTitle =
    initiator === "player"
      ? "YOUR BARTER OFFER"
      : `${villagerName.toUpperCase()}'S BARTER OFFER`;

  const canRespond =
    status === "AWAITING_PLAYER" &&
    onAccept !== undefined &&
    onDecline !== undefined;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>{cardTitle}</Text>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: badge.bg, borderColor: badge.border },
          ]}
        >
          <Text
            style={[styles.statusPillText, { color: badge.text }]}
            numberOfLines={1}
          >
            {badge.label}
          </Text>
        </View>
      </View>

      <View style={styles.legsRow}>
        <View style={styles.legBox}>
          <Text style={styles.legLabel}>YOU GIVE</Text>
          <View style={styles.legAssetRow}>
            <View style={styles.iconFrame}>
              <AtlasIconSprite iconKey={giveIcon} size={22} />
            </View>
            <View style={styles.legCopy}>
              <Text style={styles.legPrimary} numberOfLines={2}>
                {givePrimary}
              </Text>
              {giveSecondary !== null && (
                <Text style={styles.legSecondary}>{giveSecondary}</Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.swapArrowWrap}>
          <Text style={styles.swapArrowText}>⇄</Text>
        </View>

        <View style={styles.legBox}>
          <Text style={styles.legLabel}>YOU RECEIVE</Text>
          <View style={styles.legAssetRow}>
            <View style={styles.iconFrame}>
              <AtlasIconSprite iconKey={receiveIcon} size={22} />
            </View>
            <View style={styles.legCopy}>
              <Text style={styles.legPrimary} numberOfLines={2}>
                {receivePrimary}
              </Text>
              {receiveSecondary !== null && (
                <Text style={styles.legSecondary}>{receiveSecondary}</Text>
              )}
            </View>
          </View>
        </View>
      </View>

      {canRespond && (
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Accept barter swap"
            onPress={onAccept}
            style={({ pressed }) => [
              styles.acceptBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.acceptBtnText}>Accept Swap</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decline barter swap"
            onPress={onDecline}
            style={({ pressed }) => [
              styles.declineBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.declineBtnText}>Decline</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 10,
    gap: 8,
    shadowColor: WOOD_THEME.inkPrimary,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerTitle: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: WOOD_THEME.inkSecondary,
    flexShrink: 1,
  },
  statusPill: {
    borderRadius: 8,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
    maxWidth: "60%",
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  legsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 6,
  },
  legBox: {
    flex: 1,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 8,
    gap: 5,
  },
  legLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
    color: WOOD_THEME.inkMuted,
  },
  legAssetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconFrame: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  legCopy: {
    flex: 1,
    gap: 1,
  },
  legPrimary: {
    fontSize: 12,
    fontWeight: "700",
    color: WOOD_THEME.inkPrimary,
    fontVariant: ["tabular-nums"],
  },
  legSecondary: {
    fontSize: 11,
    fontWeight: "600",
    color: WOOD_THEME.inkSecondary,
    fontVariant: ["tabular-nums"],
  },
  swapArrowWrap: {
    alignSelf: "center",
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: "center",
    justifyContent: "center",
  },
  swapArrowText: {
    fontSize: 12,
    fontWeight: "800",
    color: WOOD_THEME.inkOnDark,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  acceptBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: WOOD_THEME.inkPrimary,
  },
  declineBtn: {
    minHeight: 44,
    minWidth: 88,
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  declineBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: WOOD_THEME.inkPrimary,
  },
  btnPressed: {
    transform: [{ scale: 0.96 }],
  },
});
