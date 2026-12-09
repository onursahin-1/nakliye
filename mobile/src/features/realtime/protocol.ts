/**
 * SignalR JSON protokolünün bu uygulamanın kullandığı küçük kısmı. Ayrı bir paket yerine düz WebSocket kullanılır:
 * istemci yalnızca dinler, sunucuya çağrı yapmaz. Her ileti JSON'dur ve 0x1E (kayıt ayırıcı) ile biter.
 * https://github.com/dotnet/aspnetcore/blob/main/src/SignalR/docs/specs/HubProtocol.md
 */

/** Sunucudaki EventsHub.Path ve EventName ile aynı. */
export const HUB_PATH = '/hubs/olaylar';
export const EVENT_NAME = 'olay';

const SEPARATOR = '\u001e';

export const HANDSHAKE = `${JSON.stringify({ protocol: 'json', version: 1 })}${SEPARATOR}`;
export const PING = `${JSON.stringify({ type: 6 })}${SEPARATOR}`;

/** Sunucudan gelen sinyal: hangi verinin yenileneceğini söyler, içerik taşımaz. */
export type RealtimeSignal = { kind: 'notification' | 'message'; jobId: string | null };

/** Bir WebSocket karesinden çıkanlar: el sıkışma yanıtı, sinyaller ve sunucunun kapatma isteği. */
export type Frame = { handshake: 'ok' | 'error' | null; signals: RealtimeSignal[]; close: boolean };

type HubMessage = { type?: number; target?: string; arguments?: unknown[]; error?: string };

function isSignal(value: unknown): value is RealtimeSignal {
  if (typeof value !== 'object' || value === null) return false;
  const kind = (value as { kind?: unknown }).kind;
  return kind === 'notification' || kind === 'message';
}

function readSignal(message: HubMessage): RealtimeSignal | null {
  if (message.type !== 1 || message.target !== EVENT_NAME) return null;
  const payload = message.arguments?.[0];
  if (!isSignal(payload)) return null;
  const jobId = (payload as { jobId?: unknown }).jobId;
  return { kind: payload.kind, jobId: typeof jobId === 'string' ? jobId : null };
}

function parse(part: string): HubMessage | null {
  try {
    return JSON.parse(part) as HubMessage;
  } catch {
    return null;
  }
}

/**
 * Bir kareyi çözer. El sıkışma yanıtı (ilk ileti) tür alanı taşımaz: "{}" başarı, "{ error }" ret demektir.
 * Ping (6) yok sayılır; kapatma (7) bağlantının yeniden kurulmasını ister.
 */
export function parseFrame(data: string, awaitingHandshake: boolean): Frame {
  const frame: Frame = { handshake: null, signals: [], close: false };
  let expectHandshake = awaitingHandshake;
  for (const part of data.split(SEPARATOR)) {
    if (!part) continue;
    const message = parse(part);
    if (!message) continue;
    if (expectHandshake) {
      frame.handshake = message.error ? 'error' : 'ok';
      expectHandshake = false;
      continue;
    }
    if (message.type === 7) frame.close = true;
    const signal = readSignal(message);
    if (signal) frame.signals.push(signal);
  }
  return frame;
}

/** http(s)://sunucu → ws(s)://sunucu/hubs/olaylar?access_token=… (WebSocket başlık taşıyamaz). */
export function hubUrl(apiUrl: string, accessToken: string): string {
  let end = apiUrl.length;
  while (end > 0 && apiUrl[end - 1] === '/') end -= 1;
  const base = apiUrl.slice(0, end).replace(/^http/, 'ws');
  return `${base}${HUB_PATH}?access_token=${encodeURIComponent(accessToken)}`;
}
