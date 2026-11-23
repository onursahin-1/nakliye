import type { RatingInput } from './api';

export const COMMENT_MAX = 1000;

export type Criterion = 'overall' | 'timeliness' | 'communication' | 'reliability';

/** Puanlanan tarafın rolü. Şoför işvereni, işveren şoförü puanlar. */
export type RateeRole = 'driver' | 'shipper';

/** UC-06 adım 2: alt kriterlerin adı puanlanan tarafa göre değişir. */
export function criteriaFor(ratee: RateeRole): { key: Criterion; label: string }[] {
  const shared = { key: 'communication' as const, label: 'İletişim' };
  if (ratee === 'shipper') {
    return [
      { key: 'overall', label: 'Genel' },
      { key: 'timeliness', label: 'Yük zamanında hazırdı' },
      shared,
      { key: 'reliability', label: 'Ödeme hızı' },
    ];
  }
  return [
    { key: 'overall', label: 'Genel' },
    { key: 'timeliness', label: 'Zamanında teslim' },
    shared,
    { key: 'reliability', label: 'Yüke özen' },
  ];
}

export type RatingDraft = Record<Criterion, number> & { comment: string };

export function emptyDraft(): RatingDraft {
  return { overall: 0, timeliness: 0, communication: 0, reliability: 0, comment: '' };
}

/** Gönderilmeden önce ekranda gösterilecek ilk hata; her şey tamamsa null. */
export function draftError(draft: RatingDraft): string | null {
  const scores = [draft.overall, draft.timeliness, draft.communication, draft.reliability];
  if (scores.some((score) => !Number.isInteger(score) || score < 1 || score > 5)) return 'Her başlık için 1 ile 5 arasında yıldız seç.';
  if (draft.comment.trim().length > COMMENT_MAX) return `Yorum en fazla ${COMMENT_MAX} karakter olabilir.`;
  return null;
}

/** Boş yorum gönderilmez. */
export function toInput(draft: RatingDraft): RatingInput {
  const comment = draft.comment.trim();
  return {
    overall: draft.overall,
    timeliness: draft.timeliness,
    communication: draft.communication,
    reliability: draft.reliability,
    comment: comment.length > 0 ? comment : null,
  };
}

/** 4.5 → "4,5" */
export function scoreText(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

/** Profil ve ilan kartındaki özet: "★ 4,5 (12 puan)" ya da "Henüz puan yok". */
export function averageText(average: number | null, count: number): string {
  if (average === null || count === 0) return 'Henüz puan yok';
  return `★ ${scoreText(average)} (${count} puan)`;
}

/** 3 → "★★★☆☆" */
export function starsText(score: number): string {
  const full = Math.max(0, Math.min(5, Math.round(score)));
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}
