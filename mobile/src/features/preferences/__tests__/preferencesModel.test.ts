import type { PreferencesView } from '@/features/preferences/api';
import { evaluateForm, formActions, fromView, normalizePlate } from '@/features/preferences/preferencesModel';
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
});
