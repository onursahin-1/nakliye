import { apiRequest } from '@/api/client';

/** Backend sözleşmesi (UC-07). Alan adları ve enum yazımları API'yle birebir aynı. */
export type UserRole = 'driver' | 'shipper' | 'admin';

export type UserStatus = 'pendingApproval' | 'active' | 'rejected' | 'suspended';

export type UserInfo = {
  id: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  fullName: string | null;
  /** Belgelerin incelemeye gönderildiği an; null ise henüz gönderilmedi. */
  submittedAt: string | null;
};

export type Session = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: UserInfo;
};

export type OtpRequested = {
  expiresAt: string;
  resendAvailableAt: string;
  /** Yalnızca geliştirme sunucusunda dolu gelir. */
  devCode: string | null;
};

export type VerifyResult =
  | { outcome: 'authenticated'; session: Session; registrationToken: null }
  | { outcome: 'registrationRequired'; session: null; registrationToken: string };

export const authApi = {
  requestOtp: (phone: string) => apiRequest<OtpRequested>('/auth/otp', { method: 'POST', body: { phone } }),

  verifyOtp: (phone: string, code: string) =>
    apiRequest<VerifyResult>('/auth/otp/verify', { method: 'POST', body: { phone, code } }),

  register: (registrationToken: string, role: Exclude<UserRole, 'admin'>) =>
    apiRequest<Session>('/auth/register', { method: 'POST', body: { registrationToken, role } }),

  refresh: (refreshToken: string) => apiRequest<Session>('/auth/refresh', { method: 'POST', body: { refreshToken } }),

  logout: (refreshToken: string) => apiRequest<void>('/auth/logout', { method: 'POST', body: { refreshToken } }),

  me: (token: string) => apiRequest<UserInfo>('/me', { token }),
};
