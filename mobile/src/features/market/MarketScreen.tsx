import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { longDayLabel } from '@/features/listings/format';
import { Mark } from '@/features/listings/ListingUi';
import { usePlaces } from '@/features/listings/useListings';
import { TAB_BAR_SPACE, TabBar } from '@/features/navigation/TabBar';
import { StatusShade } from '@/ui/StatusShade';
import { ErrorNote, PrimaryButton } from '@/ui/components';
import { CheckIcon, ListIcon, MapIcon, SearchIcon } from '@/ui/icons';
import { slideTo, useReduceMotion } from '@/ui/motion';
import { colors, night, radius, shadow } from '@/ui/theme';

import type { MarketListing, MarketPage } from './api';
import { MarketCard } from './MarketCard';
import { MarketMap } from './MarketMap';
import { SearchSheet } from './SearchSheet';
import { destinationRadiusLabel, searchFromParams, RANGES, SORTS, toParams, type MarketSearch, type Place } from './searchModel';
import { useMarketSearch, useStartPlace, type StartPlace } from './useMarket';
import { Tappable } from '@/ui/Tappable';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

type View_ = 'list' | 'map';

/**
 * UC-03: şoför güzergahına göre yük arar (tasarım: "Yük panosu" bilet listesi ve koyu tam ekran harita).
 * Ana ekrandaki "Haritada gör" ekranı harita görünümüyle açar (?view=map); ana ekranın yarıçapı ve tarih aralığı da taşınır.
 */
export function MarketScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ view?: string; radius?: string; range?: string }>();
  const insets = useSafeAreaInsets();
  const places = usePlaces();
  const start = useStartPlace(places.data);
  const gps = start.status === 'ready' ? start.place : null;
  const [now] = useState(() => new Date());
  const [search, setSearch] = useState<MarketSearch>(() => searchFromParams(params));
  const [view, setView] = useState<View_>(params.view === 'map' ? 'map' : 'list');
  const [sheet, setSheet] = useState(false);

  const origin = search.origin ?? gps;
  const effective = { ...search, origin };
  const results = useMarketSearch(toParams(effective, now));
  const update = (patch: Partial<MarketSearch>) => setSearch((s) => ({ ...s, ...patch }));
  const open = (listing: MarketListing) => router.push({ pathname: '/pazar/[id]', params: { id: listing.id, ...originParams(origin) } });

  const resultProps: ResultsProps = {
    start,
    search: effective,
    page: results.data,
    loading: results.isPending && !!origin,
    error: results.error,
    view,
    now,
    onOpen: open,
    onChange: update,
    onPickPlace: () => setSheet(true),
    onPreferences: () => router.push('/tercihler'),
  };

  const sheetView = places.data ? (
    <SearchSheet
      visible={sheet}
      search={search}
      gps={gps}
      provinces={places.data}
      onClose={() => setSheet(false)}
      onApply={(next) => {
        setSearch(next);
        setSheet(false);
      }}
    />
  ) : null;

  if (view === 'map') {
    return (
      <MapMode results={resultProps} radiusKm={search.radiusKm} onView={setView} onSearch={() => setSheet(true)} topInset={insets.top}>
        {sheetView}
      </MapMode>
    );
  }

  const day = longDayLabel(now);
  return (
    <View style={styles.root}>
      <ScrollView
        testID="screen-scroll"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
          <Text style={styles.date}>
            {day.day} {day.month}, {day.dow}
          </Text>
          <Text accessibilityRole="header" style={styles.title}>
            Yük panosu
          </Text>
          <Summary search={effective} onPress={() => setSheet(true)} />
          <View style={styles.controls}>
            <Tabs view={view} onChange={setView} dark compact={false} />
          </View>
        </View>
        <Filters search={search} onChange={update} />
        <Results {...resultProps} />
      </ScrollView>
      <StatusBar style="light" />
      <StatusShade color={colors.ink} />
      <TabBar active="/pazar" />
      {sheetView}
    </View>
  );
}

/** İlan ayrıntısında uzaklığın hesaplanması için başlangıç noktası. */
function originParams(origin: Place | null): { originLat: string; originLng: string } {
  return origin ? { originLat: String(origin.latitude), originLng: String(origin.longitude) } : { originLat: '', originLng: '' };
}

