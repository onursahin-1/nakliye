import Svg, { Circle, Polygon, Rect } from 'react-native-svg';

import { colors } from './theme';

type Props = {
  size?: number;
  /** false: yalnızca kamyon ve yol (sarı zeminin üstünde kullanmak için). */
  badge?: boolean;
};

/**
 * Nakliye logosu: sarı zeminde kasasında "N" yazan koyu kamyon ve kesik çizgili yol.
 * Çizim tools/logo/make_logo.py ile birebir aynıdır (ikonlar ve panel favicon'u oradan üretilir).
 */
export function Logo({ size = 48, badge = true }: Props) {
  const ink = colors.ink;
  const cut = colors.accent;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {badge ? <Rect width={100} height={100} rx={22} fill={cut} /> : null}
      <Rect x={12} y={25} width={45} height={30} rx={4} fill={ink} />
      <Polygon points="60,33 73,33 85,45 85,55 60,55" fill={ink} />
      <Polygon points="64,37 71.5,37 78,44 64,44" fill={cut} />
      <Polygon points="25.5,48 25.5,32 31,32 38.5,41 38.5,32 44,32 44,48 38.5,48 31,39 31,48" fill={cut} />
      {[27, 73].map((cx) => (
        <Wheel key={cx} cx={cx} ink={ink} cut={cut} />
      ))}
      {[
        [12, 14],
        [34, 14],
        [56, 14],
        [78, 10],
      ].map(([x, w]) => (
        <Rect key={x} x={x} y={71} width={w} height={4} rx={2} fill={ink} />
      ))}
    </Svg>
  );
}

function Wheel({ cx, ink, cut }: { cx: number; ink: string; cut: string }) {
  return (
    <>
      <Circle cx={cx} cy={59} r={10} fill={cut} />
      <Circle cx={cx} cy={59} r={7.5} fill={ink} />
      <Circle cx={cx} cy={59} r={2.8} fill={cut} />
    </>
  );
}
