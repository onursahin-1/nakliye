import { readFileSync } from 'node:fs';
const S = JSON.parse(readFileSync('/tmp/samples.json', 'utf8'));
const now = new Date();
const iso = (h) => new Date(now.getTime() + h * 3600e3).toISOString();
export function makeApi(role) {
  const user = { ...S.sessionDriver.user, role, status: 'active', fullName: role === 'driver' ? 'Mehmet Demir' : 'Elif Arslan', submittedAt: iso(-48) };
  const session = { ...S.sessionDriver, accessTokenExpiresAt: iso(2), user };
  const job = { ...S.job, id: 'job-1', status: 'inTransit', statusChangedAt: iso(-1),
    events: [
      { id: 'e1', status: 'matched', at: iso(-20), actor: 'shipper', hasPhoto: false, note: null },
      { id: 'e2', status: 'matched', at: iso(-6), actor: 'driver', hasPhoto: false, note: 'Şoför yükleme noktasına vardı.' },
      { id: 'e3', status: 'loaded', at: iso(-5), actor: 'driver', hasPhoto: true, note: null },
      { id: 'e4', status: 'inTransit', at: iso(-1), actor: 'driver', hasPhoto: false, note: null },
    ] };
  const routes = [
    ['POST', /\/auth\/otp$/, { resendAvailableAt: iso(0.02), devCode: '123456' }],
    ['POST', /\/auth\/otp\/verify$/, { outcome: 'authenticated', session, registrationToken: null }],
    ['POST', /\/auth\/refresh$/, session],
    ['GET', /\/health\/ready$/, { status: 'Healthy' }],
    ['GET', /\/me$/, user],
    ['GET', /\/users\/[^/]+\/ratings$/, { userId: 'u2', fullName: 'Elif Arslan', role: 'shipper', companyName: 'Kuzey Lojistik Ltd. Şti.', memberSince: iso(-2000), completedJobs: 14, average: 4.7, count: 9, criteria: [{ criterion: 'onTime', average: 4.8 }, { criterion: 'communication', average: 4.6 }, { criterion: 'payment', average: 4.9 }], comments: [{ overall: 5, comment: 'Yük hazırdı, rampada beklemedim.', createdAt: iso(-100), authorRole: 'driver' }, { overall: 4, comment: 'İletişim hızlıydı.', createdAt: iso(-300), authorRole: 'driver' }] }],
    ['GET', /\/jobs\/job-1\/rating$/, { canRate: false, given: null, received: null }],
    ['GET', /\/me\/onboarding$/, { ...S.onboarding, user, documents: S.onboarding.documents.map((d) => ({ ...d, current: { id: 'd' + d.type, status: 'approved', fileCount: d.minFiles, validUntil: '2029-08-12', reviewedAt: iso(-40), rejectionReason: null } })) }],
    ['GET', /\/me\/preferences$/, S.preferences],
    ['GET', /\/places$/, S.places],
    ['GET', /\/market\/listings\/[^/?]+$/, S.marketDetail],
    ['GET', /\/market\/listings/, { items: [S.marketListing, { ...S.marketListing, id: 'market-2', freight: 21500, driverPayout: 20855 }], total: 2 }],
    ['GET', /\/me\/requests$/, [{ ...S.myRequest, status: 'accepted', jobId: 'job-1' }]],
    ['GET', /\/me\/jobs$/, [job]],
    ['GET', /\/jobs\/job-1$/, job],
    ['GET', /\/me\/listings$/, [{ ...S.listing, id: 'listing-1', status: 'published' }]],
    ['GET', /\/listings\/listing-1\/requests$/, [S.listingRequest]],
    ['GET', /\/notifications\/unread-count$/, { count: 2 }],
    ['GET', /\/notifications/, { items: [
      { id: 'n1', kind: 'returnLoadMatch', title: "Dönüş yükü: Ankara → Bursa", body: "Teslim noktana yakın, teslimden sonra yüklenecek yeni bir ilan var. Navlun ₺16.000.", jobId: 'job-1', listingId: 'l2', readAt: null, createdAt: iso(-0.3) },
      { id: 'n2', kind: 'messageReceived', title: 'Elif Arslan: yeni mesaj', body: 'Tamam, 3 numaralı rampa.', jobId: 'job-1', listingId: null, readAt: null, createdAt: iso(-2) },
      { id: 'n3', kind: 'matched', title: 'Talebin onaylandı', body: 'Bursa → Ankara işi senin.', jobId: 'job-1', listingId: null, readAt: iso(-19), createdAt: iso(-20) },
    ], unreadCount: 2, nextCursor: null }],
    ['GET', /\/jobs\/job-1\/messages/, { jobId: 'job-1', readOnly: false, messages: [
      { id: 'm1', sender: 'driver', text: "Yarın 08:00'de rampadayım.", hasPhoto: false, sentAt: iso(-8), readAt: iso(-7.5) },
      { id: 'm2', sender: 'shipper', text: 'Tamam, 3 numaralı rampa.', hasPhoto: false, sentAt: iso(-7), readAt: null },
    ] }],
  ];
  const unmatched = new Set();
  async function handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    const hit = routes.find(([m, re]) => m === req.method() && re.test(url.pathname + url.search));
    if (!hit) { unmatched.add(`${req.method()} ${url.pathname}`); return route.fulfill({ status: 404, contentType: 'application/problem+json', body: '{}' }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(hit[2]) });
  }
  return { handle, unmatched, routes };
}
