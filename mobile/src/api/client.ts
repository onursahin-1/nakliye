import Constants from 'expo-constants';

/**
 * Backend'e giden tüm istekler buradan geçer. Ekranlar bu dosyayı doğrudan çağırmaz;
 * features/ içindeki hook'lar ve api dosyaları kullanır.
 */

/** Geliştirme ortamında API'nin çalıştığı port (docker-compose ve launchSettings ile aynı). */
const DEV_API_PORT = 8080;

/**
 * API adresini belirler:
 * 1. .env'de EXPO_PUBLIC_API_URL varsa o kullanılır (sunucu, tünel veya farklı port için).
 * 2. Yoksa Expo'nun geliştirme sunucusunun adresi alınır (ör. 192.168.1.20:8081) ve
 *    aynı bilgisayarın 8080 portuna gidilir. Telefon ve bilgisayar aynı Wi-Fi'deyse ayar gerekmez.
 * 3. İkisi de yoksa (ör. testler) localhost.
 */
export function resolveApiUrl(envUrl: string | undefined, devServerHostUri: string | undefined): string {
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const host = devServerHostUri?.split(':')[0];
  return host ? `http://${host}:${DEV_API_PORT}` : `http://localhost:${DEV_API_PORT}`;
}

export const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri);

/** Backend'in ProblemDetails yanıtındaki "code" alanı. */
export type ApiErrorCode =
  | 'validation'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'too_many_requests'
  | 'locked'
  | 'network'
  | 'unknown';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: ApiErrorCode = 'unknown',
    readonly retryAt: Date | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Problem = { detail?: string; title?: string; code?: ApiErrorCode; retryAt?: string };

const FALLBACK_MESSAGES: Record<number, string> = {
  401: 'Oturumun sona erdi. Yeniden giriş yap.',
  // Gövdesiz 404: istenen uç sunucuda yok; çoğunlukla sunucu eski sürümde kalmıştır.
  404: 'Sunucu bu isteği tanımıyor; sunucu güncel olmayabilir.',
  429: 'Çok fazla deneme yaptın. Biraz sonra tekrar dene.',
};

function parseProblem(text: string): Problem {
  try {
    return JSON.parse(text) as Problem;
  } catch {
    return {};
  }
}

function toApiError(status: number, text: string): ApiError {
  const problem = parseProblem(text);
  const message = problem.detail ?? FALLBACK_MESSAGES[status] ?? 'Bir şeyler ters gitti. Tekrar dene.';
  const code = problem.code ?? (status === 429 ? 'too_many_requests' : 'unknown');
  return new ApiError(status, message, code, problem.retryAt ? new Date(problem.retryAt) : null);
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT';
  /** JSON olarak gönderilir. */
  body?: unknown;
  /** Dosya yüklemek için (multipart/form-data); verilirse body yok sayılır. */
  form?: FormData;
  token?: string | null;
  signal?: AbortSignal;
};

function buildBody(body: unknown, form: FormData | undefined): BodyInit | undefined {
  if (form) return form;
  return body === undefined ? undefined : JSON.stringify(body);
}

async function send(path: string, { method = 'GET', body, form, token, signal }: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  // Form gönderiminde Content-Type'ı fetch kendisi (sınır/boundary ile) yazar.
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    return await fetch(`${API_URL}${path}`, { method, headers, body: buildBody(body, form), signal });
  } catch (error) {
    // Geliştirirken hangi adrese gidildiği ve asıl hata görünsün (ör. "Network request failed" = bağlantı
    // kurulamadı veya dosya okunamadı; "timed out" = sunucu yanıt vermedi).
    const detail = error instanceof Error ? `, ${error.message}` : '';
    const where = __DEV__ ? ` (${API_URL}${detail})` : '';
    throw new ApiError(0, `Sunucuya ulaşılamıyor. İnternet bağlantını kontrol et.${where}`, 'network');
  }
}

/** JSON gövdeli istek. Başarısız yanıtta ApiError fırlatır; 204'te undefined döner. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  const text = await response.text();
  if (!response.ok) {
    throw toApiError(response.status, text);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** İkili dosya (belge, fotoğraf). Başarısız yanıtta ApiError fırlatır; içerik türü yanıt başlığından alınır. */
export async function apiGetFile(path: string, token: string): Promise<{ bytes: ArrayBuffer; contentType: string }> {
  const response = await send(path, { token });
  if (!response.ok) {
    throw toApiError(response.status, await response.text());
  }
  const contentType = response.headers?.get('content-type')?.split(';')[0].trim() || 'application/octet-stream';
  return { bytes: await response.arrayBuffer(), contentType };
}

export async function apiGetText(path: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${API_URL}${path}`, { signal });
  const body = await response.text();
  if (!response.ok) {
    throw new ApiError(response.status, body || response.statusText);
  }
  return body;
}

export async function apiGetJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const text = await apiGetText(path, signal);
  return JSON.parse(text) as T;
}
