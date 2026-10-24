/** API adresi .env dosyasındaki VITE_API_URL değişkeninden okunur. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiGetText(path: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${API_URL}${path}`, { signal })
  const body = await response.text()
  if (!response.ok) {
    throw new ApiError(response.status, body || response.statusText)
  }
  return body
}
