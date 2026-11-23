import { render, screen } from '@testing-library/react-native';

import type { MarketListing } from '@/features/market/api';
import { MarketCard } from '@/features/market/MarketCard';
import { SORTS } from '@/features/market/searchModel';
import { sampleMarketListing } from '@/test/fetchMock';

const listing = (overrides: Record<string, unknown> = {}) => sampleMarketListing(overrides) as MarketListing;

describe('UC-03 + UC-06 ilan kartında işveren puanı', () => {
  it('shows the shipper average when the shipper has ratings', async () => {
    await render(<MarketCard listing={listing({ shipperRating: 4.5, shipperRatingCount: 12 })} onPress={jest.fn()} />);

    expect(screen.getByText('★ 4,5 (12 puan)')).toBeTruthy();
  });

  it('says there is no rating yet for a new shipper', async () => {
    await render(<MarketCard listing={listing()} onPress={jest.fn()} />);

    expect(screen.getByText('Henüz puan yok')).toBeTruthy();
  });

  it('offers sorting by shipper rating', () => {
    expect(SORTS.map((s) => s.value)).toContain('shipperRating');
  });
});
