import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Yenileme token'ı cihazın güvenli deposunda (iOS Keychain, Android Keystore) tutulur.
 * Erişim token'ı yalnızca bellekte durur. Web'de güvenli depo olmadığı için token kalıcı yazılmaz;
 * sayfa yenilenince yeniden giriş gerekir.
 */
const REFRESH_TOKEN_KEY = 'nakliye.refreshToken';

const isWeb = Platform.OS === 'web';

export const tokenStorage = {
  async getRefreshToken(): Promise<string | null> {
    return isWeb ? null : SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async setRefreshToken(token: string): Promise<void> {
    if (!isWeb) await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  },

  async clear(): Promise<void> {
    if (!isWeb) await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  },
};
