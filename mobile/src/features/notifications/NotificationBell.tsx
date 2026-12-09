import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { BellIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

import { useInbox } from './api';
import { Tappable } from '@/ui/Tappable';

/** Ana ekrandaki zil: okunmamış bildirim sayısı rozetle gösterilir (99'dan fazlası "99+"). */
export function NotificationBell({ onOpen }: { onOpen: () => void }) {
  const unread = useInbox().data?.unread ?? 0;
  const badge = unread > 99 ? '99+' : String(unread);
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Bildirimler, ${unread} okunmamış` : 'Bildirimler'}
      hitSlop={8}
      onPress={onOpen}
      style={styles.bell}>
      <BellIcon size={24} color={colors.text} />
      {unread > 0 ? (
        <View testID="notification-badge" style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
