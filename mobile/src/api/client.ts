/**
 * Backend'e giden tüm istekler buradan geçer. Ekranlar bu dosyayı doğrudan çağırmaz;
 * features/ içindeki hook'lar ve api dosyaları kullanır.
 *
 * API adresi .env dosyasındaki EXPO_PUBLIC_API_URL değişkeninden okunur.
 * Telefonda Expo Go ile çalışırken localhost yerine bilgisayarın yerel IP'si yazılmalı
 * (ör. http://192.168.1.20:8080).
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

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
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
};

async function send(path: string, { method = 'GET', body, token, signal }: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    return await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new ApiError(0, 'Sunucuya ulaşılamıyor. İnternet bağlantını kontrol et.', 'network');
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
