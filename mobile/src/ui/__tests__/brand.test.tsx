import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { fontFor, fonts } from '@/ui/fonts';
import { LAUNCH_MIN_MS, LaunchScreen } from '@/ui/LaunchScreen';
import { Text } from '@/ui/Text';

describe('yazı tipi', () => {
  it('kalınlığa göre Archivo kesimi seçilir; 800 ve üstü Archivo Black', () => {
    expect(fontFor('900')).toBe(fonts.black);
    expect(fontFor('800')).toBe(fonts.black);
    expect(fontFor('bold')).toBe(fonts.bold);
    expect(fontFor('600')).toBe(fonts.semibold);
    expect(fontFor('500')).toBe(fonts.medium);
    expect(fontFor(undefined)).toBe(fonts.regular);
    expect(fontFor('normal')).toBe(fonts.regular);
  });

  it('Text, kalınlığı yazı tipine çevirir; elle verilen yazı tipine dokunmaz', async () => {
    await render(
      <>
        <Text style={{ fontSize: 20, fontWeight: '800' }}>Başlık</Text>
        <Text style={{ fontFamily: 'monospace' }}>Kod</Text>
      </>,
    );
    expect(StyleSheet.flatten(screen.getByText('Başlık').props.style)).toMatchObject({ fontFamily: fonts.black, fontWeight: 'normal', fontSize: 20 });
    expect(StyleSheet.flatten(screen.getByText('Kod').props.style).fontFamily).toBe('monospace');
  });
});

describe('açılış ekranı', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('yazı tipleri gelince adı gösterir, hazır olsa da en az bir süre dokunuşları tutar', async () => {
    const view = await render(<LaunchScreen ready={false} fontsReady={false} />);
    expect(screen.getByTestId('launch-screen')).toBeTruthy();
    expect(screen.queryByText('Nakliye')).toBeNull();

    await view.rerender(<LaunchScreen ready fontsReady />);
    expect(screen.getByText('Nakliye')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(LAUNCH_MIN_MS - 100);
    });
    expect(screen.getByTestId('launch-screen').props.pointerEvents).toBe('auto');
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    // Süre dolunca solmaya başlar ve altındaki ekrana dokunulabilir.
    expect(screen.getByTestId('launch-screen').props.pointerEvents).toBe('none');
  });
});
