(function () {
  'use strict';

  var CATEGORY_META = {
    news: { label: '인도네시아 소식', badgeClass: 'bg-season/15 text-season' },
    report: { label: '주간 리포트', badgeClass: 'bg-surface-secondary text-ink-secondary' },
    notice: { label: '공지사항', badgeClass: 'bg-surface-secondary text-ink-secondary' }
  };

  var ALLOWED_TAGS = new Set([
    'P', 'BR', 'HR', 'H2', 'H3', 'H4',
    'STRONG', 'EM',
    'BLOCKQUOTE', 'UL', 'OL', 'LI',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
    'CODE', 'PRE'
  ]);

  var DROP_ENTIRE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM',
    'INPUT', 'TEXTAREA', 'BUTTON', 'SELECT', 'OPTION',
    'LINK', 'META', 'BASE', 'SVG', 'MATH', 'NOSCRIPT', 'TEMPLATE'
  ]);

  var BLOCK_TAG_NAMES = new Set([
    'P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'FIGURE', 'HR'
  ]);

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

  function isSafeHref(url) {
    var trimmed = String(url || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return false;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
    if (/^\/\//.test(trimmed)) return false;
    return /^(https?:\/\/|mailto:|\/|#)/i.test(trimmed);
  }

  function isSafeImageSrc(url) {
    var trimmed = String(url || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return false;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
    if (/^\/\//.test(trimmed)) return false;
    return /^(https?:\/\/|\/)/i.test(trimmed);
  }

  var YOUTUBE_ALLOWED_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com'
  ]);
  var YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
  var YOUTUBE_IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

  function parseYouTubeStartSeconds(raw) {
    var val = String(raw || '').trim();
    if (!val) return 0;
    if (/^\d+$/.test(val)) return parseInt(val, 10);
    var match = val.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    if (!match) return 0;
    return parseInt(match[1] || '0', 10) * 3600
      + parseInt(match[2] || '0', 10) * 60
      + parseInt(match[3] || '0', 10);
  }

  function extractYouTubeEmbedUrl(rawUrl) {
    var trimmed = String(rawUrl || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return null;
    var parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return null;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    var host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_ALLOWED_HOSTS.has(host)) return null;

    var videoId = '';
    var pathParts = parsed.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be') {
      videoId = pathParts[0] || '';
    } else if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live' || pathParts[0] === 'v') {
      videoId = pathParts[1] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;
    var startSec = parseYouTubeStartSeconds(parsed.searchParams.get('t') || parsed.searchParams.get('start'));
    return 'https://www.youtube-nocookie.com/embed/' + videoId + (startSec > 0 ? '?start=' + startSec : '');
  }

  function hasBlockChild(el) {
    return Array.from(el.children || []).some(function (child) {
      return BLOCK_TAG_NAMES.has(child.tagName.toUpperCase());
    });
  }

  /**
   * Strict allowlist-based HTML sanitizer using DOMParser.
   * Preserves semantic editorial structure, wraps tables for horizontal mobile scroll,
   * enforces safe URLs and strips all scripts/event handlers/unsafe embeds.
   */
  function sanitizeHtml(dirtyHtml) {
    var doc = new DOMParser().parseFromString(String(dirtyHtml || ''), 'text/html');

    function cleanNode(parent) {
      var children = Array.from(parent.childNodes);
      children.forEach(function (child) {
        if (child.nodeType === 8) {
          child.remove();
          return;
        }
        if (child.nodeType !== 1) return;

        var tag = child.tagName.toUpperCase();

        // Allow only strictly validated YouTube embed iframes; drop all other iframes
        if (tag === 'IFRAME') {
          var embedSrc = extractYouTubeEmbedUrl(child.getAttribute('src') || '');
          if (!embedSrc) {
            child.remove();
            return;
          }
          var safeTitle = (child.getAttribute('title') || 'YouTube 동영상 플레이어').trim() || 'YouTube 동영상 플레이어';
          while (child.firstChild) child.firstChild.remove();
          Array.from(child.attributes).forEach(function (attr) { child.removeAttribute(attr.name); });
          child.setAttribute('src', embedSrc);
          child.setAttribute('title', safeTitle);
          child.setAttribute('loading', 'lazy');
          child.setAttribute('allow', YOUTUBE_IFRAME_ALLOW);
          child.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          child.setAttribute('allowfullscreen', '');
          child.setAttribute('class', 'editorial-prose-video');
          return;
        }

        // Completely drop dangerous elements and their subtrees
        if (DROP_ENTIRE_TAGS.has(tag)) {
          child.remove();
          return;
        }

        // Normalize legacy H1/H5/H6 headings and B/I inline tags to strict semantic equivalents
        if (tag === 'H1' || tag === 'H5' || tag === 'H6' || tag === 'B' || tag === 'I') {
          var targetTag = tag === 'H1' ? 'h2' : tag === 'B' ? 'strong' : tag === 'I' ? 'em' : 'h4';
          var replacementEl = doc.createElement(targetTag);
          while (child.firstChild) {
            replacementEl.appendChild(child.firstChild);
          }
          parent.replaceChild(replacementEl, child);
          cleanNode(replacementEl);
          return;
        }

        // Preserve paragraph breaks for legacy plain <div> lines without nested block tags
        if (tag === 'DIV' && !hasBlockChild(child) && (child.textContent || '').trim()) {
          var para = doc.createElement('p');
          while (child.firstChild) {
            para.appendChild(child.firstChild);
          }
          parent.replaceChild(para, child);
          cleanNode(para);
          return;
        }

        // Unwrap disallowed non-dangerous tags (e.g. span, font, section, div wrappers) while keeping text/children
        if (!ALLOWED_TAGS.has(tag)) {
          cleanNode(child);
          while (child.firstChild) {
            parent.insertBefore(child.firstChild, child);
          }
          child.remove();
          return;
        }

        // Filter attributes strictly by tag allowlist
        Array.from(child.attributes).forEach(function (attr) {
          var name = attr.name.toLowerCase();
          var val = attr.value || '';

          if (name.startsWith('on') || name === 'style' || name === 'class' || name === 'id') {
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'A') {
            if (name === 'href') {
              if (!isSafeHref(val)) child.removeAttribute(attr.name);
              return;
            }
            if (name === 'title' || name === 'target' || name === 'rel') {
              return;
            }
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'IMG') {
            if (name === 'src') {
              if (!isSafeImageSrc(val)) child.removeAttribute(attr.name);
              return;
            }
            if (name === 'alt' || name === 'title' || name === 'loading') {
              return;
            }
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'TH' || tag === 'TD') {
            if ((name === 'colspan' || name === 'rowspan') && /^\d+$/.test(val.trim())) {
              return;
            }
            child.removeAttribute(attr.name);
            return;
          }

          child.removeAttribute(attr.name);
        });

        // Tag-specific hardening & editorial framing
        if (tag === 'A') {
          var href = child.getAttribute('href') || '';
          if (/^https?:\/\//i.test(href) && href.indexOf(window.location.origin) !== 0) {
            child.setAttribute('target', '_blank');
            child.setAttribute('rel', 'noopener noreferrer');
          } else if (child.getAttribute('target') === '_blank') {
            child.setAttribute('rel', 'noopener noreferrer');
          } else {
            child.removeAttribute('target');
          }
        }

        if (tag === 'IMG') {
          if (!child.getAttribute('src')) {
            child.remove();
            return;
          }
          child.setAttribute('loading', 'lazy');
          child.setAttribute('decoding', 'async');
          if (!child.getAttribute('alt')) {
            child.setAttribute('alt', 'K-Wave Mission 현장 이미지');
          }
          child.setAttribute('class', 'editorial-prose-img rounded-md max-w-full h-auto my-6');
        }

        cleanNode(child);
      });
    }

    cleanNode(doc.body);

    // Wrap all sanitized tables in horizontally scrollable container for mobile safety
    Array.from(doc.body.querySelectorAll('table')).forEach(function (table) {
      if (table.parentElement && table.parentElement.classList.contains('editorial-table-wrap')) {
        return;
      }
      var wrapper = doc.createElement('div');
      wrapper.setAttribute('class', 'editorial-table-wrap overflow-x-auto my-7');
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    });

    return doc.body.innerHTML;
  }

  /**
   * Detects whether stored post.content is already structured HTML vs. Markdown.
   * Prevents double-escaping or breaking legacy html-source-editor.js documents.
   */
  function isStructuredHtmlContent(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) return false;

    // Starts directly with a block-level HTML tag or HTML comment
    if (/^<(?:p|div|section|article|h[1-6]|ul|ol|table|blockquote|figure|pre|hr|!--)\b/i.test(trimmed)) {
      return true;
    }

    // Contains clear closing block HTML tags (e.g. legacy HTML wrapped around intro text)
    if (/<\/(?:p|div|table|tr|td|th|h[1-6]|ul|ol|li|blockquote|figure|section|article)>/i.test(trimmed)) {
      // Distinguish pure HTML from Markdown that happens to contain a single inline HTML tag
      var hasMarkdownSignals = /(?:^|\n)\s*(?:#{1,6}\s+|[-*+]\s+\S|\d+\.\s+\S|>\s+\S|```|\*\*[^*\n]+\*\*)/m.test(trimmed);
      if (!hasMarkdownSignals) return true;
    }

    return false;
  }

  function renderArticleBodyHtml(rawContent) {
    var trimmed = String(rawContent || '').trim();
    if (!trimmed) return '<p>본문 내용이 준비 중입니다.</p>';

    var html = trimmed;
    if (!isStructuredHtmlContent(trimmed)) {
      if (window.marked && typeof window.marked.parse === 'function') {
        // Dedent standalone HTML tags inside Markdown so CommonMark does not turn them into code blocks
        var normalizedMd = trimmed.replace(/^[ \t]+(?=<\/?[a-zA-Z]|<!--)/gm, '');
        html = window.marked.parse(normalizedMd, { gfm: true, breaks: true });
      } else {
        // Safe plain-text paragraph fallback if marked failed to load
        html = trimmed
          .split(/\n{2,}/)
          .map(function (para) {
            return '<p>' + escapeHtml(para).replace(/\n/g, '<br>') + '</p>';
          })
          .join('');
      }
    }

    return sanitizeHtml(html);
  }

  function resolvePostId() {
    var pathMatch = window.location.pathname.match(/\/blog\/(\d+)\/?$/);
    if (pathMatch && pathMatch[1]) return pathMatch[1];

    var queryId = new URLSearchParams(window.location.search).get('id');
    if (queryId && /^\d+$/.test(queryId.trim())) return queryId.trim();

    return '';
  }

  function renderCalmMessage(mount, eyebrow, title, description) {
    mount.innerHTML =
      '<div class="py-10 space-y-4">' +
        '<p class="text-[13px] font-semibold tracking-[0.06em] uppercase text-ochre">' + escapeHtml(eyebrow) + '</p>' +
        '<h1 class="text-3xl font-bold tracking-[-0.025em] text-ink-primary break-keep">' + escapeHtml(title) + '</h1>' +
        '<p class="text-[16px] text-ink-secondary leading-[1.8] break-keep">' + escapeHtml(description) + '</p>' +
        '<div class="pt-4">' +
          '<a href="/blog/" class="inline-flex items-center justify-center gap-2 h-11 px-5 bg-accent hover:bg-accent-hover text-white text-[15px] font-semibold rounded-md transition-colors">저널 전체 보기 →</a>' +
        '</div>' +
      '</div>';
  }

  async function initArticleReader() {
    var mount = document.getElementById('article-reader');
    if (!mount) return;

    var postId = resolvePostId();
    if (!postId) {
      renderCalmMessage(
        mount,
        'Journal Archive',
        '요청하신 기사를 찾을 수 없습니다',
        '링크가 변경되었거나 삭제된 게시글일 수 있습니다. 저널 목록에서 최신 현장 리포트를 확인해 보세요.'
      );
      return;
    }

    try {
      var post = null;
      if (window.KWaveApi && typeof window.KWaveApi.fetchPostById === 'function') {
        post = await window.KWaveApi.fetchPostById(postId);
      } else {
        var res = await fetch('/api/get-posts?id=' + encodeURIComponent(postId));
        if (res.status === 404) {
          post = null;
        } else if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        } else {
          var json = await res.json();
          post = json && json.data ? json.data : null;
        }
      }

      if (!post || !post.id) {
        renderCalmMessage(
          mount,
          '404 · Not Found',
          '요청하신 기사를 찾을 수 없습니다',
          '해당 번호의 저널 기사가 존재하지 않거나 비공개 상태입니다. 저널 목록으로 이동해 다른 소식을 읽어보세요.'
        );
        return;
      }

      var rawType = String(post.type || 'news').toLowerCase();
      var meta = CATEGORY_META[rawType] || CATEGORY_META.news;
      var parsed = parseTitleBadges(post.title, rawType);
      var date = String(post.created_at || '').substring(0, 10) || '';
      var bodyHtml = renderArticleBodyHtml(post.content || '');

      var tempDoc = new DOMParser().parseFromString(bodyHtml, 'text/html');
      var plain = stripEmojis(tempDoc.body.textContent || '');
      var readMinutes = Math.max(1, Math.round(plain.replace(/\s+/g, '').length / 450));
      var canonicalUrl = window.location.origin + '/blog/' + encodeURIComponent(post.id);

      document.title = parsed.title + ' | K-WAVE MISSION';

      var thumb = String(post.thumbnail_url || '').trim();
      var hasCustomThumb = isSafeImageSrc(thumb) && thumb.indexOf('indonesia-landscape') === -1;
      var bodyHasEmbeddedMedia = Boolean(tempDoc.body.querySelector('img, iframe'));
      var articleMedia = null;

      if (hasCustomThumb) {
        var matchedManifest = window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.findBySrc === 'function'
          ? window.KWaveEditorialMedia.findBySrc(thumb)
          : null;
        articleMedia = matchedManifest || {
          src: thumb,
          alt: parsed.title,
          caption: parsed.title,
          credit: 'K-Wave Mission',
          fallbackSrc: window.KWaveEditorialMedia ? window.KWaveEditorialMedia.buildFallbackDataUri(Number(post.id) || 0) : ''
        };
      } else if (rawType === 'news' && !bodyHasEmbeddedMedia && window.KWaveEditorialMedia && typeof window.KWaveEditorialMedia.getDeterministicMedia === 'function') {
        var det = window.KWaveEditorialMedia.getDeterministicMedia(post.id);
        articleMedia = {
          src: det.src,
          alt: det.alt,
          caption: det.caption,
          credit: det.credit,
          fallbackSrc: det.fallbackSrc
        };
      }

      var extraBadges = parsed.badges.map(function (b) {
        return '<span class="inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-secondary text-xs font-medium whitespace-nowrap shrink-0">' + escapeHtml(b) + '</span>';
      }).join('');

      var figureHtml = articleMedia
        ? (
            '<figure class="my-10">' +
              '<div class="editorial-photo-frame aspect-[16/10] w-full rounded-md overflow-hidden bg-surface-secondary">' +
                '<img id="article-hero-img" src="' + escapeHtml(articleMedia.src) + '" alt="' + escapeHtml(articleMedia.alt) + '" width="' + (articleMedia.width || 1440) + '" height="' + (articleMedia.height || 960) + '" decoding="async" class="editorial-photo w-full h-full object-cover">' +
              '</div>' +
              '<figcaption class="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs md:text-[13px] text-ink-muted">' +
                '<span>' + escapeHtml(articleMedia.caption) + '</span>' +
                '<span>' + escapeHtml(articleMedia.credit) + '</span>' +
              '</figcaption>' +
            '</figure>'
          )
        : '';

      mount.innerHTML =
        '<header class="pb-8 border-b border-hairline space-y-5">' +
          '<div class="flex flex-wrap items-center gap-2 text-xs">' +
            '<a href="/blog/?type=' + encodeURIComponent(rawType) + '" class="inline-flex items-center px-2.5 py-0.5 rounded font-semibold whitespace-nowrap shrink-0 ' + meta.badgeClass + '">' +
              escapeHtml(meta.label) +
            '</a>' +
            extraBadges +
          '</div>' +

          '<h1 class="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.26] text-ink-primary break-keep">' +
            escapeHtml(parsed.title) +
          '</h1>' +

          '<div class="flex flex-wrap items-center justify-between gap-4 pt-2 text-[13px] text-ink-muted">' +
            '<div class="flex flex-wrap items-center gap-2.5">' +
              (date ? '<time class="font-mono">' + escapeHtml(date) + '</time><span aria-hidden="true">·</span>' : '') +
              '<span>약 ' + readMinutes + '분 읽기</span>' +
              '<span aria-hidden="true">·</span>' +
              '<span>K-Wave Mission</span>' +
            '</div>' +

            '<div class="flex items-center gap-2 print:hidden">' +
              '<button type="button" data-copy-text="' + escapeHtml(canonicalUrl) + '" data-copy-message="기사 링크가 클립보드에 복사되었습니다." class="inline-flex items-center justify-center h-9 px-3.5 border border-hairline hover:border-ink-primary text-ink-secondary hover:text-ink-primary text-xs font-semibold rounded-md transition-colors cursor-pointer bg-transparent">' +
                '링크 복사' +
              '</button>' +
              '<button type="button" id="article-print-btn" class="inline-flex items-center justify-center h-9 px-3.5 border border-hairline hover:border-ink-primary text-ink-secondary hover:text-ink-primary text-xs font-semibold rounded-md transition-colors cursor-pointer bg-transparent">' +
                '인쇄' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</header>' +

        figureHtml +

        '<div class="editorial-prose pt-8">' +
          bodyHtml +
        '</div>' +

        '<footer class="mt-14 pt-8 border-t border-hairline flex flex-wrap items-center justify-between gap-4 print:hidden">' +
          '<a href="/blog/?type=' + encodeURIComponent(rawType) + '" class="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink-primary hover:text-accent transition-colors">' +
            '<span aria-hidden="true">←</span><span>' + escapeHtml(meta.label) + ' 목록으로</span>' +
          '</a>' +
          '<a href="/partner/" class="inline-flex items-center gap-1.5 text-[15px] font-medium text-ink-secondary hover:text-accent transition-colors">' +
            '<span>사역 동역 및 문의</span><span aria-hidden="true">→</span>' +
          '</a>' +
        '</footer>';

      var heroImg = document.getElementById('article-hero-img');
      if (heroImg && articleMedia && articleMedia.fallbackSrc && window.KWaveEditorialMedia) {
        window.KWaveEditorialMedia.attachFallback(heroImg, articleMedia.fallbackSrc);
      }

      var printBtn = document.getElementById('article-print-btn');
      if (printBtn) {
        printBtn.addEventListener('click', function () {
          window.print();
        });
      }
    } catch (err) {
      if (err && (err.status === 404 || err.status === 400)) {
        renderCalmMessage(
          mount,
          '404 · Not Found',
          '요청하신 기사를 찾을 수 없습니다',
          '해당 번호의 저널 기사가 존재하지 않거나 비공개 상태입니다. 저널 목록으로 이동해 다른 소식을 읽어보세요.'
        );
        return;
      }
      renderCalmMessage(
        mount,
        'Mission Journal',
        '기사를 불러오는 중 잠시 지연이 발생했습니다',
        '잠시 후 새로고침하시거나 저널 목록으로 이동해 다른 현장 소식을 확인해 주세요.'
      );
    }
  }

  // Expose pure helpers for automated verification/tests
  window.KWaveArticleReader = {
    isStructuredHtmlContent: isStructuredHtmlContent,
    sanitizeHtml: sanitizeHtml,
    renderArticleBodyHtml: renderArticleBodyHtml
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initArticleReader);
  } else {
    initArticleReader();
  }
})();
