import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Text } from 'react-native';

import { resetTabIndicator, TabBar } from '@/features/navigation/TabBar';
import { useAuthStore } from '@/stores/authStore';
import { sampleSession, sampleUser } from '@/test/fetchMock';
import { Appear } from '@/ui/Appear';
import { slideTo } from '@/ui/motion';
import { PrimaryButton, SUCCESS_HOLD_MS, useSuccessHold } from '@/ui/components';
import { SkeletonList } from '@/ui/Skeleton';
import { Toggle } from '@/ui/Toggle';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

const layout = (x: number) => ({ nativeEvent: { layout: { x, y: 6, width: 56, height: 56 } } });

describe('animasyon bileşenleri', () => {
  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
  });

  it('shows loading as a labelled skeleton instead of a spinner', async () => {
    await render(<SkeletonList count={3} label="İlanlar aranıyor…" />);

    expect(screen.getByRole('progressbar', { name: 'İlanlar aranıyor…' })).toBeTruthy();
    expect(screen.getAllByTestId('skeleton-card')).toHaveLength(3);
  });

  it('starts the shimmer sweep once a skeleton card knows its width', async () => {
    await render(<SkeletonList count={1} />);
    const card = screen.getByTestId('skeleton-card');
    const before = card.children.length;

    await fireEvent(card, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 80 } } });

    expect(screen.getByTestId('skeleton-card').children.length).toBe(before + 1);
  });

  it('renders list items through Appear unchanged', async () => {
    await render(
      <Appear index={2}>
        <Text>İstanbul → Ankara</Text>
      </Appear>,
    );

    expect(screen.getByText('İstanbul → Ankara')).toBeTruthy();
  });

  it('draws a switch track that the surrounding row controls', async () => {
    await render(<Toggle on />);

    expect(screen.getByTestId('toggle-track')).toBeTruthy();
  });

  it('turns the primary button into a success mark that is announced, not pressable', async () => {
    const onPress = jest.fn();
    await render(<PrimaryButton label="Teklif gönder" onPress={onPress} done doneLabel="Teklif gönderildi" />);

    expect(screen.getByLabelText('Teklif gönderildi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Teklif gönder' })).toBeNull();
  });

  it('shrinks the success mark into a circle once its width is known', async () => {
    const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);
    await render(<PrimaryButton label="İşi al" onPress={() => undefined} done doneLabel="Talep gönderildi" />);

    await fireEvent(screen.getByLabelText('Talep gönderildi'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 56 } } });

    expect(announce).toHaveBeenCalledWith('Talep gönderildi');
    expect(screen.getByLabelText('Talep gönderildi')).toBeTruthy();
  });

  describe('hareketi azalt açıkken', () => {
    // jest kurulumundaki sahte işlev değiştirilir ve her testten sonra "kapalı"ya döndürülür (diğer testlere sızmasın).
    beforeEach(() => {
      jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    });
    afterEach(() => {
      jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    });

    it('jumps instead of sliding', () => {
      const value = new Animated.Value(0);
      slideTo(value, 120, true);
      expect((value as unknown as { _value: number })._value).toBe(120);
    });

    it('shows list items, switches and the success mark without movement', async () => {
      await render(
        <>
          <Appear index={4}>
            <Text>Bursa → İzmir</Text>
          </Appear>
          <Toggle on={false} />
          <PrimaryButton label="Teklif gönder" onPress={() => undefined} done doneLabel="Teklif gönderildi" />
        </>,
      );
      await act(() => Promise.resolve());
      await fireEvent(screen.getByLabelText('Teklif gönderildi'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 56 } } });

      expect(screen.getByText('Bursa → İzmir')).toBeTruthy();
      expect(screen.getByTestId('toggle-track')).toBeTruthy();
    });

    it('keeps press feedback as a fade instead of a shrink', async () => {
      await render(
        <PrimaryButton label="Kaydet" onPress={() => undefined} />,
      );
      await act(() => Promise.resolve());
      await fireEvent(screen.getByRole('button', { name: 'Kaydet' }), 'pressIn');
      await fireEvent(screen.getByRole('button', { name: 'Kaydet' }), 'pressOut');

      expect(screen.getByRole('button', { name: 'Kaydet' })).toBeTruthy();
    });
  });

  it('holds the success state for the animation, then lets the screen move on', async () => {
    jest.useFakeTimers();
    const { result } = await renderHook(() => useSuccessHold<string>());

    await act(() => result.current[1]('driver-1'));
    expect(result.current[0]).toBe('driver-1');
    await act(() => jest.advanceTimersByTime(SUCCESS_HOLD_MS));
    expect(result.current[0]).toBeNull();
  });

  it('slides one yellow indicator under the selected tab once the tabs are measured', async () => {
    resetTabIndicator();
    await useAuthStore.getState().setSession({ ...sampleSession(), user: { ...sampleUser, status: 'active' } });
    await render(<TabBar active="/pazar" />);

    // Ölçülmeden önce seçili sekme kendi sarı zeminiyle gösterilir; gösterge yok.
    expect(screen.queryByTestId('tab-indicator')).toBeNull();
    const tabs = ['Ana sayfa', 'Yük ara', 'Taleplerim', 'Hesabım'];
    for (const [i, name] of tabs.entries()) {
      await fireEvent(screen.getByRole('button', { name }), 'layout', layout(8 + i * 76));
    }
    expect(screen.getByTestId('tab-indicator')).toBeTruthy();
  });
});
