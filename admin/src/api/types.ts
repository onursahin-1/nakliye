/** API yanıtlarının tipleri (camelCase JSON; enum'lar metin). */

export type UserRole = 'driver' | 'shipper' | 'admin'
export type UserStatus = 'pendingApproval' | 'active' | 'rejected' | 'suspended'
export type DocumentType = 'driverLicense' | 'src' | 'adr' | 'taxCertificate'
export type DocumentStatus = 'pending' | 'approved' | 'rejected'

export type UserInfo = {
  id: string
  phone: string
  role: UserRole
  status: UserStatus
  fullName: string | null
  submittedAt: string | null
}

export type Session = {
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  user: UserInfo
}

export type OtpRequested = {
  expiresAt: string
  resendAvailableAt: string
  /** Yalnızca geliştirme ortamında dolu gelir. */
  devCode: string | null
}

export type ApplicationSummary = {
  userId: string
  role: UserRole
  phone: string
  fullName: string | null
  companyName: string | null
  taxNumber: string | null
  submittedAt: string
  pendingDocuments: DocumentType[]
  resubmitted: boolean
}

export type ReviewFile = { index: number; contentType: string; sizeBytes: number }

export type ReviewDocument = {
  id: string
  type: DocumentType
  status: DocumentStatus
  validUntil: string | null
  uploadedAt: string
  reviewedAt: string | null
  files: ReviewFile[]
}

export type ReviewHistoryItem = {
  type: DocumentType
  approved: boolean
  reason: string | null
  reviewedAt: string
  adminPhone: string
}

export type ApplicationDetail = {
  userId: string
  role: UserRole
  status: UserStatus
  phone: string
  fullName: string | null
  submittedAt: string | null
  underReview: boolean
  company: { name: string; taxNumber: string; taxNumberValid: boolean } | null
  documents: ReviewDocument[]
  history: ReviewHistoryItem[]
}

export type DecisionItem = { type: DocumentType; approve: boolean; reason: string | null }

export type DecisionResult = { userId: string; status: UserStatus }
