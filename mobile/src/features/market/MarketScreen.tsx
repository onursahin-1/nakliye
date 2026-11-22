import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { FormLayout, Mark, TopBar } from '@/features/listings/ListingUi';
import { usePlaces } from '@/features/listings/useListings';
import { ErrorNote, PrimaryButton } from '@/ui/components';
import { CheckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { MarketListing, MarketPage } from './api';
import { MarketCard } from './MarketCard';
import { MarketMap } from './MarketMap';
import { SearchSheet } from './SearchSheet';
import { defaultSearch, destinationRadiusLabel, RANGES, SORTS, toParams, type MarketSearch, type Place } from './searchModel';
import { useMarketSearch, useStartPlace, type StartPlace } from './useMarket';

/** UC-03: şoför güzergahına göre yük arar; liste ya da harita (tasarım: pano 31–33). */
export function MarketScreen() {
  const router = useRouter();
  const places = usePlaces();
  const start = useStartPlace(places.data);
  const gps = start.status === 'ready' ? start.place : null;
  const [now] = useState(() => new Date());
  const [search, setSearch] = useState<MarketSearch>(defaultSearch);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [sheet, setSheet] = useState(false);

  const origin = search.origin ?? gps;
  const effective = { ...search, origin };
  const results = useMarketSearch(toParams(effective, now));
  const update = (patch: Partial<MarketSearch>) => setSearch((s) => ({ ...s, ...patch }));
  const open = (listing: MarketListing) =>
    router.push({
      pathname: '/pazar/[id]',
      params: { id: listing.id, originLat: String(origin?.latitude ?? ''), originLng: String(origin?.longitude ?? '') },
    });

  return (
    <FormLayout>
      <TopBar title="Yük pazarı" backLabel="Ana ekrana dön" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Summary search={effective} onPress={() => setSheet(true)} />
      <Tabs view={view} onChange={setView} />
      <Filters search={search} onChange={update} />
      <Results
        start={start}
        search={effective}
        page={results.data}
        loading={results.isPending && !!origin}
        error={results.error}
        view={view}
        onOpen={open}
        onChange={update}
        onPickPlace={() => setSheet(true)}
        onPreferences={() => router.push('/tercihler')}
      />
      {places.data ? (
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
      ) : null}
    </FormLayout>
  );
}

function Summary({ search, onPress }: { search: MarketSearch; onPress: () => void }) {
  const origin = search.origin;
  const range = RANGES.find((r) => r.value === search.range)!.summary;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Arama ayarlarını değiştir" onPress={onPress} style={styles.summary}>
      <SummaryRow kind="A" label={origin?.source === 'gps' ? 'Başlangıç · konumundan' : 'Başlangıç'} value={origin?.label ?? 'Seçilmedi'} badge={`+${search.radiusKm} km`} />
      <SummaryRow
        kind="B"
        label="Varış (isteğe bağlı)"
        value={search.destination?.label ?? 'Her yer'}
        badge={search.destination ? destinationRadiusLabel(search.destinationRadius).replace(/^(\d)/, '+$1') : undefined}
      />
      <View style={styles.summaryFoot}>
        <Text style={styles.summaryDate}>Yükleme: {range}</Text>
        <Text style={styles.link}>Değiştir</Text>
      </View>
    </Pressable>
  );
}

function SummaryRow({ kind, label, value, badge }: { kind: 'A' | 'B'; label: string; value: string; badge?: string }) {
  return (
    <View style={styles.summaryRow}>
      <Mark kind={kind} size={28} />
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

function Tabs({ view, onChange }: { view: 'list' | 'map'; onChange: (view: 'list' | 'map') => void }) {
  const tab = (value: 'list' | 'map', label: string) => (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: view === value }} onPress={() => onChange(value)} style={[styles.tab, view === value && styles.tabOn]}>
      <Text style={[styles.tabText, view === value && styles.tabTextOn]}>{label}</Text>
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tab('list', 'Liste')}
      {tab('map', 'Harita')}
    </View>
  );
}

function Filters({ search, onChange }: { search: MarketSearch; onChange: (patch: Partial<MarketSearch>) => void }) {
  return (
    <View style={styles.filters}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Tercihlerime uygun"
        accessibilityState={{ checked: search.matchOnly }}
        onPress={() => onChange({ matchOnly: !search.matchOnly })}
        style={[styles.pill, search.matchOnly && styles.pillOn]}>
        {search.matchOnly ? <CheckIcon size={15} color={colors.link} /> : null}
        <Text style={[styles.pillText, search.matchOnly && styles.pillTextOn]}>Tercihlerime uygun</Text>
      </Pressable>
      {SORTS.map((s) => (
        <Pressable
          key={s.value}
          accessibilityRole="radio"
          accessibilityLabel={`Sırala: ${s.label}`}
          accessibilityState={{ checked: search.sort === s.value }}
          onPress={() => onChange({ sort: s.value })}
          style={[styles.pill, search.sort === s.value && styles.sortOn]}>
          <Text style={styles.pillText}>{s.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type ResultsProps = {
  start: StartPlace;
  search: MarketSearch;
  page: MarketPage | undefined;
  loading: boolean;
  error: Error | null;
  view: 'list' | 'map';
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
  return <Found {...props} page={page} origin={search.origin} />;
}

function Found({ page, search, origin, view, onOpen }: ResultsProps & { page: MarketPage; origin: Place }) {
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
      {view === 'map' ? (
        <MarketMap items={page.items} origin={origin} radiusKm={search.radiusKm} onOpen={onOpen} />
      ) : (
        <View style={styles.list}>
          {page.items.map((listing) => (
            <MarketCard key={listing.id} listing={listing} onPress={() => onOpen(listing)} />
          ))}
        </View>
      )}
    </View>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.small}>{text}</Text>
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
    <View style={[styles.block, styles.empty]}>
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
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.secondary}>
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  small: { fontSize: 13, color: colors.textMuted },
  link: { fontSize: 14, fontWeight: '600', color: colors.link },
  summary: { marginTop: 16, padding: 14, gap: 10, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryValue: { fontSize: 16, fontWeight: '600', color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceRaised, color: colors.text, fontSize: 13, fontWeight: '600' },
  summaryFoot: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: '#2A2E36' },
  summaryDate: { fontSize: 14, color: colors.textSecondary },
  tabs: { marginTop: 14, padding: 4, gap: 4, flexDirection: 'row', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tab: { flex: 1, height: 44, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.border },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  tabTextOn: { color: colors.text },
  filters: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillOn: { borderColor: colors.accent, backgroundColor: 'rgba(245,165,36,0.12)' },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.text },
  pillTextOn: { color: colors.link },
  sortOn: { borderColor: colors.textSecondary, backgroundColor: colors.border },
  block: { marginTop: 16, gap: 10 },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  count: { flexShrink: 1, fontSize: 18, fontWeight: '600', color: colors.text },
  list: { gap: 10 },
  loading: { marginTop: 32, alignItems: 'center', gap: 10 },
  panel: { padding: 18, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  panelTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  panelText: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  empty: { padding: 20, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
  emptyActions: { gap: 8 },
  secondary: { minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.inputBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  secondaryText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
