import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { SymbolView } from "expo-symbols";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
    Pressable,
    type ScrollViewProps,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import {
  KeyboardChatScrollView,
  KeyboardController,
  KeyboardGestureArea,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    SurvivalAtlasSprite,
    VillagerSpritePortrait,
} from "@/components/town/atlas-sprite";
import {
  BarterOfferCard,
  type BarterCardStatus,
} from "@/components/town/barter-offer-card";
import {
    BarterSwapPanel,
    type SwapProposal,
} from "@/components/town/barter-swap-panel";
import {
    buildPlayerBarterAssets,
    buildPlayerCarryInventory,
    buildVillagerBarterAssets,
} from "@/game/barter-swap-assets";
import { WOOD_THEME } from "@/components/town/wood-theme";
import { respondFaithInviteRpc } from "@/lib/sync/religion-sync";
import {
  attachInitialNpcOfferToMessages,
  buildNpcBarterCard,
} from "@/lib/sync/npc-approach-offer";
import {
    loadPlayerCreditReport,
    loadVillagerCreditReport,
} from "@/game/credit-bank";
import type { PouchEntry } from "@/game/economy-engine";
import type { GameIconKey } from "@/game/icon-atlas";
import {
    formatPerformedActionTag,
    mapItemLabelToGameIcon,
} from "@/game/npc-ui-mappers";
import {
  appendPersistedChatMessage,
  loadVillagerChatPage,
  recordPlayerTransaction,
} from "@/game/town-history-db";
import type {
  TownVillagerProfile,
  VillagerInventoryItem,
} from "@/game/town-villagers";
import {
    type ProposedBarterInput,
    sendVillagerChatMessage,
    type VillagerChatHistoryLine,
    type VillagerChatOffer,
} from "@/lib/anvil-live-sync";

type BarterOffer = Extract<VillagerChatOffer, { kind: "BARTER_PROPOSAL" }>;

const CHAT_INPUT_NATIVE_ID = "anvil-villager-chat-input";

export { attachInitialNpcOfferToMessages, buildNpcBarterCard };

function formatBarterLeg(
  itemName: string | null,
  itemQty: number,
  coinsFc: number,
): string {
  const parts: string[] = [];

  if (itemName !== null && itemQty > 0) {
    parts.push(`${itemQty}× ${itemName}`);
  }

  if (coinsFc > 0) {
    parts.push(`${coinsFc} FC`);
  }

  return parts.length > 0 ? parts.join(" + ") : "nothing";
}

interface ChatBubbleEntry {
  readonly id: string;
  readonly sender: "player" | "npc" | "system" | "action";
  readonly text: string;
  readonly actionTag?: string | null;
  readonly createdAtMs: number;
  readonly offer: VillagerChatOffer;
  readonly offerSettled: boolean;
  readonly barterCard?: {
    readonly offer: BarterOffer;
    readonly initiator: "player" | "npc";
    readonly status: BarterCardStatus;
  } | null;
}

export interface ChatEconomicDelta {
  readonly playerCoinsDelta: number;
  readonly villagerCoinsDelta: number;
  readonly playerItemGain: {
    readonly itemId: GameIconKey;
    readonly qty: number;
  } | null;
  readonly playerItemGive: {
    readonly itemId: GameIconKey;
    readonly qty: number;
  } | null;
  readonly villagerItemDelta: {
    readonly item: string;
    readonly qtyDelta: number;
  } | null;
  readonly villagerItemGain: {
    readonly item: string;
    readonly qty: number;
  } | null;
  readonly summaryToast: string;
  readonly backendNpcId?: string;
  readonly offerId?: string;
  readonly alreadySettledOnServer?: boolean;
  readonly loanTerms?: {
    readonly interestPct: number;
    readonly paybackHours: number;
    readonly repayTotalFc: number;
    readonly reason: string;
  };
}

interface VillagerChatModalProps {
  readonly visible: boolean;
  readonly villager: TownVillagerProfile;
  readonly backendNpcId: string;
  readonly villagerPersonality: string;
  readonly villagerCoins: number;
  readonly villagerInventory: readonly VillagerInventoryItem[];
  readonly playerCoins: number;
  readonly playerPouch: readonly PouchEntry[];
  readonly initialNpcMessage?: string;
  readonly initialNpcOffer?: VillagerChatOffer;
  readonly isFriend?: boolean;
  readonly onAddFriend?: () => void;
  readonly onApplyEconomicDelta: (delta: ChatEconomicDelta) => void;
  readonly onOpenBank?: () => void;
  readonly onClose: () => void;
}

export { formatPerformedActionTag, mapItemLabelToGameIcon };

