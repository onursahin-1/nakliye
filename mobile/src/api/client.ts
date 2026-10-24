/**
 * Backend'e giden tüm istekler buradan geçer. Ekranlar bu dosyayı doğrudan çağırmaz;
 * features/ içindeki hook'lar kullanır.
 *
 * API adresi .env dosyasındaki EXPO_PUBLIC_API_URL değişkeninden okunur.
 * Telefonda Expo Go ile çalışırken localhost yerine bilgisayarın yerel IP'si yazılmalı
 * (ör. http://192.168.1.20:8080).
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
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
