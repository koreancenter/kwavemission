# K-Wave Mission (`kwavemission.org`) Design System & Architecture Specification

**Status:** Approved Baseline (v2.0 Refactor)  
**Benchmark & Editorial Voice:** Narrative structure of `acumen.org` (Mission → Approach → Impact → Journal → Governance/Partner) paired with the typographic restraint of *Monocle*, *The Economist*, and *Stripe Press*.

---

## 1. Brand Positioning & Visual Philosophy
K-Wave Mission is a **"Full-Stack Mission Platform & Higher-Education Mission Specialist Group" (풀스택 미션 플랫폼 · 고등교육선교 전문가 그룹)** connecting South Korean churches and Indonesian campuses/communities.

- **Tone:** Confident, intellectual, disciplined, and warm-editorial.
  - **Avoid:** Soft/cute NGO clichés, neon/glassmorphism SaaS tropes, and cold technical-manual aesthetics (`FIG. 01`, `STATUS`, geographic coordinates).
- **Security-First Editorial Photography:**
  - Zero AI-generated images. Zero unverified/identifiable field beneficiary photos on public pages.
  - Public editorial anchors rely on a curated, license-verified 12-photo manifest (EXIF-stripped WebP) with explicit photographer/source attribution.
  - Internal security guidelines are strictly operational—**never** expose internal protocol labels (e.g., `PHOTO-FREE PROTOCOL`, `SECURITY PROTOCOL VERIFIED`) in public UI copy.

---

## 2. Color System

### A. Fixed Core Brand Architecture (Never Changes Across Seasons)
**Golden Rule:** At most **1 primary accent + neutrals per section band** to preserve calm editorial authority.

| Role | Light Mode (Hanji Master) | Dark Mode (Warm Charcoal) | Usage |
| :--- | :--- | :--- | :--- |
| **Canvas Primary** | `#F9F7F2` (Hanji) | `#141514` (Warm Charcoal) | Base page surface (NEVER `#000000`) |
| **Canvas Alternate** | `#EFECE3` (Warm Sand) | `#1B1C1A` (Warm Stone-Charcoal) | Alternating section bands (`dark:border-t dark:border-white/[0.08]`) |
| **Authority Band** | `#1C2733` (Deep Indigo Slate) | `#1B232D` (Deep Slate, border `#2D3744`) | `OUR IMPACT` (`index.html`), `SINCE 2011` (`/about/`), light `K-Alliance` |
| **Dark Contrast Anchor** | `#1C2733` (Light mode) | `#E8E3D8` (Warm Stone, ink `#181816`) | Intentional inverted visual anchor on `K-Alliance` band in Dark Mode |
| **Ink Primary** | `#181816` | `#F2EFE9` | Headlines, body text |
| **Ink Secondary** | `#45433E` | `#C4C0B7` | Subtitles, decks, descriptions |
| **Ink Muted** | `#636058` | `#969288` | Metadata, captions, dates (WCAG AA `>= 4.5:1`) |
| **Hairline Divider** | `#DCD7CC` | `#2D2E2B` | 1px horizontal/structural rules |
| **Primary CTA** | `#B83227` (hover `#96271E`) | `#BF3428` (hover `#A82B20`) | Terracotta Crimson primary actions (`#FFFFFF` ink, WCAG AA `>= 5.6:1`) |
| **Secondary Accent** | `#9A6B2F` | `#D4A86A` | Warm Ochre numerals, pull-quote accents |

*Retired Colors:* Deep Forest Green (`#16362F`, `#132B26`) is permanently retired to prevent color-temperature clashes.

### B. Quarterly Korean Four-Seasons Accent System (계간지형 절기 악센트)
Implemented via `<html data-season="spring|summer|autumn|winter">` auto-detected by month in the `<head>` inline FOUC-prevention script (with `?season=` query override for QA). **Do NOT add a 4-season UI picker for visitors; keep only the Light/Dark toggle.**

| Season | Months | Edition Label | `--season-accent` (Light) | `--season-accent` (Dark) |
| :--- | :--- | :--- | :--- | :--- |
| `spring` (청자 춘계) | Mar–May | `SPRING EDITION` | `#2F6F62` | `#6FA89B` |
| `summer` (송엽 하계) | Jun–Aug | `SUMMER EDITION` | `#2B5B4C` | `#5FA38B` |
| `autumn` (황토 추계) | Sep–Nov | `AUTUMN EDITION` | `#9A6B2F` | `#D4A86A` |
| `winter` (설청 동계) | Dec–Feb | `WINTER EDITION` | `#3A546E` | `#7FA0C2` |

