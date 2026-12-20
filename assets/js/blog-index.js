(function () {
  'use strict';

  var VALID_TABS = ['all', 'news', 'report', 'notice'];
  var PAGE_LIMIT = 12;
  var SEARCH_DEBOUNCE_MS = 300;

  var CATEGORY_META = {
    news: { label: '인도네시아 소식', english: 'Indonesia News', badgeClass: 'bg-season/15 text-season' },
    report: { label: '주간 리포트', english: 'Weekly Briefing', badgeClass: 'bg-surface-secondary text-ink-secondary' },
    notice: { label: '공지사항', english: 'Notice', badgeClass: 'bg-surface-secondary text-ink-secondary' }
  };

  var _activeTab = 'all';
  var _searchQuery = '';
  var _currentPage = 1;
  var _pagination = { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 0, hasMore: false };
  var _posts = [];
  var _pinnedNotices = [];
  var _debounceTimer = null;
  var _activeController = null;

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
    '주간 리포트': '리포트',
    '주간리포트': '리포트',
    'NEWS': '소식',
    'FIELD NEWS': '소식',
    '인도네시아 소식': '소식',
    '현장소식': '소식',
    'EVENT': '행사'
  };

  function normalizeBadgeTag(rawTag, postType) {
    var upper = String(rawTag || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!upper) return '';
    var mapped = Object.prototype.hasOwnProperty.call(TAG_LABEL_MAP, upper)
      ? TAG_LABEL_MAP[upper]
      : String(rawTag || '').replace(/\s+/g, ' ').trim();

    if (postType === 'notice' && (mapped === '공지' || mapped === '공지사항')) return '';
    if (postType === 'report' && (mapped === '리포트' || mapped === '주간 리포트')) return '';
    if (postType === 'news' && (mapped === '소식' || mapped === '인도네시아 소식')) return '';
    return mapped;
  }

  function parseTitleBadges(rawTitle, postType) {
    var cleaned = stripEmojis(rawTitle || '(제목 없음)');
    var badges = [];
    var seen = new Set();
    var match;
    while ((match = cleaned.match(/^\[([^\]]+)\]\s*/))) {
      var normalized = normalizeBadgeTag(match[1], postType);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        badges.push(normalized);
      }
      cleaned = cleaned.slice(match[0].length).trim();
    }
    return {
      badges: badges,
      title: cleaned || '(제목 없음)'
    };
  }

  function safeImageUrl(value) {
    var url = String(value || '').trim();
    if (!url || /^(javascript|data|vbscript):/i.test(url)) return '';
    if (url.indexOf('indonesia-landscape') !== -1) return '';
    return url;
  }

  function makeExcerpt(text, maxLen) {
    var limit = maxLen || 160;
    var cleaned = stripEmojis(text || '');
    if (!cleaned) return '인도네시아 현장에서 전해 온 사역의 소식과 기도 제목입니다.';
    if (cleaned.length <= limit) return cleaned;
    return cleaned.slice(0, limit - 1).trimEnd() + '…';
  }

  function normalizePost(post) {
    var rawType = String(post.type || 'news').toLowerCase();
    var type = Object.prototype.hasOwnProperty.call(CATEGORY_META, rawType) ? rawType : 'news';
    var meta = CATEGORY_META[type];
    var parsed = parseTitleBadges(post.title, type);
    var date = String(post.created_at || post.date || '').substring(0, 10) || '';
    var excerptSource = post.excerpt || post.summary || '';
    var readMinutes = Number(post.read_time_min);
    if (!Number.isFinite(readMinutes) || readMinutes < 1) {
      readMinutes = Math.max(1, Math.round(excerptSource.replace(/\s+/g, '').length / 450));
    }

    var takeaways = Array.isArray(post.takeaways)
      ? post.takeaways.map(stripEmojis).filter(Boolean).slice(0, 3)
      : [];

    var thumbnail = safeImageUrl(post.thumbnail || post.thumbnail_url || '');
    var isVideoThumbnail = Boolean(thumbnail && /^https:\/\/img\.youtube\.com\/vi\/[a-zA-Z0-9_-]{11}\//i.test(thumbnail));
    var isPinned = Number(post.is_pinned || 0) === 1;
    var expiresAt = post.expires_at ? String(post.expires_at).slice(0, 10) : '';
    var todayStr = new Date().toISOString().slice(0, 10);
    var isExpired = Boolean(expiresAt && expiresAt < todayStr);

    return {
      id: post.id,
      type: type,
      categoryLabel: meta.label,
      badgeClass: meta.badgeClass,
      badges: parsed.badges,
      title: parsed.title,
      excerpt: makeExcerpt(excerptSource, 160),
      takeaways: takeaways,
      readMinutes: readMinutes,
      date: date,
      thumbnail: thumbnail,
      isVideoThumbnail: isVideoThumbnail,
      isPinned: isPinned,
      expiresAt: expiresAt,
      isExpired: isExpired,
      href: '/blog/' + encodeURIComponent(post.id)
    };
  }

  function renderBadgesHtml(post, includeCategory) {
    var parts = [];
    if (includeCategory) {
      parts.push(
        '<span class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 ' + post.badgeClass + '">' +
          escapeHtml(post.categoryLabel) +
        '</span>'
      );
    }
    post.badges.forEach(function (b) {
      parts.push(
        '<span class="inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-secondary text-xs font-medium whitespace-nowrap shrink-0">' +
          escapeHtml(b) +
        '</span>'
      );
    });
    return parts.join('');
  }

  function resolvePostMedia(post) {
    if (post.thumbnail) {
      if (window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.findBySrc === 'function') {
        var matched = window.KWaveEditorialMedia.findBySrc(post.thumbnail);
        if (matched) {
          return matched;
        }
      }
      return {
        src: post.thumbnail,
        alt: post.title,
        caption: '',
        credit: 'K-Wave Mission',
        fallbackSrc: window.KWaveEditorialMedia ? window.KWaveEditorialMedia.buildFallbackDataUri(Number(post.id) || 0) : ''
      };
    }
    if (window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.getDeterministicMedia === 'function') {
      return window.KWaveEditorialMedia.getDeterministicMedia(post.id);
    }
    return null;
  }

  /* ---- Format 1: Indonesia News (Magazine Feature Layout with Deterministic Manifest Fallback) ---- */
  function renderNewsSection(posts) {
    return (
      '<div class="divide-y divide-hairline border-t border-b border-hairline">' +
        posts.map(function (post) {
          var media = resolvePostMedia(post);
          var hasImg = Boolean(media && media.src);
          var mediaCol = hasImg
            ? (
                '<div class="md:col-span-5">' +
                  '<a href="' + post.href + '" class="block">' +
                    '<figure>' +
                      '<div class="editorial-photo-frame aspect-[3/2] w-full rounded-md overflow-hidden bg-surface-secondary">' +
                        '<img src="' + escapeHtml(media.src) + '" alt="' + escapeHtml(media.alt || post.title) + '" width="' + (media.width || 1440) + '" height="' + (media.height || 960) + '" style="object-position:' + escapeHtml(media.objectPosition || 'center') + '" data-fallback-src="' + escapeHtml(media.fallbackSrc || '') + '" loading="lazy" decoding="async" class="editorial-photo w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]">' +
                      '</div>' +
                      (media.caption || media.credit
                        ? '<figcaption class="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs md:text-[13px] text-ink-muted">' +
                            (media.caption ? '<span>' + escapeHtml(media.caption) + '</span>' : '') +
                            (media.credit ? '<span>' + escapeHtml(media.credit) + '</span>' : '') +
                          '</figcaption>'
                        : '') +
                    '</figure>' +
                  '</a>' +
                '</div>'
              )
            : '';

          var textColClass = hasImg ? 'md:col-span-7' : 'md:col-span-12 max-w-3xl';

          return (
            '<article class="py-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-start group">' +
              '<div class="' + textColClass + ' space-y-3.5">' +
                '<div class="flex flex-wrap items-center gap-2.5 text-xs">' +
                  renderBadgesHtml(post, true) +
                  (post.date ? '<time class="font-mono text-ink-muted">' + escapeHtml(post.date) + '</time>' : '') +
                  '<span class="text-ink-muted">· 약 ' + post.readMinutes + '분 읽기</span>' +
                '</div>' +
                '<h2 class="text-2xl sm:text-3xl font-bold tracking-[-0.025em] leading-[1.3] text-ink-primary group-hover:text-accent transition-colors break-keep">' +
                  '<a href="' + post.href + '">' + escapeHtml(post.title) + '</a>' +
                '</h2>' +
                '<p class="text-[16px] text-ink-secondary leading-[1.75] break-keep">' +
                  escapeHtml(post.excerpt) +
                '</p>' +
                '<div class="pt-1">' +
                  '<a href="' + post.href + '" class="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink-primary group-hover:text-accent transition-colors">' +
                    '<span>전문 읽기</span><span aria-hidden="true">→</span>' +
                  '</a>' +
                '</div>' +
              '</div>' +
              mediaCol +
            '</article>'
          );
        }).join('') +
      '</div>'
    );
  }

  /* ---- Format 2: Weekly Mission Report (Structured 2-Column Briefing Log) ---- */
  function renderReportSection(posts) {
    return (
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-x-12 border-t border-b border-hairline divide-y md:divide-y-0 divide-hairline">' +
        posts.map(function (post, idx) {
          var topRule = idx >= 2 ? ' md:border-t md:border-hairline' : '';
          var takeawaysHtml = post.takeaways.length
            ? '<ul class="space-y-1.5 pt-2 text-[15px] text-ink-secondary list-disc pl-5 leading-relaxed">' +
                post.takeaways.map(function (item) {
                  return '<li class="break-keep">' + escapeHtml(item) + '</li>';
                }).join('') +
              '</ul>'
            : '<p class="text-[15.5px] text-ink-secondary leading-[1.75] break-keep">' + escapeHtml(post.excerpt) + '</p>';

          return (
            '<article class="py-8 space-y-3 group' + topRule + '">' +
              '<div class="flex flex-wrap items-center gap-2.5 text-xs">' +
                '<span class="font-semibold tracking-[0.04em] uppercase text-season">Weekly Briefing</span>' +
                (post.date ? '<span class="text-ink-muted">·</span><time class="font-mono text-ink-muted">' + escapeHtml(post.date) + '</time>' : '') +
                '<span class="text-ink-muted">· 약 ' + post.readMinutes + '분</span>' +
                renderBadgesHtml(post, false) +
              '</div>' +
              '<h2 class="text-xl sm:text-2xl font-bold tracking-tight leading-snug text-ink-primary group-hover:text-accent transition-colors break-keep">' +
                '<a href="' + post.href + '">' + escapeHtml(post.title) + '</a>' +
              '</h2>' +
              takeawaysHtml +
              '<div class="pt-2">' +
                '<a href="' + post.href + '" class="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary group-hover:text-accent transition-colors">' +
                  '<span>더 보기</span><span aria-hidden="true">→</span>' +
                '</a>' +
              '</div>' +
            '</article>'
          );
        }).join('') +
      '</div>'
    );
  }

  /* ---- Format 3: Notices (Utilitarian Editorial Index/Table with Optional Featured Thumbnail) ---- */
  function renderNoticeBadgesHtml(post) {
    var parts = [];
    if (post.isPinned) {
      parts.push('<span class="inline-flex items-center px-2 py-0.5 rounded bg-accent/15 text-accent text-xs font-semibold whitespace-nowrap shrink-0">고정</span>');
    }
    parts.push(renderBadgesHtml(post, true));
    if (post.expiresAt) {
      var label = post.isExpired ? ('만료 ' + post.expiresAt) : ('마감 ' + post.expiresAt);
      var cls = post.isExpired
        ? 'inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-muted text-[11px] font-mono whitespace-nowrap shrink-0 line-through'
        : 'inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-secondary text-[11px] font-mono whitespace-nowrap shrink-0';
      parts.push('<span class="' + cls + '">' + escapeHtml(label) + '</span>');
    }
    return parts.join('');
  }

  function renderNoticeSection(posts, options) {
    var opts = options || {};
    var showFirstThumb = Boolean(opts.featuredFirstThumbnail);

    return (
      '<div class="border-t border-b border-hairline divide-y divide-hairline">' +
        posts.map(function (post, idx) {
          var useThumb = showFirstThumb && idx === 0 && Boolean(post.thumbnail);
          if (useThumb) {
            var playBadge = post.isVideoThumbnail
              ? '<span aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">' +
                  '<span style="width:2.5rem;height:2.5rem;border-radius:9999px;background:rgba(24,24,22,0.72);border:1px solid rgba(255,255,255,0.28);display:flex;align-items:center;justify-content:center;">' +
                    '<svg width="16" height="16" viewBox="0 0 24 24" fill="#FAF8F4" style="margin-left:2px;"><path d="M8 5v14l11-7z"/></svg>' +
                  '</span>' +
                '</span>'
              : '';
            return (
              '<article class="py-5 group">' +
                '<a href="' + post.href + '" class="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center">' +
                  '<div class="sm:col-span-4 md:col-span-3">' +
                    '<div class="aspect-[16/9] w-full rounded-md overflow-hidden bg-surface-secondary" style="position:relative;">' +
                      '<img src="' + escapeHtml(post.thumbnail) + '" alt="' + escapeHtml(post.title) + '" loading="lazy" decoding="async" class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]">' +
                      playBadge +
                    '</div>' +
                  '</div>' +
                  '<div class="sm:col-span-7 md:col-span-8 space-y-2">' +
                    '<div class="flex flex-wrap items-center gap-1.5 text-xs">' +
                      renderNoticeBadgesHtml(post) +
                      (post.date ? '<time class="font-mono text-ink-muted ml-1">' + escapeHtml(post.date) + '</time>' : '') +
                    '</div>' +
                    '<h2 class="text-[17px] sm:text-lg font-bold text-ink-primary group-hover:text-accent transition-colors leading-snug break-keep">' +
                      escapeHtml(post.title) +
                    '</h2>' +
                    (post.excerpt ? '<p class="text-[14px] text-ink-secondary leading-relaxed break-keep">' + escapeHtml(post.excerpt) + '</p>' : '') +
                  '</div>' +
                  '<div class="hidden sm:block sm:col-span-1 text-right text-sm text-ink-muted group-hover:text-accent transition-colors" aria-hidden="true">→</div>' +
                '</a>' +
              '</article>'
            );
          }

          return (
            '<article class="py-4 group">' +
              '<a href="' + post.href + '" class="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 items-baseline">' +
                '<div class="md:col-span-2 font-mono text-[13px] text-ink-muted whitespace-nowrap">' +
                  escapeHtml(post.date || '—') +
                '</div>' +
                '<div class="md:col-span-3 flex flex-wrap items-center gap-1.5">' +
                  renderNoticeBadgesHtml(post) +
                '</div>' +
                '<div class="md:col-span-6">' +
                  '<h2 class="text-[16px] sm:text-[17px] font-semibold text-ink-primary group-hover:text-accent transition-colors leading-snug break-keep">' +
                    escapeHtml(post.title) +
                  '</h2>' +
                '</div>' +
                '<div class="hidden md:block md:col-span-1 text-right text-sm text-ink-muted group-hover:text-accent transition-colors" aria-hidden="true">→</div>' +
              '</a>' +
            '</article>'
          );
        }).join('') +
      '</div>'
    );
  }

  function renderCalmState(feedEl, title, description) {
    feedEl.innerHTML =
      '<div class="py-16 border-t border-b border-hairline max-w-2xl space-y-3">' +
        '<h2 class="text-xl font-bold text-ink-primary break-keep">' + escapeHtml(title) + '</h2>' +
        '<p class="text-[16px] text-ink-secondary leading-[1.75] break-keep">' + escapeHtml(description) + '</p>' +
      '</div>';
  }

  function attachImageFallbacks(root) {
    if (!root || !window.KWaveEditorialMedia) return;
    root.querySelectorAll('img[data-fallback-src]').forEach(function (img) {
      var fb = img.getAttribute('data-fallback-src');
      if (fb) window.KWaveEditorialMedia.attachFallback(img, fb);
    });
  }

  function buildPageNumbers(current, total) {
    if (total <= 7) {
      var all = [];
      for (var i = 1; i <= total; i++) all.push(i);
      return all;
    }

    var pages = [1];
    var start = Math.max(2, current - 1);
    var end = Math.min(total - 1, current + 1);

    if (current <= 3) {
      start = 2;
      end = 4;
    } else if (current >= total - 2) {
      start = total - 3;
      end = total - 1;
    }

    if (start > 2) pages.push('…');
    for (var p = start; p <= end; p++) pages.push(p);
    if (end < total - 1) pages.push('…');
    pages.push(total);
    return pages;
  }

  function renderPagination() {
    var navEl = document.getElementById('blog-pagination');
    if (!navEl) return;

    var totalPages = Number(_pagination.totalPages || 0);
    var total = Number(_pagination.total || 0);
    var page = Number(_pagination.page || 1);

    if (totalPages <= 1) {
      navEl.innerHTML = '';
      navEl.classList.add('hidden');
      return;
    }

    var tokens = buildPageNumbers(page, totalPages);
    var prevDisabled = page <= 1;
    var nextDisabled = page >= totalPages;

    var pageButtonsHtml = tokens.map(function (token) {
      if (token === '…') {
        return '<span class="px-2 py-1 text-sm text-ink-muted select-none" aria-hidden="true">…</span>';
      }
      var isCurrent = token === page;
      var cls = isCurrent
        ? 'min-w-[2.25rem] h-9 px-2.5 inline-flex items-center justify-center font-mono text-sm font-semibold text-ink-primary border-b-2 border-season cursor-default'
        : 'min-w-[2.25rem] h-9 px-2.5 inline-flex items-center justify-center font-mono text-sm text-ink-secondary hover:text-ink-primary border-b-2 border-transparent hover:border-hairline transition-colors cursor-pointer bg-transparent';
      return '<button type="button" data-blog-page="' + token + '" ' + (isCurrent ? 'aria-current="page" disabled' : '') + ' class="' + cls + '">' + token + '</button>';
    }).join('');

    navEl.classList.remove('hidden');
    navEl.innerHTML =
      '<div class="pt-8 border-t border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">' +
        '<p class="text-[13px] text-ink-muted font-mono">' +
          page + ' / ' + totalPages + ' 페이지 · 총 ' + total + '건의 기록' +
        '</p>' +
        '<div class="flex items-center gap-1.5">' +
          '<button type="button" data-blog-page="' + (page - 1) + '" ' + (prevDisabled ? 'disabled' : '') + ' class="h-9 px-3.5 inline-flex items-center gap-1.5 border border-hairline rounded-md text-[13px] font-medium ' + (prevDisabled ? 'text-ink-muted opacity-45 cursor-not-allowed' : 'text-ink-secondary hover:text-ink-primary hover:border-ink-primary cursor-pointer') + ' transition-colors bg-transparent">' +
            '<span aria-hidden="true">←</span><span>이전</span>' +
          '</button>' +
          '<div class="flex items-center gap-0.5 px-1">' +
            pageButtonsHtml +
          '</div>' +
          '<button type="button" data-blog-page="' + (page + 1) + '" ' + (nextDisabled ? 'disabled' : '') + ' class="h-9 px-3.5 inline-flex items-center gap-1.5 border border-hairline rounded-md text-[13px] font-medium ' + (nextDisabled ? 'text-ink-muted opacity-45 cursor-not-allowed' : 'text-ink-secondary hover:text-ink-primary hover:border-ink-primary cursor-pointer') + ' transition-colors bg-transparent">' +
            '<span>다음</span><span aria-hidden="true">→</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    navEl.querySelectorAll('[data-blog-page]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        var nextPage = Number(btn.getAttribute('data-blog-page'));
        if (!Number.isFinite(nextPage) || nextPage < 1 || nextPage > totalPages || nextPage === _currentPage) return;
        _currentPage = nextPage;
        syncUrlState();
        fetchArchivePage({ scrollTop: true });
      });
    });
  }

  function renderFeed() {
    var feedEl = document.getElementById('blog-feed');
    var metaEl = document.getElementById('blog-result-meta');
    var clearBtn = document.getElementById('blog-clear-search');
    if (!feedEl) return;

    var trimmedQuery = _searchQuery.trim();
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !trimmedQuery);
    }

    if (metaEl) {
      var tabName = _activeTab === 'all' ? '전체' : CATEGORY_META[_activeTab].label;
      var totalCount = Number(_pagination.total || 0);
      var querySuffix = trimmedQuery ? ' · “' + trimmedQuery + '” 검색 결과' : '';
      var pageSuffix = _pagination.totalPages > 1 ? ' (' + _pagination.page + '/' + _pagination.totalPages + ' 페이지)' : '';
      metaEl.textContent = tabName + querySuffix + ' · 총 ' + totalCount + '건의 기록' + pageSuffix;
    }

    if (!_posts.length) {
      renderPagination();
      if (trimmedQuery) {
        renderCalmState(
          feedEl,
          '검색 조건에 맞는 기록이 없습니다',
          '다른 키워드로 검색하시거나 전체 탭에서 인도네시아 소식과 주간 리포트를 살펴보실 수 있습니다.'
        );
      } else if (_activeTab === 'report') {
        renderCalmState(
          feedEl,
          '주간 리포트를 준비하고 있습니다',
          '새로운 주간 선교 브리핑이 발행되면 이곳에 정리되어 게시됩니다. 인도네시아 소식 탭에서 최근 현장 기록을 먼저 확인하실 수 있습니다.'
        );
      } else {
        renderCalmState(
          feedEl,
          '등록된 저널 기록이 아직 없습니다',
          '새로운 현장 소식과 공지사항이 발행되면 이곳에 가장 먼저 공개됩니다.'
        );
      }
      return;
    }

    if (_activeTab === 'news') {
      feedEl.innerHTML = renderNewsSection(_posts);
      attachImageFallbacks(feedEl);
      renderPagination();
      return;
    }

    if (_activeTab === 'report') {
      feedEl.innerHTML = renderReportSection(_posts);
      renderPagination();
      return;
    }

    if (_activeTab === 'notice') {
      feedEl.innerHTML = renderNoticeSection(_posts);
      renderPagination();
      return;
    }

    // "all" tab: Notices FIRST (pinned/active strip on page 1 without search, deduplicated below)
    var topNotices = (!trimmedQuery && _currentPage === 1 && _pinnedNotices.length)
      ? _pinnedNotices.slice(0, 3)
      : _posts.filter(function (p) { return p.type === 'notice'; });
    var topNoticeIds = new Set(topNotices.map(function (p) { return String(p.id); }));

    var newsPosts = _posts.filter(function (p) { return p.type === 'news'; });
    var reportPosts = _posts.filter(function (p) { return p.type === 'report'; });
    var remainingNotices = (!trimmedQuery && _currentPage === 1 && _pinnedNotices.length)
      ? _posts.filter(function (p) { return p.type === 'notice' && !topNoticeIds.has(String(p.id)); })
      : [];
    var sections = [];

    if (topNotices.length) {
      sections.push(
        '<section class="space-y-4 rounded-lg bg-surface-secondary/50 border-t-2 border-season px-5 sm:px-6 py-5">' +
          '<div class="flex flex-wrap items-baseline justify-between gap-2">' +
            '<div class="flex items-baseline gap-2.5">' +
              '<h2 class="text-[13px] font-semibold tracking-[0.06em] uppercase text-season">공지사항 · Notices</h2>' +
              '<span class="text-xs text-ink-muted">' + topNotices.length + '건</span>' +
            '</div>' +
            '<button type="button" data-blog-jump-notice="1" class="text-xs font-semibold text-ink-secondary hover:text-accent transition-colors cursor-pointer bg-transparent border-0">전체 공지 보기 →</button>' +
          '</div>' +
          renderNoticeSection(topNotices, { featuredFirstThumbnail: true }) +
        '</section>'
      );
    }

    if (newsPosts.length) {
      sections.push(
        '<section class="space-y-4">' +
          '<div class="flex items-baseline justify-between">' +
            '<h2 class="text-[13px] font-semibold tracking-[0.06em] uppercase text-season">인도네시아 소식 · Indonesia News</h2>' +
            '<span class="text-xs text-ink-muted">' + newsPosts.length + '건</span>' +
          '</div>' +
          renderNewsSection(newsPosts) +
        '</section>'
      );
    }

    if (reportPosts.length) {
      sections.push(
        '<section class="space-y-4">' +
          '<div class="flex items-baseline justify-between">' +
            '<h2 class="text-[13px] font-semibold tracking-[0.06em] uppercase text-season">주간 리포트 · Weekly Briefings</h2>' +
            '<span class="text-xs text-ink-muted">' + reportPosts.length + '건</span>' +
          '</div>' +
          renderReportSection(reportPosts) +
        '</section>'
      );
    }

    if (remainingNotices.length) {
      sections.push(
        '<section class="space-y-4">' +
          '<div class="flex items-baseline justify-between">' +
            '<h2 class="text-[13px] font-semibold tracking-[0.06em] uppercase text-ink-muted">이전 공지 · Earlier Notices</h2>' +
            '<span class="text-xs text-ink-muted">' + remainingNotices.length + '건</span>' +
          '</div>' +
          renderNoticeSection(remainingNotices) +
        '</section>'
      );
    }

    feedEl.innerHTML = '<div class="space-y-14">' + sections.join('') + '</div>';
    feedEl.querySelectorAll('[data-blog-jump-notice]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        _activeTab = 'notice';
        _currentPage = 1;
        updateTabButtons();
        syncUrlState();
        fetchArchivePage({ scrollTop: true });
      });
    });
    attachImageFallbacks(feedEl);
    renderPagination();
  }

  function syncUrlState() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    var url = new URL(window.location.href);

    if (_activeTab === 'all') url.searchParams.delete('type');
    else url.searchParams.set('type', _activeTab);

    var q = _searchQuery.trim();
    if (q) url.searchParams.set('q', q);
    else url.searchParams.delete('q');

    if (_currentPage > 1) url.searchParams.set('page', String(_currentPage));
    else url.searchParams.delete('page');

    var nextSearch = url.search ? url.search : '';
    window.history.replaceState(null, '', url.pathname + nextSearch);
  }

  function updateTabButtons() {
    document.querySelectorAll('[data-blog-tab]').forEach(function (btn) {
      var isCurrent = btn.getAttribute('data-blog-tab') === _activeTab;
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
    });
  }

  function parseApiResponse(payload) {
    if (payload && Array.isArray(payload.posts)) {
      var pag = payload.pagination || {};
      return {
        posts: payload.posts,
        pagination: {
          page: Number(pag.page || _currentPage),
          limit: Number(pag.limit || PAGE_LIMIT),
          total: Number(pag.total != null ? pag.total : payload.posts.length),
          totalPages: Number(pag.totalPages != null ? pag.totalPages : (payload.posts.length ? 1 : 0)),
          hasMore: Boolean(pag.hasMore)
        }
      };
    }

    // Legacy array fallback safety
    var list = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.data) ? payload.data : []);
    return {
      posts: list,
      pagination: {
        page: 1,
        limit: PAGE_LIMIT,
        total: list.length,
        totalPages: list.length ? 1 : 0,
        hasMore: false
      }
    };
  }

  async function fetchArchivePage(options) {
    var opts = options || {};
    var feedEl = document.getElementById('blog-feed');
    var metaEl = document.getElementById('blog-result-meta');
    if (!feedEl) return;

    if (_activeController) {
      _activeController.abort();
      _activeController = null;
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    _activeController = controller;

    if (metaEl) {
      metaEl.textContent = '기록을 불러오는 중입니다...';
    }
    feedEl.classList.add('opacity-60', 'transition-opacity');

    try {
      var payload = null;
      var trimmedQuery = _searchQuery.trim();
      var shouldFetchTopNotices = _activeTab === 'all' && _currentPage === 1 && !trimmedQuery;

      var queryParams = new URLSearchParams();
      queryParams.set('page', String(_currentPage));
      queryParams.set('limit', String(PAGE_LIMIT));
      queryParams.set('type', _activeTab);
      if (trimmedQuery) queryParams.set('q', trimmedQuery);
      if (_activeTab === 'notice') queryParams.set('pinned_first', '1');

      var mainPromise = fetch('/api/get-posts?' + queryParams.toString(), controller ? { signal: controller.signal } : {})
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        });

      var noticesPromise = shouldFetchTopNotices
        ? fetch('/api/get-posts?type=notice&page=1&limit=3&active_only=1&pinned_first=1', controller ? { signal: controller.signal } : {})
            .then(function (res) { return res.ok ? res.json() : null; })
            .catch(function () { return null; })
        : Promise.resolve(null);

      var results = await Promise.all([mainPromise, noticesPromise]);
      payload = results[0];
      var noticesPayload = results[1];

      if (controller && controller.signal.aborted) return;

      var parsed = parseApiResponse(payload);
      // If requested page exceeds available totalPages (e.g. stale bookmark), clamp to last page
      if (parsed.pagination.totalPages > 0 && _currentPage > parsed.pagination.totalPages && !opts._clamped) {
        _currentPage = parsed.pagination.totalPages;
        syncUrlState();
        return fetchArchivePage({ scrollTop: false, _clamped: true });
      }

      if (shouldFetchTopNotices) {
        var parsedNotices = parseApiResponse(noticesPayload);
        _pinnedNotices = parsedNotices.posts.map(normalizePost);
      } else {
        _pinnedNotices = [];
      }

      _posts = parsed.posts.map(normalizePost);
      _pagination = parsed.pagination;
      feedEl.classList.remove('opacity-60');
      renderFeed();

      if (opts.scrollTop) {
        var controls = document.getElementById('blog-controls');
        if (controls && typeof controls.scrollIntoView === 'function') {
          controls.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      feedEl.classList.remove('opacity-60');
      _posts = [];
      _pagination = { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 0, hasMore: false };
      renderPagination();
      if (metaEl) metaEl.textContent = '안내 준비 중';
      renderCalmState(
        feedEl,
        '현재 저널 아카이브를 불러올 수 없습니다',
        '네트워크 연결을 확인하신 뒤 잠시 후 다시 방문해 주세요. 긴급한 소식이나 동역 문의는 공식 연락처를 통해 안내받으실 수 있습니다.'
      );
    } finally {
      if (_activeController === controller) {
        _activeController = null;
      }
    }
  }

  function setActiveTab(tab) {
    var nextTab = VALID_TABS.indexOf(tab) !== -1 ? tab : 'all';
    if (nextTab === _activeTab && _currentPage === 1) return;

    if (_debounceTimer) {
      clearTimeout(_debounceTimer);
      _debounceTimer = null;
    }

    _activeTab = nextTab;
    _currentPage = 1;
    updateTabButtons();
    syncUrlState();
    fetchArchivePage({ scrollTop: false });
  }

  function scheduleSearchFetch() {
    if (_debounceTimer) {
      clearTimeout(_debounceTimer);
    }
    _debounceTimer = setTimeout(function () {
      _debounceTimer = null;
      _currentPage = 1;
      syncUrlState();
      fetchArchivePage({ scrollTop: false });
    }, SEARCH_DEBOUNCE_MS);
  }

  function bindControls() {
    document.querySelectorAll('[data-blog-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveTab(btn.getAttribute('data-blog-tab') || 'all');
      });
    });

    var searchInput = document.getElementById('blog-search');
    if (searchInput) {
      searchInput.value = _searchQuery;

      searchInput.addEventListener('input', function () {
        _searchQuery = searchInput.value || '';
        var clearBtn = document.getElementById('blog-clear-search');
        if (clearBtn) clearBtn.classList.toggle('hidden', !_searchQuery.trim());
        scheduleSearchFetch();
      });

      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (_debounceTimer) {
            clearTimeout(_debounceTimer);
            _debounceTimer = null;
          }
          _searchQuery = searchInput.value || '';
          _currentPage = 1;
          syncUrlState();
          fetchArchivePage({ scrollTop: false });
        }
      });
    }

    var clearBtn = document.getElementById('blog-clear-search');
    if (clearBtn && searchInput) {
      clearBtn.addEventListener('click', function () {
        if (_debounceTimer) {
          clearTimeout(_debounceTimer);
          _debounceTimer = null;
        }
        searchInput.value = '';
        _searchQuery = '';
        _currentPage = 1;
        syncUrlState();
        fetchArchivePage({ scrollTop: false });
        searchInput.focus();
      });
    }
  }

  function initBlogIndex() {
    var feedEl = document.getElementById('blog-feed');
    if (!feedEl) return;

    var params = new URLSearchParams(window.location.search);
    var initialType = String(params.get('type') || 'all').toLowerCase();
    var initialQuery = String(params.get('q') || '').trim();
    var initialPage = parseInt(String(params.get('page') || '1'), 10);

    _activeTab = VALID_TABS.indexOf(initialType) !== -1 ? initialType : 'all';
    _searchQuery = initialQuery;
    _currentPage = Number.isFinite(initialPage) && initialPage >= 1 ? initialPage : 1;

    updateTabButtons();
    bindControls();
    window.addEventListener('popstate', function () {
      var nextParams = new URLSearchParams(window.location.search);
      var nextType = String(nextParams.get('type') || 'all').toLowerCase();
      var nextQuery = String(nextParams.get('q') || '').trim();
      var nextPage = parseInt(String(nextParams.get('page') || '1'), 10);
      _activeTab = VALID_TABS.indexOf(nextType) !== -1 ? nextType : 'all';
      _searchQuery = nextQuery;
      _currentPage = Number.isFinite(nextPage) && nextPage >= 1 ? nextPage : 1;
      var searchInput = document.getElementById('blog-search');
      if (searchInput) searchInput.value = _searchQuery;
      updateTabButtons();
      fetchArchivePage({ scrollTop: false });
    });
    fetchArchivePage({ scrollTop: false });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBlogIndex);
  } else {
    initBlogIndex();
  }
})();
