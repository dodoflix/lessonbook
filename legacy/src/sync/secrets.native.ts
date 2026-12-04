import * as SecureStore from 'expo-secure-store';

/** Passwords and OAuth tokens live in the Keychain / Android Keystore. */
export const getSecret = (key: string) => SecureStore.getItemAsync(`lessonbook.${key}`);
export const setSecret = (key: string, value: string | null) =>
  value === null ? SecureStore.deleteItemAsync(`lessonbook.${key}`) : SecureStore.setItemAsync(`lessonbook.${key}`, value);
