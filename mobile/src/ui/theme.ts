/**
 * Uygulamanın renk ve ölçüleri (tasarım: açık zemin, koyu kömür kartlar, sarı vurgu).
 * Haritalı arama ekranı koyu kalır; onun renkleri `night` içinde.
 */
export const colors = {
  background: '#F2F2EF',
  surface: '#FFFFFF',
  border: '#E3E3DE',
  inputBorder: '#CFCFC8',
  text: '#24272C',
  textSecondary: '#474B52',
  textMuted: '#6B6F76',
  disabled: '#8E9298',
  disabledStrong: '#A9ACB1',
  /** Sarı: dolgu, düğme, seçili durum. Açık zeminde yazı rengi olarak `link` kullanılır. */
  accent: '#F0B13B',
  accentText: '#24272C',
  /** Açık zeminde okunur koyu amber (bağlantı, "12 km yakında" gibi vurgulu yazılar). */
  link: '#8A5A00',
  accentSoft: '#FBEBC8',
  info: '#2F6FB0',
  shipper: '#2F6FB0',
  shipperSoft: 'rgba(47,111,176,0.10)',
  surfaceRaised: '#F2F2EF',
  success: '#1E7F47',
  successSoft: 'rgba(30,127,71,0.10)',
  successBorder: 'rgba(30,127,71,0.35)',
  danger: '#D93A3A',
  dangerText: '#B3261E',
  dangerSoft: 'rgba(217,58,58,0.10)',
  /** Koyu kömür kartlar (aktif iş, alt sekme çubuğu, koyu düğmeler). */
  ink: '#2A2D33',
  inkRaised: '#3A3D44',
  inkText: '#F4F3EF',
  inkMuted: '#B4B7BD',
  /** Kartın altına düşen yumuşak gölge rengi. */
  shadow: '#1B1D21',
} as const;

/** Koyu harita ekranı (yük arama · harita görünümü). */
export const night = {
  background: '#1B1D21',
  surface: '#26282D',
  surfaceRaised: '#303238',
  border: '#3A3D44',
  text: '#F4F3EF',
  textMuted: '#A9ACB2',
  water: '#232A33',
  road: '#33363C',
} as const;

export const radius = { sm: 8, md: 12, lg: 14, card: 16, xl: 18, sheet: 28, pill: 999 } as const;

/** Başlıklardaki sıkı, kalın yazı. */
export const display = { fontWeight: '800', letterSpacing: -0.8 } as const;

/** Kartların yumuşak gölgesi (iOS gölgesi + Android elevation). */
export const shadow = {
  shadowColor: colors.shadow,
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;
