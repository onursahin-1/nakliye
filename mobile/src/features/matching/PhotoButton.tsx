import { useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { API_URL } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';
import { CloseIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

type LoadState = 'loading' | 'shown' | 'error';

/**
 * UC-12, UC-13, UC-14: yükleme, teslim, itiraz ve mesaj fotoğrafını açar. Fotoğraflar yalnızca işin taraflarına açık
 * olduğu için (R2, R4) istek oturum token'ıyla gider; sunucu "no-store" döndüğü için cihazda önbelleğe yazılmaz.
 * İlk deneme başarısız olursa (ör. token'ın süresi dolmuş) oturum bir kez yenilenip yeniden denenir.
 */
export function PhotoButton({ path, label }: { path: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={() => setOpen(true)}>
        <Text style={styles.link}>Fotoğrafı gör</Text>
      </Tappable>
      {open ? <PhotoViewer path={path} label={label} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PhotoViewer({ path, label, onClose }: { path: string; label: string; onClose: () => void }) {
  const token = useAuthStore((state) => state.accessToken);
  const refresh = useAuthStore((state) => state.refresh);
  const [state, setState] = useState<LoadState>('loading');
  const [retried, setRetried] = useState(false);
  const onError = () => {
    if (retried) {
      setState('error');
      return;
    }
    setRetried(true);
    void refresh();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Fotoğrafı kapat" onPress={onClose} style={styles.close}>
          <CloseIcon size={24} color="#FFFFFF" />
        </Tappable>
        {token ? (
          <Image
            key={token}
            testID="protected-photo"
            accessibilityLabel={label}
            source={{ uri: `${API_URL}${path}`, headers: { Authorization: `Bearer ${token}` }, cache: 'reload' }}
            resizeMode="contain"
            style={styles.image}
            onLoad={() => setState('shown')}
            onError={onError}
          />
        ) : null}
        {state === 'loading' ? <ActivityIndicator style={styles.overlay} color={colors.accent} /> : null}
        {state === 'error' ? <Text style={[styles.overlay, styles.error]}>Fotoğraf yüklenemedi. İnternet bağlantını kontrol edip yeniden aç.</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  link: { fontSize: 14, fontWeight: '600', color: colors.link },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', padding: 16 },
  close: {
    position: 'absolute',
    top: 48,
    right: 16,
    zIndex: 1,
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  image: { width: '100%', height: '80%' },
  overlay: { position: 'absolute', alignSelf: 'center' },
  error: { color: '#FFFFFF', fontSize: 15, textAlign: 'center', paddingHorizontal: 24 },
});