/** Harita görünümünde ilan gösterilebiliyor mu (konum, sonuç, tercih ve hata durumları geçildiyse). */
function mapItems({ search, page, loading, error }: ResultsProps): MarketListing[] | null {
  if (!search.origin || !page || loading || error) return null;
  if (!page.profileReady && search.matchOnly) return null;
  return page.items.length > 0 ? page.items : null;
}

type MapModeProps = {
  results: ResultsProps;
  radiusKm: number;
  topInset: number;
  onView: (view: View_) => void;
  onSearch: () => void;
  children: React.ReactNode;
};

/** Koyu tam ekran harita; üstte arama kutusu ve görünüm seçimi, sonuç yoksa durum paneli. */
function MapMode({ results, radiusKm, topInset, onView, onSearch, children }: MapModeProps) {
  const items = mapItems(results);
  const origin = results.search.origin;
  return (
    <View style={styles.night}>
      <StatusBar style="light" />
      {items && origin ? (
        <MarketMap items={items} origin={origin} radiusKm={radiusKm} now={results.now} onOpen={results.onOpen} bottomInset={TAB_BAR_SPACE} />
      ) : (
        <View style={styles.mapEmpty}>
          <Results {...results} />
        </View>
      )}
      <View pointerEvents="box-none" style={[styles.mapTop, { paddingTop: topInset + 8 }]}>
        <SearchPill search={results.search} onPress={onSearch} />
        <View style={styles.mapChips}>
          <Tabs view="map" onChange={onView} dark />
          <MatchChip search={results.search} onChange={results.onChange} dark count={items?.length} />
        </View>
      </View>
      <TabBar active="/pazar" />
      {children}
    </View>
  );
}

function rangeSummary(search: MarketSearch): string {
  return RANGES.find((r) => r.value === search.range)!.summary;
}

function Summary({ search, onPress }: { search: MarketSearch; onPress: () => void }) {
  const origin = search.origin;
  return (
    <Tappable accessibilityRole="button" accessibilityLabel="Arama ayarlarını değiştir" onPress={onPress} style={styles.summary}>
      <SummaryRow kind="A" label={origin?.source === 'gps' ? 'Başlangıç · konumundan' : 'Başlangıç'} value={origin?.label ?? 'Seçilmedi'} badge={`+${search.radiusKm} km`} />
      <SummaryRow
        kind="B"
        label="Varış (isteğe bağlı)"
        value={search.destination?.label ?? 'Her yer'}
        badge={search.destination ? destinationRadiusLabel(search.destinationRadius).replace(/^(\d)/, '+$1') : undefined}
      />
      <View style={styles.summaryFoot}>
        <Text style={styles.summaryDate}>Yükleme: {rangeSummary(search)}</Text>
        <Text style={styles.link}>Değiştir</Text>
      </View>
    </Tappable>
  );
}

function SummaryRow({ kind, label, value, badge }: { kind: 'A' | 'B'; label: string; value: string; badge?: string }) {
  return (
    <View style={styles.summaryRow}>
      <Mark kind={kind} size={30} />
      <View style={styles.flex}>
        <Text style={styles.small}>{label}</Text>
        <Text style={styles.summaryValue} numberOfLines={1}>
          {value}
        </Text>
      </View>
      {badge ? <Text style={styles.badge}>{badge}</Text> : null}
    </View>
  );
}

/** Harita üstündeki koyu arama kutusu: başlangıç ve kısa özet; dokununca arama ayarları açılır. */
function SearchPill({ search, onPress }: { search: MarketSearch; onPress: () => void }) {
  const where = search.origin ? `${search.origin.province} çevresi` : 'Başlangıç seç';
  const to = search.destination ? ` → ${search.destination.province}` : '';
  return (
    <Tappable accessibilityRole="button" accessibilityLabel="Arama ayarlarını değiştir" onPress={onPress} style={styles.searchPill}>
      <SearchIcon size={22} strokeWidth={2.4} color={colors.accent} />
      <View style={styles.flex}>
        <Text style={styles.searchTitle} numberOfLines={1}>
          {where}
          {to}
        </Text>
        <Text style={styles.searchSub} numberOfLines={1}>
          {search.radiusKm} km · {rangeSummary(search)}
        </Text>
      </View>
    </Tappable>
  );
}

/** Son seçili görünüm: Liste ve Harita ayrı ekranlarda çizildiği için seçim zemini eski taraftan başlayıp kayar. */
let lastView: View_ | null = null;

