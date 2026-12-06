// STEP-DIAL PWA 15-field-storage-1 | 새 릴리스마다 파일 목록과 해시를 함께 갱신
const RELEASE = "15-field-storage-1";
const SCOPE = self.registration.scope;
const PREFIX = "step-dial-pwa|" + SCOPE + "|";
const CACHE = PREFIX + RELEASE + "|93badd04ee36f464";
const ASSETS = [
  {
    "path": "./index.html?release=15-field-storage-1",
    "text": true,
    "sha256": "1c0b4a508e7e188e9b999c1cbef006f0a857ac1301646fed202e7ed988dcc960"
  },
  {
    "path": "./manifest.json",
    "text": true,
    "sha256": "cb22a04980465829bca84a55214c2b6473380f8a32b9b59ecec3a754799b5274"
  },
  {
    "path": "./icon-180.png",
    "text": false,
    "sha256": "c737d8448d3f844ae21d0514ea16d8812b6b7d7c5513d096084cd17741e10d32"
  },
  {
    "path": "./icon-192.png",
    "text": false,
    "sha256": "ecf8a2ec142fa891bfec9a429f2887f772641d0d50ec8c8b3aead658aa1d30fe"
  },
  {
    "path": "./icon-512.png",
    "text": false,
    "sha256": "5a82aa54c20c2cbda27822862d921e0827a6a0a00fbdcf5642cb46caf1dcc446"
  },
  {
    "path": "./style.css?release=15-field-storage-1",
    "text": true,
    "sha256": "8d9a34b0e148c768e713eef3d07e7f3eb6c9f59b74b7d2a117c238baa5f3e0fb"
  },
  {
    "path": "./assessment.js?release=15-field-storage-1",
    "text": true,
    "sha256": "e35c72e4c057ae747810cda2e766fedcc314660729f013982b48a44e8f424f21"
  },
  {
    "path": "./timer.js?release=15-field-storage-1",
    "text": true,
    "sha256": "258da138c3c460ded45bbe436be3bef9e2be072ed0b87b76985c23ff048cff62"
  },
  {
    "path": "./database.js?release=15-field-storage-1",
    "text": true,
    "sha256": "71293893290ff70b780f3f5b253bcf5e55f7838218b4b9c52210c32cc646914b"
  },
  {
    "path": "./analytics.js?release=15-field-storage-1",
    "text": true,
    "sha256": "8b3ee72b8b4772f24a3c8da4d083c8ad2b13d7d320bd62c2d345cb3f991f98cc"
  },
  {
    "path": "./restore.js?release=15-field-storage-1",
    "text": true,
    "sha256": "f5c5af593112bc28e0386ca8f3e79f4062181bddcd942f6e96f4f5a2d689d256"
  },
  {
    "path": "./app.js?release=15-field-storage-1",
    "text": true,
    "sha256": "073f41c7037026c24200a778622024936e79a7ccd93aeb2899d953a267fbb1db"
  },
  {
    "path": "./ai.js?release=15-field-storage-1",
    "text": true,
    "sha256": "574370614e84b7602a40f7b5f265a34bb492e6619551a44de54908b716048c87"
  },
  {
    "path": "./report.js?release=15-field-storage-1",
    "text": true,
    "sha256": "2e57b54b3231a40804b6ddd9ac81b2d3e9522089bd9669f4337a168cf4ec11f1"
  },
  {
    "path": "./protocol.js?release=15-field-storage-1",
    "text": true,
    "sha256": "dff98c5090afad46e33297e07beb05b76d2fe0e929f4a849bdeaadfe8ed10884"
  },
  {
    "path": "./training.js?release=15-field-storage-1",
    "text": true,
    "sha256": "88c2d228757d4b4939222b9ad11fcf3c031280972bbc640180769655fea99cd1"
  },
  {
    "path": "./reassessment.js?release=15-field-storage-1",
    "text": true,
    "sha256": "5647b3dc9d5f8e2e080d6db45c333fc83a973eb853ecbe8f9a6bf27295032425"
  },
  {
    "path": "./privacy.js?release=15-field-storage-1",
    "text": true,
    "sha256": "5a2a22f016c5415b429b06df4982dccb08c5f872602ce9b1022b166e752f06de"
  },
  {
    "path": "./guide.js?release=15-field-storage-1",
    "text": true,
    "sha256": "84c7856795ec323c8f3f817d6742351e77f31991c28855b1fe0aa11fd42f97e7"
  },
  {
    "path": "./numbers-a4.pdf",
    "text": false,
    "sha256": "f3bbd675af7d76feb824c2fe65bfe8ed1d6350c711261457118661168fe8fca1"
  },
  {
    "path": "./pdf-files.js?release=15-field-storage-1",
    "text": true,
    "sha256": "4c407031257900d1c8bda4242fbeb6a03a3d05124b302b71aaa31050dadde3bf"
  }
];
const assetByURL = new Map(ASSETS.map(a => [new URL(a.path, SCOPE).href, a]));
const indexURL = new URL(ASSETS[0].path, SCOPE).href;
const rootURL = new URL(SCOPE);
async function verifiedResponse(url, asset) {
  const response = await fetch(new Request(url, {cache: "reload", credentials: "same-origin"}));
  if (!response.ok || response.type === "opaque" || response.redirected) throw new Error("파일 요청 실패: " + url);
  let bytes = await response.clone().arrayBuffer();
  if (asset.text) bytes = new TextEncoder().encode(new TextDecoder().decode(bytes).replace(/\r\n/g, "\n"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,"0")).join("");
  if (hash !== asset.sha256) throw new Error("파일 버전 또는 내용 불일치: " + url);
  return response;
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    // 모든 파일 검증을 통과한 뒤에만 새 캐시를 작성한다.
    const entries = await Promise.all([...assetByURL].map(async ([url, asset]) => [url, await verifiedResponse(url, asset)]));
    try {
      const cache = await caches.open(CACHE);
      for (const [url, response] of entries) await cache.put(url, response);
    } catch (error) { await caches.delete(CACHE); throw error; }
    // skipWaiting 없음: 기존 앱의 모든 제어 창이 닫힌 뒤 활성화.
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // 다른 경로/다른 앱 및 구 v0.8 캐시는 건드리지 않음.
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    // clients.claim 없음: 다음 정상 탐색부터 새 버전 사용.
  })());
});
async function fromRelease(url) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return hit;
  // 캐시 유실 시에도 동일 해시의 파일만 온라인으로 복구한다.
  try {
    const response = await verifiedResponse(url, assetByURL.get(url));
    try { await cache.put(url, response.clone()); } catch(e) { /* 온라인 실행은 가능 */ }
    return response;
  } catch(e) {
    return new Response("STEP-DIAL: 이 버전의 파일을 불러올 수 없습니다. 인터넷 연결 및 업데이트를 확인하세요.", {status:503, headers:{"Content-Type":"text/plain; charset=utf-8"}});
  }
}
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== rootURL.origin) return;
  if (req.mode === "navigate" && (url.pathname === rootURL.pathname || url.pathname === new URL("index.html", SCOPE).pathname)) {
    event.respondWith(fromRelease(indexURL)); return;
  }
  if (assetByURL.has(url.href)) event.respondWith(fromRelease(url.href));
});
async function cacheReady() {
  try {
    const cache = await caches.open(CACHE);
    return (await Promise.all([...assetByURL.keys()].map(url => cache.match(url)))).every(Boolean);
  } catch(e) { return false; }
}
self.addEventListener("message", event => {
  const port = event.ports[0];
  if (!port) return;
  if (event.data?.type === "STEP_DIAL_STATUS") {
    event.waitUntil((async () => port.postMessage({release: RELEASE, ready: await cacheReady()}))());
  } else if (event.data?.type === "STEP_DIAL_ACTIVATE") {
    event.waitUntil((async () => {
      try {
        const refuse = reason => port.postMessage({ok:false, reason});
        if (event.data.release !== RELEASE || !event.source?.id) return refuse("업데이트 요청 버전이 일치하지 않습니다.");
        if (!await cacheReady()) return refuse("필수 캐시 파일이 부족합니다. 온라인에서 다시 확인하세요.");
        const windows = (await self.clients.matchAll({type:"window", includeUncontrolled:true})).filter(c => c.url.startsWith(SCOPE));
        if (!windows.some(c => c.id === event.source.id)) return refuse("요청 창을 확인할 수 없습니다.");
        if (windows.some(c => c.id !== event.source.id)) return refuse("다른 STEP-DIAL 창 또는 확인용 탭이 열려 있습니다. 닫은 후 다시 적용하세요.");
        await self.skipWaiting();
        port.postMessage({ok:true});
      } catch(e) { port.postMessage({ok:false, reason:"활성화 요청 실패. 다시 확인하세요."}); }
    })());
  }
});
