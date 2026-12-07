import { Modal, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { PrimaryButton } from '@/ui/components';
import { colors } from '@/ui/theme';

import type { District, Pin } from './api';

type Props = {
  visible: boolean;
  title: string;
  district: District;
  pin: Pin | null;
  onSave: (pin: Pin | null) => void;
  onClose: () => void;
};

/** Web sürümünde harita yok (react-native-maps yalnızca telefonda çalışır); ilçe merkezi kullanılır. */
export function MapPicker({ visible, title, onClose }: Props) {
  return (
    <Modal visible={visible} onRequestClose={onClose}>
      <View style={styles.root}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>Harita yalnızca telefonda açılır. Web sürümünde ilçe merkezi kullanılır.</Text>
        <PrimaryButton label="Kapat" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, gap: 16, justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.textMuted },
});
