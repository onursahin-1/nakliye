import type { District, Pin } from './api';
import { decimal } from './format';
import { centerOf, distanceKm, MAX_PIN_KM } from './listingModel';

/** İğne ilçe merkezine bu kadar yakınsa "ilçe merkezi" sayılır ve ayrıca gönderilmez. */
const SAME_AS_CENTER_KM = 0.1;

export type PinCheck = { km: number; far: boolean; note: string; pinToSave: Pin | null };

/** Haritada seçilen noktanın ilçe merkezine uzaklığı; uzaksa kaydedilmez (sunucu da 40 km'de reddeder). */
export function checkPin(district: District, point: Pin): PinCheck {
  const km = distanceKm(centerOf(district), point);
  if (km > MAX_PIN_KM) {
    return { km, far: true, note: `Nokta ${district.name} merkezine ${Math.round(km)} km; ilçeyi değiştir ya da iğneyi yaklaştır.`, pinToSave: null };
  }
  if (km < SAME_AS_CENTER_KM) {
    return { km, far: false, note: 'Şu an ilçe merkezinde', pinToSave: null };
  }
  return { km, far: false, note: `İlçe merkezine ${decimal(km)} km`, pinToSave: point };
}