*Permitted Scope:* Quarterly edition eyebrow, ultra-subtle masthead ambient radial wash (`5%–8%` opacity), active tab underlines, pull-quote accent bars, and editorial numerals.

---

## 3. Typography & Layout Grammar
- **Primary Korean Display & Body:** `Pretendard` (optimized webfont subset + crisp system fallback). Never use heavy Korean serif fonts for body copy.
- **Editorial Accent Serif:** `Newsreader` (Latin subset only) strictly for large impact numerals (`233+`, `15`, `49+`, `40%`), English editorial titles (`K-Alliance`), and pull-quote marks.
- **Monospace:** Used sparingly only for dates or compact issue labels (never terminal-like metadata blocks).
- **Type Scale:**
  - **Landing Display H1 (`.editorial-display-h1`):** `clamp(2.25rem, 4.4vw, 3.5rem)` (`36px–56px`), `font-semibold` (`600`), `leading-[1.15]`, `tracking-[-0.035em]`, `word-break: keep-all`.
  - **Subpage Display H1 (`.editorial-subpage-h1`):** `clamp(2rem, 3.8vw, 3.25rem)` (`32px–52px`), `font-semibold` (`600`), `leading-[1.18]`, `tracking-[-0.035em]`, `word-break: keep-all`.
  - **English Editorial Display Accent (`Newsreader`):** Preserved for the `K-Alliance` hero (`text-5xl sm:text-7xl lg:text-[5.5rem]`, `font-normal`, `leading-[1.08]`), large impact numerals, and pull-quote marks; unified with `.editorial-eyebrow` accent hairline across all 6 primary mastheads.
  - **Subtitle / Deck (`.editorial-deck`):** `18px–20px`, `leading-[1.65]`, `mt-4 md:mt-5` underneath subpage H1s.
  - **Section H2:** `clamp(1.625rem, 2.6vw, 2.25rem)`, `word-break: keep-all`.
  - **Body Copy:** `16px`, `leading-[1.75]`. Reading measure on articles & legal docs: `max-w-[68ch]`.
  - **Header Nav:** `15px–16px`. **Pull Quotes:** `17px–18px`.
  - **Minimum Metadata/Caption:** `12px–13px` (ban `10px–11px` micro-text).
- **Grid & Surface Discipline:**
  - Open editorial columns (e.g., 4:8, 5:7, 40/30/30) separated by `1px` horizontal hairlines and generous vertical rhythm (`py-20`–`py-28`).
  - Avoid repeating 4-sided wireframe card boxes or `rounded-2xl shadow-lg` cards.
  - Subtle radii: `rounded-md` (`6px`) for buttons and image frames; `rounded` (`4px`) for badges.
- **Tactile Depth (Dark Mode & Authority Bands):**
  - `.editorial-grain`: Lightweight inline SVG `feTurbulence` data-URI texture (`0.025–0.03` Light, `0.035–0.045` Dark/Slate). No scroll-blocking `position: fixed` overlays; no loud linear SaaS gradients.
  - Abstract K-Wave Wave-Contour SVG (`stroke-width="1"`, `opacity-[0.06]` Light / `opacity-[0.08]` Dark) strictly limited to `OUR IMPACT` flank and subpage masthead backdrops.
- **Restrained Editorial Motion (Zero LCP Penalty):**
  - Inline `<head>` script adds `js-motion-ready` to `<html>` only when `prefers-reduced-motion: reduce` is `false`; all hidden reveal states are scoped to `html.js-motion-ready [data-reveal]` so disabled/slow JS or reduced-motion users see content immediately at full opacity.
  - **Strict Above-the-Fold Exclusion:** NEVER apply `data-reveal` or `opacity: 0` to the Hero masthead, Hero H1, or above-the-fold Hero panoramic photo.
  - Below-the-fold blocks use one-time `IntersectionObserver` reveals (`data-reveal`, optional `data-reveal-delay="80|160|240"`, `550ms cubic-bezier(0.22, 1, 0.36, 1)`, `1500ms` safety sweep), `data-reveal-line` hairline draws (`scaleX(0→1)`), and `data-reveal-media` image awakening (`scale(1.02→1)` while preserving Dark Mode `brightness(0.72→0.85)` vs. Light `0.90→1`). Under `@media (prefers-reduced-motion: reduce)`, all motion is disabled.

