(function () {
  'use strict';

  var STATUS_META = {
    recruiting: { label: '모집 중', badgeClass: 'bg-accent/10 text-accent' },
    ongoing: { label: '진행 중', badgeClass: 'bg-ochre/15 text-ochre' },
    preparing: { label: '준비 중', badgeClass: 'bg-surface-secondary text-ink-muted' }
  };

  var _allPrograms = [];
  var _activeFilter = 'all';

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
    'NOTICE': '공지',
    'ANNOUNCEMENT': '공지',
    'EVENT': '행사'
  };

  function parseTitleBadges(rawTitle, status) {
    var cleaned = stripEmojis(rawTitle || '프로그램 안내');
    var badges = [];
    var seen = new Set();
    var match;
    while ((match = cleaned.match(/^\[([^\]]+)\]\s*/))) {
      var rawTag = match[1].trim();
      var upper = rawTag.replace(/\s+/g, ' ').toUpperCase();
      var mapped = Object.prototype.hasOwnProperty.call(TAG_LABEL_MAP, upper) ? TAG_LABEL_MAP[upper] : rawTag;
      var redundant = (status === 'recruiting' && mapped === '모집');
      if (mapped && !redundant && !seen.has(mapped)) {
        seen.add(mapped);
        badges.push(mapped);
      }
      cleaned = cleaned.slice(match[0].length).trim();
    }
    return {
      badges: badges,
      title: cleaned || '프로그램 안내'
    };
  }

  function normalizeStatus(value) {
    return Object.prototype.hasOwnProperty.call(STATUS_META, value) ? value : 'preparing';
  }

  function normalizeSlug(value) {
    var slug = String(value || '').trim();
    return /^[a-zA-Z0-9_-]+$/.test(slug) ? slug : '';
  }

  function unwrapItems(payload) {
    if (Array.isArray(payload)) return payload;
    return payload && Array.isArray(payload.data) ? payload.data : [];
  }

  function toPlainSummary(value, maxLen) {
    var limit = maxLen || 130;
    var doc = new DOMParser().parseFromString(String(value || ''), 'text/html');
    var plain = stripEmojis((doc.body.textContent || '').replace(/[#*_`>~-]{2,}/g, ' '));
    if (plain.length <= limit) return plain;
    return plain.slice(0, limit).trimEnd() + '…';
  }

  /**
   * Renders safe HTML or lightweight Markdown description for inline detail panels.
   */
  function formatDescriptionHtml(raw) {
    var text = String(raw || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .trim();
    if (!text) {
      return '<p>세부 일정과 참여 방법은 동역 문의를 통해 개별 안내해 드립니다.</p>';
    }

    var looksLikeHtml = /^</.test(text) || /<(?:p|div|h[1-6]|ul|ol|li|table|blockquote|br|strong|em|figure|img)\b/i.test(text);
    if (looksLikeHtml) {
      var doc = new DOMParser().parseFromString(text, 'text/html');
      doc.querySelectorAll('script,style,iframe,object,embed,form,svg').forEach(function (el) { el.remove(); });
      doc.querySelectorAll('*').forEach(function (el) {
        Array.from(el.attributes).forEach(function (attr) {
          var n = attr.name.toLowerCase();
          if (n.startsWith('on') || n === 'style') el.removeAttribute(attr.name);
        });
      });
      return doc.body.innerHTML;
    }

    // Minimal clean Markdown-to-HTML formatter (headings, bold, bullets, paragraphs)
    var lines = text.split(/\r?\n/);
    var out = [];
    var inList = false;

    function inlineFormat(line) {
      return escapeHtml(line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
    }

    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        return;
      }
      if (/^###\s+/.test(line)) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push('<h3>' + inlineFormat(line.replace(/^###\s+/, '')) + '</h3>');
      } else if (/^##\s+/.test(line)) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push('<h2>' + inlineFormat(line.replace(/^##\s+/, '')) + '</h2>');
      } else if (/^[-*]\s+/.test(line)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push('<li>' + inlineFormat(line.replace(/^[-*]\s+/, '')) + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push('<p>' + inlineFormat(line) + '</p>');
      }
    });

    if (inList) out.push('</ul>');
    return out.join('');
  }

  function renderHomeTeaserItem(program) {
    var status = normalizeStatus(program.status);
    var meta = STATUS_META[status];
    var slug = normalizeSlug(program.slug);
    var parsed = parseTitleBadges(program.title, status);
    var category = stripEmojis(program.category || '선교 프로그램');
    var href = slug ? '/programs/?slug=' + encodeURIComponent(slug) : '/programs/';

    return (
      '<article class="py-4 group">' +
        '<a href="' + href + '" class="flex items-start justify-between gap-4">' +
          '<div class="space-y-1.5 min-w-0">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ' + meta.badgeClass + '">' +
                escapeHtml(meta.label) +
              '</span>' +
              '<span class="text-xs text-ink-muted">' + escapeHtml(category) + '</span>' +
            '</div>' +
            '<h4 class="text-[16px] font-semibold text-ink-primary group-hover:text-accent transition-colors leading-snug break-keep">' +
              escapeHtml(parsed.title) +
            '</h4>' +
          '</div>' +
          '<span class="text-sm text-ink-muted group-hover:text-accent transition-colors shrink-0 pt-1" aria-hidden="true">→</span>' +
        '</a>' +
      '</article>'
    );
  }

  function renderDirectoryItem(program, openSlug) {
    var status = normalizeStatus(program.status);
    var meta = STATUS_META[status];
    var slug = normalizeSlug(program.slug) || ('program-' + program.id);
    var parsed = parseTitleBadges(program.title, status);
    var category = stripEmojis(program.category || '선교 프로그램');
    var summary = toPlainSummary(program.description, 140);
    var detailHtml = formatDescriptionHtml(program.description);
    var isOpen = openSlug && openSlug === slug;
    var shareUrl = window.location.origin + '/programs/?slug=' + encodeURIComponent(slug);

    var extraBadges = parsed.badges.map(function (b) {
      return '<span class="inline-flex items-center px-2 py-0.5 rounded bg-surface-secondary text-ink-secondary text-xs font-medium whitespace-nowrap shrink-0">' + escapeHtml(b) + '</span>';
    }).join('');

    return (
      '<details id="' + escapeHtml(slug) + '" class="program-disclosure scroll-mt-28 py-7 group"' + (isOpen ? ' open' : '') + '>' +
        '<summary class="cursor-pointer flex items-start justify-between gap-6 select-none">' +
          '<div class="space-y-2.5 min-w-0 flex-1">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 ' + meta.badgeClass + '">' +
                escapeHtml(meta.label) +
              '</span>' +
              '<span class="text-[13px] text-ink-muted">' + escapeHtml(category) + '</span>' +
              extraBadges +
            '</div>' +
            '<h2 class="text-xl sm:text-2xl font-bold text-ink-primary group-hover:text-accent transition-colors tracking-tight break-keep">' +
              escapeHtml(parsed.title) +
            '</h2>' +
            (summary ? '<p class="text-[16px] text-ink-secondary leading-relaxed break-keep max-w-3xl">' + escapeHtml(summary) + '</p>' : '') +
          '</div>' +
          '<span class="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted group-hover:text-ink-primary pt-1 shrink-0">' +
            '<span class="hidden sm:inline">상세 보기</span>' +
            '<svg class="disclosure-chevron w-5 h-5 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="m6 9 6 6 6-6"></path>' +
            '</svg>' +
          '</span>' +
        '</summary>' +

        '<div class="mt-6 pt-6 border-t border-hairline max-w-3xl space-y-6">' +
          '<div class="editorial-prose">' + detailHtml + '</div>' +
          '<div class="pt-4 flex flex-wrap items-center gap-4">' +
            '<a href="/partner/" class="inline-flex items-center justify-center gap-2 h-10 px-5 bg-accent hover:bg-accent-hover text-[#F9F7F2] text-sm font-semibold rounded-md transition-colors">' +
              '<span>참여 및 동역 문의</span><span aria-hidden="true">→</span>' +
            '</a>' +
            '<button type="button" data-copy-text="' + escapeHtml(shareUrl) + '" data-copy-message="프로그램 안내 링크가 복사되었습니다." class="inline-flex items-center justify-center gap-1.5 h-10 px-4 border border-hairline hover:border-ink-primary text-ink-primary text-xs font-semibold rounded-md transition-colors cursor-pointer bg-transparent">' +
              '<span>링크 복사</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</details>'
    );
  }

  function renderCalmFallback(container, message) {
    container.innerHTML =
      '<div class="py-10 space-y-3 max-w-2xl">' +
        '<p class="text-[16px] text-ink-secondary leading-relaxed break-keep">' + escapeHtml(message) + '</p>' +
        '<a href="/partner/" class="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary hover:text-accent transition-colors">동역 및 프로그램 문의 →</a>' +
      '</div>';
  }

  function getRequestedSlug() {
    var paramSlug = new URLSearchParams(window.location.search).get('slug');
    if (paramSlug) return normalizeSlug(paramSlug);
    if (window.location.hash) return normalizeSlug(window.location.hash.slice(1));
    return '';
  }

  function renderDirectory() {
    var dirEl = document.getElementById('programs-directory');
    var countEl = document.getElementById('programs-count');
    if (!dirEl) return;

    var filtered = _activeFilter === 'all'
      ? _allPrograms
      : _allPrograms.filter(function (p) { return normalizeStatus(p.status) === _activeFilter; });

    if (countEl) {
      countEl.textContent = '총 ' + filtered.length + '개의 프로그램';
    }

    if (!filtered.length) {
      renderCalmFallback(dirEl, '선택하신 상태의 프로그램이 현재 등록되어 있지 않습니다. 전체 탭에서 다른 프로그램을 살펴보실 수 있습니다.');
      return;
    }

    var targetSlug = getRequestedSlug();
    dirEl.innerHTML = filtered.map(function (p) {
      return renderDirectoryItem(p, targetSlug);
    }).join('');

    if (targetSlug) {
      var targetEl = document.getElementById(targetSlug);
      if (targetEl) {
        setTimeout(function () {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    }
  }

  function bindDirectoryFilters() {
    var buttons = document.querySelectorAll('[data-program-filter]');
    if (!buttons.length) return;

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        _activeFilter = btn.getAttribute('data-program-filter') || 'all';
        buttons.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderDirectory();
      });
    });
  }

  async function loadPrograms() {
    var teaserEl = document.getElementById('programs-list');
    var dirEl = document.getElementById('programs-directory');
    var countEl = document.getElementById('programs-count');
    if (!teaserEl && !dirEl) return;

    try {
      var payload = null;
      if (window.KWaveApi && window.KWaveApi.api) {
        payload = await window.KWaveApi.api.get('/api/get-programs');
      } else {
        var res = await fetch('/api/get-programs');
        if (res.ok) payload = await res.json();
      }

      _allPrograms = unwrapItems(payload).filter(function (p) {
        return String(p.slug || '').toLowerCase() !== 'test';
      });

      if (teaserEl) {
        if (!_allPrograms.length) {
          renderCalmFallback(teaserEl, '현재 준비 중인 선교 프로그램을 곧 안내해 드리겠습니다.');
        } else {
          teaserEl.innerHTML = _allPrograms.slice(0, 4).map(renderHomeTeaserItem).join('');
        }
      }

      if (dirEl) {
        renderDirectory();
      }
    } catch (_) {
      if (countEl) countEl.textContent = '안내 준비 중';
      if (teaserEl) {
        renderCalmFallback(teaserEl, '운영 중인 고등교육선교 및 문화교류 프로그램은 프로그램 안내 페이지에서 확인하실 수 있습니다.');
      }
      if (dirEl) {
        renderCalmFallback(dirEl, '현재 프로그램 목록을 불러올 수 없습니다. 잠시 후 다시 확인하시거나 동역 문의 페이지를 통해 참여 가능한 과정을 안내받으실 수 있습니다.');
      }
    }
  }

  function init() {
    bindDirectoryFilters();
    loadPrograms();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.ProgramLoader = { load: loadPrograms };
})();
