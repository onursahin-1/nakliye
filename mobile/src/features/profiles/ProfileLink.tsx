import { useRouter } from 'expo-router';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

/** UC-15 adım 1: karşı tarafın adına dokununca profili açılır. */
export function ProfileLink({ userId, name, style }: { userId: string; name: string; style?: StyleProp<TextStyle> }) {
  const router = useRouter();
  return (
    <Tappable feedback="fade" accessibilityRole="link" accessibilityLabel={`${name} profilini aç`} hitSlop={12} onPress={() => router.push({ pathname: '/profil/[id]', params: { id: userId } })}>
      <View style={styles.row}>
        <Text style={[style, styles.link]}>{name}</Text>
        <Text style={[style, styles.link]}> ›</Text>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' }, link: { color: colors.link } });
