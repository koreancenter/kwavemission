(function () {
  'use strict';

  var SESSION_HERO_KEY = 'kwave-hero-media-idx';
  var SESSION_JOURNAL_KEY = 'kwave-journal-media-idx';

  /**
   * Single-source curated editorial manifest (12-photo ready).
   * Pool size is derived dynamically from EDITORIAL_MANIFEST.length (no fixed-count assumptions).
   * Paths strictly match verified WebP files in assets/images/editorial/.
   *
   * Schema:
   * - src:        '/assets/images/editorial/<filename>.webp'
   * - width/height: intrinsic pixel dimensions (for CLS-safe aspect ratio)
   * - alt:        descriptive Korean alt text
   * - caption:    concise editorial caption
   * - credit:     verified photographer & source attribution
   * - seasonHint: 'spring' | 'summer' | 'autumn' | 'winter' | 'all'
   * - category:   'people' | 'landscape' | 'campus'
   */
  var EDITORIAL_MANIFEST = [
    {
      src: '/assets/images/editorial/landscape-01.webp',
      width: 1280,
      height: 853,
      alt: '인도네시아 일상의 거리와 지역 공동체 풍경',
      caption: '인도네시아 일상의 거리와 지역 공동체의 생생한 숨결',
      credit: 'Photo by Fikri Rasyid · Unsplash',
      seasonHint: 'autumn',
      category: 'landscape'
    },
    {
      src: '/assets/images/editorial/landscape-02.webp',
      width: 1280,
      height: 853,
      alt: '전통과 영적 갈망이 공존하는 인도네시아 문화 풍경',
      caption: '오랜 전통과 깊은 영적 갈망이 공존하는 인도네시아 문화의 현장',
      credit: 'Photo by Florian Giorgio · Unsplash',
      seasonHint: 'spring',
      category: 'landscape'
    },
    {
      src: '/assets/images/editorial/landscape-03.webp',
      width: 1280,
      height: 853,
      alt: '인도네시아의 다음 세대와 청년 공동체',
      caption: '내일을 열어 가는 인도네시아의 다음 세대와 청년 공동체',
      credit: 'Photo by Deris Sanker · Pexels',
      seasonHint: 'summer',
      category: 'people'
    },
    {
      src: '/assets/images/editorial/landscape-04.webp',
      width: 1440,
      height: 960,
      alt: '인도네시아 열도의 내일을 품은 아이들',
      caption: '인도네시아 열도의 내일을 품은 아이들의 밝은 미소',
      credit: 'Photo by Robert Collins · Unsplash',
      seasonHint: 'spring',
      category: 'people'
    },
    {
      src: '/assets/images/editorial/landscape-05.webp',
      width: 1440,
      height: 960,
      alt: '세대를 넘어 지역 사회를 지켜 온 인도네시아 이웃들의 삶',
      caption: '세대를 넘어 지역 사회의 뿌리를 지켜 온 현지 이웃들의 삶',
      credit: 'Photo by Tyler Morgan · Unsplash',
      seasonHint: 'autumn',
      category: 'people'
    },
    {
      src: '/assets/images/editorial/journal-placeholder.webp',
      width: 1440,
      height: 960,
      alt: '현장의 시선으로 기록한 오늘의 인도네시아 풍경',
      caption: '현장의 시선으로 차분히 기록하는 오늘의 인도네시아',
      credit: 'Photo by Gading Ihsan · Unsplash',
      seasonHint: 'winter',
      category: 'landscape'
    },
    {
      src: '/assets/images/editorial/hero-indonesia-landscape.webp',
      width: 1440,
      height: 960,
      alt: '반둥 거리 벽화가 자리한 인도네시아 빠순단(반둥) 거리 풍경',
      caption: '“빠순단(반둥)의 땅은 신이 미소 짓고 계실 때 태어났다.” — 반둥 거리 벽화(M.A.W. 브라우어)',
      credit: 'Photo by Zulfikar Arifuzzaki · Unsplash',
      seasonHint: 'winter',
      category: 'landscape'
    }
    /* --- 12-Photo Expansion Template (Drop in landscape-06.webp .. landscape-10.webp) ---
    ,{
      src: '/assets/images/editorial/landscape-06.webp',
      width: 1440,
      height: 960,
      alt: '인도네시아 현지 대학 캠퍼스 또는 사역 현장 설명',
      caption: '짧고 차분한 에디토리얼 캡션',
      credit: 'Photo by [Photographer Name] · [Unsplash|Pexels]',
      seasonHint: 'all',      // 'spring' | 'summer' | 'autumn' | 'winter' | 'all'
      category: 'campus'      // 'people' | 'landscape' | 'campus'
    }
    ------------------------------------------------------------------------------------- */
  ];

  var FALLBACK_SVG_PALETTES = [
    ['#EAE4D8', '#B8A084', '#1C2733'],
    ['#E8ECE8', '#8FA9A1', '#24403C'],
    ['#E7EBE5', '#769184', '#203830'],
    ['#E9E6DE', '#A89B86', '#2B3540'],
    ['#EDE5D9', '#B08F6B', '#2E2721'],
    ['#E2E7EC', '#6F849A', '#1B2632'],
    ['#E6E2D8', '#8A989E', '#1C2733']
  ];

  var _resolvedHeroIndex = -1;

  function buildFallbackDataUri(index) {
    var palette = FALLBACK_SVG_PALETTES[Math.abs(index) % FALLBACK_SVG_PALETTES.length];
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 720" preserveAspectRatio="xMidYMid slice">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="' + palette[0] + '"/>' +
          '<stop offset="62%" stop-color="' + palette[1] + '"/>' +
          '<stop offset="100%" stop-color="' + palette[2] + '"/>' +
        '</linearGradient></defs>' +
        '<rect width="1600" height="720" fill="url(#g)"/>' +
        '<path d="M0 510 Q400 410 820 480 T1600 440 L1600 720 L0 720 Z" fill="' + palette[2] + '" fill-opacity="0.45"/>' +
        '<path d="M0 590 Q480 520 960 570 T1600 545 L1600 720 L0 720 Z" fill="' + palette[2] + '" fill-opacity="0.88"/>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function safeSessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (_) { return null; }
  }

  function safeSessionSet(key, value) {
    try { sessionStorage.setItem(key, String(value)); } catch (_) {}
  }

  function formatMediaItem(idx) {
    var safeIdx = Math.abs(idx) % EDITORIAL_MANIFEST.length;
    var item = EDITORIAL_MANIFEST[safeIdx];
    return {
      index: safeIdx,
      src: item.src,
      width: item.width || 1440,
      height: item.height || 960,
      alt: item.alt,
      caption: item.caption,
      credit: item.credit,
      seasonHint: item.seasonHint || 'all',
      category: item.category || 'landscape',
      fallbackSrc: buildFallbackDataUri(safeIdx)
    };
  }

  /**
   * Picks a random index from the full manifest pool, avoiding both the last visit's index
   * and any explicitly excluded index (e.g., the active Hero image on the same page).
   */
  function pickRotatingIndex(sessionKey, excludeIndex) {
    var count = EDITORIAL_MANIFEST.length;
    var lastRaw = safeSessionGet(sessionKey);
    var lastIdx = lastRaw !== null && /^\d+$/.test(lastRaw) ? Number(lastRaw) : -1;
    var candidates = [];

    for (var i = 0; i < count; i++) {
      if (i !== lastIdx && i !== excludeIndex) {
        candidates.push(i);
      }
    }
    if (!candidates.length) {
      for (var j = 0; j < count; j++) {
        if (j !== excludeIndex) candidates.push(j);
      }
    }

    var chosen = candidates[Math.floor(Math.random() * candidates.length)];
    safeSessionSet(sessionKey, chosen);
    return chosen;
  }

  /**
   * Ensures Hero index is selected once per page view so Journal banner can always exclude it.
   */
  function getHeroMedia() {
    if (_resolvedHeroIndex === -1) {
      _resolvedHeroIndex = pickRotatingIndex(SESSION_HERO_KEY, -1);
      window.__kwaveHeroMediaIndex = _resolvedHeroIndex;
    }
    return formatMediaItem(_resolvedHeroIndex);
  }

  /**
   * Deterministic assignment (post.id % manifest.length) for blog articles without custom thumbnails.
   */
  function getDeterministicMedia(postId) {
    var numeric = parseInt(String(postId || '0').replace(/\D/g, ''), 10);
    var idx = isNaN(numeric) ? 0 : Math.abs(numeric) % EDITORIAL_MANIFEST.length;
    return formatMediaItem(idx);
  }

  function getRotatingMedia(slotName, excludeIndex) {
    if (slotName === 'hero') {
      return getHeroMedia();
    }
    var heroIdx = typeof excludeIndex === 'number' && excludeIndex >= 0
      ? excludeIndex
      : (document.querySelector('[data-editorial-media="hero"]') ? getHeroMedia().index : -1);
    var idx = pickRotatingIndex(SESSION_JOURNAL_KEY, heroIdx);
    return formatMediaItem(idx);
  }

  function findBySrc(rawSrc) {
    var cleaned = String(rawSrc || '').trim();
    if (!cleaned) return null;
    var pathOnly = cleaned.split(/[?#]/)[0];
    try {
      if (/^https?:\/\//i.test(pathOnly)) {
        pathOnly = new URL(pathOnly).pathname;
      }
    } catch (_) {}

    for (var i = 0; i < EDITORIAL_MANIFEST.length; i++) {
      if (EDITORIAL_MANIFEST[i].src === pathOnly) {
        return formatMediaItem(i);
      }
    }
    return null;
  }

  function attachFallback(img, fallbackSrc) {
    if (!img || img.dataset.fallbackBound === '1') return;
    img.dataset.fallbackBound = '1';
    img.addEventListener('error', function () {
      if (img.dataset.fallbackApplied === '1') return;
      img.dataset.fallbackApplied = '1';
      img.src = fallbackSrc;
    });
  }

  function hydrateHeroFrame() {
    var figure = document.querySelector('[data-editorial-media="hero"]');
    if (!figure) return -1;

    var media = getHeroMedia();
    var img = figure.querySelector('img');
    var captionEl = figure.querySelector('[data-media-caption]');
    var creditEl = figure.querySelector('[data-media-credit]');

    if (img) {
      attachFallback(img, media.fallbackSrc);
      img.width = media.width;
      img.height = media.height;
      img.src = media.src;
      img.alt = media.alt;
    }
    if (captionEl) captionEl.textContent = media.caption;
    if (creditEl) creditEl.textContent = media.credit;

    return media.index;
  }

  function init() {
    hydrateHeroFrame();
  }

  // Execute synchronously right away if the hero figure is already in the DOM (prevents LCP delay & double downloads)
  if (document.querySelector('[data-editorial-media="hero"]')) {
    init();
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.KWaveEditorialMedia = {
    manifest: EDITORIAL_MANIFEST,
    getHeroMedia: getHeroMedia,
    getRotatingMedia: getRotatingMedia,
    getDeterministicMedia: getDeterministicMedia,
    findBySrc: findBySrc,
    buildFallbackDataUri: buildFallbackDataUri,
    attachFallback: attachFallback
  };
})();
