import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroOutfitPortrait } from '@/components/town/atlas-sprite';
import { WheelOfFate } from '@/components/town/wheel-of-fate';
import {
  HERO_OUTFIT_OPTIONS,
  type HeroOutfitKey,
} from '@/game/hero-outfit-atlas';
import {
  generateSuggestedTownName,
  generateSuggestedYetiName,
} from '@/game/npc-names';
import { useTownSetupStatus } from '@/game/town-db';
import type { WheelOfFateSlice } from '@/game/wheel-of-fate';
import { isLegacyOrWalletUsername } from '@/lib/sync/player-username';

const TOWN_HALL_IMAGE = require('../../../assets/game_asset/Snowy Bear Town Hall.png');

const YETI_BLUE = '#40A7FC';
const PERIWINKLE_ICE = '#C0CEF5';
const OBSIDIAN_BLACK = '#0A0A0A';
const PURE_WHITE = '#FFFFFF';
const FROST_GRAY = '#E2E2E4';
const MUTED_SLATE = '#5C667A';

type SetupStep = 'PLAYER' | 'TOWN' | 'FATE';

const DIRECTION_LABELS: readonly string[] = [
  'Front',
  'Right',
  'Back',
  'Left',
];

const PLAYER_SUGGESTIONS: readonly string[] = [
  generateSuggestedYetiName('hero_preset_1'),
  generateSuggestedYetiName('hero_preset_2'),
];

const TOWN_SUGGESTIONS: readonly string[] = [
  generateSuggestedTownName('charter_preset_1'),
  generateSuggestedTownName('charter_preset_2'),
];

