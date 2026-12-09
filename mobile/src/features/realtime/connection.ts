import { HANDSHAKE, PING, hubUrl, parseFrame, type RealtimeSignal } from './protocol';

/** Testlerde sahte soket verilebilsin diye WebSocket'in kullanılan kısmı. */
export type SocketLike = {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send: (data: string) => void;
  close: () => void;
};

export type RealtimeOptions = {
  apiUrl: string;
  /** Her bağlanma denemesinde güncel erişim token'ı; yoksa deneme ertelenir. */
  getToken: () => string | null;
  onSignal: (signal: RealtimeSignal) => void;
  onConnectedChange: (connected: boolean) => void;
  createSocket?: (url: string) => SocketLike;
};

/** Bağlantı koparsa sırayla bu kadar beklenip yeniden denenir; sonra hep en uzunu. */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

/** Sunucu 30 sn içinde istemciden ileti görmezse bağlantıyı düşürür; bu aralıkla ping gider. */
export const PING_MS = 15_000;

/**
 * Sunucu her 15 sn'de bir ping gönderir. Bu süre boyunca hiç ileti gelmezse bağlantı ölü sayılır (ör. Wi-Fi'dan
 * mobil veriye geçişte eski soket kapanma olayı bile vermeden susar) ve yeniden bağlanılır.
 */
export const SERVER_TIMEOUT_MS = 30_000;

const defaultSocket = (url: string) => new WebSocket(url) as unknown as SocketLike;

/**
 * Anlık olay kanalına bağlanır ve kopunca yeniden bağlanır. Dönen fonksiyon bağlantıyı kalıcı olarak kapatır
 * (çıkışta). Bağlantı yokken uygulama yoklamayla (30 sn) çalışmaya devam eder.
 */
export function connectRealtime(options: RealtimeOptions): () => void {
  const createSocket = options.createSocket ?? defaultSocket;
  let socket: SocketLike | null = null;
  let stopped = false;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = null;
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = null;
  };

  const scheduleRetry = () => {
    if (stopped || retryTimer) return;
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
    attempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      open();
    }, delay);
  };

  const dropped = () => {
    clearTimers();
    socket = null;
    options.onConnectedChange(false);
    scheduleRetry();
  };

  function open() {
    const token = options.getToken();
    if (stopped) return;
    if (!token) {
      scheduleRetry();
      return;
    }
    const current = createSocket(hubUrl(options.apiUrl, token));
    let awaitingHandshake = true;
    let closing = false;
    // Bazı WebSocket uygulamaları close() içinde yeniden onerror çağırır: kapatma bir kez yapılır.
    const closeOnce = () => {
      if (closing) return;
      closing = true;
      current.close();
    };
    // Sunucudan uzun süre ses gelmezse soketin kapanma olayını beklemeden bırakıp yeniden bağlanılır.
    const watchSilence = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        silenceTimer = null;
        if (socket !== current) return;
        closeOnce();
        dropped();
      }, SERVER_TIMEOUT_MS);
    };
    socket = current;
    watchSilence();
    current.onopen = () => current.send(HANDSHAKE);
    current.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      watchSilence();
      const frame = parseFrame(event.data, awaitingHandshake);
      if (frame.handshake) awaitingHandshake = false;
      if (frame.handshake === 'error' || frame.close) {
        closeOnce();
        return;
      }
      if (frame.handshake === 'ok') {
        attempt = 0;
        options.onConnectedChange(true);
        pingTimer = setInterval(() => current.send(PING), PING_MS);
      }
      frame.signals.forEach((signal) => options.onSignal(signal));
    };
    current.onerror = closeOnce;
    current.onclose = () => {
      if (socket === current) dropped();
    };
  }

  open();

  return () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    clearTimers();
    const current = socket;
    socket = null;
    current?.close();
    options.onConnectedChange(false);
  };
}
