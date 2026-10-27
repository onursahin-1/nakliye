import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radius } from '@/ui/theme';

import type { District, Pin, Province, QuoteView } from './api';
import { dayLabel, decimal, km } from './format';
import { Card, OptionSheet, SelectField } from './ListingUi';
import { DAY_COUNT, dayDate, TIMES, type StopDraft } from './listingModel';
import { checkPin } from './mapPickerModel';
import { MapPicker } from './MapPicker';

type StopProps = {
  mark: 'A' | 'B';
  title: string;
  timeLabel: string;
  stop: StopDraft;
  provinces: Province[];
  district: District | null;
  now: Date;
  error: string | null;
  onChange: (update: (stop: StopDraft) => StopDraft) => void;
};

type Sheet = 'province' | 'district' | 'from' | 'to' | 'map' | null;

/** Yükleme veya teslim yeri: il, ilçe, açık adres, haritada ince ayar, gün ve saat aralığı (pano 18). */
export function StopCard({ mark, title, timeLabel, stop, provinces, district, now, error, onChange }: StopProps) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const province = provinces.find((p) => p.code === stop.provinceCode) ?? null;
  const close = () => setSheet(null);

  return (
    <Card>
      <View style={styles.head}>
        <Text style={[styles.mark, mark === 'B' && styles.markB]}>{mark}</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
      <View style={styles.row}>
        <SelectField label="İl" value={province?.name ?? null} placeholder="Seç" onPress={() => setSheet('province')} />
        <SelectField
          label="İlçe"
          value={district?.name ?? null}
          placeholder={province ? 'Seç' : 'Önce il'}
          onPress={() => province && setSheet('district')}
        />
      </View>
      <View>
        <Text style={styles.fieldLabel}>Açık adres</Text>
        <TextInput
          accessibilityLabel={`${title} açık adres`}
          value={stop.address}
          onChangeText={(address) => onChange((s) => ({ ...s, address }))}
          placeholder="Sokak, numara, OSB, kapı"
          placeholderTextColor={colors.disabledStrong}
          maxLength={300}
          style={styles.input}
        />
      </View>
      {district ? <PinRow district={district} pin={stop.pin} onOpen={() => setSheet('map')} /> : null}
      <DayPicker label={timeLabel} now={now} day={stop.day} onPick={(day) => onChange((s) => ({ ...s, day }))} />
      <View style={styles.row}>
        <SelectField label="Başlangıç" value={stop.from} placeholder="" onPress={() => setSheet('from')} />
        <SelectField label="Bitiş" value={stop.to} placeholder="" onPress={() => setSheet('to')} error={!!error} />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <StopSheets sheet={sheet} close={close} title={title} stop={stop} provinces={provinces} province={province} district={district} onChange={onChange} />
    </Card>
  );
}

type SheetsProps = {
  sheet: Sheet;
  close: () => void;
  title: string;
  stop: StopDraft;
  provinces: Province[];
  province: Province | null;
  district: District | null;
  onChange: StopProps['onChange'];
};

/** İl, ilçe, saat listeleri ve harita. */
function StopSheets({ sheet, close, title, stop, provinces, province, district, onChange }: SheetsProps) {
  return (
    <>
      <OptionSheet
        visible={sheet === 'province'}
        title="İl seç"
        searchable
        options={provinces.map((p) => ({ value: p.code, label: p.name }))}
        selected={stop.provinceCode}
        onClose={close}
        onSelect={(provinceCode) => {
          close();
          if (provinceCode !== stop.provinceCode) onChange((s) => ({ ...s, provinceCode, districtId: null, pin: null }));
        }}
      />
      <OptionSheet
        visible={sheet === 'district'}
        title={`${province?.name ?? ''} · ilçe seç`}
        searchable
        options={(province?.districts ?? []).map((d) => ({ value: d.id, label: d.name }))}
        selected={stop.districtId}
        onClose={close}
        onSelect={(districtId) => {
          close();
          if (districtId !== stop.districtId) onChange((s) => ({ ...s, districtId, pin: null }));
        }}
      />
      <TimeSheet visible={sheet === 'from'} title="Başlangıç saati" value={stop.from} onClose={close} onPick={(from) => onChange((s) => ({ ...s, from }))} />
      <TimeSheet visible={sheet === 'to'} title="Bitiş saati" value={stop.to} onClose={close} onPick={(to) => onChange((s) => ({ ...s, to }))} />
      {district ? (
        <MapPicker
          visible={sheet === 'map'}
          title={`${title} · ${district.name}, ${district.provinceName}`}
          district={district}
          pin={stop.pin}
          onClose={close}
          onSave={(pin) => {
            close();
            onChange((s) => ({ ...s, pin }));
          }}
        />
      ) : null}
    </>
  );
}