export function TownSetupScreen() {
  const insets = useSafeAreaInsets();
  const { foundTown } = useTownSetupStatus();

  const [step, setStep] = useState<SetupStep>('PLAYER');

  const [playerName, setPlayerName] = useState<string>(() =>
    generateSuggestedYetiName(`boot:${Date.now()}`)
  );

  const [townName, setTownName] = useState<string>(() =>
    generateSuggestedTownName(`boot:${Date.now()}`)
  );

  const [selectedOutfit, setSelectedOutfit] =
    useState<HeroOutfitKey>('explorer');

  const [facingDir, setFacingDir] = useState<0 | 1 | 2 | 3>(0);
  const [animFrame, setAnimFrame] = useState<0 | 1 | 2 | 3>(0);

  const [selectedFate, setSelectedFate] = useState<WheelOfFateSlice | null>(
    null
  );

  const [errorText, setErrorText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (step !== 'PLAYER') {
      return;
    }

    const timer = setInterval(() => {
      setAnimFrame((prev) => {
        const next = (prev + 1) % 4;

        if (next === 1 || next === 2 || next === 3) {
          return next;
        }

        return 0;
      });
    }, 280);

    return () => {
      clearInterval(timer);
    };
  }, [step]);

  const handleTurnYeti = () => {
    void Haptics.selectionAsync();
    setFacingDir((prev) => {
      const next = (prev + 1) % 4;

      if (next === 1 || next === 2 || next === 3) {
        return next;
      }

      return 0;
    });
  };

  const handleRandomizePlayer = () => {
    void Haptics.selectionAsync();
    setErrorText(null);
    setPlayerName(
      generateSuggestedYetiName(`${Date.now()}:${Math.random().toFixed(4)}`)
    );
  };

  const handleSelectPlayerSuggestion = (candidate: string) => {
    void Haptics.selectionAsync();
    setErrorText(null);
    setPlayerName(candidate);
  };

  const handleContinueToTown = () => {
    const cleanPlayer = playerName.trim().slice(0, 28);

    if (cleanPlayer.length < 2) {
      setErrorText('Please enter at least 2 characters for your Yeti name.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    if (isLegacyOrWalletUsername(cleanPlayer)) {
      setErrorText(
        "Choose a real character name instead of 'Founder' or a wallet address."
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    setErrorText(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep('TOWN');
  };

  const handleRandomizeTown = () => {
    void Haptics.selectionAsync();
    setErrorText(null);
    setTownName(
      generateSuggestedTownName(`${Date.now()}:${Math.random().toFixed(4)}`)
    );
  };

  const handleSelectTownSuggestion = (candidate: string) => {
    void Haptics.selectionAsync();
    setErrorText(null);
    setTownName(candidate);
  };

  const handleContinueToFate = () => {
    const cleanTown = townName.trim().slice(0, 48);

    if (cleanTown.length < 2) {
      setErrorText('Please enter at least 2 characters for your town name.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    setErrorText(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep('FATE');
  };

  const handleStartTown = () => {
    const cleanPlayer = playerName.trim().slice(0, 28);
    const cleanTown = townName.trim().slice(0, 48);

    if (cleanPlayer.length < 2 || isLegacyOrWalletUsername(cleanPlayer)) {
      setStep('PLAYER');
      setErrorText(
        "Please enter a valid Yeti character name (not 'Founder' or a wallet address)."
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    if (cleanTown.length < 2) {
      setStep('TOWN');
      setErrorText('Please enter at least 2 characters for your town name.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    if (selectedFate === null) {
      setErrorText('Spin the Wheel of Fate first to discover who you become!');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      return;
    }

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setErrorText(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    foundTown(cleanTown, cleanPlayer, selectedOutfit, selectedFate.id);
  };

  const livePreviewName =
    playerName.trim().length > 0 ? playerName.trim() : 'Your Yeti';

  return (
    <KeyboardAvoidingView
      style={[
        styles.container,
        {
          paddingTop: insets.top + 8,
        },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.stepBar}>
        <Pressable
          onPress={() => {
            setErrorText(null);
            setStep('PLAYER');
          }}
          style={[styles.stepPill, step === 'PLAYER' && styles.stepPillActive]}>
          <Text
            style={[
              styles.stepPillText,
              step === 'PLAYER' && styles.stepPillTextActive,
            ]}>
            1. Yeti
          </Text>
        </Pressable>

        <View style={styles.stepDivider} />

        <Pressable
          onPress={handleContinueToTown}
          style={[styles.stepPill, step === 'TOWN' && styles.stepPillActive]}>
          <Text
            style={[
              styles.stepPillText,
              step === 'TOWN' && styles.stepPillTextActive,
            ]}>
            2. Town
          </Text>
        </Pressable>

        <View style={styles.stepDivider} />

        <Pressable
          onPress={handleContinueToFate}
          style={[styles.stepPill, step === 'FATE' && styles.stepPillActive]}>
          <Text
            style={[
              styles.stepPillText,
              step === 'FATE' && styles.stepPillTextActive,
            ]}>
            3. Fate
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {step === 'PLAYER' ? (
          <>
            <View style={styles.heroCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Turn your Yeti character"
                onPress={handleTurnYeti}
                style={({ pressed }) => [
                  styles.yetiStage,
                  pressed && styles.btnPressed,
                ]}>
                <View style={styles.liveNameplate}>
                  <Text style={styles.liveNameplateText} numberOfLines={1}>
                    {livePreviewName}
                  </Text>
                </View>

                <View style={styles.yetiSpriteFrame}>
                  <HeroOutfitPortrait
                    outfit={selectedOutfit}
                    size={132}
                    direction={facingDir}
                    frame={animFrame}
                  />
                </View>

                <View style={styles.snowPedestal} />

                <Text style={styles.turnHint}>
                  Tap Yeti to turn · {DIRECTION_LABELS[facingDir] ?? 'Front'}
                </Text>
              </Pressable>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.outfitRow}>
                {HERO_OUTFIT_OPTIONS.map((opt) => {
                  const active = opt.id === selectedOutfit;

                  return (
                    <Pressable
                      key={opt.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setSelectedOutfit(opt.id);
                      }}
                      style={({ pressed }) => [
                        styles.outfitCard,
                        active && styles.outfitCardActive,
                        pressed && styles.btnPressed,
                      ]}>
                      <HeroOutfitPortrait outfit={opt.id} size={46} />
                      <Text
                        style={[
                          styles.outfitLabel,
                          active && styles.outfitLabelActive,
                        ]}
                        numberOfLines={1}>
                        {opt.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.title}>Name &amp; Dress Your Yeti</Text>
              <Text style={styles.subtitle}>
                This is who you play as in the valley—neighbors, rivals, and
                traders will know you by this name.
              </Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>PLAYER NAME</Text>

              <TextInput
                value={playerName}
                onChangeText={(next) => {
                  setErrorText(null);
                  setPlayerName(next);
                }}
                placeholder="e.g. Bram"
                placeholderTextColor="#98A2B3"
                maxLength={28}
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={handleContinueToTown}
                style={[styles.input, errorText !== null && styles.inputError]}
              />

              {errorText !== null ? (
                <Text style={styles.errorText}>{errorText}</Text>
              ) : (
                <Text style={styles.helperText}>
                  Shown on your profile, market listings, elections, and town
                  visits.
                </Text>
              )}

              <View style={styles.chipRow}>
                {PLAYER_SUGGESTIONS.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => handleSelectPlayerSuggestion(item)}
                    style={({ pressed }) => [
                      styles.chip,
                      playerName.trim() === item && styles.chipActive,
                      pressed && styles.btnPressed,
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        playerName.trim() === item && styles.chipTextActive,
                      ]}>
                      {item}
                    </Text>
                  </Pressable>
                ))}

                <Pressable
                  onPress={handleRandomizePlayer}
                  style={({ pressed }) => [
                    styles.chip,
                    styles.chipRandom,
                    pressed && styles.btnPressed,
                  ]}>
                  <Text style={styles.chipRandomText}>Random</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : step === 'TOWN' ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setErrorText(null);
                setStep('PLAYER');
              }}
              style={({ pressed }) => [
                styles.selectedPlayerBanner,
                pressed && styles.btnPressed,
              ]}>
              <View style={styles.miniAvatarBox}>
                <HeroOutfitPortrait outfit={selectedOutfit} size={36} />
              </View>
              <View style={styles.selectedPlayerTextCol}>
                <Text style={styles.selectedPlayerLabel}>PLAYING AS</Text>
                <Text style={styles.selectedPlayerName} numberOfLines={1}>
                  {livePreviewName}
                </Text>
              </View>
              <Text style={styles.editLinkText}>Edit</Text>
            </Pressable>

            <View style={styles.heroCard}>
              <Image
                source={TOWN_HALL_IMAGE}
                style={styles.heroImage}
                contentFit="contain"
              />
              <Text style={styles.title}>Name Your Frontier Town</Text>
              <Text style={styles.subtitle}>
                Every citizen arrives with a unique name and their own life
                path—from quiet neighbors and faithful followers and priests to
                bold traders and Summer challengers.
              </Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>TOWN NAME</Text>

              <TextInput
                value={townName}
                onChangeText={(next) => {
                  setErrorText(null);
                  setTownName(next);
                }}
                placeholder="e.g. Frosthaven Crest"
                placeholderTextColor="#98A2B3"
                maxLength={48}
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={handleContinueToFate}
                style={[styles.input, errorText !== null && styles.inputError]}
              />

              {errorText !== null ? (
                <Text style={styles.errorText}>{errorText}</Text>
              ) : (
                <Text style={styles.helperText}>
                  Synced live across multiplayer visits & Town Hall ledgers.
                </Text>
              )}

              <View style={styles.chipRow}>
                {TOWN_SUGGESTIONS.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => handleSelectTownSuggestion(item)}
                    style={({ pressed }) => [
                      styles.chip,
                      townName.trim() === item && styles.chipActive,
                      pressed && styles.btnPressed,
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        townName.trim() === item && styles.chipTextActive,
                      ]}>
                      {item}
                    </Text>
                  </Pressable>
                ))}

                <Pressable
                  onPress={handleRandomizeTown}
                  style={({ pressed }) => [
                    styles.chip,
                    styles.chipRandom,
                    pressed && styles.btnPressed,
                  ]}>
                  <Text style={styles.chipRandomText}>Random</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.rulesCard}>
              <Text style={styles.rulesTitle}>Valley Charter</Text>
              <Text style={styles.ruleLine}>
                • Wheel of Fate: Spin the wheel next to discover what role you
                start with in {townName.trim() || 'your town'}.
              </Text>
              <Text style={styles.ruleLine}>
                • Automatic Paydays: Every salary &amp; shop profit is paid
                automatically every 20 minutes.
              </Text>
              <Text style={styles.ruleLine}>
                • Living Townspeople: Citizens trade, work jobs, or challenge
                for Mayor in Summer elections.
              </Text>
            </View>
          </>
        ) : null}

        {step === 'FATE' && (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.title}>Spin the Wheel of Fate</Text>
              <Text style={styles.subtitle}>
                Will {livePreviewName} take charge of{' '}
                {townName.trim() || 'the valley'} as Town Mayor, or rise from a
                valley craft and win the Summer election?
              </Text>
            </View>

            <View style={styles.formCard}>
              <WheelOfFate
                playerName={livePreviewName}
                playerOutfit={selectedOutfit}
                selectedFate={selectedFate}
                onFateRevealed={(fate) => {
                  setErrorText(null);
                  setSelectedFate(fate);
                }}
              />

              {errorText !== null && (
                <Text style={styles.errorText}>{errorText}</Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom + 14, 26) },
        ]}>
        {step === 'PLAYER' ? (
          <Pressable
            onPress={handleContinueToTown}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.btnPressed,
            ]}>
            <Text style={styles.primaryBtnText}>Next: Name Your Town</Text>
          </Pressable>
        ) : step === 'TOWN' ? (
          <View style={styles.footerRow}>
            <Pressable
              onPress={() => {
                setErrorText(null);
                setStep('PLAYER');
              }}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.secondaryBtn,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.secondaryBtnText}>Back</Text>
            </Pressable>

            <Pressable
              onPress={handleContinueToFate}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.primaryBtnFlex,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.primaryBtnText}>Next: Wheel of Fate</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.footerRow}>
            <Pressable
              onPress={() => {
                setErrorText(null);
                setStep('TOWN');
              }}
              disabled={isSubmitting || selectedFate !== null}
              style={({ pressed }) => [
                styles.secondaryBtn,
                selectedFate !== null && styles.primaryBtnDisabled,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.secondaryBtnText}>Back</Text>
            </Pressable>

            <Pressable
              onPress={handleStartTown}
              disabled={isSubmitting || selectedFate === null}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.primaryBtnFlex,
                (isSubmitting || selectedFate === null) &&
                  styles.primaryBtnDisabled,
                pressed && styles.btnPressed,
              ]}>
              <Text style={styles.primaryBtnText}>
                {isSubmitting
                  ? 'Entering Valley...'
                  : selectedFate !== null
                    ? `Enter as ${selectedFate.title}`
                    : 'Spin Wheel Above'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PURE_WHITE,
  },
  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 8,
  },
  stepPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F2F4F7',
    borderWidth: 1,
    borderColor: FROST_GRAY,
  },
  stepPillActive: {
    backgroundColor: PERIWINKLE_ICE,
    borderColor: YETI_BLUE,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED_SLATE,
  },
  stepPillTextActive: {
    color: OBSIDIAN_BLACK,
    fontWeight: '800',
  },
  stepDivider: {
    width: 18,
    height: 2,
    borderRadius: 1,
    backgroundColor: FROST_GRAY,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 16,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 6,
    backgroundColor: PURE_WHITE,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 2,
    gap: 8,
  },
  yetiStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F7FF',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#D6E8FF',
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  liveNameplate: {
    backgroundColor: PURE_WHITE,
    borderWidth: 1.5,
    borderColor: YETI_BLUE,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    maxWidth: '85%',
  },
  liveNameplateText: {
    fontSize: 14,
    fontWeight: '800',
    color: OBSIDIAN_BLACK,
  },
  yetiSpriteFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  snowPedestal: {
    width: 112,
    height: 16,
    borderRadius: 999,
    backgroundColor: '#D3E6FA',
    marginTop: -12,
  },
  turnHint: {
    marginTop: 4,
    fontSize: 11.5,
    fontWeight: '600',
    color: MUTED_SLATE,
  },
  outfitRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  outfitCard: {
    width: 70,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7FAFF',
    borderWidth: 1.5,
    borderColor: FROST_GRAY,
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 4,
    gap: 3,
  },
  outfitCardActive: {
    backgroundColor: PERIWINKLE_ICE,
    borderColor: YETI_BLUE,
  },
  outfitLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: MUTED_SLATE,
  },
  outfitLabelActive: {
    color: OBSIDIAN_BLACK,
    fontWeight: '800',
  },
  selectedPlayerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0F7FF',
    borderWidth: 1,
    borderColor: '#D6E8FF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  miniAvatarBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PURE_WHITE,
    borderWidth: 1,
    borderColor: FROST_GRAY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedPlayerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  selectedPlayerLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: MUTED_SLATE,
  },
  selectedPlayerName: {
    fontSize: 15,
    fontWeight: '800',
    color: OBSIDIAN_BLACK,
  },
  editLinkText: {
    fontSize: 13,
    fontWeight: '800',
    color: YETI_BLUE,
    paddingHorizontal: 6,
  },
  heroImage: {
    width: 148,
    height: 148,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    color: OBSIDIAN_BLACK,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: MUTED_SLATE,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  formCard: {
    backgroundColor: '#F7FAFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: FROST_GRAY,
    padding: 15,
    gap: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: MUTED_SLATE,
  },
  input: {
    backgroundColor: PURE_WHITE,
    borderWidth: 1.5,
    borderColor: YETI_BLUE,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '700',
    color: OBSIDIAN_BLACK,
  },
  inputError: {
    borderColor: '#D92D20',
  },
  helperText: {
    fontSize: 12,
    color: MUTED_SLATE,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D92D20',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  chip: {
    backgroundColor: PURE_WHITE,
    borderWidth: 1,
    borderColor: FROST_GRAY,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: PERIWINKLE_ICE,
    borderColor: YETI_BLUE,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: OBSIDIAN_BLACK,
  },
  chipTextActive: {
    fontWeight: '800',
  },
  chipRandom: {
    backgroundColor: PERIWINKLE_ICE,
    borderColor: YETI_BLUE,
  },
  chipRandomText: {
    fontSize: 12,
    fontWeight: '800',
    color: OBSIDIAN_BLACK,
  },
  rulesCard: {
    backgroundColor: '#F8F9FB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: FROST_GRAY,
    padding: 14,
    gap: 6,
  },
  rulesTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: OBSIDIAN_BLACK,
  },
  ruleLine: {
    fontSize: 12.5,
    lineHeight: 18,
    color: MUTED_SLATE,
  },
  primaryBtn: {
    backgroundColor: YETI_BLUE,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: YETI_BLUE,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  primaryBtnFlex: {
    flex: 1,
  },
  primaryBtnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: PURE_WHITE,
    letterSpacing: 0.2,
  },
  secondaryBtn: {
    backgroundColor: '#F2F4F7',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: FROST_GRAY,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: OBSIDIAN_BLACK,
  },
  btnPressed: {
    opacity: 0.85,
  },
});