/** Liste / Harita seçimi: koyu (haritada sarı) zemin seçilen tarafa yaylanarak kayar (tasarım taslağı: "Kayan seçim"). */
/** `dark`: koyu zemin üstünde; `compact`: haritadaki gibi yalnızca yazı kadar geniş. */
function Tabs({ view, onChange, dark = false, compact = dark }: { view: View_; onChange: (view: View_) => void; dark?: boolean; compact?: boolean }) {
  const pill = useSlidingPill(view);
  const tab = (value: View_, label: string) => {
    const on = view === value;
    const color = on ? (dark ? colors.accentText : colors.inkText) : dark ? night.text : colors.textSecondary;
    return (
      <Tappable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={() => onChange(value)}
        onLayout={(event) => pill.measure(value, event)}
        style={[styles.tab, compact && styles.tabCompact, on && !pill.ready && (dark ? styles.tabOnDark : styles.tabOn)]}>
        {value === 'list' ? <ListIcon size={18} color={color} /> : <MapIcon size={18} color={color} />}
        <Text style={[styles.tabText, { color }]}>{label}</Text>
      </Tappable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, dark && styles.tabsDark]}>
      {pill.ready ? (
        <Animated.View
          testID="view-pill"
          pointerEvents="none"
          style={[styles.pillBg, dark ? styles.tabOnDark : styles.tabOn, { left: pill.left, width: pill.width }]}
        />
      ) : null}
      {tab('list', 'Liste')}
      {tab('map', 'Harita')}
    </View>
  );
}

type Box = { x: number; width: number };

/** Sekmeler ölçülünce zemin son görünümün yerinden seçilene kayar; ölçülene kadar seçili sekme kendi zeminini taşır. */
function useSlidingPill(view: View_) {
  const reduce = useReduceMotion();
  const [left] = useState(() => new Animated.Value(0));
  const [width] = useState(() => new Animated.Value(0));
  const [boxes, setBoxes] = useState<Partial<Record<View_, Box>>>({});
  const ready = boxes.list !== undefined && boxes.map !== undefined;

  useEffect(() => {
    if (!ready) return;
    const from = boxes[lastView ?? view]!;
    const to = boxes[view]!;
    left.setValue(from.x);
    width.setValue(from.width);
    // Genişlik yerel sürücüde canlandırılamaz; iki değer de JS tarafında birlikte kayar.
    slideTo(left, to.x, reduce, false);
    slideTo(width, to.width, reduce, false);
    lastView = view;
  }, [ready, view, boxes, reduce, left, width]);

  const measure = (key: View_, event: LayoutChangeEvent) => {
    const { x, width: w } = event.nativeEvent.layout;
    setBoxes((current) => (current[key]?.x === x && current[key]?.width === w ? current : { ...current, [key]: { x, width: w } }));
  };
  return { ready, left, width, measure };
}

const CHIP = {
  light: { base: null, on: { box: { borderColor: colors.ink, backgroundColor: colors.ink }, text: colors.inkText }, text: colors.text },
  dark: { base: { borderColor: night.border, backgroundColor: night.surface }, on: { box: { borderColor: colors.inkText, backgroundColor: colors.inkText }, text: colors.accentText }, text: night.text },
} as const;

function MatchChip({ search, onChange, dark = false, count }: { search: MarketSearch; onChange: (patch: Partial<MarketSearch>) => void; dark?: boolean; count?: number }) {
  const on = search.matchOnly;
  const look = CHIP[dark ? 'dark' : 'light'];
  const textColor = on ? look.on.text : look.text;
  const label = count === undefined ? 'Tercihlerime uygun' : `Tercihlerime uygun · ${count}`;
  return (
    <Tappable
      accessibilityRole="switch"
      accessibilityLabel="Tercihlerime uygun"
      accessibilityState={{ checked: on }}
      onPress={() => onChange({ matchOnly: !on })}
      style={[styles.pill, look.base, on && look.on.box]}>
      {on ? <CheckIcon size={15} color={textColor} /> : null}
      <Text style={[styles.pillText, { color: textColor }]}>{label}</Text>
    </Tappable>
  );
}

