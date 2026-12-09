import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { StyleSheet, Text } from 'react-native';

import { Tappable } from '@/ui/Tappable';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

const flat = (label: string) => StyleSheet.flatten(screen.getByRole(/button|radio|tab/, { name: label }).props.style);

describe('Tappable (basma efekti)', () => {
  afterEach(async () => {
    await cleanup();
    jest.clearAllMocks();
  });

  it('shrinks a button while pressed and keeps its own style', async () => {
    const onPress = jest.fn();
    await render(
      <Tappable accessibilityRole="button" accessibilityLabel="Kaydet" onPress={onPress} style={{ height: 54 }}>
        <Text>Kaydet</Text>
      </Tappable>,
    );

    expect(flat('Kaydet').height).toBe(54);
    expect(flat('Kaydet').transform).toBeDefined();
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    // Düz buton titreşim vermez.
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it('gives a selection tick for tabs, radios, switches and checkboxes', async () => {
    await render(
      <Tappable accessibilityRole="radio" accessibilityLabel="En yakın" onPress={() => undefined}>
        <Text>En yakın</Text>
      </Tappable>,
    );

    await fireEvent.press(screen.getByRole('radio', { name: 'En yakın' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('fades text links instead of shrinking them, and does nothing on a dismiss backdrop', async () => {
    await render(
      <>
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Değiştir" onPress={() => undefined}>
          <Text>Değiştir</Text>
        </Tappable>
        <Tappable feedback="none" accessibilityRole="button" accessibilityLabel="Pencereyi kapat" onPress={() => undefined} />
      </>,
    );

    expect(flat('Değiştir').opacity).toBeDefined();
    expect(flat('Değiştir').transform).toBeUndefined();
    expect(flat('Pencereyi kapat').opacity).toBeUndefined();
    expect(flat('Pencereyi kapat').transform).toBeUndefined();
  });

  it('passes the pressed state to style and children functions like Pressable', async () => {
    await render(
      <Tappable accessibilityRole="button" accessibilityLabel="Kart" style={({ pressed }) => ({ borderWidth: pressed ? 2 : 1 })}>
        {({ pressed }) => <Text>{pressed ? 'basılı' : 'serbest'}</Text>}
      </Tappable>,
    );

    expect(flat('Kart').borderWidth).toBe(1);
    expect(screen.getByText('serbest')).toBeTruthy();
    await fireEvent(screen.getByRole('button', { name: 'Kart' }), 'pressIn');
    expect(flat('Kart').borderWidth).toBe(2);
    expect(screen.getByText('basılı')).toBeTruthy();
  });
});
