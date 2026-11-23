import type { ListingView, Province, ReviseListingInput, StopView } from './api';
import { inTurkey } from './format';
import { buildInput, emptyDraft, freightText, type ListingDraft, type StopDraft } from './listingModel';

const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, '0');

/** ISO tarihin, Türkiye saatiyle bugünden kaç gün sonra olduğu ve "HH:mm" saati (formdaki gün/saat biçimi). */
export function dayAndTime(iso: string, now: Date): { day: number; time: string } {
  const at = inTurkey(new Date(iso));
  const today = inTurkey(now);
  const start = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return { day: Math.round((start(at) - start(today)) / DAY_MS), time: `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}` };
}

function stopDraft(stop: StopView, provinces: Province[], now: Date): StopDraft {
  const province = provinces.find((p) => p.name === stop.province);
  const district = province?.districts.find((d) => d.name === stop.district);
  const from = dayAndTime(stop.from, now);
  return {
    provinceCode: province?.code ?? null,
    districtId: district?.id ?? null,
    address: stop.address,
    pin: { latitude: stop.latitude, longitude: stop.longitude },
    day: from.day,
    from: from.time,
    to: dayAndTime(stop.to, now).time,
  };
}

/** UC-09: yayındaki ilandan düzenleme formu. Yerler aynen kalır; yalnızca zaman, yük ve navlun değişir. */
export function draftFromListing(listing: ListingView, provinces: Province[], now: Date): ListingDraft {
  return {
    ...emptyDraft(),
    pickup: stopDraft(listing.pickup, provinces, now),
    delivery: stopDraft(listing.delivery, provinces, now),
    cargo: listing.cargoType,
    weight: String(listing.weightTons).replace('.', ','),
    pallets: listing.palletCount ? String(listing.palletCount) : '',
    trailer: listing.requiredTrailer,
    adr: listing.adrClass !== null,
    adrClass: listing.adrClass,
    freight: freightText(String(Math.round(listing.freight))),
  };
}

/** Kaydetme isteği; yalnızca formdaki tüm adımlar tamamsa çağrılır. */
export function buildRevision(draft: ListingDraft, now: Date): ReviseListingInput {
  const input = buildInput(draft, now);
  return {
    pickupFrom: input.pickup.from,
    pickupTo: input.pickup.to,
    deliveryFrom: input.delivery.from,
    deliveryTo: input.delivery.to,
    cargo: input.cargo,
    freight: input.freight,
  };
}

export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 300;

/** UC-09 2a: gerekçe sunucudaki kuralla aynı (5–300 karakter). */
export function cancelReasonProblem(reason: string): string | null {
  const length = reason.trim().length;
  if (length < CANCEL_REASON_MIN) return `İptal gerekçesini yaz (en az ${CANCEL_REASON_MIN} karakter).`;
  return length > CANCEL_REASON_MAX ? `Gerekçe en fazla ${CANCEL_REASON_MAX} karakter olabilir.` : null;
}