function Filters({ search, onChange }: { search: MarketSearch; onChange: (patch: Partial<MarketSearch>) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersScroll} contentContainerStyle={styles.filters}>
      <MatchChip search={search} onChange={onChange} />
      {SORTS.map((s) => {
        const on = search.sort === s.value;
        return (
          <Tappable
            key={s.value}
            accessibilityRole="radio"
            accessibilityLabel={`Sırala: ${s.label}`}
            accessibilityState={{ checked: on }}
            onPress={() => onChange({ sort: s.value })}
            style={[styles.pill, on && styles.sortOn]}>
            <Text style={[styles.pillText, on && styles.sortTextOn]}>{s.label}</Text>
          </Tappable>
        );
      })}
    </ScrollView>
  );
}

type ResultsProps = {
  start: StartPlace;
  search: MarketSearch;
  page: MarketPage | undefined;
  loading: boolean;
  error: Error | null;
  view: View_;
  now: Date;
  onOpen: (listing: MarketListing) => void;
  onChange: (patch: Partial<MarketSearch>) => void;
  onPickPlace: () => void;
  onPreferences: () => void;
};

/** Konum bekleniyor / izin yok (1a) / yükleniyor / hata / tercih yok / sonuç yok (3a) / sonuçlar. */
function Results(props: ResultsProps) {
  const { start, search, page, loading, error } = props;
  if (!search.origin) {
    return start.status === 'locating' ? <Loading text="Konumun alınıyor…" /> : <NoLocation onPick={props.onPickPlace} />;
  }
  if (loading) return <Loading text="İlanlar aranıyor…" />;
  if (error) {
    return (
      <View style={styles.block}>
        <ErrorNote>{error instanceof ApiError ? error.message : 'İlanlar yüklenemedi.'}</ErrorNote>
      </View>
    );
  }
  if (!page) return null;
  if (!page.profileReady && search.matchOnly) return <ProfileNeeded onPreferences={props.onPreferences} onShowAll={() => props.onChange({ matchOnly: false })} />;
  if (page.items.length === 0) return <Empty search={search} hidden={page.hiddenCount} onChange={props.onChange} />;
  return <Found {...props} page={page} />;
}

function Found({ page, search, now, onOpen }: ResultsProps & { page: MarketPage }) {
  const unfit = page.items.filter((i) => !i.fits).length;
  const title = search.matchOnly ? `Güzergahına uygun ${page.items.length} ilan` : `${page.items.length} ilan${unfit ? ` · ${unfit} tanesi aracına uymuyor` : ''}`;
  return (
    <View style={styles.block}>
      <View style={styles.countRow}>
        <Text accessibilityRole="header" style={styles.count}>
          {title}
        </Text>
        <Text style={styles.small}>Şoföre geçecek</Text>
      </View>
      {search.matchOnly && page.hiddenCount > 0 ? <Text style={styles.small}>{page.hiddenCount} ilan aracına ya da tercihlerine uymadığı için gizlendi.</Text> : null}
      <View style={styles.list}>
        {page.items.map((listing, i) => (
          <Appear key={listing.id} index={i}>
            <MarketCard listing={listing} now={now} highlight={i === 0 && listing.fits} onPress={() => onOpen(listing)} />
          </Appear>
        ))}
      </View>
    </View>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <View style={styles.loading}>
      <Text style={styles.small}>{text}</Text>
      <SkeletonList count={3} label={text} />
    </View>
  );
}

function NoLocation({ onPick }: { onPick: () => void }) {
  return (
    <View style={[styles.block, styles.panel]}>
      <Text style={styles.panelTitle}>Nereden yük almak istiyorsun?</Text>
      <Text style={styles.panelText}>Konum izni yok. Başlangıç olarak bir il ya da ilçe seç; istersen konum iznini telefonun ayarlarından açabilirsin.</Text>
      <PrimaryButton label="İl ya da ilçe seç" onPress={onPick} />
    </View>
  );
}

function ProfileNeeded({ onPreferences, onShowAll }: { onPreferences: () => void; onShowAll: () => void }) {
  return (
    <View style={[styles.block, styles.panel]}>
      <Text style={styles.panelTitle}>Önce aracını ve yük tercihlerini kaydet</Text>
      <Text style={styles.panelText}>Hangi ilanların sana uyduğunu bulmak için aracının dorse tipini, kapasitesini ve çalıştığın bölgeleri bilmemiz gerekiyor.</Text>
      <PrimaryButton label="Yük tercihlerim" onPress={onPreferences} />
      <SecondaryLink label="Yine de tüm ilanları göster" onPress={onShowAll} />
    </View>
  );
}

