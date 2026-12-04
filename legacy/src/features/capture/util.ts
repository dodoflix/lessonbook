import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

/** Close a sheet; a deep-linked sheet has nothing to go back to, so land on Today. */
export const closeSheet = () => (router.canGoBack() ? router.back() : router.replace('/'));

export const tapHaptic = () => {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

/** Destructive confirmation; `window.confirm` on web where Alert.alert is a no-op. */
export function confirmDestructive(title: string, message: string, action: string, cancel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
