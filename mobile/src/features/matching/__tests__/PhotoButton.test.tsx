import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { PhotoButton } from '@/features/matching/PhotoButton';
import { useAuthStore } from '@/stores/authStore';
import { sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

const initial = useAuthStore.getState();

describe('UC-12/UC-13 fotoğraf görüntüleme', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
  });

  it('opens the photo with the session token and closes it', async () => {
    await renderWithQuery(<PhotoButton path="/jobs/job-1/events/event-1/photo" label="Teslim edildi fotoğrafı" />);
    expect(screen.queryByTestId('protected-photo')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Teslim edildi fotoğrafı'));

    const image = await screen.findByTestId('protected-photo');
    expect(image.props.source.uri).toMatch(/\/jobs\/job-1\/events\/event-1\/photo$/);
    expect(image.props.source.headers).toEqual({ Authorization: 'Bearer access-1' });
    await fireEvent.press(screen.getByLabelText('Fotoğrafı kapat'));
    expect(screen.queryByTestId('protected-photo')).toBeNull();
  });

  it('renews the session once when the photo fails, then explains the error', async () => {
    const refresh = jest.fn(() => Promise.resolve('access-2'));
    useAuthStore.setState({ refresh });
    await renderWithQuery(<PhotoButton path="/jobs/job-1/messages/m-1/photo" label="Mesaj fotoğrafı" />);
    await fireEvent.press(screen.getByLabelText('Mesaj fotoğrafı'));

    await fireEvent(await screen.findByTestId('protected-photo'), 'error');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Fotoğraf yüklenemedi/)).toBeNull();

    await fireEvent(await screen.findByTestId('protected-photo'), 'error');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Fotoğraf yüklenemedi/)).toBeTruthy();
  });
});