function Empty({ search, hidden, onChange }: { search: MarketSearch; hidden: number; onChange: (patch: Partial<MarketSearch>) => void }) {
  return (
    <View style={[styles.block, styles.panel]}>
      <Text style={styles.panelTitle}>Bu güzergahta şu an uygun ilan yok</Text>
      <Text style={styles.panelText}>
        Yarıçapı büyütebilir, varışı kaldırabilir ya da tarih aralığını uzatabilirsin. Tercihlerine uyan yeni bir ilan yayınlanınca bildirim alırsın.
        {hidden > 0 ? ` ${hidden} ilan aracına ya da tercihlerine uymadığı için gizlendi.` : ''}
      </Text>
      <View style={styles.emptyActions}>
        {search.radiusKm < 100 ? <SecondaryLink label="Yarıçapı 100 km yap" onPress={() => onChange({ radiusKm: 100 })} /> : null}
        {search.destination ? <SecondaryLink label="Varışı kaldır" onPress={() => onChange({ destination: null })} /> : null}
        {search.range !== 'week' ? <SecondaryLink label="7 güne uzat" onPress={() => onChange({ range: 'week' })} /> : null}
        {hidden > 0 ? <SecondaryLink label="Uymayanları da göster" onPress={() => onChange({ matchOnly: false })} /> : null}
      </View>
    </View>
  );
}

function SecondaryLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" onPress={onPress} style={styles.secondary}>
      <Text style={styles.secondaryText}>{label}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  night: { flex: 1, backgroundColor: night.background },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE },
  flex: { flex: 1 },
  hero: { marginHorizontal: -20, paddingHorizontal: 20, paddingBottom: 20, backgroundColor: colors.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  date: { fontSize: 15, color: colors.inkMuted },
  title: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1.4, color: colors.inkText },
  small: { fontSize: 13, color: colors.textMuted },
  link: { fontSize: 14, fontWeight: '700', color: colors.link },
  summary: { marginTop: 16, padding: 16, gap: 12, borderRadius: radius.sheet - 4, backgroundColor: colors.surface, ...shadow },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryValue: { fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.background, color: colors.text, fontSize: 13, fontWeight: '700' },
  summaryFoot: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  summaryDate: { fontSize: 14, color: colors.textSecondary },
  controls: { marginTop: 14 },
  tabs: { padding: 4, gap: 4, flexDirection: 'row', borderRadius: radius.lg + 4, backgroundColor: '#E6E6E1' },
  tabsDark: { backgroundColor: night.surface, borderWidth: 1, borderColor: night.border },
  tab: { flex: 1, minWidth: 92, height: 44, paddingHorizontal: 12, borderRadius: radius.md + 2, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.ink },
  tabCompact: { flex: 0, minWidth: 0 },
  tabOnDark: { backgroundColor: colors.accent },
  pillBg: { position: 'absolute', top: 4, bottom: 4, borderRadius: radius.md + 2 },
  tabText: { fontSize: 15, fontWeight: '700' },
  filtersScroll: { flexGrow: 0, marginTop: 12, marginHorizontal: -20 },
  filters: { paddingHorizontal: 20, gap: 8 },
  pill: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: { fontSize: 14, fontWeight: '700', color: colors.text },
  sortOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  sortTextOn: { color: colors.accentText },
  block: { marginTop: 18, gap: 10 },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  count: { flexShrink: 1, fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  list: { gap: 12 },
  loading: { marginTop: 24, gap: 10 },
  panel: { padding: 18, borderRadius: radius.sheet - 4, backgroundColor: colors.surface, ...shadow },
  panelTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  panelText: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  emptyActions: { gap: 8 },
  secondary: { minHeight: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.inputBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  secondaryText: { fontSize: 15, fontWeight: '700', color: colors.text },
  mapTop: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, gap: 10 },
  mapChips: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mapEmpty: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: 140, paddingBottom: TAB_BAR_SPACE },
  searchPill: {
    minHeight: 64,
    paddingHorizontal: 18,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: night.border,
    backgroundColor: night.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...shadow,
    shadowOpacity: 0.3,
  },
  searchTitle: { fontSize: 17, fontWeight: '800', color: night.text },
  searchSub: { fontSize: 14, color: night.textMuted },
});
