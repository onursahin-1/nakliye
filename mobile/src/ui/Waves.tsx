import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from './theme';

/** Koyu başlıkların arkasındaki silik dalga çizgileri (B3 / Yön 1). */
export function Waves() {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden pointerEvents="none">
      {[60, 130, 200, 270].map((y) => (
        <Path
          key={y}
          d={`M-10 ${y} C 80 ${y - 28}, 160 ${y + 26}, 250 ${y - 6} S 360 ${y - 28}, 400 ${y - 8}`}
          stroke={colors.accent}
          strokeOpacity={0.1}
          strokeWidth={1.5}
          fill="none"
        />
      ))}
    </Svg>
  );
}
