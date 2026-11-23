// TC-11 (NFR-01): 10.000 yayındaki ilan varken 50 eşzamanlı kullanıcı yük arar;
// isteklerin %95'i 2 saniyenin altında yanıtlanmalı.
//   k6 run -e DRIVER_TOKEN=... tools/perf/search.js
import http from 'k6/http';
import { check } from 'k6';

const API = __ENV.API || 'http://localhost:8080';

export const options = {
  scenarios: {
    search: { executor: 'constant-vus', vus: 50, duration: '60s' },
  },
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// Bursa çevresi ve rastgele başka noktalar; 25–200 km yarıçap, önümüzdeki 7 gün, dört sıralama.
const SORTS = ['nearest', 'payout', 'perKm', 'earliest'];
const RADII = [25, 50, 100, 200];

export default function () {
  const nearBursa = Math.random() < 0.5;
  const lat = nearBursa ? 40.2 : 36.5 + Math.random() * 5;
  const lng = nearBursa ? 28.95 : 27 + Math.random() * 17;
  const from = new Date();
  const until = new Date(from.getTime() + 7 * 86_400_000);
  const query = [
    `originLat=${lat.toFixed(4)}`,
    `originLng=${lng.toFixed(4)}`,
    `radiusKm=${RADII[Math.floor(Math.random() * RADII.length)]}`,
    `from=${encodeURIComponent(from.toISOString())}`,
    `until=${encodeURIComponent(until.toISOString())}`,
    'matchOnly=false',
    `sort=${SORTS[Math.floor(Math.random() * SORTS.length)]}`,
  ].join('&');
  const res = http.get(`${API}/market/listings?${query}`, { headers: { Authorization: `Bearer ${__ENV.DRIVER_TOKEN}` } });
  check(res, {
    'durum 200': (r) => r.status === 200,
    'liste döndü': (r) => Array.isArray(r.json('items')),
  });
}
