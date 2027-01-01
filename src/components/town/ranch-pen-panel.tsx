import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { RanchActionButton } from '@/components/town/ranch-action-button';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { formatGreenhouseCountdown } from '@/game/greenhouse-farm';
import type { RanchPenView } from '@/game/livestock-ranch-view';

export interface RanchPenPanelProps {
  readonly view: RanchPenView;
  readonly onPlace: () => void;
  readonly onFeed: () => void;
  readonly onBreed: () => void;
  readonly onSell: () => void;
  readonly onButcher: () => void;
  readonly onCollect: () => void;
}

export function RanchPenPanel({
  view,
  onPlace,
  onFeed,
  onBreed,
  onSell,
  onButcher,
  onCollect,
}: RanchPenPanelProps) {
  const { definition, progress } = view;
  const progressWidth = `${view.progressPct}%` as const;

  return (
    <View style={styles.penPanel}>
      <View style={styles.penSummaryRow}>
        <View style={styles.iconBox}>
          <AtlasIconSprite iconKey={definition.iconKey} size={38} />
        </View>

        <View style={styles.penInfoCol}>
          <Text style={styles.penTitle} numberOfLines={1}>
            {definition.penLabel}
          </Text>
          <Text style={styles.penSubtitle} numberOfLines={1}>
            Produces {definition.produceLabel} · Max {view.capacity}
          </Text>
        </View>

        <View style={styles.produceIconBox}>
          <AtlasIconSprite iconKey={definition.produceIconKey} size={26} />
        </View>
      </View>

      <View style={styles.statRow}>
        <View style={styles.statCell}>
          <Text style={styles.statValue}>{view.adultCount}</Text>
          <Text style={styles.statLabel}>Adults</Text>
        </View>
        <View style={styles.statCell}>
          <Text style={styles.statValue}>{view.babyCount}</Text>
          <Text style={styles.statLabel}>Growing</Text>
        </View>
        <View style={styles.statCell}>
          <Text style={styles.statValue}>
            {view.feedQueued}/{view.feedQueueCapacity}
          </Text>
          <Text style={styles.statLabel}>Feed queue</Text>
        </View>
      </View>

      {view.babyCount > 0 && (
        <Text style={styles.growNote}>
          {definition.babyStageLabel} mature in{' '}
          {formatGreenhouseCountdown(progress.nextBabyMatureSec)}
        </Text>
      )}

      {view.totalInPen === 0 && (
        <Text style={styles.emptyNote}>
          This pen is empty. Place a {definition.babyStageLabel} from your pouch
          or buy one at the Marketplace.
        </Text>
      )}

      {view.totalInPen > 0 && !view.hasAdults && (
        <Text style={styles.emptyNote}>
          Your {definition.babyStageLabel} are growing. Feed, breed and collect
          unlock at adulthood.
        </Text>
      )}

      <Text style={styles.sectionLabel}>Care</Text>
      <View style={styles.actionRow}>
        <RanchActionButton
          label="Place"
          hint={view.placeHint}
          accessibilityLabel={`Place one ${definition.babyStageLabel} in the ${definition.penLabel}`}
          tone="neutral"
          disabled={!view.canPlace}
          onPress={onPlace}
        />

        {view.hasAdults && (
          <RanchActionButton
            label="Feed"
            hint={view.feedHint}
            accessibilityLabel={`Queue one animal feed for the ${definition.name}`}
            tone="primary"
            disabled={!view.canFeed}
            onPress={onFeed}
          />
        )}

        {view.hasAdults && (
          <RanchActionButton
            label="Breed"
            hint={view.breedHint}
            accessibilityLabel={`Breed the ${definition.name}`}
            tone="neutral"
            disabled={!view.canBreed}
            onPress={onBreed}
          />
        )}
      </View>

      {view.hasAdults && (
        <>
          <Text style={styles.sectionLabel}>Harvest</Text>
          <View style={styles.harvestRow}>
            <View style={styles.harvestIconBox}>
              <AtlasIconSprite
                iconKey={definition.produceIconKey}
                size={28}
              />
            </View>
            <View style={styles.harvestInfo}>
              <Text style={styles.harvestTitle} numberOfLines={1}>
                {definition.produceLabel}
              </Text>
              <Text style={styles.harvestStatus} numberOfLines={1}>
                {view.harvestStatus}
              </Text>
            </View>

            {view.readyQty > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Collect ${view.readyQty} ${definition.produceLabel}`}
                onPress={onCollect}
                style={({ pressed }) => [
                  styles.collectBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.collectBtnText} numberOfLines={1}>
                  Collect ×{view.readyQty}
                </Text>
              </Pressable>
            )}
          </View>

          {progress.isProducing && (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={styles.progressLabel}>
                  Producing {definition.produceLabel}
                </Text>
                <Text style={styles.progressTimer}>
                  {formatGreenhouseCountdown(progress.remainingSec)}
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: progressWidth }]} />
              </View>
            </View>
          )}
        </>
      )}

      {view.showTradeSection && (
        <>
          <Text style={styles.sectionLabel}>Trade</Text>
          <View style={styles.actionRow}>
            {view.showSellAction && (
              <RanchActionButton
                label="Sell adult"
                hint={`+${definition.adultSellFc} FC`}
                accessibilityLabel={`Sell one adult ${definition.adultStageLabel}`}
                tone="neutral"
                disabled={false}
                onPress={onSell}
              />
            )}

            {view.canButcher && (
              <RanchActionButton
                label="Butcher"
                hint={view.butcherHint}
                accessibilityLabel={`Butcher one adult ${definition.adultStageLabel}`}
                tone="danger"
                disabled={false}
                onPress={onButcher}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  penPanel: {
    gap: 9,
    padding: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
  },
  penSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  produceIconBox: {
    width: 38,
    height: 38,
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
    gap: 2,
  },
  penTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  penSubtitle: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  statRow: {
    flexDirection: 'row',
    gap: 6,
  },
  statCell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: 4,
    paddingVertical: 5,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 8,
  },
  statValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  growNote: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '700',
  },
  emptyNote: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
  sectionLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 7,
  },
  harvestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 9,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
  },
  harvestIconBox: {
    width: 40,
    height: 40,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.cardMutedBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  harvestInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  harvestTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  harvestStatus: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  collectBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 11,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 9,
  },
  collectBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '900',
  },
  progressBlock: {
    gap: 5,
  },
  progressMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressLabel: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  progressTimer: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.progressTrack,
    borderRadius: 4,
  },
  progressFill: {
    height: '100%',
    backgroundColor: WOOD_THEME.progressGood,
    borderRadius: 4,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
});
