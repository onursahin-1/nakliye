import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useApiHealth } from '@/features/system/useApiHealth';
import { type UserRole, useSessionStore } from '@/stores/sessionStore';

const ROLE_LABELS: Record<UserRole, string> = {
  driver: 'Şoförüm',
  shipper: 'İşverenim',
};

function healthText(status: 'pending' | 'error' | 'success', data: string | undefined): string {
  if (status === 'pending') return 'Sunucu kontrol ediliyor…';
  if (status === 'error') return 'Sunucuya ulaşılamıyor';
  return data === 'healthy' ? 'Sunucu ve veritabanı hazır' : 'Sunucu hazır değil';
}

/** Geçici açılış ekranı: rol seçimi (UC-07 adım 4) ve sunucu durumu. */
export function HomeScreen() {
  const role = useSessionStore((state) => state.role);
  const setRole = useSessionStore((state) => state.setRole);
  const health = useApiHealth();

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Nakliye
      </Text>
      <Text style={styles.subtitle}>Komisyoncusuz yük ve şoför buluşması</Text>

      <View style={styles.roles}>
        {(Object.keys(ROLE_LABELS) as UserRole[]).map((key) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: role === key }}
            onPress={() => setRole(key)}
            style={[styles.roleButton, role === key && styles.roleButtonSelected]}>
            <Text style={[styles.roleText, role === key && styles.roleTextSelected]}>{ROLE_LABELS[key]}</Text>
          </Pressable>
        ))}
      </View>

      <Text testID="api-health" style={styles.health}>
        {healthText(health.status, health.data)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#121418' },
  title: { fontSize: 34, fontWeight: '700', color: '#EEF0F2' },
  subtitle: { fontSize: 16, color: '#A3A9B3' },
  roles: { flexDirection: 'row', gap: 12 },
  roleButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2F343D',
    backgroundColor: '#1C1F25',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleButtonSelected: { borderColor: '#F5A524', backgroundColor: 'rgba(245,165,36,0.14)' },
  roleText: { fontSize: 16, fontWeight: '600', color: '#EEF0F2' },
  roleTextSelected: { color: '#F7B955' },
  health: { fontSize: 14, color: '#C4C9D1' },
});
