import { cleanup, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { SecondaryButton } from '@/ui/components';

describe('SecondaryButton (web derlemesinde ince düğme)', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('keeps a 44 px minimum height so flex: 1 cannot collapse it in a column on web', async () => {
    await render(<SecondaryButton label="Mesajlar" onPress={jest.fn()} />);

    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Mesajlar' }).props.style);
    // Web'de flex: 1, "flex-basis: 0%" olur ve sütunda height'ı yok sayar; düğmeyi minHeight korur.
    expect(style.flex).toBe(1);
    expect(style.minHeight).toBe(44);
  });
});