---

## 4. Information Architecture & Page Blueprints
- **Top Navigation (5 Items Max):**
  1. `소개` (`/about/`)
  2. `사역` (`/ministry/` — single rich editorial hub consolidating `01`–`05` with sticky/horizontal anchor nav `#for-spirit` .. `#mission-resource` + large serif index numbers)
  3. `저널` (`/blog/` — standalone archive + `/blog/[id]` reader with `HTMLRewriter` OG tags)
  4. `K-Alliance` (`/k-alliance.html` — unified theme & header/footer, URL preserved)
  5. `동역` (`/partner/` — inquiry, account/contact copy with toast feedback)
  - Utilities: Light/Dark Theme Toggle + 1 Terracotta Primary CTA.
- **Footer / Utility Pages:** `/programs/`, `/privacy/`, `/terms/`, `/contact/` (`문의하기`), `/en/` (single-page institutional English overview; strictly NO `/id/` Indonesian pages).
  - **English Overview (`/en/`) Field-Safety Rule:** Frame calmly as a Higher Education, Academic & Cultural Partnership / Global Mission Network (est. 2011). Never include sensitive rural village names, specific local church locations, or proselytizing/persecution wording; use only neutral verified imagery (`landscape-09`, `landscape-10`, `hero-indonesia-landscape` — never `landscape-06`–`08`).
- **Landing Page (`index.html`) Narrative Rhythm (6 Bands):**
  1. **Wide Masthead Hero + Panoramic Strip** (`aspect-[21/9]` desktop, `aspect-[16/10]` mobile; compressed top padding so photo upper half appears above the fold).
  2. **Our Approach** (Warm Sand / Elevated Charcoal alternate band, teaser linking to `/ministry/`).
  3. **Our Impact** (Deep Indigo Slate band, verified baseline metrics `233+ / 15 / 49+`, subtle wave-contour SVG).
  4. **Latest from the Journal & Active Programs** (live `/api/get-posts?limit=4` & `/api/get-programs` with calm offline fallback; clicking any post navigates to `/blog/[id]`).
  5. **Voices & Perspectives** (open hairline pull-quotes, no card boxes).
  6. **K-Alliance & Partnership CTA** (Deep Indigo Slate in Light Mode / Warm Stone `#E8E3D8` in Dark Mode; `>` chevrons ONLY on actual clickable links).
- **Modal Policy:** All content modals and slide-out content drawers (`modal-handler.js`, `kwave-drawer.js`) are permanently eliminated. Only lightweight utility `<dialog>` or non-blocking toasts (confirmations, copy feedback, QR in `official.html`) are permitted.

---

## 5. Journal Archive (`/blog/`) & Media Governance
- **Categories (3 Distinct Layouts):**
  - `news` (`인도네시아 소식`): Magazine feature layout (headline, 2-line deck, date, read time, `3:2` image frame).
  - `report` (`주간 리포트`): Structured briefing log (week/date eyebrow, concise 2-column hairline rows).
  - `notice` (`공지사항`): Utilitarian editorial index table.
- **Data Hygiene:** Strip raw bracket prefixes (`[RECRUITMENT]`, `[PROGRAM ANNOUNCEMENT]`) into structured monochrome/ochre badges; strip decorative emojis (`📌`, `⚠️`, `✅`, `🗓️`) from public headings/excerpts.
- **Scalable Archive API (`functions/api/get-posts.js`):**
  - Server-side pagination (`?page=1&limit=12&type=all|news|report|notice&q=`) returning lightweight metadata + 160-char plain-text excerpts (no full `content` in list responses).
  - Full-text search across `title` and `content` with `300ms` frontend debounce + `AbortController`.
  - Single-article fetch (`?id=`) supporting both legacy Markdown and raw HTML with allowlist XSS sanitization.
