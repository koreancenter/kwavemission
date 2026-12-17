# GitHub Copilot Repository Instructions — K-Wave Mission (`kwavemission.org`)

Follow these rules strictly on every edit, refactor, or feature addition in this repository. Refer to `DESIGN.md` at the repository root as the single source of truth for visual tokens and page architecture.

## 1. Tech Stack & Build Pipeline
- **Runtime:** Cloudflare Pages + Cloudflare Pages Functions (`functions/`) + D1 (SQLite) + R2 (`functions/api/image/[[path]].js`).
- **Frontend:** Pure HTML5, Vanilla JavaScript, Tailwind CSS. No React/Vue/heavy frontend frameworks.
- **Shared Layout Pipeline:** NEVER manually duplicate `<header>` or `<footer>` across built HTML files. Edit templates in `src/partials/` and page sources in `src/pages/`, then run `npm run build` (`build:pages` → `build:js` → `build:css`) so built HTML, `.min.js`, and compiled Tailwind CSS stay synchronized.
- **Local Testing:** Preview with `npx wrangler pages dev .` (never rely on `file://`). Local dev seed data lives in `scripts/seed-local-d1.sql` (`--local` only; never execute against production).

## 2. Non-Negotiable Architecture & Security Boundaries
1. **Zero AI Features:** NEVER add AI writing assistants, LLM API calls, AI prompt files, or AI-generated images anywhere in public pages, `admin.html`, or `functions/api/`.
2. **No Content Modals or Drawers:** NEVER display articles, ministry info, programs, or legal docs inside popup modals or slide-out drawers. Create or link to dedicated subpages. Native `<dialog>` or non-blocking toasts are allowed ONLY for lightweight utilities (delete confirmation, clipboard copy, QR display).
3. **Field Security & Image Rules:**
   - NEVER add identifiable field photos of local beneficiaries or unattributed press images.
   - NEVER display internal security jargon (`PHOTO-FREE PROTOCOL`, `SECURITY PROTOCOL VERIFIED`, `FIG. 01`, `STATUS`, coordinates) in public-facing UI.
   - In `admin.html` image uploads, ALWAYS preserve fail-closed client-side `<canvas>` WebP re-encoding (`max 1600px`, quality `0.85`) to strip all EXIF/GPS metadata. NEVER fall back to uploading raw image bytes.
   - Keep `functions/_middleware.js` blocking public HTTP access (`404`, `Cache-Control: no-store`) to internal directories (`/src/`, `/scripts/`, `/docs/`, `/.github/`, `/.vscode/`, `/node_modules/`, `/functions/`) and internal root files (`/wrangler.toml`, `/package.json`, `/DESIGN.md`, `/README.md`, `/kwave.db`, `/.dev.vars`, etc.), while passing public routes, `/en/`, `/sitemap.xml`, `/rss.xml`, `/assets/*`, `/api/*`, `/blog/*`, `/admin.html`, `/official.html`, and `/robots.txt` through untouched.
   - **Language & Field-Safety Boundary:** Strictly NEVER create Indonesian (`/id/`) pages. Keep `/en/` framed as a Higher Education, Academic & Cultural Partnership / Global Mission Network with neutral imagery only (never `landscape-06`–`08`, never sensitive village/church names).
   - Keep `robots.txt` blocking `/admin.html`, `/official.html`, and `/api/` and pointing to `/sitemap.xml`.
   - Keep `.github/workflows/d1-backup.yml` uploading encrypted/compressed backups strictly as GitHub Actions artifacts (NEVER commit backups to Git).
   - NEVER commit production D1 database files (`kwave.db`) or secrets (`.dev.vars`).
4. **Preserve Critical Backend & Official Subsystems:**
   - Do NOT break `official.html`, `assets/js/officialManager.js`, `assets/js/vendor/qrcode.min.js`, `functions/api/official*`, `functions/api/_admin-auth.js`, `login.js`, `logout.js`, `refresh.js`, `wrangler.toml`, or `/k-alliance.html` URL compatibility.
   - Always use parameterized D1 prepared statements (`.bind(...)`). Never interpolate user input into SQL.
   - Sanitize all rendered HTML/Markdown on `/blog/[id]` with the allowlist sanitizer before DOM insertion.

## 3. Editorial Design System Guardrails
- **Themes:** Maintain dual **Hanji Light** (`#F9F7F2` / `#EFECE3`) and **Warm Charcoal Dark** (`#141514` / `#1B1C1A`) modes with the FOUC-preventing inline `<head>` script. NEVER use pure `#000000` for Dark Mode backgrounds.
- **Color Discipline:**
  - Authority bands use **Deep Indigo Slate** (`#1C2733` Light / `#1B232D` Dark). Do NOT reintroduce retired Forest Green (`#16362F` / `#132B26`).
  - Primary CTA is always **Terracotta Crimson** (`#B83227` Light / `#BF3428` Dark, `#FFFFFF` ink for WCAG AA `>= 5.6:1`).
  - Preserve the **Warm Stone (`#E8E3D8`)** Dark Mode contrast anchor on the `K-Alliance` band.
  - **Quarterly Korean Seasons (`data-season`):** Keep auto-detected CSS variable accents (`--season-accent`) subtle and limited to edition labels, 5–8% header ambient wash, active tab underlines, pull-quote bars, and numerals. NEVER add a visitor-facing 4-season theme switcher.
- **Anti-Patterns to Reject:**
  - NO 4-sided wireframe card grids, NO `rounded-2xl shadow-lg` card bloat, NO loud linear/neon SaaS gradients, NO decorative emojis (`📌`, `⚠️`, `✅`, `🗓️`) in public UI headings, NO raw `[TAG]` prefixes in rendered public titles, NO micro-text smaller than `12px`, and NO `>` chevrons on non-clickable items.
  - Always verify hover text contrast explicitly in BOTH Light and Dark modes (never apply `hover:text-white` without `dark:` scoping on light surfaces).
- **Typography:** `Pretendard` for Korean UI/body (`16px`, `leading-[1.75]`, `word-break: keep-all` on headings), `Newsreader` (Latin only) for numerals/pull-quotes/English display titles.
- **Restrained Scroll Motion:** NEVER apply `data-reveal` or `opacity: 0` above the fold (Hero masthead, Hero H1, or Hero panoramic photo). Scope below-the-fold reveals under `html.js-motion-ready` (omitted when `prefers-reduced-motion: reduce`), preserve Dark Mode image `brightness(0.85)`, and include a `1500ms` safety sweep.
- **Journal & Media:**
  - Keep `functions/api/get-posts.js` list responses lightweight (paginated metadata + 160-char plain-text excerpts; full `content` ONLY on `?id=`).
  - Keep `assets/js/editorial-media.js` synchronized with all verified images in `assets/images/editorial/` using dynamic `EDITORIAL_MANIFEST.length` (no hardcoded `% 7`), with `seasonHint`, `category`, and explicit photographer credits; never render the same image simultaneously in the landing Hero and Journal banner.
  - Keep `admin.html` as a clean, high-density desktop operational tool without magazine styling bloat.
