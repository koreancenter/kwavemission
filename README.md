# K-WAVE MISSION (`kwavemission.org`)

한국학 기반 고등교육선교 전문가 그룹 공식 웹사이트 및 사역 플랫폼입니다.  
Cloudflare Pages + Pages Functions + D1 + R2 기반의 정적/하이브리드 아키텍처로 운영됩니다.

## Local Development

```bash
npm install
npm run build
npm run dev
```

Or preview with Cloudflare Pages Functions locally:

```bash
npx wrangler pages dev .
```

## Build Pipeline

- `npm run build:pages` — Compiles `src/pages/` + `src/partials/` into clean static HTML routes.
- `npm run build:css` — Compiles Tailwind CSS bundles (`public`, `admin`, `official`).
- `npm run build:js` — Minifies JavaScript modules in `assets/js/`.
- `npm run build` — Runs all three steps in sequence.