export const VillagerChatModal = memo(function VillagerChatModal({
  visible,
  villager,
  backendNpcId,
  villagerPersonality,
  villagerCoins,
  villagerInventory,
  playerCoins,
  playerPouch,
  initialNpcMessage,
  initialNpcOffer,
  isFriend = false,
  onAddFriend,
  onApplyEconomicDelta,
  onOpenBank,
  onClose,
}: VillagerChatModalProps) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlashListRef<ChatBubbleEntry>>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const bottomInsetRef = useRef<number>(0);
  const contentHeightRef = useRef<number>(0);
  const layoutHeightRef = useRef<number>(0);

  const closedBottomPad = Math.max(12, insets.bottom);
  const stickyOpenedOffset = Math.max(0, closedBottomPad - 10);

  const handleContentInsetChange = useCallback(
    (nextInsets: {
      readonly top: number;
      readonly bottom: number;
      readonly left: number;
      readonly right: number;
    }): void => {
      bottomInsetRef.current = nextInsets.bottom;
    },
    [],
  );

  const renderChatScrollComponent = useCallback(
    (scrollProps: ScrollViewProps) => (
      <KeyboardChatScrollView
        {...scrollProps}
        keyboardLiftBehavior="always"
        offset={stickyOpenedOffset}
        onContentInsetChange={handleContentInsetChange}
      />
    ),
    [stickyOpenedOffset, handleContentInsetChange],
  );

  const [messages, setMessages] = useState<ChatBubbleEntry[]>(() => {
    const page = loadVillagerChatPage(backendNpcId, 20);
    const nowMs = Date.now();

    const { entries, appendedWelcome } = attachInitialNpcOfferToMessages(
      page.rows,
      initialNpcMessage,
      initialNpcOffer,
      nowMs,
    );

    if (appendedWelcome !== null) {
      appendPersistedChatMessage({
        id: appendedWelcome.id,
        npcId: backendNpcId,
        sender: "npc",
        text: appendedWelcome.text,
        actionTag: null,
        createdAtMs: nowMs,
      });
    }

    return entries;
  });

  const [hasMoreHistory, setHasMoreHistory] = useState<boolean>(
    () => loadVillagerChatPage(backendNpcId, 20).hasMore,
  );

  const [isLoadingOlder, setIsLoadingOlder] = useState<boolean>(false);
  const settlingBubbleIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    settlingBubbleIdsRef.current.clear();
    const page = loadVillagerChatPage(backendNpcId, 20);
    const nowMs = Date.now();

    const { entries, appendedWelcome } = attachInitialNpcOfferToMessages(
      page.rows,
      initialNpcMessage,
      initialNpcOffer,
      nowMs,
    );

    if (appendedWelcome !== null) {
      appendPersistedChatMessage({
        id: appendedWelcome.id,
        npcId: backendNpcId,
        sender: "npc",
        text: appendedWelcome.text,
        actionTag: null,
        createdAtMs: nowMs,
      });
    }

    setMessages(entries);
    setHasMoreHistory(page.hasMore);
  }, [backendNpcId, initialNpcMessage, initialNpcOffer]);

  const handleLoadOlderMessages = useCallback((): void => {
    if (!hasMoreHistory || isLoadingOlder) {
      return;
    }

    const oldestTs = messages[0]?.createdAtMs;

    if (oldestTs === undefined) {
      setHasMoreHistory(false);

      return;
    }

    setIsLoadingOlder(true);
    const olderPage = loadVillagerChatPage(backendNpcId, 20, oldestTs);

    if (olderPage.rows.length > 0) {
      const prepended: ChatBubbleEntry[] = [];

      for (let i = 0; i < olderPage.rows.length; i += 1) {
        const r = olderPage.rows[i];

        prepended.push({
          id: r.id,
          sender: r.sender,
          text: r.text,
          actionTag: r.actionTag,
          createdAtMs: r.createdAtMs,
          offer: { kind: "NONE" },
          offerSettled: true,
        });
      }

      setMessages((prev) => {
        const next = [...prepended, ...prev];

        return next.length > 200 ? next.slice(0, 200) : next;
      });
    }

    setHasMoreHistory(olderPage.hasMore);
    setIsLoadingOlder(false);
  }, [backendNpcId, hasMoreHistory, isLoadingOlder, messages]);

  const [draft, setDraft] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [customCoinsDraft, setCustomCoinsDraft] = useState<string>("");

  const [drawerMode, setDrawerMode] = useState<
    "NONE" | "SEND_COINS" | "BARTER"
  >("NONE");

  useEffect(() => {
    const lastId = messages[messages.length - 1]?.id ?? null;
    const hasNewTail = lastId !== lastMessageIdRef.current;

    lastMessageIdRef.current = lastId;

    if (!visible || (!hasNewTail && !isSending && drawerMode === "NONE")) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const extraBottom = bottomInsetRef.current;

      if (
        extraBottom > 0 &&
        contentHeightRef.current > 0 &&
        layoutHeightRef.current > 0
      ) {
        const targetOffset = Math.max(
          0,
          contentHeightRef.current - layoutHeightRef.current + extraBottom,
        );

        listRef.current?.scrollToOffset({
          offset: targetOffset,
          animated: true,
        });

        return;
      }

      listRef.current?.scrollToEnd({ animated: true });
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [visible, messages, isSending, drawerMode]);

  const playerCarryList = buildPlayerCarryInventory(playerPouch);
  const playerSwapAssets = buildPlayerBarterAssets(playerPouch, playerCoins);

  const villagerSwapAssets = buildVillagerBarterAssets(
    villagerInventory,
    villagerCoins,
  );

  const pushSystemNote = useCallback(
    (text: string): void => {
      const nowMs = Date.now();

      const entry: ChatBubbleEntry = {
        id: `sys_${nowMs}_${Math.floor(Math.random() * 1000)}`,
        sender: "system",
        text,
        createdAtMs: nowMs,
        offer: { kind: "NONE" },
        offerSettled: true,
      };

      setMessages((prev) => {
        const next = [...prev, entry];

        return next.length > 200 ? next.slice(-200) : next;
      });
      appendPersistedChatMessage({
        id: entry.id,
        npcId: backendNpcId,
        sender: "system",
        text,
        actionTag: null,
        createdAtMs: nowMs,
      });
    },
    [backendNpcId],
  );

  const pushActionNote = useCallback(
    (text: string, actionTag: string): void => {
      const nowMs = Date.now();

      const entry: ChatBubbleEntry = {
        id: `act_${nowMs}_${Math.floor(Math.random() * 10_000)}`,
        sender: "action",
        text,
        actionTag,
        createdAtMs: nowMs,
        offer: { kind: "NONE" },
        offerSettled: true,
      };

      setMessages((prev) => {
        const next = [...prev, entry];

        return next.length > 200 ? next.slice(-200) : next;
      });
      appendPersistedChatMessage({
        id: entry.id,
        npcId: backendNpcId,
        sender: "action",
        text,
        actionTag,
        createdAtMs: nowMs,
      });
    },
    [backendNpcId],
  );

  /** Settles a swap atomically on both sides; returns a visible error instead of failing silently. */
  const executeBarterOffer = (
    offer: BarterOffer,
    options?: {
      readonly offerId?: string;
      readonly alreadySettledOnServer?: boolean;
    },
  ): string | null => {
    if (playerCoins < offer.playerGivesCoinsFc) {
      return `You need ${offer.playerGivesCoinsFc} FC but only have ${playerCoins} FC.`;
    }

    const isServerBackedOffer =
      options?.offerId !== undefined || options?.alreadySettledOnServer === true;

    if (!isServerBackedOffer && villagerCoins < offer.npcGivesCoinsFc) {
      return `${villager.name} only has ${villagerCoins} FC right now.`;
    }

    const giveIcon =
      offer.playerGivesItem !== null
        ? mapItemLabelToGameIcon(offer.playerGivesItem)
        : null;

    if (offer.playerGivesQty > 0 && giveIcon === null) {
      return `${offer.playerGivesItem ?? "That item"} can't be traded from your pouch.`;
    }

    if (giveIcon !== null && offer.playerGivesQty > 0) {
      const owned = playerPouch.find((p) => p.itemId === giveIcon)?.qty ?? 0;

      if (owned < offer.playerGivesQty) {
        return `You only have ${owned}× ${offer.playerGivesItem ?? "that item"}.`;
      }
    }

    const gainIcon =
      offer.npcGivesItem !== null
        ? mapItemLabelToGameIcon(offer.npcGivesItem)
        : null;

    if (offer.npcGivesQty > 0 && gainIcon === null) {
      return `${offer.npcGivesItem ?? "That item"} can't be added to your pouch.`;
    }

    if (
      !isServerBackedOffer &&
      offer.npcGivesItem !== null &&
      offer.npcGivesQty > 0
    ) {
      const target = offer.npcGivesItem.toLowerCase();

      const held =
        villagerInventory.find(
          (v) =>
            v.item.toLowerCase() === target ||
            (gainIcon !== null && mapItemLabelToGameIcon(v.item) === gainIcon),
        )?.qty ?? 0;

      if (held < offer.npcGivesQty) {
        return `${villager.name} only has ${held}× ${offer.npcGivesItem} left.`;
      }
    }

    const netPlayerCoins = offer.npcGivesCoinsFc - offer.playerGivesCoinsFc;

    onApplyEconomicDelta({
      playerCoinsDelta: netPlayerCoins,
      villagerCoinsDelta: -netPlayerCoins,
      playerItemGain:
        gainIcon !== null && offer.npcGivesQty > 0
          ? { itemId: gainIcon, qty: offer.npcGivesQty }
          : null,
      playerItemGive:
        giveIcon !== null && offer.playerGivesQty > 0
          ? { itemId: giveIcon, qty: offer.playerGivesQty }
          : null,
      villagerItemDelta:
        offer.npcGivesItem !== null && offer.npcGivesQty > 0
          ? { item: offer.npcGivesItem, qtyDelta: -offer.npcGivesQty }
          : null,
      villagerItemGain:
        offer.playerGivesItem !== null && offer.playerGivesQty > 0
          ? { item: offer.playerGivesItem, qty: offer.playerGivesQty }
          : null,
      summaryToast: `Swapped with ${villager.name}!`,
      backendNpcId,
      offerId: options?.offerId,
      alreadySettledOnServer: options?.alreadySettledOnServer,
    });

    const swapSummary = `Swap settled with ${villager.name}: gave ${formatBarterLeg(offer.playerGivesItem, offer.playerGivesQty, offer.playerGivesCoinsFc)}, received ${formatBarterLeg(offer.npcGivesItem, offer.npcGivesQty, offer.npcGivesCoinsFc)}`;

    pushActionNote(swapSummary, "BARTER");

    if (netPlayerCoins !== 0) {
      recordPlayerTransaction({
        kind: "NPC_TRADE",
        label: `Barter with ${villager.name}`,
        amountFc: netPlayerCoins,
        balanceAfterFc: Math.max(0, playerCoins + netPlayerCoins),
      });
    }

    return null;
  };

  const describeSwap = (offer: BarterOffer): string =>
    `you gave ${formatBarterLeg(offer.playerGivesItem, offer.playerGivesQty, offer.playerGivesCoinsFc)} and received ${formatBarterLeg(offer.npcGivesItem, offer.npcGivesQty, offer.npcGivesCoinsFc)}`;

  const dispatchMessage = async (
    rawText: string,
    proposedBarter?: ProposedBarterInput,
    pendingSwap?: BarterOffer,
  ): Promise<void> => {
    if (villager.isAlive === false) {
      return;
    }

    const clean = rawText.trim();

    if (clean.length === 0 || isSending) {
      return;
    }

    const userNowMs = Date.now();

    const userMsg: ChatBubbleEntry = {
      id: `u_${userNowMs}`,
      sender: "player",
      text: clean,
      createdAtMs: userNowMs,
      offer: { kind: "NONE" },
      offerSettled: true,
      barterCard:
        pendingSwap !== undefined
          ? {
              offer: pendingSwap,
              initiator: "player",
              status: "AWAITING_AGENT",
            }
          : null,
    };

    appendPersistedChatMessage({
      id: userMsg.id,
      npcId: backendNpcId,
      sender: "player",
      text: clean,
      actionTag: null,
      createdAtMs: userNowMs,
    });

    const historyLines: VillagerChatHistoryLine[] = [];

    for (
      let i = Math.max(0, messages.length - 8);
      i < messages.length;
      i += 1
    ) {
      const m = messages[i];

      if (m.sender === "player" || m.sender === "npc") {
        historyLines.push({ sender: m.sender, text: m.text.slice(0, 280) });
      }
    }

    setMessages((prev) => {
      const next = [...prev, userMsg];

      return next.length > 200 ? next.slice(-200) : next;
    });

    if (proposedBarter === undefined) {
      setDraft("");
    }

    setIsSending(true);

    const playerReport = loadPlayerCreditReport(playerCoins);
    const villagerReport = loadVillagerCreditReport(villager, villagerCoins);

    const chatResult = await sendVillagerChatMessage({
      backendNpcId,
      villagerName: villager.name,
      villagerRole: villager.role,
      villagerPersonality,
      villagerCoins,
      villagerCreditScore: villagerReport.score,
      villagerInventory,
      playerCoins,
      playerCreditScore: playerReport.score,
      playerInventory: playerCarryList.map((c) => ({
        item: c.item,
        qty: c.qty,
      })),
      playerMessage: clean,
      history: historyLines,
      proposedBarter,
    });

    setIsSending(false);

    if (!chatResult.ok) {
      pushSystemNote(chatResult.error);

      return;
    }

    const response = chatResult.turn;
    const replyNowMs = Date.now();

    const npcReply: ChatBubbleEntry = {
      id: `n_${replyNowMs}`,
      sender: "npc",
      text: response.reply,
      createdAtMs: replyNowMs,
      offer: response.offer,
      offerSettled: response.offer.kind === "NONE",
      barterCard: buildNpcBarterCard(response.offer),
    };

    appendPersistedChatMessage({
      id: npcReply.id,
      npcId: backendNpcId,
      sender: "npc",
      text: response.reply,
      actionTag: null,
      createdAtMs: replyNowMs,
    });

    const nextPlayerCardStatus: BarterCardStatus | null =
      pendingSwap !== undefined
        ? response.barterDecision === "ACCEPT"
          ? "AGENT_ACCEPTED"
          : response.barterDecision === "COUNTER"
            ? "AGENT_COUNTERED"
            : "AGENT_DECLINED"
        : null;

    setMessages((prev) => {
      const updated =
        nextPlayerCardStatus !== null
          ? prev.map((entry) =>
              entry.id === userMsg.id && entry.barterCard != null
                ? {
                    ...entry,
                    barterCard: {
                      ...entry.barterCard,
                      status: nextPlayerCardStatus,
                    },
                  }
                : entry,
            )
          : prev;

      const next = [...updated, npcReply];

      return next.length > 200 ? next.slice(-200) : next;
    });

    // Show any AI tool actions performed (occupation change, NPC-to-NPC coin transfer, cult/movement join)
    if (
      response.performedActions !== undefined &&
      response.performedActions.length > 0
    ) {
      let directToolGiftFc = 0;

      for (let i = 0; i < response.performedActions.length; i += 1) {
        const act = response.performedActions[i];
        const tag = formatPerformedActionTag(act.tool);

        pushActionNote(act.summary, tag);

        if (
          act.tool === "SEND_MONEY_TO_PLAYER" &&
          act.amountFc !== undefined &&
          act.amountFc > 0
        ) {
          directToolGiftFc += Math.round(act.amountFc);
        }
      }

      if (directToolGiftFc > 0 && response.offer.kind === "NONE") {
        onApplyEconomicDelta({
          playerCoinsDelta: directToolGiftFc,
          villagerCoinsDelta: -directToolGiftFc,
          playerItemGain: null,
          playerItemGive: null,
          villagerItemDelta: null,
          villagerItemGain: null,
          summaryToast: `Received ${directToolGiftFc} FC from ${villager.name}!`,
          backendNpcId,
          alreadySettledOnServer: true,
        });

        recordPlayerTransaction({
          kind: "NPC_GIFT",
          label: `Received ${directToolGiftFc} FC from ${villager.name}`,
          amountFc: directToolGiftFc,
          balanceAfterFc: Math.max(0, playerCoins + directToolGiftFc),
        });
      }
    }

    if (pendingSwap === undefined) {
      return;
    }

    if (response.barterDecision === "ACCEPT") {
      const err = executeBarterOffer(pendingSwap, {
        alreadySettledOnServer: response.settledOnServer === true,
      });

      if (err !== null) {
        setMessages((prev) =>
          prev.map((entry) =>
            entry.id === userMsg.id && entry.barterCard != null
              ? {
                  ...entry,
                  barterCard: {
                    ...entry.barterCard,
                    status: "AGENT_DECLINED",
                  },
                }
              : entry,
          ),
        );
        pushSystemNote(`Swap couldn't complete: ${err}`);

        return;
      }

      pushSystemNote(`Swap completed — ${describeSwap(pendingSwap)}.`);
      setDrawerMode("NONE");

      return;
    }

    if (response.barterDecision === "COUNTER") {
      setDrawerMode("NONE");
    }
  };

  const handleProposeSwap = (proposal: SwapProposal): void => {
    const giveIsCoins = proposal.give.kind === "COINS";
    const receiveIsCoins = proposal.receive.kind === "COINS";

    const offer: BarterOffer = {
      kind: "BARTER_PROPOSAL",
      playerGivesItem: giveIsCoins ? null : proposal.give.label,
      playerGivesQty: giveIsCoins ? 0 : proposal.giveQty,
      playerGivesCoinsFc: giveIsCoins ? proposal.giveQty : 0,
      npcGivesItem: receiveIsCoins ? null : proposal.receive.label,
      npcGivesQty: receiveIsCoins ? 0 : proposal.receiveQty,
      npcGivesCoinsFc: receiveIsCoins ? proposal.receiveQty : 0,
    };

    const wire: ProposedBarterInput = {
      playerGivesItem: offer.playerGivesItem,
      playerGivesQty: offer.playerGivesQty,
      playerGivesCoinsFc: offer.playerGivesCoinsFc,
      npcGivesItem: offer.npcGivesItem,
      npcGivesQty: offer.npcGivesQty,
      npcGivesCoinsFc: offer.npcGivesCoinsFc,
      playerOfferValueFc: proposal.giveValueFc,
      npcAskValueFc: proposal.receiveValueFc,
    };

    const text = `Want to swap? I'll give ${formatBarterLeg(offer.playerGivesItem, offer.playerGivesQty, offer.playerGivesCoinsFc)} for your ${formatBarterLeg(offer.npcGivesItem, offer.npcGivesQty, offer.npcGivesCoinsFc)}.`;

    void dispatchMessage(text, wire, offer);
  };

  const markOfferSettled = (
    bubbleId: string,
    systemNote: string,
    nextCardStatus?: BarterCardStatus,
  ): void => {
    setMessages((prev) => {
      const next: ChatBubbleEntry[] = [];

      for (let i = 0; i < prev.length; i += 1) {
        const entry = prev[i];

        if (entry.id === bubbleId) {
          next.push({
            ...entry,
            offerSettled: true,
            barterCard:
              entry.barterCard != null && nextCardStatus !== undefined
                ? { ...entry.barterCard, status: nextCardStatus }
                : entry.barterCard,
          });
        } else {
          next.push(entry);
        }
      }

      const nowMs = Date.now();

      next.push({
        id: `sys_${nowMs}`,
        sender: "action",
        text: systemNote,
        actionTag: "ACTION",
        createdAtMs: nowMs,
        offer: { kind: "NONE" },
        offerSettled: true,
      });

      appendPersistedChatMessage({
        id: `sys_${nowMs}`,
        npcId: backendNpcId,
        sender: "action",
        text: systemNote,
        actionTag: "ACTION",
        createdAtMs: nowMs,
      });

      return next;
    });
  };

  const handleSendPlayerCoins = (amountFc: number): void => {
    if (playerCoins < amountFc || amountFc <= 0) {
      return;
    }

    onApplyEconomicDelta({
      playerCoinsDelta: -amountFc,
      villagerCoinsDelta: amountFc,
      playerItemGain: null,
      playerItemGive: null,
      villagerItemDelta: null,
      villagerItemGain: null,
      summaryToast: `Sent ${amountFc} FC to ${villager.name}`,
      backendNpcId,
    });

    recordPlayerTransaction({
      kind: "NPC_GIFT",
      label: `Sent ${amountFc} FC to ${villager.name}`,
      amountFc: -amountFc,
      balanceAfterFc: Math.max(0, playerCoins - amountFc),
    });

    setDrawerMode("NONE");
    setCustomCoinsDraft("");
    pushActionNote(`You sent ${amountFc} FC to ${villager.name}.`, "TRANSFER");
  };

  const customCoinsAmount =
    customCoinsDraft.length > 0 ? Math.floor(Number(customCoinsDraft)) : 0;

  const customCoinsValid =
    Number.isFinite(customCoinsAmount) &&
    customCoinsAmount > 0 &&
    customCoinsAmount <= playerCoins;

  const handleAcceptBubbleOffer = (bubble: ChatBubbleEntry): void => {
    if (bubble.offerSettled || settlingBubbleIdsRef.current.has(bubble.id)) {
      return;
    }

    const offer = bubble.offer;

    if (offer.kind === "GIFT_TO_PLAYER") {
      settlingBubbleIdsRef.current.add(bubble.id);

      const giftIcon =
        offer.itemName !== null ? mapItemLabelToGameIcon(offer.itemName) : null;

      onApplyEconomicDelta({
        playerCoinsDelta: offer.coinsFc,
        villagerCoinsDelta: -offer.coinsFc,
        playerItemGain:
          giftIcon !== null && offer.itemQty > 0
            ? { itemId: giftIcon, qty: offer.itemQty }
            : null,
        playerItemGive: null,
        villagerItemDelta:
          offer.itemName !== null && offer.itemQty > 0
            ? { item: offer.itemName, qtyDelta: -offer.itemQty }
            : null,
        villagerItemGain: null,
        summaryToast: `Received gift from ${villager.name}!`,
        backendNpcId,
        offerId: offer.offerId,
      });

      const desc =
        offer.coinsFc > 0
          ? `${offer.coinsFc} FC`
          : `${offer.itemQty}× ${offer.itemName ?? "item"}`;

      markOfferSettled(bubble.id, `${villager.name} gave you ${desc}.`);

      return;
    }

    if (offer.kind === "REQUEST_FROM_PLAYER") {
      if (playerCoins < offer.coinsFc) {
        return;
      }

      settlingBubbleIdsRef.current.add(bubble.id);

      onApplyEconomicDelta({
        playerCoinsDelta: -offer.coinsFc,
        villagerCoinsDelta: offer.coinsFc,
        playerItemGain: null,
        playerItemGive: null,
        villagerItemDelta: null,
        villagerItemGain: null,
        summaryToast: `Sent ${offer.coinsFc} FC to ${villager.name}`,
        backendNpcId,
        offerId: offer.offerId,
      });

      markOfferSettled(
        bubble.id,
        `You sent ${offer.coinsFc} FC to ${villager.name}.`,
      );

      return;
    }

    if (offer.kind === "LOAN_REQUEST_FROM_PLAYER") {
      if (playerCoins < offer.principalFc) {
        return;
      }

      settlingBubbleIdsRef.current.add(bubble.id);

      onApplyEconomicDelta({
        playerCoinsDelta: -offer.principalFc,
        villagerCoinsDelta: offer.principalFc,
        playerItemGain: null,
        playerItemGive: null,
        villagerItemDelta: null,
        villagerItemGain: null,
        summaryToast: `Lent ${offer.principalFc} FC to ${villager.name} (${offer.interestPct}% · ${offer.paybackHours}h)`,
        backendNpcId,
        offerId: offer.offerId,
        loanTerms: {
          interestPct: offer.interestPct,
          paybackHours: offer.paybackHours,
          repayTotalFc: offer.repayTotalFc,
          reason: offer.reason,
        },
      });

      recordPlayerTransaction({
        kind: "NPC_TRADE",
        label: `Personal loan to ${villager.name} (${offer.interestPct}% · ${offer.paybackHours}h)`,
        amountFc: -offer.principalFc,
        balanceAfterFc: Math.max(0, playerCoins - offer.principalFc),
      });

      markOfferSettled(
        bubble.id,
        `You lent ${offer.principalFc} FC to ${villager.name} at ${offer.interestPct}% interest — repay ${offer.repayTotalFc} FC within ${offer.paybackHours}h.`,
      );

      return;
    }

    if (offer.kind === "DATE_INVITE") {
      settlingBubbleIdsRef.current.add(bubble.id);
      markOfferSettled(
        bubble.id,
        `You accepted ${villager.name}'s date invitation!`,
      );

      return;
    }

    if (offer.kind === "FAITH_INVITE") {
      settlingBubbleIdsRef.current.add(bubble.id);
      void respondFaithInviteRpc(offer.religionId, true).then((res) => {
        markOfferSettled(
          bubble.id,
          res.ok
            ? (res.summary ?? `You joined ${offer.religionName}!`)
            : (res.error ?? `Could not join ${offer.religionName}.`),
        );
      });

      return;
    }

    if (offer.kind === "FRIEND_REQUEST") {
      settlingBubbleIdsRef.current.add(bubble.id);
      onAddFriend?.();
      markOfferSettled(
        bubble.id,
        `You and ${villager.name} are now friends!`,
      );

      return;
    }

    if (offer.kind === "BARTER_PROPOSAL") {
      const err = executeBarterOffer(offer, { offerId: offer.offerId });

      if (err !== null) {
        pushSystemNote(`Swap couldn't complete: ${err}`);

        return;
      }

      settlingBubbleIdsRef.current.add(bubble.id);
      markOfferSettled(
        bubble.id,
        `Swap completed — ${describeSwap(offer)}.`,
        "PLAYER_ACCEPTED",
      );
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <View
      style={[
        styles.backdrop,
        { paddingTop: Math.max(insets.top + 8, 44) },
      ]}
    >
      <View style={styles.sheet}>
        <View style={styles.header}>
          <View style={styles.avatarBox}>
            <VillagerSpritePortrait roleRow={villager.roleRow} size={44} />
          </View>
          <View style={styles.headerInfo}>
            <Text
              style={styles.headerName}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {villager.name}
            </Text>
            <Text
              style={styles.headerSub}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Wallet {villagerCoins} FC · Pouch {playerCoins} FC
            </Text>
          </View>
          {isFriend ? (
            <View
              accessible
              accessibilityLabel={`Friends with ${villager.name}`}
              style={styles.friendBadge}
            >
              <SymbolView
                name={{
                  ios: "person.fill.checkmark",
                  android: "person_check",
                  web: "person_check",
                }}
                size={18}
                tintColor={WOOD_THEME.ctaGreenBg}
              />
            </View>
          ) : (
            onAddFriend !== undefined && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${villager.name} as friend`}
                onPress={() => {
                  onAddFriend();
                  pushActionNote(
                    `You and ${villager.name} are now friends!`,
                    "FRIENDS",
                  );
                }}
                style={styles.addFriendBtn}
                hitSlop={8}
              >
                <SymbolView
                  name={{
                    ios: "person.badge.plus",
                    android: "person_add",
                    web: "person_add",
                  }}
                  size={18}
                  tintColor={WOOD_THEME.inkHeading}
                />
              </Pressable>
            )
          )}
          {villager.role === "banker" && onOpenBank !== undefined && (
            <Pressable onPress={onOpenBank} style={styles.bankHeaderBtn}>
              <Text style={styles.bankHeaderBtnText}>Bank</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close chat"
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={8}
          >
            <Text style={styles.closeBtnText}>✕</Text>
          </Pressable>
        </View>

        <KeyboardGestureArea
          interpolator="ios"
          textInputNativeID={CHAT_INPUT_NATIVE_ID}
          style={styles.chatBody}
        >
          <View style={styles.listWrap}>
            <FlashList
              ref={listRef}
              data={messages}
              extraData={playerCoins}
              keyExtractor={(m) => m.id}
              getItemType={(m) => m.sender}
              renderScrollComponent={renderChatScrollComponent}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.feed}
              onLayout={(e) => {
                layoutHeightRef.current = e.nativeEvent.layout.height;
              }}
              onContentSizeChange={(_w, h) => {
                contentHeightRef.current = h;
              }}
              onStartReached={handleLoadOlderMessages}
              onStartReachedThreshold={0.15}
              ListHeaderComponent={
                hasMoreHistory ? (
                  <Pressable
                    onPress={handleLoadOlderMessages}
                    style={styles.loadOlderBtn}
                  >
                    <Text style={styles.loadOlderText}>
                      {isLoadingOlder
                        ? "Loading older chat…"
                        : "Load older messages"}
                    </Text>
                  </Pressable>
                ) : undefined
              }
              ListFooterComponent={
                isSending ? (
                  <Text style={styles.typingIndicator}>
                    {villager.name} is replying…
                  </Text>
                ) : undefined
              }
              renderItem={({ item: m }) => {
                if (m.sender === "action") {
                  return (
                    <View style={styles.actionCard}>
                      <Text style={styles.actionTagText}>
                        {m.actionTag ?? "ACTION"}
                      </Text>
                      <Text style={styles.actionCardText}>{m.text}</Text>
                    </View>
                  );
                }

                if (m.sender === "system") {
                  return (
                    <View style={styles.systemPill}>
                      <Text style={styles.systemPillText}>{m.text}</Text>
                    </View>
                  );
                }

                const isPlayer = m.sender === "player";

                return (
                  <View
                    style={[
                      styles.bubbleWrap,
                      isPlayer ? styles.bubbleWrapRight : styles.bubbleWrapLeft,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isPlayer ? styles.bubblePlayer : styles.bubbleNpc,
                      ]}
                    >
                      <Text
                        style={[
                          styles.bubbleText,
                          isPlayer
                            ? styles.bubbleTextPlayer
                            : styles.bubbleTextNpc,
                        ]}
                      >
                        {m.text}
                      </Text>

                      {!m.offerSettled && m.offer.kind === "GIFT_TO_PLAYER" && (
                        <View style={styles.offerCard}>
                          <Text style={styles.offerTitle}>
                            Gift Offer:{" "}
                            {m.offer.coinsFc > 0
                              ? `${m.offer.coinsFc} FC`
                              : `${m.offer.itemQty}× ${m.offer.itemName ?? ""}`}
                          </Text>
                          <Pressable
                            onPress={() => {
                              handleAcceptBubbleOffer(m);
                            }}
                            style={styles.offerAcceptBtn}
                          >
                            <Text style={styles.offerAcceptText}>
                              Accept Gift
                            </Text>
                          </Pressable>
                        </View>
                      )}

                      {!m.offerSettled &&
                        m.offer.kind === "REQUEST_FROM_PLAYER" && (
                          <View style={styles.offerCard}>
                            <Text style={styles.offerTitle}>
                              Requesting {m.offer.coinsFc} FC
                            </Text>
                            <View style={styles.offerBtnRow}>
                              <Pressable
                                disabled={playerCoins < m.offer.coinsFc}
                                onPress={() => {
                                  handleAcceptBubbleOffer(m);
                                }}
                                style={[
                                  styles.offerAcceptBtn,
                                  playerCoins < m.offer.coinsFc &&
                                    styles.btnDisabled,
                                ]}
                              >
                                <Text style={styles.offerAcceptText}>
                                  Send {m.offer.coinsFc} FC
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  markOfferSettled(m.id, "Declined request.");
                                }}
                                style={styles.offerDeclineBtn}
                              >
                                <Text style={styles.offerDeclineText}>Pass</Text>
                              </Pressable>
                            </View>
                          </View>
                        )}

                      {!m.offerSettled &&
                        m.offer.kind === "LOAN_REQUEST_FROM_PLAYER" && (
                          <View style={styles.offerCard}>
                            <Text style={styles.offerTitle}>
                              Personal Loan: {m.offer.principalFc} FC ·{" "}
                              {m.offer.interestPct}% interest
                            </Text>
                            <Text style={styles.offerMeta}>
                              Repay {m.offer.repayTotalFc} FC in{" "}
                              {m.offer.paybackHours}h · {m.offer.reason}
                            </Text>
                            <View style={styles.offerBtnRow}>
                              <Pressable
                                disabled={playerCoins < m.offer.principalFc}
                                onPress={() => {
                                  handleAcceptBubbleOffer(m);
                                }}
                                style={[
                                  styles.offerAcceptBtn,
                                  playerCoins < m.offer.principalFc &&
                                    styles.btnDisabled,
                                ]}
                              >
                                <Text style={styles.offerAcceptText}>
                                  Lend {m.offer.principalFc} FC
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  markOfferSettled(
                                    m.id,
                                    `Declined ${villager.name}'s loan request.`,
                                  );
                                }}
                                style={styles.offerDeclineBtn}
                              >
                                <Text style={styles.offerDeclineText}>
                                  Decline
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        )}

                      {!m.offerSettled && m.offer.kind === "DATE_INVITE" && (
                        <View style={styles.offerCard}>
                          <Text style={styles.offerTitle}>
                            Date Invitation from {villager.name}
                          </Text>
                          <Text style={styles.offerMeta}>{m.offer.message}</Text>
                          <View style={styles.offerBtnRow}>
                            <Pressable
                              onPress={() => {
                                handleAcceptBubbleOffer(m);
                              }}
                              style={styles.offerAcceptBtn}
                            >
                              <Text style={styles.offerAcceptText}>
                                Accept Date
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                markOfferSettled(
                                  m.id,
                                  `Politely declined ${villager.name}'s date invite.`,
                                );
                              }}
                              style={styles.offerDeclineBtn}
                            >
                              <Text style={styles.offerDeclineText}>
                                Decline
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}

                      {!m.offerSettled && m.offer.kind === "FAITH_INVITE" && (
                        <View style={styles.offerCard}>
                          <Text style={styles.offerTitle}>
                            Faith Invitation: {m.offer.religionName}
                          </Text>
                          <Text style={styles.offerMeta}>{m.offer.message}</Text>
                          <View style={styles.offerBtnRow}>
                            <Pressable
                              onPress={() => {
                                handleAcceptBubbleOffer(m);
                              }}
                              style={styles.offerAcceptBtn}
                            >
                              <Text style={styles.offerAcceptText}>
                                Accept Faith
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                const relId = m.offer?.kind === "FAITH_INVITE" ? m.offer.religionId : "";
                                const relName = m.offer?.kind === "FAITH_INVITE" ? m.offer.religionName : "faith";

                                void respondFaithInviteRpc(relId, false).then(
                                  (res) => {
                                    markOfferSettled(
                                      m.id,
                                      res.ok
                                        ? (res.summary ??
                                          `You declined ${relName}.`)
                                        : (res.error ??
                                          `You declined ${relName}.`),
                                    );
                                  },
                                );
                              }}
                              style={styles.offerDeclineBtn}
                            >
                              <Text style={styles.offerDeclineText}>
                                Decline
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}

                      {!m.offerSettled && m.offer.kind === "FRIEND_REQUEST" && (
                        <View style={styles.offerCard}>
                          <Text style={styles.offerTitle}>
                            Friend Request from {villager.name}
                          </Text>
                          <Text style={styles.offerMeta}>{m.offer.message}</Text>
                          <View style={styles.offerBtnRow}>
                            <Pressable
                              onPress={() => {
                                handleAcceptBubbleOffer(m);
                              }}
                              style={styles.offerAcceptBtn}
                            >
                              <Text style={styles.offerAcceptText}>
                                Accept Friend
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                markOfferSettled(
                                  m.id,
                                  `Declined ${villager.name}'s friend request.`,
                                );
                              }}
                              style={styles.offerDeclineBtn}
                            >
                              <Text style={styles.offerDeclineText}>
                                Decline
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}

                      {m.barterCard != null && (
                        <BarterOfferCard
                          offer={m.barterCard.offer}
                          villagerName={villager.name}
                          initiator={m.barterCard.initiator}
                          status={m.barterCard.status}
                          onAccept={
                            m.barterCard.status === "AWAITING_PLAYER"
                              ? () => {
                                  handleAcceptBubbleOffer(m);
                                }
                              : undefined
                          }
                          onDecline={
                            m.barterCard.status === "AWAITING_PLAYER"
                              ? () => {
                                  if (
                                    m.offerSettled ||
                                    settlingBubbleIdsRef.current.has(m.id)
                                  ) {
                                    return;
                                  }

                                  settlingBubbleIdsRef.current.add(m.id);
                                  markOfferSettled(
                                    m.id,
                                    `Declined barter offer from ${villager.name}.`,
                                    "PLAYER_DECLINED",
                                  );
                                }
                              : undefined
                          }
                        />
                      )}
                    </View>
                  </View>
                );
              }}
            />
          </View>

          <KeyboardStickyView
            offset={{ closed: 0, opened: stickyOpenedOffset }}
            style={[
              styles.composerWrap,
              { paddingBottom: closedBottomPad },
            ]}
          >
              {drawerMode === "SEND_COINS" && (
                <View style={styles.quickDrawer}>
                  <Text style={styles.drawerLabel}>
                    SEND COINS TO {villager.name.toUpperCase()}
                  </Text>
                  <View style={styles.offerBtnRow}>
                    {[10, 25, 50].map((amt) => (
                      <Pressable
                        key={amt}
                        disabled={playerCoins < amt}
                        onPress={() => {
                          handleSendPlayerCoins(amt);
                        }}
                        style={[
                          styles.drawerActionChip,
                          playerCoins < amt && styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.drawerActionText}>
                          Send {amt} FC
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.customCoinsRow}>
                    <TextInput
                      nativeID={CHAT_INPUT_NATIVE_ID}
                      value={customCoinsDraft}
                      onChangeText={(text) => {
                        setCustomCoinsDraft(text.replace(/[^0-9]/g, ""));
                      }}
                      placeholder="Custom amount"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      keyboardType="number-pad"
                      maxLength={7}
                      style={styles.customCoinsInput}
                      onSubmitEditing={() => {
                        if (customCoinsValid) {
                          handleSendPlayerCoins(customCoinsAmount);
                        }
                      }}
                    />
                    <Pressable
                      disabled={!customCoinsValid}
                      onPress={() => {
                        handleSendPlayerCoins(customCoinsAmount);
                      }}
                      style={[
                        styles.drawerActionChip,
                        !customCoinsValid && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.drawerActionText}>
                        {customCoinsValid
                          ? `Send ${customCoinsAmount} FC`
                          : "Send"}
                      </Text>
                    </Pressable>
                  </View>
                  {customCoinsAmount > playerCoins && (
                    <Text style={styles.customCoinsError}>
                      You only have {playerCoins} FC.
                    </Text>
                  )}
                </View>
              )}

              {drawerMode === "BARTER" &&
                (playerSwapAssets.length === 0 ||
                villagerSwapAssets.length === 0 ? (
                  <View style={styles.quickDrawer}>
                    <Text style={styles.emptyBarterHint}>
                      {playerSwapAssets.length === 0
                        ? "Your pouch is empty — gather something to trade first."
                        : `${villager.name} has nothing tradable right now.`}
                    </Text>
                  </View>
                ) : (
                  <BarterSwapPanel
                    villagerName={villager.name}
                    playerAssets={playerSwapAssets}
                    villagerAssets={villagerSwapAssets}
                    isSubmitting={isSending}
                    onPropose={handleProposeSwap}
                  />
                ))}

              {villager.isAlive === false ? (
                <View style={styles.deceasedBanner}>
                  <SurvivalAtlasSprite iconKey="tombstone" size={22} />
                  <View style={styles.deceasedCopyCol}>
                    <Text style={styles.deceasedTitle}>
                      Rest in Peace — {villager.name}
                    </Text>
                    <Text style={styles.deceasedSub}>
                      Deceased citizens cannot be messaged, bartered with, or
                      gifted.
                    </Text>
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.quickChipRow}>
                    <Pressable
                      onPress={() => {
                        void dispatchMessage(
                          "Times are hard—could you spare a little help or supplies?",
                        );
                      }}
                      style={styles.quickChip}
                    >
                      <Text style={styles.quickChipText}>Ask for Help</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setDrawerMode((prev) =>
                          prev === "SEND_COINS" ? "NONE" : "SEND_COINS",
                        );
                      }}
                      style={[
                        styles.quickChip,
                        drawerMode === "SEND_COINS" && styles.quickChipActive,
                      ]}
                    >
                      <Text style={styles.quickChipText}>Send Coins</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setDrawerMode((prev) => {
                          const next = prev === "BARTER" ? "NONE" : "BARTER";

                          if (next === "BARTER") {
                            void KeyboardController.dismiss();
                          }

                          return next;
                        });
                      }}
                      style={[
                        styles.quickChip,
                        drawerMode === "BARTER" && styles.quickChipActive,
                      ]}
                    >
                      <Text style={styles.quickChipText}>Barter</Text>
                    </Pressable>
                  </View>

                  <View style={styles.composerRow}>
                    <TextInput
                      nativeID={CHAT_INPUT_NATIVE_ID}
                      value={draft}
                      onChangeText={setDraft}
                      onFocus={() => {
                        if (drawerMode === "BARTER") {
                          setDrawerMode("NONE");
                        }
                      }}
                      placeholder={`Message ${villager.name}…`}
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      multiline
                      maxLength={400}
                      style={styles.chatInput}
                    />
                    <Pressable
                      disabled={isSending || draft.trim().length === 0}
                      onPress={() => {
                        void dispatchMessage(draft);
                      }}
                      style={[
                        styles.sendBtn,
                        (isSending || draft.trim().length === 0) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.sendBtnText}>Send</Text>
                    </Pressable>
                  </View>
                </>
              )}
          </KeyboardStickyView>
        </KeyboardGestureArea>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 45,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sheet: {
    width: "100%",
    maxWidth: 480,
    height: "90%",
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  chatBody: {
    flex: 1,
    minHeight: 0,
  },
  listWrap: {
    flex: 1,
    minHeight: 0,
  },
  composerWrap: {
    flexShrink: 0,
    zIndex: 2,
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 8,
  },
  avatarBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16.5,
    fontWeight: "900",
  },
  headerSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  bankHeaderBtn: {
    minHeight: 38,
    backgroundColor: "#0F766E",
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bankHeaderBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  friendBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#E1F3E4",
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGreenBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  addFriendBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  closeBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
  feed: {
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 14,
  },
  loadOlderBtn: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    marginBottom: 12,
  },
  loadOlderText: {
    fontSize: 11,
    fontWeight: "700",
    color: WOOD_THEME.inkSecondary,
  },
  actionCard: {
    alignSelf: "center",
    maxWidth: "90%",
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    gap: 3,
    alignItems: "center",
  },
  actionTagText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.8,
    color: "#1D4ED8",
  },
  actionCardText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1E3A8A",
    textAlign: "center",
  },
  bubbleWrap: {
    flexDirection: "row",
    marginBottom: 12,
  },
  bubbleWrapLeft: {
    justifyContent: "flex-start",
  },
  bubbleWrapRight: {
    justifyContent: "flex-end",
  },
  bubble: {
    maxWidth: "84%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  bubbleNpc: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  bubblePlayer: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  bubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  bubbleTextNpc: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: "600",
  },
  bubbleTextPlayer: {
    color: WOOD_THEME.inkOnDark,
    fontWeight: "600",
  },
  systemPill: {
    alignSelf: "center",
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  systemPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: "800",
  },
  offerCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 10,
    padding: 9,
    gap: 7,
  },
  offerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  offerMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  offerBtnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  offerAcceptBtn: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 9,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  offerAcceptText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "800",
  },
  offerDeclineBtn: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 9,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  offerDeclineText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: "800",
  },
  typingIndicator: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11.5,
    fontStyle: "italic",
    paddingHorizontal: 4,
  },
  quickDrawer: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    padding: 10,
    gap: 7,
  },
  drawerLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  drawerActionChip: {
    minHeight: 38,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerActionText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: "800",
  },
  emptyBarterHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
  },
  customCoinsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  customCoinsInput: {
    flex: 1,
    minHeight: 38,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  customCoinsError: {
    color: WOOD_THEME.ctaDangerBg,
    fontSize: 11,
    fontWeight: "700",
  },
  quickChipRow: {
    flexDirection: "row",
    gap: 7,
  },
  quickChip: {
    flex: 1,
    minHeight: 38,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  quickChipActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  quickChipText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: "800",
  },
  composerRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-end",
  },
  chatInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 108,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  sendBtn: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: "800",
  },
  btnDisabled: {
    opacity: 0.45,
  },
  deceasedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#E5E7EB",
    borderWidth: 1.5,
    borderColor: "#6B7280",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deceasedCopyCol: {
    flex: 1,
    gap: 2,
  },
  deceasedTitle: {
    color: "#1F2937",
    fontSize: 12.5,
    fontWeight: "900",
  },
  deceasedSub: {
    color: "#4B5563",
    fontSize: 11.5,
    fontWeight: "600",
  },
});
