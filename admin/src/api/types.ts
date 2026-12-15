/** API yanıtlarının tipleri (camelCase JSON; enum'lar metin). */

export type UserRole = 'driver' | 'shipper' | 'admin'
export type UserStatus = 'pendingApproval' | 'active' | 'rejected' | 'suspended' | 'deleted'
export type DocumentType = 'driverLicense' | 'src' | 'adr' | 'taxCertificate'
export type TrailerType = 'curtainsider' | 'boxTrailer' | 'reefer' | 'tanker' | 'flatbed' | 'lowbed'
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
  /** documentUpdate: aktif hesabın sonradan yüklediği belge (UC-01 4a); hesap açık kalır. */
  kind: ReviewKind
}

export type ReviewKind = 'application' | 'documentUpdate'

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
  kind: ReviewKind
  company: { name: string; taxNumber: string; taxNumberValid: boolean } | null
  documents: ReviewDocument[]
  history: ReviewHistoryItem[]
}

export type DecisionItem = { type: DocumentType; approve: boolean; reason: string | null }

export type DecisionResult = { userId: string; status: UserStatus }

/** Hesap yönetimi (yönetici paneli). */
export type UserListItem = {
  id: string
  role: UserRole
  status: UserStatus
  phone: string
  fullName: string | null
  companyName: string | null
  taxNumber: string | null
  createdAt: string
  /** Durumu açıklayan kısa not (ör. askıya alma gerekçesi). */
  note: string | null
} & UserActivityFields

/**
 * PR #62: liste ve ayrıntıda gelen etkinlik alanları. lastLoginAt, kod doğrulamasıyla açılan son oturum (yenilemeler
 * sayılmaz; hiç giriş yoksa null). ratingAverage UC-06 genel puan ortalaması (1 ondalık; puanı yoksa null).
 */
type UserActivityFields = {
  lastLoginAt: string | null
  ratingAverage: number | null
  ratingCount: number
}

export type UserListResult = { items: UserListItem[]; total: number; page: number; pageSize: number }

export type HistoryKind =
  | 'registered'
  | 'submitted'
  | 'documentApproved'
  | 'documentRejected'
  | 'adminAdded'
  | 'suspended'
  | 'reactivated'

export type AccountHistoryItem = {
  at: string
  kind: HistoryKind
  documentType: DocumentType | null
  reason: string | null
  actorPhone: string | null
}

export type UserDetail = {
  id: string
  role: UserRole
  status: UserStatus
  phone: string
  fullName: string | null
  createdAt: string
  suspensionReason: string | null
  companyName: string | null
  taxNumber: string | null
  vehicles: { plate: string; trailerType: TrailerType; capacityTons: number }[]
  documents: { type: DocumentType; status: DocumentStatus; validUntil: string | null }[]
  history: AccountHistoryItem[]
  canSuspend: boolean
  canDelete: boolean
  blockReason: string | null
  /** Kullanıcının işveren ya da şoför olduğu, navlunu emanette bekleyen işlerin toplamı (TL). */
  heldInEscrow: number
} & UserActivityFields

/** GET /admin/summary: "bugün" Türkiye saatiyle; emanet şu anki durum. */
export type AdminSummary = {
  /** "2026-12-14" */
  day: string
  applicationDecisions: number
  disputeDecisions: number
  totalDecisions: number
  heldInEscrow: number
  jobsInEscrow: number
}
