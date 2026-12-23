// k6: 100 yêu cầu mua/giây, gồm cùng user cùng món song song (US-10.7 #2). Kỳ vọng: 200 (mua/replay), 409 ALREADY_OWNED/402 thiếu Xu — KHÔNG có 5xx.
import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";

const tokens = new SharedArray("tokens", () => JSON.parse(open(__ENV.TOKENS_FILE || "./tokens.json")));
const BASE = __ENV.BASE_URL || "http://localhost:3100";
const SKUS = ["HAT_BOW", "FRAME_LEAF", "HAT_WOOL"];

export const options = {
  scenarios: { storm: { executor: "constant-arrival-rate", rate: 100, timeUnit: "1s", duration: __ENV.DURATION || "2m", preAllocatedVUs: 200, maxVUs: 1000 } },
  thresholds: { http_req_failed: ["rate<0.005"], "http_req_duration": ["p(95)<400"] },
};

export default function () {
  // chỉ 20 user đầu bị bắn dồn → nhiều yêu cầu trùng (user, món) song song
  const u = tokens[__ITER % 20];
  const sku = SKUS[__ITER % SKUS.length];
  const r = http.post(`${BASE}/api/shop/purchase`, JSON.stringify({ sku, idempotency_key: `k6-${__VU}-${__ITER}` }), {
    headers: { "content-type": "application/json", origin: BASE, cookie: `lucy_at=${u.tok}` },
    responseCallback: http.expectedStatuses(200, 402, 403, 409, 422, 429),
  });
  check(r, { "không 5xx": (x) => x.status < 500 });
}
