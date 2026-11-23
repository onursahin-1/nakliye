import { averageText, criteriaFor, draftError, emptyDraft, scoreText, starsText, toInput } from '../ratingModel';

describe('UC-06 puanlama modeli', () => {
  it('names the criteria after the side being rated', () => {
    expect(criteriaFor('shipper').map((c) => c.label)).toEqual(['Genel', 'Yük zamanında hazırdı', 'İletişim', 'Ödeme hızı']);
    expect(criteriaFor('driver').map((c) => c.label)).toEqual(['Genel', 'Zamanında teslim', 'İletişim', 'Yüke özen']);
  });

  it('asks for every score between 1 and 5 (boundary values)', () => {
    const full = { ...emptyDraft(), overall: 5, timeliness: 1, communication: 3, reliability: 4 };

    expect(draftError(emptyDraft())).toBe('Her başlık için 1 ile 5 arasında yıldız seç.');
    expect(draftError({ ...full, overall: 0 })).not.toBeNull();
    expect(draftError({ ...full, overall: 6 })).not.toBeNull();
    expect(draftError(full)).toBeNull();
  });

  it('limits the comment to 1000 characters', () => {
    const full = { overall: 5, timeliness: 5, communication: 5, reliability: 5 };

    expect(draftError({ ...full, comment: 'a'.repeat(1000) })).toBeNull();
    expect(draftError({ ...full, comment: 'a'.repeat(1001) })).toBe('Yorum en fazla 1000 karakter olabilir.');
  });

  it('sends a blank comment as null and trims the rest', () => {
    const full = { overall: 5, timeliness: 4, communication: 3, reliability: 2 };

    expect(toInput({ ...full, comment: '   ' }).comment).toBeNull();
    expect(toInput({ ...full, comment: '  Ödeme hızlıydı. ' })).toEqual({ ...full, comment: 'Ödeme hızlıydı.' });
  });

  it('formats the average in Turkish style', () => {
    expect(scoreText(4.5)).toBe('4,5');
    expect(averageText(4.5, 12)).toBe('★ 4,5 (12 puan)');
    expect(averageText(null, 0)).toBe('Henüz puan yok');
    expect(starsText(3)).toBe('★★★☆☆');
    expect(starsText(9)).toBe('★★★★★');
  });
});