function TimeSheet({ visible, title, value, onPick, onClose }: { visible: boolean; title: string; value: string; onPick: (t: string) => void; onClose: () => void }) {
  return (
    <OptionSheet
      visible={visible}
      title={title}
      options={TIMES.map((t) => ({ value: t, label: t }))}
      selected={value}
      onClose={onClose}
      onSelect={(t) => {
        onClose();
        onPick(t);
      }}
    />
  );
}

function PinRow({ district, pin, onOpen }: { district: District; pin: Pin | null; onOpen: () => void }) {
  const away = pin ? checkPin(district, pin).km : 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={pin ? 'Konumu değiştir' : 'Haritada düzelt'} onPress={onOpen} style={styles.pin}>
      <View style={styles.flex}>
        <Text style={styles.pinTitle}>{pin ? 'Konum haritadan seçildi' : 'Konum: ilçe merkezi'}</Text>
        <Text style={styles.pinSub}>
          {pin ? `İlçe merkezine ${decimal(away)} km · şoför bu noktaya gelir` : 'Daha doğru konum için haritada iğneyi kaydır'}
        </Text>
      </View>
      <Text style={styles.link}>{pin ? 'Değiştir' : 'Haritada düzelt'}</Text>
    </Pressable>
  );
}

function DayPicker({ label, now, day, onPick }: { label: string; now: Date; day: number; onPick: (day: number) => void }) {
  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
        {Array.from({ length: DAY_COUNT }, (_, i) => {
          const d = dayLabel(dayDate(now, i));
          const on = i === day;
          const name = i === 0 ? 'Bugün' : i === 1 ? 'Yarın' : d.dow;
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityLabel={`${name} ${d.day} ${d.month}`}
              accessibilityState={{ checked: on }}
              onPress={() => onPick(i)}
              style={[styles.day, on && styles.dayOn]}>
              <Text style={[styles.dayName, on && styles.dayTextOn]}>{name}</Text>
              <Text style={[styles.dayNum, on && styles.dayTextOn]}>{d.day}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Güzergahın altındaki mesafe özeti. */
export function RouteSummary({ quote, loading }: { quote: QuoteView | undefined; loading: boolean }) {
  if (!quote) {
    return loading ? <Text style={styles.summarySub}>Mesafe hesaplanıyor…</Text> : null;
  }
  return (
    <View testID="route-summary" style={styles.summary}>
      <Text style={styles.summaryTitle}>Yaklaşık {km(quote.roadKm)}</Text>
      <Text style={styles.summarySub}>Kuş uçuşu {km(quote.straightKm)} × 1,25 · gerçek yol biraz farklı olabilir</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 32,
    fontWeight: '700',
    color: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  markB: { color: colors.shipper, backgroundColor: colors.shipperSoft },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', gap: 8 },
  fieldLabel: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  input: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
  },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  pinTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  pinSub: { fontSize: 12, color: colors.textMuted },
  link: { fontSize: 14, fontWeight: '600', color: colors.link },
  days: { gap: 6 },
  day: {
    minWidth: 58,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  dayOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  dayName: { fontSize: 12, color: colors.textSecondary },
  dayNum: { fontSize: 16, fontWeight: '700', color: colors.text },
  dayTextOn: { color: colors.link },
  error: { padding: 10, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.dangerSoft, color: colors.dangerText, fontSize: 14, lineHeight: 20 },
  summary: {
    marginTop: 16,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(108,182,240,0.3)',
    backgroundColor: 'rgba(108,182,240,0.10)',
    gap: 2,
  },
  summaryTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  summarySub: { fontSize: 12, color: colors.textMuted },
});
