import type { PreferencesView } from '@/features/preferences/api';
import {
  adrSummary,
  cargoSummary,
  distanceSummary,
  evaluateForm,
  formActions,
  fromView,
  normalizePlate,
  plateText,
  previewInput,
  regionSummary,
  vehicleSummary,
} from '@/features/preferences/preferencesModel';
import { samplePreferences } from '@/test/fetchMock';

const view = samplePreferences() as PreferencesView;
const allowed = (trailer: string) => view.compatibility.find((c) => c.trailerType === trailer)!.cargoTypes;

describe('preferencesModel (UC-01)', () => {
  it('drops cargo the new trailer cannot carry and says which', () => {
    const form = formActions.pickTrailer(fromView(view), 'tanker', allowed('tanker'));

    expect(form.trailer).toBe('tanker');
    expect(form.cargo).toEqual([]);
    expect(form.dropNote).toBe('Tanker ile taşınamayacağı için çıkarıldı: Paletli genel yük, Gıda (kuru), Kırılabilir / hassas.');
  });

  it('keeps compatible cargo without a note', () => {
    const form = formActions.pickTrailer(fromView(view), 'reefer', allowed('reefer'));

    expect(form.cargo).toEqual(['generalPallet', 'dryFood', 'fragile']);
    expect(form.dropNote).toBeNull();
  });

  it('builds the request with a normalized plate and decimal capacity', () => {
    const form = { ...fromView(view), plate: '34 ab 1234', capacity: '24,5' };

    const { blockers, input } = evaluateForm(form, view);

    expect(blockers).toEqual([]);
    expect(input?.vehicle).toEqual({ plate: '34AB1234', trailerType: 'curtainsider', capacityTons: 24.5 });
  });

  it('never sends ADR classes without a valid ADR document', () => {
    const form = { ...fromView(view), adr: ['flammableLiquids' as const] };

    expect(evaluateForm(form, view).input?.adrClasses).toEqual([]);
    const valid = { ...view, adrDocument: { state: 'valid' as const, validUntil: '2027-02-03' } };
    expect(evaluateForm(form, valid).input?.adrClasses).toEqual(['flammableLiquids']);
  });

  it('lists what blocks saving', () => {
    const empty = fromView({ ...view, vehicle: null, regions: [] });

    expect(evaluateForm(empty, view).blockers).toEqual([
      'Plakayı 16 MK 482 biçiminde yaz.',
      'Kapasiteyi ton olarak yaz (en fazla 40).',
      'Dorse tipini seç.',
      'En az bir yük türü seç.',
      'En az bir çalışma bölgesi seç.',
    ]);
    expect(evaluateForm({ ...fromView(view), capacity: '45' }, view).input).toBeNull();
  });

  it('keeps the distance on 50 km steps between 50 and 3000', () => {
    const form = fromView(view);

    expect(formActions.setDistance(form, 0).maxDistanceKm).toBe(50);
    expect(formActions.setDistance(form, 3100).maxDistanceKm).toBe(3000);
    expect(formActions.setDistance(form, 1049).maxDistanceKm).toBe(1050);
  });

  it('normalizes plates', () => {
    expect(normalizePlate(' 06 abc 12 ')).toBe('06ABC12');
  });

  it('sums up each ticket row briefly (design)', () => {
    const form = fromView(view);

    expect(vehicleSummary(form)).toEqual({ value: '16 MK 482', hint: 'Tenteli dorse · 26 t' });
    expect(vehicleSummary({ ...form, plate: '' })).toMatchObject({ value: 'Araç eklenmedi', muted: true });
    expect(cargoSummary(form, view)).toEqual({ value: 'Paletli, gıda, kırılabilir', hint: '3 / 7 tür · 3 tür dorseye uymaz' });
    expect(adrSummary(form, view)).toMatchObject({ value: 'Kapalı', hint: 'ADR belgesi gerekir' });
    expect(adrSummary({ ...form, adr: ['flammableLiquids'] }, { ...view, adrDocument: { state: 'valid', validUntil: '2027-02-03' } }).value).toBe('Sınıf 3');
    expect(distanceSummary({ ...form, maxDistanceKm: 450 }).value).toBe('En fazla 450 km');
    expect(regionSummary({ ...form, regions: ['marmara', 'blackSea', 'aegean', 'mediterranean'] }).value).toBe('Marmara, Ege +2');
    expect(plateText('34tst102')).toBe('34 TST 102');
  });

  it('builds the preview body without a plate but needs trailer, capacity and cargo', () => {
    const form = fromView(view);

    expect(previewInput({ ...form, plate: '' }, view)?.vehicle).toEqual({ plate: '', trailerType: 'curtainsider', capacityTons: 26 });
    expect(previewInput({ ...form, cargo: [] }, view)).toBeNull();
    expect(previewInput({ ...form, adr: ['flammableLiquids'] }, view)?.adrClasses).toEqual([]);
  });
});
