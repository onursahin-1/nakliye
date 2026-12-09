import { PING_MS, RETRY_DELAYS_MS, SERVER_TIMEOUT_MS, connectRealtime, type SocketLike } from '../connection';
import { HANDSHAKE, PING } from '../protocol';

const RS = '\u001e';

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  /** Ağ değişince ölen soket gibi: close() çağrılsa da kapanma olayı gelmez. */
  dead = false;

  constructor(readonly url: string) {}

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (!this.dead) this.onclose?.();
  }

  receive(...messages: object[]) {
    this.onmessage?.({ data: messages.map((message) => JSON.stringify(message) + RS).join('') });
  }
}

function setup(token: () => string | null = () => 'token-1') {
  const sockets: FakeSocket[] = [];
  const onSignal = jest.fn();
  const onConnectedChange = jest.fn();
  const stop = connectRealtime({
    apiUrl: 'http://10.0.2.2:8080',
    getToken: token,
    onSignal,
    onConnectedChange,
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
  });
  return { sockets, onSignal, onConnectedChange, stop };
}

describe('connectRealtime', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('connects with the token, handshakes, then passes signals on and keeps the connection alive', () => {
    const { sockets, onSignal, onConnectedChange, stop } = setup();
    const socket = sockets[0];

    expect(socket.url).toBe('ws://10.0.2.2:8080/hubs/olaylar?access_token=token-1');
    socket.onopen?.();
    expect(socket.sent).toEqual([HANDSHAKE]);

    socket.receive({});
    expect(onConnectedChange).toHaveBeenLastCalledWith(true);

    socket.receive({ type: 1, target: 'olay', arguments: [{ kind: 'message', jobId: 'job-1' }] });
    expect(onSignal).toHaveBeenCalledWith({ kind: 'message', jobId: 'job-1' });

    jest.advanceTimersByTime(PING_MS);
    expect(socket.sent).toEqual([HANDSHAKE, PING]);
    stop();
  });

  it('reconnects after the connection drops, waiting longer each time and starting over after a success', () => {
    const { sockets, onConnectedChange, stop } = setup();

    sockets[0].close();
    expect(onConnectedChange).toHaveBeenLastCalledWith(false);
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0] - 1);
    expect(sockets).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    sockets[1].close();
    jest.advanceTimersByTime(RETRY_DELAYS_MS[1]);
    expect(sockets).toHaveLength(3);

    sockets[2].onopen?.();
    sockets[2].receive({});
    sockets[2].close();
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    expect(sockets).toHaveLength(4);
    stop();
  });

  it('closes and retries when the server rejects the handshake or asks to close', () => {
    const { sockets, stop } = setup();

    sockets[0].receive({ error: 'Handshake was canceled.' });
    expect(sockets[0].closed).toBe(true);
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);

    sockets[1].receive({});
    sockets[1].receive({ type: 7, allowReconnect: true });
    expect(sockets[1].closed).toBe(true);
    stop();
  });

  it('closes only once when the socket reports an error while closing', () => {
    const { sockets, stop } = setup();
    const socket = sockets[0];
    const close = jest.spyOn(socket, 'close').mockImplementation(() => socket.onerror?.());

    socket.onerror?.();

    expect(close).toHaveBeenCalledTimes(1);
    stop();
  });

  it('waits for a token before connecting', () => {
    let token: string | null = null;
    const { sockets, stop } = setup(() => token);

    expect(sockets).toHaveLength(0);
    token = 'token-2';
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    expect(sockets[0].url).toContain('access_token=token-2');
    stop();
  });

  it('stops for good on sign out: closes the socket and does not reconnect or ping', () => {
    const { sockets, onConnectedChange, stop } = setup();
    sockets[0].receive({});

    stop();
    jest.advanceTimersByTime(60_000);

    expect(sockets).toHaveLength(1);
    expect(sockets[0].closed).toBe(true);
    expect(sockets[0].sent).toEqual([]);
    expect(onConnectedChange).toHaveBeenLastCalledWith(false);
  });
  it('drops a silent connection (e.g. Wi-Fi to mobile data) and reconnects without waiting for a close event', () => {
    const { sockets, onConnectedChange } = setup();
    const first = sockets[0];
    first.onopen?.();
    first.receive({});
    first.dead = true;

    jest.advanceTimersByTime(SERVER_TIMEOUT_MS);

    expect(first.closed).toBe(true);
    expect(onConnectedChange).toHaveBeenLastCalledWith(false);
    jest.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    expect(sockets).toHaveLength(2);
  });

  it('keeps the connection while the server keeps pinging', () => {
    const { sockets, stop } = setup();
    const socket = sockets[0];
    socket.onopen?.();
    socket.receive({});

    for (let i = 0; i < 4; i += 1) {
      jest.advanceTimersByTime(SERVER_TIMEOUT_MS - 1_000);
      socket.receive({ type: 6 });
    }

    expect(socket.closed).toBe(false);
    expect(sockets).toHaveLength(1);
    stop();
  });

  it('gives up on a connection attempt that never answers', () => {
    const { sockets } = setup();
    sockets[0].dead = true;

    jest.advanceTimersByTime(SERVER_TIMEOUT_MS + RETRY_DELAYS_MS[0]);

    expect(sockets[0].closed).toBe(true);
    expect(sockets).toHaveLength(2);
  });
});
