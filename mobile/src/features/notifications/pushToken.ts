/**
 * Bu telefonun sunucuya kaydedilmiş Expo push token'ı. Çıkışta sunucudan silinir; böylece hesaptan çıkılan telefona
 * o hesabın bildirimleri gitmez. Uygulama yeniden açılınca giriş sırasında yeniden kaydedilir.
 */
let registered: string | null = null;

export const pushTokenMemory = {
  get: () => registered,
  set: (token: string | null) => {
    registered = token;
  },
};
