(function () {
  'use strict';

  var FALLBACK_MEDIA = {
    src: '/assets/images/editorial/journal-placeholder.webp',
    width: 1440,
    height: 960,
    alt: '한국 언니는 왜 이 먼 발리의 시골 교회까지 왔을까',
    caption: '한국 언니는 왜 이 먼 발리의 시골 교회까지 왔을까',
    credit: 'Photo by Gading Ihsan · Unsplash'
  };

  function getJournalBannerMedia() {
    if (window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.getRotatingMedia === 'function') {
      var heroIdx = typeof window.__kwaveHeroMediaIndex === 'number' ? window.__kwaveHeroMediaIndex : -1;
      return window.KWaveEditorialMedia.getRotatingMedia('journal', heroIdx);
    }
    return FALLBACK_MEDIA;
  }

  function bindMediaFallbacks(root, media) {
    if (!root || !media || !media.fallbackSrc) return;
    if (window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.attachFallback === 'function') {
      root.querySelectorAll('img.editorial-photo').forEach(function (img) {
        window.KWaveEditorialMedia.attachFallback(img, media.fallbackSrc);
      });
    }
  }

  var CATEGORY_META = {
    news: { label: '인도네시아 소식', badgeClass: 'bg-ochre/15 text-ochre' },
    report: { label: '주간 리포트', badgeClass: 'bg-surface-secondary text-ink-secondary' },
    notice: { label: '공지사항', badgeClass: 'bg-surface-secondary text-ink-secondary' }
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripEmojis(text) {
    return String(text || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var TAG_LABEL_MAP = {
    'RECRUITMENT': '모집',
    'RECRUIT': '모집',
    '단원모집': '모집',
    '모집공고': '모집',
    'PROGRAM ANNOUNCEMENT': '프로그램',
    'PROGRAM': '프로그램',
    '프로그램 안내': '프로그램',
    '프로그램공지': '프로그램',
    'NOTICE': '공지',
    'ANNOUNCEMENT': '공지',
    '공지사항': '공지',
    '공지': '공지',
    'REPORT': '리포트',
    'WEEKLY REPORT': '리포트',
    'WEEKLY BRIEFING': '리포트',
    'BRIEFING': '리포트',
    'NEWS': '소식',
    'FIELD NEWS': '소식',
    'EVENT': '행사'
  };

  function parseEditorialTitle(rawTitle, postType) {
    var cleaned = stripEmojis(rawTitle || '(제목 없음)');
    var badges = [];
    var seen = new Set();
    var match;
    while ((match = cleaned.match(/^\[([^\]]+)\]\s*/))) {
      var rawTag = match[1].trim();
      var upper = rawTag.replace(/\s+/g, ' ').toUpperCase();
      var mapped = Object.prototype.hasOwnProperty.call(TAG_LABEL_MAP, upper) ? TAG_LABEL_MAP[upper] : rawTag;
      var redundant =
        (postType === 'notice' && (mapped === '공지' || mapped === '공지사항')) ||
        (postType === 'report' && (mapped === '리포트' || mapped === '주간 리포트')) ||
        (postType === 'news' && (mapped === '소식' || mapped === '인도네시아 소식'));
      if (mapped && !redundant && !seen.has(mapped)) {
        seen.add(mapped);
        badges.push(mapped);
      }
      cleaned = cleaned.slice(match[0].length).trim();
    }
    return {
      badges: badges,
      title: cleaned || '(제목 없음)'
    };
  }

  function extractPlainText(content) {
    var doc = new DOMParser().parseFromString(String(content || ''), 'text/html');
    return stripEmojis((doc.body.textContent || '').replace(/[#*_`>~-]{2,}/g, ' '));
  }

  function estimateReadMinutes(plainText) {
    var chars = plainText.replace(/\s+/g, '').length;
    return Math.max(1, Math.round(chars / 450));
  }

  function makeExcerpt(plainText, maxLen) {
    var limit = maxLen || 145;
    if (!plainText) return '인도네시아 현장에서 전해 온 사역의 기록과 기도 제목을 함께 나눕니다.';
    if (plainText.length <= limit) return plainText;
    return plainText.slice(0, limit).trimEnd() + '…';
  }

  function unwrapItems(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.posts)) return payload.posts;
    return payload && Array.isArray(payload.data) ? payload.data : [];
  }

  function isSafeImageUrl(url) {
    var trimmed = String(url || '').trim();
    if (!trimmed) return false;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
    if (trimmed.indexOf('indonesia-landscape') !== -1) return false;
    return /^(https?:\/\/|\/)/i.test(trimmed);
  }

  function normalizePost(post) {
    var type = String(post.type || 'news').toLowerCase();
    var meta = CATEGORY_META[type] || CATEGORY_META.news;
    var parsed = parseEditorialTitle(post.title, type);
    var excerptSource = post.excerpt ? stripEmojis(post.excerpt) : extractPlainText(post.content || post.summary || '');
    var date = String(post.created_at || post.date || '').substring(0, 10) || '';
    var readMinutes = Number(post.read_time_min);
    if (!Number.isFinite(readMinutes) || readMinutes < 1) {
      readMinutes = estimateReadMinutes(excerptSource);
    }
    var rawThumb = post.thumbnail || post.thumbnail_url || '';
    var thumbnail = isSafeImageUrl(rawThumb) ? String(rawThumb).trim() : null;
    var isVideoThumbnail = Boolean(thumbnail && /^https:\/\/img\.youtube\.com\/vi\/[a-zA-Z0-9_-]{11}\//i.test(thumbnail));

    return {
      id: post.id,
      type: type,
      categoryLabel: meta.label,
      badgeClass: meta.badgeClass,
      badges: parsed.badges,
      title: parsed.title,
      excerpt: makeExcerpt(excerptSource, 145),
      readMinutes: readMinutes,
      date: date,
      thumbnail: thumbnail,
      isVideoThumbnail: isVideoThumbnail,
      href: '/blog/' + encodeURIComponent(post.id)
    };
  }

  async function fetchAllPosts() {
    if (window.KWaveApi && typeof window.KWaveApi.fetchPosts === 'function') {
      return unwrapItems(await window.KWaveApi.fetchPosts({ page: 1, limit: 4, type: 'all' })).map(normalizePost);
    }
    var res = await fetch('/api/get-posts?page=1&limit=4&type=all');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var json = await res.json();
    return unwrapItems(json).map(normalizePost);
  }

  function resolveFeatureMedia(post, fallbackMedia) {
    if (post && post.thumbnail) {
      return {
        src: post.thumbnail,
        width: 1440,
        height: 960,
        alt: post.title,
        caption: post.title,
        credit: post.isVideoThumbnail ? 'YouTube 영상' : 'K-Wave Mission',
        objectPosition: 'center',
        isVideo: Boolean(post.isVideoThumbnail),
        fallbackSrc: fallbackMedia ? fallbackMedia.src : FALLBACK_MEDIA.src
      };
    }
    return fallbackMedia || FALLBACK_MEDIA;
  }

  function renderLeadFeature(post, media) {
    var extraBadges = post.badges.map(function (b) {
      return '<span class="inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-secondary text-xs font-medium whitespace-nowrap shrink-0">' + escapeHtml(b) + '</span>';
    }).join('');
    var videoBadge = media.isVideo
      ? '<span aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">' +
          '<span style="width:4rem;height:4rem;border-radius:9999px;background:rgba(24,24,22,0.72);border:1px solid rgba(255,255,255,0.28);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,0.28);">' +
            '<svg width="24" height="24" viewBox="0 0 24 24" fill="#FAF8F4" style="margin-left:3px;"><path d="M8 5v14l11-7z"/></svg>' +
          '</span>' +
        '</span>'
      : '';

    return (
      '<article class="space-y-5 group">' +
        '<a href="' + post.href + '" class="block">' +
          '<figure>' +
            '<div class="editorial-photo-frame aspect-[3/2] w-full rounded-md overflow-hidden bg-surface-secondary" style="position:relative;">' +
              '<img src="' + escapeHtml(media.src) + '" alt="' + escapeHtml(media.alt) + '" width="' + (media.width || 1440) + '" height="' + (media.height || 960) + '" style="object-position:' + escapeHtml(media.objectPosition || 'center') + '" loading="lazy" decoding="async" class="editorial-photo w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.015]">' +
              videoBadge +
            '</div>' +
            '<figcaption class="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs md:text-[13px] text-ink-muted">' +
              '<span>' + escapeHtml(media.caption) + '</span>' +
              '<span>' + escapeHtml(media.credit) + '</span>' +
            '</figcaption>' +
          '</figure>' +
        '</a>' +

        '<div class="space-y-3 pt-1">' +
          '<div class="flex flex-wrap items-center gap-2.5 text-xs">' +
            '<span class="inline-flex items-center px-2.5 py-0.5 rounded font-semibold whitespace-nowrap shrink-0 ' + post.badgeClass + '">' +
              escapeHtml(post.categoryLabel) +
            '</span>' +
            extraBadges +
            (post.date ? '<time class="font-mono text-ink-muted">' + escapeHtml(post.date) + '</time>' : '') +
            '<span class="text-ink-muted">· 약 ' + post.readMinutes + '분 읽기</span>' +
          '</div>' +

          '<h3 class="text-2xl sm:text-3xl font-bold tracking-[-0.025em] leading-[1.3] text-ink-primary group-hover:text-accent transition-colors break-keep">' +
            '<a href="' + post.href + '">' + escapeHtml(post.title) + '</a>' +
          '</h3>' +

          '<p class="text-[16px] text-ink-secondary leading-[1.75] break-keep">' +
            escapeHtml(post.excerpt) +
          '</p>' +

          '<div class="pt-2">' +
            '<a href="' + post.href + '" class="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink-primary group-hover:text-accent transition-colors">' +
              '<span>전문 읽기</span><span aria-hidden="true">→</span>' +
            '</a>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function renderBriefs(posts) {
    if (!posts.length) {
      return (
        '<div class="py-6 space-y-2">' +
          '<p class="text-[15px] text-ink-secondary leading-relaxed break-keep">' +
            '새로운 인도네시아 현장 소식과 주간 리포트가 발행되면 이곳과 저널 아카이브에 순차적으로 기록됩니다.' +
          '</p>' +
        '</div>'
      );
    }

    return posts.map(function (post) {
      return (
        '<article class="py-4 group">' +
          '<a href="' + post.href + '" class="block space-y-1.5">' +
            '<div class="flex flex-wrap items-center gap-2 text-xs text-ink-muted">' +
              '<span class="font-semibold text-ink-secondary">' + escapeHtml(post.categoryLabel) + '</span>' +
              (post.date ? '<span aria-hidden="true">·</span><time class="font-mono">' + escapeHtml(post.date) + '</time>' : '') +
            '</div>' +
            '<h4 class="text-[16px] font-semibold text-ink-primary group-hover:text-accent transition-colors leading-snug break-keep">' +
              escapeHtml(post.title) +
            '</h4>' +
          '</a>' +
        '</article>'
      );
    }).join('');
  }

  function renderCalmEditorialFallback(featureEl, briefsEl, media) {
    if (featureEl) {
      featureEl.innerHTML =
        '<article class="space-y-5">' +
          '<figure>' +
            '<div class="editorial-photo-frame aspect-[3/2] w-full rounded-md overflow-hidden bg-surface-secondary">' +
              '<img src="' + escapeHtml(media.src) + '" alt="' + escapeHtml(media.alt) + '" width="' + (media.width || 1440) + '" height="' + (media.height || 960) + '" style="object-position:' + escapeHtml(media.objectPosition || 'center') + '" loading="lazy" decoding="async" class="editorial-photo w-full h-full object-cover">' +
            '</div>' +
            '<figcaption class="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs md:text-[13px] text-ink-muted">' +
              '<span>' + escapeHtml(media.caption) + '</span>' +
              '<span>' + escapeHtml(media.credit) + '</span>' +
            '</figcaption>' +
          '</figure>' +
          '<div class="space-y-3 pt-1">' +
            '<span class="inline-flex items-center px-2.5 py-0.5 rounded bg-season/15 text-season text-xs font-semibold">미션 저널</span>' +
            '<h3 class="text-2xl sm:text-3xl font-bold tracking-[-0.025em] leading-[1.3] text-ink-primary break-keep">' +
              '인도네시아 현장 소식과 주간 미션 리포트' +
            '</h3>' +
            '<p class="text-[16px] text-ink-secondary leading-[1.75] break-keep">' +
              '매주 발행되는 현장 소식과 기도 제목, 공식 공지사항은 저널 아카이브에서 편하게 열람하실 수 있습니다.' +
            '</p>' +
            '<div class="pt-2">' +
              '<a href="/blog/" class="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink-primary hover:text-accent transition-colors">' +
                '<span>저널 아카이브 바로가기</span><span aria-hidden="true">→</span>' +
              '</a>' +
            '</div>' +
          '</div>' +
        '</article>';
      bindMediaFallbacks(featureEl, media);
    }

    if (briefsEl) {
      briefsEl.innerHTML =
        '<div class="py-6">' +
          '<p class="text-[15px] text-ink-secondary leading-relaxed break-keep">' +
            '최신 현장 리포트와 공지사항을 준비하고 있습니다. 저널 페이지에서 전체 기록을 확인하실 수 있습니다.' +
          '</p>' +
        '</div>';
    }
  }

  async function loadJournalPreview() {
    var featureEl = document.getElementById('journal-feature');
    var briefsEl = document.getElementById('journal-briefs');
    if (!featureEl && !briefsEl) return;

    var bannerMedia = getJournalBannerMedia();

    try {
      var posts = await fetchAllPosts();
      if (!posts.length) {
        renderCalmEditorialFallback(featureEl, briefsEl, bannerMedia);
        return;
      }

      var lead = posts.find(function (p) { return p.type === 'news' || p.type === 'report'; }) || posts[0];
      var rest = posts.filter(function (p) { return p.id !== lead.id; }).slice(0, 4);
      var leadMedia = resolveFeatureMedia(lead, bannerMedia);

      if (featureEl) {
        featureEl.innerHTML = renderLeadFeature(lead, leadMedia);
        bindMediaFallbacks(featureEl, leadMedia);
      }
      if (briefsEl) briefsEl.innerHTML = renderBriefs(rest);
    } catch (_) {
      renderCalmEditorialFallback(featureEl, briefsEl, bannerMedia);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadJournalPreview);
  } else {
    loadJournalPreview();
  }

  window.JournalPreview = { load: loadJournalPreview };
})();
