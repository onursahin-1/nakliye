/**
 * Nakliye logosu: sarı zeminde kasasında "N" yazan koyu kamyon ve kesik çizgili yol.
 * Mobil uygulamadaki Logo ve tools/logo/make_logo.py ile aynı çizim (favicon.svg oradan üretilir).
 */
export function Logo({ size = 40 }: { size?: number }) {
  const ink = '#2A2D33'
  const cut = '#F0B13B'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect width="100" height="100" rx="22" fill={cut} />
      <rect x="12" y="25" width="45" height="30" rx="4" fill={ink} />
      <polygon points="60,33 73,33 85,45 85,55 60,55" fill={ink} />
      <polygon points="64,37 71.5,37 78,44 64,44" fill={cut} />
      <polygon points="25.5,48 25.5,32 31,32 38.5,41 38.5,32 44,32 44,48 38.5,48 31,39 31,48" fill={cut} />
      {[27, 73].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="59" r="10" fill={cut} />
          <circle cx={cx} cy="59" r="7.5" fill={ink} />
          <circle cx={cx} cy="59" r="2.8" fill={cut} />
        </g>
      ))}
      {[
        [12, 14],
        [34, 14],
        [56, 14],
        [78, 10],
      ].map(([x, w]) => (
        <rect key={x} x={x} y="71" width={w} height="4" rx="2" fill={ink} />
      ))}
    </svg>
  )
}
