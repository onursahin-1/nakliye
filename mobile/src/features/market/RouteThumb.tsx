import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { colors } from '@/ui/theme';

type Point = { latitude: number; longitude: number };

/**
 * İlan kartındaki küçük harita çizimi: yükleme (daire) ile teslimi (kare) bağlayan sarı yol.
 * Gerçek harita değildir; yönü yükleme ve teslim noktalarının birbirine göre konumundan çıkarılır.
 */
export function RouteThumb({ from, to, size = 78 }: { from: Point; to: Point; size?: number }) {
  const east = to.longitude >= from.longitude;
  const north = to.latitude >= from.latitude;
  const sx = east ? 14 : 64;
  const ex = east ? 64 : 14;
  const sy = north ? 66 : 14;
  const ey = north ? 14 : 66;
  const path = `M${sx} ${sy} C ${(sx + ex) / 2} ${sy}, ${(sx + ex) / 2} ${ey}, ${ex} ${ey}`;
  return (
    <View style={[styles.box, { width: size, height: size + 8 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 78 86" preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={78} height={86} fill="#ECECE7" />
        <Ellipse cx={14} cy={30} rx={30} ry={12} fill="#D9DFE6" />
        <Path d="M0 54 L78 46" stroke="#FFFFFF" strokeWidth={3} />
        <Path d="M26 0 L30 86" stroke="#FFFFFF" strokeWidth={3} />
        <Path d="M52 0 L56 86" stroke="#FFFFFF" strokeWidth={2} />
        <Path d={path} stroke={colors.accent} strokeWidth={4} fill="none" strokeLinecap="round" />
        <Circle cx={sx} cy={sy} r={5} fill="#FFFFFF" stroke={colors.ink} strokeWidth={3} />
        <Rect x={ex - 5} y={ey - 5} width={10} height={10} fill={colors.ink} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#ECECE7' },
});
