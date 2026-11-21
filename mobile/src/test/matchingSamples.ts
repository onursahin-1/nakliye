import type { Job, ListingRequest, MyRequest } from '@/features/matching/api';

export function sampleMyRequest(overrides: Partial<MyRequest> = {}): MyRequest {
  return {
    id: 'request-1',
    listingId: 'market-1',
    status: 'pending',
    createdAt: '2026-11-10T09:00:00Z',
    expiresAt: '2099-01-01T00:00:00Z',
    route: {
      pickupProvince: 'Bursa',
      pickupDistrict: 'Nilüfer',
      pickupFrom: '2026-11-11T05:00:00Z',
      pickupTo: '2026-11-11T09:00:00Z',
      deliveryProvince: 'Ankara',
      deliveryDistrict: 'Sincan',
      deliveryFrom: '2026-11-12T05:00:00Z',
      deliveryTo: '2026-11-12T14:00:00Z',
      distanceKm: 383,
    },
    cargoType: 'dryFood',
    weightTons: 18,
    driverPayout: 17945,
    companyName: 'Kuzey Lojistik Ltd. Şti.',
    jobId: null,
    direction: 'driverRequest',
    ...overrides,
  };
}

export function sampleListingRequest(overrides: Partial<ListingRequest> = {}): ListingRequest {
  return {
    id: 'request-1',
    driverId: 'driver-1',
    status: 'pending',
    createdAt: '2026-11-10T09:00:00Z',
    expiresAt: '2099-01-01T00:00:00Z',
    driverName: 'Mehmet Demir',
    trailer: 'curtainsider',
    capacityTons: 26,
    direction: 'driverRequest',
    ...overrides,
  };
}

export function sampleJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 'job-1',
    listingId: 'listing-1',
    status: 'matched',
    statusChangedAt: '2026-11-10T09:30:00Z',
    pickup: { province: 'Bursa', district: 'Nilüfer', address: 'Nilüfer OSB, Kayapa Cd. 12', latitude: 40.21, longitude: 28.94, from: '2026-11-11T05:00:00Z', to: '2026-11-11T09:00:00Z' },
    delivery: { province: 'Ankara', district: 'Sincan', address: 'Sincan 1. OSB, Ahi Evran Cd. 5', latitude: 39.96, longitude: 32.56, from: '2026-11-12T05:00:00Z', to: '2026-11-12T14:00:00Z' },
    cargoType: 'dryFood',
    weightTons: 18,
    palletCount: 33,
    requiredTrailer: 'curtainsider',
    adrClass: null,
    distanceKm: 383,
    freight: 18500,
    platformFee: 555,
    driverPayout: 17945,
    shipper: { id: 'shipper-1', name: 'Kuzey Lojistik Ltd. Şti.', contactName: 'Elif Arslan', phone: '+905329998877' },
    driver: { id: 'driver-1', name: 'Mehmet Demir', contactName: null, phone: '+905321112233' },
    vehicle: { plate: '16MK482', trailer: 'curtainsider', capacityTons: 26 },
    events: [{ id: 'event-1', status: 'matched', at: '2026-11-10T09:30:00Z', actor: 'shipper', hasPhoto: false, note: null }],
    autoConfirmAt: null,
    dispute: null,
    ...overrides,
  };
}
