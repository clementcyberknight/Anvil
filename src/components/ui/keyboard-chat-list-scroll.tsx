import { createContext, forwardRef, use } from 'react';
import type { ScrollViewProps } from 'react-native';
import {
  KeyboardChatScrollView,
  type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';
import type { SharedValue } from 'react-native-reanimated';

export interface ChatScrollMetrics {
  readonly extraContentPadding: SharedValue<number>;
  readonly offset: number;
  readonly keyboardLiftBehavior?: 'always' | 'whenAtEnd' | 'persistent' | 'never';
}

export const ChatScrollMetricsContext = createContext<ChatScrollMetrics | null>(
  null,
);

/**
 * Static forwardRef scroll adapter plugging `KeyboardChatScrollView` directly
 * into `@shopify/flash-list` v2 via `renderScrollComponent`.
 *
 * Keeping component identity module-static prevents `FlashList` from unmounting
 * its native `ClippingScrollView` when state updates inside the chat sheet.
 */
export const KeyboardChatFlashListScroll = forwardRef<
  KeyboardChatScrollViewRef,
  ScrollViewProps
>(function KeyboardChatFlashListScroll(props, ref) {
  const metrics = use(ChatScrollMetricsContext);

  if (metrics === null) {
    return (
      <KeyboardChatScrollView
        {...props}
        ref={ref}
        keyboardLiftBehavior="whenAtEnd"
      />
    );
  }

  return (
    <KeyboardChatScrollView
      {...props}
      ref={ref}
      keyboardLiftBehavior={metrics.keyboardLiftBehavior ?? 'always'}
      offset={metrics.offset}
      extraContentPadding={metrics.extraContentPadding}
    />
  );
});
