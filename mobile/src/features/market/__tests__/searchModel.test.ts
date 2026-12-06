import type { Province } from '@/features/listings/api';
import type { DriverFitView, MarketListing } from '@/features/market/api';
import { defaultSearch, fitLine, nearestDistrict, nearText, placeOf, rangeOf, searchFromParams, toParams, unmetText } from '@/features/market/searchModel';
import { sampleMarketDetail, sampleMarketListing, samplePlaces } from '@/test/fetchMock';

// 27 Ekim 2026 Salı 10:00 TSİ
const NOW = new Date('2026-10-27T07:00:00Z');
const places = samplePlaces() as Province[];
const listing = (overrides: Record<string, unknown> = {}) => sampleMarketListing(overrides) as MarketListing;
const driver = sampleMarketDetail().driver as DriverFitView;

describe('yük pazarı arama modeli (UC-03)', () => {
  it('ana ekrandan gelen yarıçap ve tarih aralığı aramaya taşınır; geçersiz değer varsayılanı bozmaz', () => {
    expect(searchFromParams({ radius: '100', range: 'today' })).toMatchObject({ radiusKm: 100, range: 'today' });
    expect(searchFromParams({ radius: '77', range: 'yarın' })).toEqual(defaultSearch());
    expect(searchFromParams({})).toEqual(defaultSearch());
  });

  it('names the start after the nearest district', () => {
    const district = nearestDistrict(places, { latitude: 40.23, longitude: 28.9 });

    expect(district?.name).toBe('Nilüfer');
    expect(placeOf(district!, 'gps')).toMatchObject({ label: 'Bursa · Nilüfer', province: 'Bursa', source: 'gps' });
    expect(nearestDistrict([], { latitude: 0, longitude: 0 })).toBeNull();
  });

  it('turns date choices into Turkey-time ranges', () => {
    expect(rangeOf('today', NOW)).toEqual({ from: NOW.toISOString(), until: '2026-10-27T23:59:00+03:00' });
    expect(rangeOf('tomorrow', NOW)).toEqual({ from: '2026-10-28T00:00:00+03:00', until: '2026-10-28T23:59:00+03:00' });
    expect(rangeOf('three', NOW).until).toBe('2026-10-29T23:59:00+03:00');
    expect(rangeOf('week', NOW).until).toBe('2026-11-02T23:59:00+03:00');
  });

  it('builds the query, with a destination radius or a whole province', () => {
    const nilufer = placeOf(places[1].districts[0], 'gps');
    const sincan = placeOf(places[0].districts[1], 'place');
    const base = { ...defaultSearch(), origin: nilufer };

    expect(toParams(defaultSearch(), NOW)).toBeNull();
    expect(toParams(base, NOW)).toMatchObject({ originLat: '40.2156', radiusKm: '50', matchOnly: 'true', sort: 'nearest' });
    expect(toParams({ ...base, destination: sincan }, NOW)).toMatchObject({ destLat: '39.9659', destRadiusKm: '50' });
    const province = toParams({ ...base, destination: sincan, destinationRadius: 'province' }, NOW)!;
    expect(province.destProvince).toBe('Ankara');
    expect(province.destLat).toBeUndefined();
  });

  it('explains in one line why a listing does not fit', () => {
    expect(unmetText(listing({ unmet: ['trailer'], requiredTrailer: 'reefer' }))).toBe('Frigorifik gerekli');
    expect(unmetText(listing({ unmet: ['capacity'] }))).toBe('18 t yük, aracının kapasitesini aşıyor');
    expect(unmetText(listing({ unmet: ['cargoType'] }))).toBe('Gıda (kuru) tercihlerinde yok');
    expect(unmetText(listing({ unmet: ['regions'] }))).toBe('Marmara → İç Anadolu, çalıştığın bölgelerin dışında');
    expect(unmetText(listing({ unmet: ['distance'] }))).toBe('383 km, en fazla mesafeni aşıyor');
    expect(unmetText(listing({ unmet: ['adr'], adrClass: 'flammableLiquids' }))).toBe('ADR sınıf 3 için belge ya da tercih uymuyor');
    expect(unmetText(listing({ unmet: [] }))).toBe('Önce aracını ve yük tercihlerini kaydet');
    expect(nearText(0.4)).toBe("Sana 1 km'den yakın");
    expect(nearText(6.2)).toBe('Sana 6,2 km');
  });

  it('writes each fit rule for the detail page', () => {
    const l = listing();
    expect(fitLine({ rule: 'trailer', ok: true }, l, driver)).toBe('Tenteli dorse, aracınla aynı');
    expect(fitLine({ rule: 'trailer', ok: false }, listing({ requiredTrailer: 'reefer' }), driver)).toBe('Frigorifik gerekli; senin aracın: Tenteli dorse');
    expect(fitLine({ rule: 'capacity', ok: true }, l, driver)).toBe('18 t, 26 t kapasitenin içinde');
    expect(fitLine({ rule: 'capacity', ok: false }, l, { ...driver, capacityTons: 12 })).toBe('18 t yük, aracının 12 t kapasitesini aşıyor');
    expect(fitLine({ rule: 'cargoType', ok: true }, l, driver)).toBe('Gıda (kuru) tercihlerinde');
    expect(fitLine({ rule: 'regions', ok: true }, l, driver)).toBe('Marmara → İç Anadolu, bölgelerinde');
    expect(fitLine({ rule: 'regions', ok: false }, l, { ...driver, regions: ['marmara'] })).toBe('İç Anadolu çalıştığın bölgelerde değil');
    expect(fitLine({ rule: 'distance', ok: true }, l, driver)).toBe('383 km, en fazla 1.000 km içinde');
    expect(fitLine({ rule: 'distance', ok: false }, l, { ...driver, maxDistanceKm: 300 })).toBe('383 km; en fazla mesafen 300 km');
    const adr = listing({ adrClass: 'flammableLiquids' });
    expect(fitLine({ rule: 'adr', ok: false }, adr, driver)).toBe('ADR sınıf 3 için geçerli ADR belgesi gerekli');
    expect(fitLine({ rule: 'adr', ok: false }, adr, { ...driver, adrDocumentValid: true })).toBe('ADR sınıf 3 tercihlerinde yok');
    expect(fitLine({ rule: 'adr', ok: true }, adr, driver)).toBe('ADR sınıf 3, belgen geçerli');
  });
});
