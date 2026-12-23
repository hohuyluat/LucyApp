// k6: lessons/start + submit-stage ×3 + claim-chest, 50 req/s ổn định 10 phút (US-10.7 #1)
import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";

const tokens = new SharedArray("tokens", () => JSON.parse(open(__ENV.TOKENS_FILE || "./tokens.json")));
const BASE = __ENV.BASE_URL || "http://localhost:3100";

export const options = {
  scenarios: {
    steady: { executor: "constant-arrival-rate", rate: 50, timeUnit: "1s", duration: __ENV.DURATION || "10m", preAllocatedVUs: 100, maxVUs: 1000 },
  },
  thresholds: {
    "http_req_duration{name:start}": ["p(95)<200"],
    "http_req_duration{name:submit}": ["p(95)<200"],
    http_req_failed: ["rate<0.005"],
  },
};

const hdr = (tok) => ({ headers: { "content-type": "application/json", origin: BASE, cookie: `lucy_at=${tok}` } });

// mỗi iteration = 1 "người chơi" chơi trọn một bài (5 request); constant-arrival-rate điều khiển số người/giây
export default function () {
  const u = tokens[(__VU * 7919 + __ITER) % tokens.length];
  const s = http.post(`${BASE}/api/lessons/start`, "{}", { ...hdr(u.tok), tags: { name: "start" } });
  if (!check(s, { "start 200": (r) => r.status === 200 })) return;
  const sid = s.json("session_id");
  for (let i = 0; i < 3; i++) {
    const r = http.post(`${BASE}/api/lessons/submit-stage`, JSON.stringify({ session_id: sid, stage_idx: i, attempt_id: `${sid}-${i}`, answers: [] }), { ...hdr(u.tok), tags: { name: "submit" } });
    check(r, { "submit 200": (x) => x.status === 200 });
  }
  http.post(`${BASE}/api/lessons/claim-chest`, JSON.stringify({ session_id: sid }), { ...hdr(u.tok), tags: { name: "chest" } });
}