- **Curated 12-Photo Manifest (`assets/js/editorial-media.js`):**
  - All 12 verified, EXIF-stripped WebP images in `assets/images/editorial/` participate in dynamic rotation (`EDITORIAL_MANIFEST.length === 12`, with `seasonHint`, `category`, and `objectPosition`) with accurate Korean captions and explicit credits:
    1. `landscape-01` — Fikri Rasyid (Unsplash)
    2. `landscape-02` — Florian Giorgio (Unsplash)
    3. `landscape-03` — Deris Sanker (Pexels)
    4. `landscape-04` — Robert Collins (Unsplash)
    5. `landscape-05` — Tyler Morgan (Unsplash)
    6. `journal-placeholder` — Gading Ihsan (Unsplash)
    7. `hero-indonesia-landscape` — Zulfikar Arifuzzaki (Unsplash) — `“빠순단(반둥)의 땅은 신이 미소 짓고 계실 때 태어났다.” — 반둥 거리 벽화(M.A.W. 브라우어)` (`Photo by Zulfikar Arifuzzaki · Unsplash`)
    8. `landscape-06` — `성탄절을 앞둔 어느 마을 작은 교회 예배당` (`Photo by K-Wave Mission`)
    9. `landscape-07` — `어려운 환경 속에서도 예배의 자리를 지켜 가는 발리 산간의 작은 교회` (`Photo by K-Wave Mission`)
    10. `landscape-08` — `1938년 세워져 고난 속에서도 믿음을 지켜 온 발리 기독교의 상징, 브니엘 교회` (`Photo by K-Wave Mission`)
    11. `landscape-09` — `전쟁의 폐허를 딛고 일어나 세계 선교의 통로로 쓰임 받는 오늘의 대한민국` (`Photo by K-Wave Mission`)
    12. `landscape-10` — `발리 짐바란 해안의 저녁 노을과 인도양의 수평선` (`Photo by K-Wave Mission`)
  - Pool size is derived dynamically from `EDITORIAL_MANIFEST.length` (no hardcoded counts). Landing Hero and Journal banner must never show the same index simultaneously. Posts without custom images use deterministic `post.id % EDITORIAL_MANIFEST.length`.

---

## 6. Operational Workspace (`admin.html`), Official Docs & Security
- **Admin UI:** High-density desktop operational console aligned with the brand palette (Hanji `#F6F4EE` canvas, Paper White `#FFFFFF` hairline panels, Deep Indigo Slate `#1C2733` top navigation with Terracotta `#B83227` active tab/CTA accents, Warm Sand `#F3F0E8` toolbars). Supports `news`, `report`, `notice`, unified compact table row grammar across all 3 tabs, custom drag-and-drop image uploaders, and a 2-column wide-screen editor (`lg:grid-cols-12`) with a Lexical-ready content mount (`#postContentEditorMount` / `data-editor-mount="lexical-ready"`).
- **Mandatory Fail-Closed EXIF Stripping:** All image uploads in `admin.html` are re-encoded client-side via `<canvas>` to WebP (`max 1600px`, quality `0.85`) before upload. If re-encoding fails, block the upload—never silently upload raw files.
- **Zero-AI Policy:** No AI generation endpoints, persona docs, or AI UI buttons anywhere in the repository.
- **Preserved Subsystems:** `official.html` (tokenized official documents + Print CSS + QR), `functions/api/official*`, `functions/api/_admin-auth.js`, `login.js`, `logout.js`, `refresh.js`, `docs/schema.sql`, and `wrangler.toml` bindings remain intact.
- **Edge Protection & Operational Safety:**
  - `functions/_middleware.js` returns `404 Not Found` (`Cache-Control: no-store`) for internal root files and directories (`/src/`, `/scripts/`, `/docs/`, `/.github/`, `/.vscode/`, `/node_modules/`, `/functions/`, `/wrangler.toml`, `/package.json`, `/DESIGN.md`, `/README.md`, `/.dev.vars`, `/kwave.db`, etc.).
  - Dynamic SEO endpoints: `functions/sitemap.xml.js` (`/sitemap.xml`) and `functions/rss.xml.js` (`/rss.xml`) query D1 with `3600s` edge caching; `functions/blog/[id].js` injects XSS-safe `Article` JSON-LD (`<` escaped as `\u003c`).
  - `robots.txt` disallows `/admin.html`, `/official.html`, `/api/` and advertises `Sitemap: https://kwavemission.org/sitemap.xml`.
  - Automated weekly D1 backups run via `.github/workflows/d1-backup.yml` (90-day GitHub Actions artifact retention, optional OpenSSL AES-256-CBC encryption, never committed to Git). Protect `/admin*` with Cloudflare Zero Trust Access in production.
