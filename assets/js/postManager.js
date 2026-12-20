(function () {
  'use strict';

  const POST_DRAFT_STORAGE_KEY = 'kwave_admin_post_draft_v1';

  const state = window.AdminState || (window.AdminState = {
    posts: [],
    programs: [],
    postVisibleCount: 12,
    programVisibleCount: 12,
    currentPostType: 'all',
    postPage: 1,
    postLimit: 12,
    postPagination: { page: 1, limit: 12, total: 0, totalPages: 1, hasMore: false }
  });
  state.postLimit = 12;
  if (!state.postPage) state.postPage = 1;

  let tiptapInstance = null;
  let processedUploadFile = null;
  let isBodyImageUploading = false;
  let postSearchDebounceTimer = null;
  let postListAbortController = null;
  let draftSaveTimer = null;

  const POST_TYPE_META = {
    news: { label: '인도네시아 소식', shortLabel: '소식', chipClass: 'type-news' },
    report: { label: '주간 리포트', shortLabel: '리포트', chipClass: 'type-report' },
    notice: { label: '공지사항', shortLabel: '공지', chipClass: 'type-notice' }
  };

  const EDITORIAL_ALLOWED_TAGS = new Set([
    'P', 'BR', 'HR', 'H2', 'H3', 'H4',
    'STRONG', 'EM',
    'BLOCKQUOTE', 'UL', 'OL', 'LI',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
    'CODE', 'PRE'
  ]);

  const EDITORIAL_DROP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM',
    'INPUT', 'TEXTAREA', 'BUTTON', 'SELECT', 'OPTION',
    'LINK', 'META', 'BASE', 'SVG', 'MATH', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'TITLE'
  ]);

  const EDITORIAL_BLOCK_TAGS = new Set([
    'P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'FIGURE', 'HR'
  ]);

  function getPostTypeMeta(type) {
    return POST_TYPE_META[type] || POST_TYPE_META.news;
  }

  function unwrapItems(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.posts)) return payload.posts;
    return payload && Array.isArray(payload.data) ? payload.data : [];
  }

  function getTodayDateString() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function setStatusMessage(elementId, message, tone) {
    const statusEl = document.getElementById(elementId);
    if (!statusEl) return;
    if (!message) {
      statusEl.textContent = '';
      statusEl.classList.add('hidden');
      return;
    }
    statusEl.textContent = message;
    statusEl.classList.remove('hidden', 'text-emerald-700', 'text-red-600', 'text-slate-500');
    if (tone === 'error') statusEl.classList.add('text-red-600');
    else if (tone === 'info') statusEl.classList.add('text-slate-500');
    else statusEl.classList.add('text-emerald-700');
  }

  function setImageStatus(message, tone) {
    setStatusMessage('postImageStatus', message, tone);
  }

  function setBodyImageStatus(message, tone) {
    setStatusMessage('postBodyImageStatus', message, tone);
  }

  function setVideoStatus(message, tone) {
    setStatusMessage('postVideoStatus', message, tone);
  }

  function clearProcessedImage() {
    processedUploadFile = null;
    isBodyImageUploading = false;
    setImageStatus('', 'info');
    setBodyImageStatus('', 'info');
    setVideoStatus('', 'info');
    const videoInput = document.getElementById('postVideoUrl');
    if (videoInput) videoInput.value = '';
  }

  /**
   * Fail-closed client-side Canvas WebP re-encoding.
   * Strips all EXIF/GPS/device metadata and resizes to max 1600px at quality 0.85.
   * Throws on any failure — never falls back to uploading raw image bytes.
   */
  async function stripExifAndEncodeWebp(file) {
    if (!file || !(file instanceof Blob)) {
      throw new Error('유효한 이미지 파일이 아닙니다.');
    }
    if (!String(file.type || '').startsWith('image/')) {
      throw new Error('이미지 파일만 업로드할 수 있습니다.');
    }

    const MAX_DIM = 1600;
    const QUALITY = 0.85;
    const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource = null;
    let cleanup = null;

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        drawSource = bitmap;
        cleanup = () => { try { bitmap.close(); } catch (_) {} };
      } catch (_) {
        drawSource = null;
      }
    }

    if (!drawSource) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('이미지를 디코딩할 수 없습니다.'));
          el.src = objectUrl;
        });
        sourceWidth = img.naturalWidth || img.width;
        sourceHeight = img.naturalHeight || img.height;
        drawSource = img;
        cleanup = () => URL.revokeObjectURL(objectUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        throw err;
      }
    }

    try {
      if (!sourceWidth || !sourceHeight) {
        throw new Error('이미지 크기를 확인할 수 없습니다.');
      }

      const scale = Math.min(1, MAX_DIM / Math.max(sourceWidth, sourceHeight));
      const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
      const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('브라우저 Canvas 2D 컨텍스트를 사용할 수 없습니다.');
      }

      ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

      const webpBlob = await new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/webp', QUALITY);
      });

      if (!webpBlob || webpBlob.size === 0 || webpBlob.type !== 'image/webp') {
        throw new Error('WebP 재인코딩에 실패했습니다. (보안 원칙에 따라 원본 이미지는 업로드되지 않습니다.)');
      }
      if (webpBlob.size > MAX_UPLOAD_BYTES) {
        throw new Error('최적화된 WebP 이미지 크기가 5MB를 초과하여 업로드할 수 없습니다.');
      }

      const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'image';
      const cleanFile = new File([webpBlob], `${baseName}.webp`, {
        type: 'image/webp',
        lastModified: Date.now()
      });

      return {
        file: cleanFile,
        width: targetWidth,
        height: targetHeight,
        sizeKb: Math.max(1, Math.round(webpBlob.size / 1024))
      };
    } finally {
      if (cleanup) cleanup();
    }
  }

  /* =========================================================================
     Safe Cloud-AI HTML Paste Cleaner & Production-Identical Allowlist Sanitizer
     Matches /blog/[id] (assets/js/blog-reader.js) 1-for-1
     ========================================================================= */

  function isSafeHref(url) {
    const trimmed = String(url || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return false;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
    if (/^\/\//.test(trimmed)) return false;
    return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed);
  }

  function isSafeImageSrc(url) {
    const trimmed = String(url || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return false;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
    if (/^\/\//.test(trimmed)) return false;
    return /^(https?:\/\/|\/)/i.test(trimmed);
  }

  const YOUTUBE_ALLOWED_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com'
  ]);
  const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
  const YOUTUBE_IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

  function parseYouTubeStartSeconds(raw) {
    const val = String(raw || '').trim();
    if (!val) return 0;
    if (/^\d+$/.test(val)) return parseInt(val, 10);
    const match = val.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    if (!match) return 0;
    const h = parseInt(match[1] || '0', 10);
    const m = parseInt(match[2] || '0', 10);
    const s = parseInt(match[3] || '0', 10);
    return h * 3600 + m * 60 + s;
  }

  function extractYouTubeEmbedUrl(rawUrl) {
    const trimmed = String(rawUrl || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!trimmed) return null;
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return null;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_ALLOWED_HOSTS.has(host)) return null;

    let videoId = '';
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be') {
      videoId = pathParts[0] || '';
    } else if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live' || pathParts[0] === 'v') {
      videoId = pathParts[1] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;
    const startSec = parseYouTubeStartSeconds(parsed.searchParams.get('t') || parsed.searchParams.get('start'));
    return `https://www.youtube-nocookie.com/embed/${videoId}${startSec > 0 ? `?start=${startSec}` : ''}`;
  }

  function hasBlockChild(el) {
    return Array.from(el.children || []).some((child) =>
      EDITORIAL_BLOCK_TAGS.has(child.tagName.toUpperCase())
    );
  }

  function isStructuredHtmlContent(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return false;
    if (/^<!DOCTYPE\b|^<(?:html|head|body|p|div|section|article|h[1-6]|ul|ol|table|blockquote|figure|iframe|pre|hr|style|script|!--)\b/i.test(trimmed)) {
      return true;
    }
    if (/<\/(?:p|div|table|tr|td|th|h[1-6]|ul|ol|li|blockquote|figure|iframe|section|article|body|html)>/i.test(trimmed)) {
      const hasMarkdownSignals = /(?:^|\n)\s*(?:#{1,6}\s+|[-*+]\s+\S|\d+\.\s+\S|>\s+\S|```|\*\*[^*\n]+\*\*)/m.test(trimmed);
      if (!hasMarkdownSignals) return true;
    }
    return false;
  }

  function sanitizeEditorialHtml(dirtyHtml, options = {}) {
    const wrapTables = options.wrapTables !== false;
    const formatBlocks = Boolean(options.formatBlocks);

    // Strip <!DOCTYPE> and <head>...</head> before DOMParser body extraction
    const preCleaned = String(dirtyHtml || '')
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '');

    const doc = new DOMParser().parseFromString(preCleaned, 'text/html');

    function cleanNode(parent) {
      const children = Array.from(parent.childNodes);
      children.forEach((child) => {
        if (child.nodeType === 8) {
          child.remove();
          return;
        }
        if (child.nodeType !== 1) return;

        const tag = child.tagName.toUpperCase();

        // Allow only strictly validated YouTube embed iframes; drop all other iframes
        if (tag === 'IFRAME') {
          const embedSrc = extractYouTubeEmbedUrl(child.getAttribute('src') || '');
          if (!embedSrc) {
            child.remove();
            return;
          }
          const safeTitle = (child.getAttribute('title') || 'YouTube 동영상 플레이어').trim() || 'YouTube 동영상 플레이어';
          while (child.firstChild) child.firstChild.remove();
          Array.from(child.attributes).forEach((attr) => child.removeAttribute(attr.name));
          child.setAttribute('src', embedSrc);
          child.setAttribute('title', safeTitle);
          child.setAttribute('loading', 'lazy');
          child.setAttribute('allow', YOUTUBE_IFRAME_ALLOW);
          child.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          child.setAttribute('allowfullscreen', '');
          if (!formatBlocks) {
            child.setAttribute('class', 'editorial-prose-video');
          }
          return;
        }

        if (EDITORIAL_DROP_TAGS.has(tag)) {
          child.remove();
          return;
        }

        if (tag === 'H1' || tag === 'H5' || tag === 'H6' || tag === 'B' || tag === 'I') {
          const targetTag = tag === 'H1' ? 'h2' : tag === 'B' ? 'strong' : tag === 'I' ? 'em' : 'h4';
          const replacementEl = doc.createElement(targetTag);
          while (child.firstChild) {
            replacementEl.appendChild(child.firstChild);
          }
          parent.replaceChild(replacementEl, child);
          cleanNode(replacementEl);
          return;
        }

        if (tag === 'DIV' && !hasBlockChild(child) && (child.textContent || '').trim()) {
          const para = doc.createElement('p');
          while (child.firstChild) {
            para.appendChild(child.firstChild);
          }
          parent.replaceChild(para, child);
          cleanNode(para);
          return;
        }

        if (!EDITORIAL_ALLOWED_TAGS.has(tag)) {
          cleanNode(child);
          while (child.firstChild) {
            parent.insertBefore(child.firstChild, child);
          }
          child.remove();
          return;
        }

        Array.from(child.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = attr.value || '';

          // Strip inline styles (color/background/font-family/font-size), event handlers, classes, and IDs
          if (name.startsWith('on') || name === 'style' || name === 'class' || name === 'id') {
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'A') {
            if (name === 'href') {
              if (!isSafeHref(val)) child.removeAttribute(attr.name);
              return;
            }
            if (name === 'title' || name === 'target' || name === 'rel') return;
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'IMG') {
            if (name === 'src') {
              if (!isSafeImageSrc(val)) child.removeAttribute(attr.name);
              return;
            }
            if (name === 'alt' || name === 'title' || name === 'loading') return;
            child.removeAttribute(attr.name);
            return;
          }

          if (tag === 'TH' || tag === 'TD') {
            if ((name === 'colspan' || name === 'rowspan') && /^\d+$/.test(val.trim())) return;
            child.removeAttribute(attr.name);
            return;
          }

          child.removeAttribute(attr.name);
        });

        if (tag === 'A') {
          const href = child.getAttribute('href') || '';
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
          if (!formatBlocks) {
            child.setAttribute('loading', 'lazy');
            child.setAttribute('decoding', 'async');
            child.setAttribute('class', 'editorial-prose-img rounded-md max-w-full h-auto my-6');
          }
          if (!child.getAttribute('alt')) {
            child.setAttribute('alt', 'K-Wave Mission 현장 이미지');
          }
        }

        cleanNode(child);
      });
    }

    cleanNode(doc.body);

    // Strip duplicate leading heading if it exactly matches the post title
    if (options.stripDuplicateTitle) {
      const firstEl = doc.body.firstElementChild;
      if (firstEl && /^H[2-4]$/.test(firstEl.tagName)) {
        const headingText = (firstEl.textContent || '').replace(/\s+/g, ' ').trim();
        const titleText = String(options.stripDuplicateTitle).replace(/\s+/g, ' ').trim();
        if (titleText && headingText === titleText) {
          firstEl.remove();
        }
      }
    }

    if (wrapTables) {
      Array.from(doc.body.querySelectorAll('table')).forEach((table) => {
        if (table.parentElement && table.parentElement.classList.contains('editorial-table-wrap')) {
          return;
        }
        const wrapper = doc.createElement('div');
        wrapper.setAttribute('class', 'editorial-table-wrap overflow-x-auto my-7');
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      });
    }

    let output = doc.body.innerHTML.trim();
    if (formatBlocks && output) {
      output = output
        .replace(/>\s*<(h[2-4]|p|blockquote|ul|ol|table|figure|pre|hr)\b/gi, '>\n<$1')
        .replace(/<\/(h[2-4]|p|blockquote|ul|ol|table|figure|pre)>\s*/gi, '</$1>\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    return output;
  }

  /**
   * Cleans Cloud-AI pasted HTML while leaving pure Markdown intact.
   */
  function cleanAiPastedHtml(rawInput, postTitle = '') {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return '';

    const hasAnyHtmlTag = /<[a-z!/][\s\S]*?>/i.test(trimmed);
    if (!hasAnyHtmlTag) {
      // Pure Markdown: strip only accidental leading "# Duplicate Title" line if matching postTitle
      if (postTitle) {
        const lines = trimmed.split(/\r?\n/);
        const firstHeading = lines[0].match(/^#{1,3}\s+(.+)$/);
        if (firstHeading && firstHeading[1].trim() === postTitle.trim()) {
          return lines.slice(1).join('\n').trim();
        }
      }
      return trimmed;
    }

    if (!isStructuredHtmlContent(trimmed)) {
      // Markdown with minor inline HTML: strip dangerous tags/styles/events inline
      return trimmed
        .replace(/<(?:script|style|iframe|object|embed|head|title)\b[^>]*>[\s\S]*?<\/(?:script|style|iframe|object|embed|head|title)>/gi, '')
        .replace(/<!DOCTYPE[^>]*>/gi, '')
        .replace(/\s+(?:style|on[a-z]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .trim();
    }

    return sanitizeEditorialHtml(trimmed, {
      wrapTables: false,
      formatBlocks: true,
      stripDuplicateTitle: postTitle
    });
  }

  /**
   * Production-accurate article body renderer (Markdown + HTML -> allowlist XSS sanitizer).
   */
  function renderSanitizedEditorialHtml(rawContent) {
    const trimmed = String(rawContent || '').trim();
    if (!trimmed) return '<p>본문 내용이 준비 중입니다.</p>';

    let html = trimmed;
    if (!isStructuredHtmlContent(trimmed)) {
      if (window.marked && typeof window.marked.parse === 'function') {
        const normalizedMd = trimmed.replace(/^[ \t]+(?=<\/?[a-zA-Z]|<!--)/gm, '');
        html = window.marked.parse(normalizedMd, { gfm: true, breaks: true });
      } else {
        const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        html = trimmed.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
      }
    }

    return sanitizeEditorialHtml(html, { wrapTables: true, formatBlocks: false });
  }

  /* =========================================================================
     Editor Content Helpers & Lightweight localStorage Draft Auto-Save
     ========================================================================= */

  function initTiptapEditor() {
    const container = document.getElementById('postTiptapEditor');
    if (!container || tiptapInstance) return;

    if (!window.HtmlSourceEditor) {
      document.addEventListener('DOMContentLoaded', initTiptapEditor, { once: true });
      return;
    }

    tiptapInstance = window.HtmlSourceEditor.create('postTiptapEditor', 'postTiptapToolbar', 'postContent');
    if (tiptapInstance && tiptapInstance.source) {
      tiptapInstance.source.addEventListener('input', scheduleDraftSave);
    }
  }

  function getTiptapContent() {
    const hiddenInput = document.getElementById('postContent');
    const container = document.getElementById('postTiptapEditor');
    const sourceTextarea = container && container.parentNode ? container.parentNode.querySelector('.blogger-html-source') : null;

    if (sourceTextarea && !sourceTextarea.classList.contains('hidden')) {
      return sourceTextarea.value || '';
    }
    if (tiptapInstance && typeof tiptapInstance.getHTML === 'function') {
      const html = tiptapInstance.getHTML();
      if (html && html !== '<p></p>') return html;
    }
    return hiddenInput ? hiddenInput.value || '' : '';
  }

  function setTiptapContent(html) {
    const hiddenInput = document.getElementById('postContent');
    const container = document.getElementById('postTiptapEditor');
    const sourceTextarea = container && container.parentNode ? container.parentNode.querySelector('.blogger-html-source') : null;
    const safeHtml = html || '';

    if (hiddenInput) hiddenInput.value = safeHtml;
    if (sourceTextarea) sourceTextarea.value = safeHtml;
    if (tiptapInstance && tiptapInstance.commands && typeof tiptapInstance.commands.setContent === 'function') {
      try {
        tiptapInstance.commands.setContent(safeHtml);
      } catch (_) {}
    }
  }

  function clearTiptapContent() {
    setTiptapContent('');
  }

  function readSavedDraft() {
    try {
      const raw = localStorage.getItem(POST_DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (!String(parsed.title || '').trim() && !String(parsed.content || '').trim()) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function clearSavedDraft() {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    try {
      localStorage.removeItem(POST_DRAFT_STORAGE_KEY);
    } catch (_) {}
    hidePostDraftBanner();
  }

  function hidePostDraftBanner() {
    const banner = document.getElementById('postDraftNotice');
    if (banner) banner.classList.add('hidden');
  }

  function checkPostDraftBanner() {
    const banner = document.getElementById('postDraftNotice');
    const textEl = document.getElementById('postDraftNoticeText');
    if (!banner) return;

    const draft = readSavedDraft();
    const currentId = String(document.getElementById('postId')?.value || '');
    if (!draft || String(draft.postId || '') !== currentId) {
      banner.classList.add('hidden');
      return;
    }

    const savedTime = draft.savedAt ? String(draft.savedAt).replace('T', ' ').slice(0, 16) : '최근';
    const previewTitle = draft.title ? ` (“${String(draft.title).slice(0, 24)}”)` : '';
    if (textEl) {
      textEl.textContent = `저장되지 않은 임시 초안${previewTitle}이 있습니다. (${savedTime})`;
    }
    banner.classList.remove('hidden');
  }

  function scheduleDraftSave() {
    const editorView = document.getElementById('postEditorView');
    if (!editorView || !editorView.classList.contains('active')) return;

    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => {
      draftSaveTimer = null;
      const postId = String(document.getElementById('postId')?.value || '');
      const type = document.getElementById('postType')?.value || 'news';
      const date = document.getElementById('postDate')?.value || '';
      const title = (document.getElementById('postTitle')?.value || '').trim();
      const content = getTiptapContent().trim();

      if (!title && !content) return;
      try {
        localStorage.setItem(POST_DRAFT_STORAGE_KEY, JSON.stringify({
          postId,
          type,
          date,
          title,
          content,
          savedAt: new Date().toISOString()
        }));
      } catch (_) {}
    }, 600);
  }

  function syncNoticeOptionsVisibility() {
    const typeSelect = document.getElementById('postType');
    const optionsEl = document.getElementById('postNoticeOptions');
    if (!optionsEl) return;
    const isNotice = Boolean(typeSelect && typeSelect.value === 'notice');
    optionsEl.classList.toggle('hidden', !isNotice);
  }

  function prepareNewPostForm() {
    const dateInput = document.getElementById('postDate');
    if (dateInput && !dateInput.value) {
      dateInput.value = getTodayDateString();
    }
    const pinnedInput = document.getElementById('postIsPinned');
    if (pinnedInput) pinnedInput.checked = false;
    const expiresInput = document.getElementById('postExpiresAt');
    if (expiresInput) expiresInput.value = '';
    syncNoticeOptionsVisibility();
    checkPostDraftBanner();
  }

  function stripHtmlTags(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent || '';
  }

  /* =========================================================================
     Preview, Pagination, Table Rendering & CRUD
     ========================================================================= */

  async function previewPost(id) {
    let post = state.posts.find((p) => Number(p.id) === Number(id));
    if (!post || !post.content) {
      try {
        const fetched = await window.AdminApi.api.get(`/api/get-posts?id=${encodeURIComponent(id)}`);
        if (fetched && fetched.id) {
          post = fetched;
          const idx = state.posts.findIndex((p) => Number(p.id) === Number(id));
          if (idx !== -1) {
            state.posts[idx] = { ...state.posts[idx], ...fetched };
          }
        }
      } catch (err) {
        console.warn('Failed to fetch full post for preview:', err);
      }
    }
    if (!post) return;

    const modal = document.getElementById('previewModal');
    const modalTypeChip = document.getElementById('modalTypeChip');
    const modalTitle = document.getElementById('modalTitle');
    const modalDate = document.getElementById('modalDate');
    const modalContent = document.getElementById('modalContent');
    const modalImg = document.getElementById('modalImg');

    if (modalTypeChip) {
      const typeMeta = getPostTypeMeta(post.type);
      modalTypeChip.textContent = typeMeta.label;
      modalTypeChip.className = `type-chip ${typeMeta.chipClass} px-2.5 py-0.5 text-xs font-semibold rounded-full`;
    }
    if (modalTitle) modalTitle.textContent = post.title || '(제목 없음)';
    if (modalDate) modalDate.textContent = post.created_at ? post.created_at.substring(0, 10) : '방금 전';

    if (modalContent) {
      modalContent.innerHTML = renderSanitizedEditorialHtml(post.content || '');
    }

    const thumbSrc = post.thumbnail_url || post.thumbnail || '';
    if (modalImg) {
      if (thumbSrc && isSafeImageSrc(thumbSrc)) {
        modalImg.src = thumbSrc;
        modalImg.style.display = 'block';
        modalImg.classList.remove('hidden');
      } else {
        modalImg.src = '';
        modalImg.style.display = 'none';
        modalImg.classList.add('hidden');
      }
    }

    if (typeof window.setPreviewModalPostActions === 'function') {
      window.setPreviewModalPostActions(post.id);
    }

    if (modal) {
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }
  }

  function getSelectedPostIds() {
    const checkboxes = document.querySelectorAll('.post-select-chk:checked');
    return Array.from(checkboxes).map((chk) => Number(chk.dataset.id));
  }

  function updateBatchBar() {
    const selectedIds = getSelectedPostIds();
    const batchBar = document.getElementById('postBatchBar');
    const countText = document.getElementById('selectedPostCountText');
    const selectAllChk = document.getElementById('selectAllPosts');

    if (batchBar) {
      if (selectedIds.length > 0) {
        batchBar.classList.remove('hidden');
        if (countText) countText.textContent = `${selectedIds.length}개 항목 선택됨`;
      } else {
        batchBar.classList.add('hidden');
      }
    }

    if (selectAllChk) {
      const allCheckboxes = document.querySelectorAll('.post-select-chk');
      if (allCheckboxes.length > 0 && selectedIds.length === allCheckboxes.length) {
        selectAllChk.checked = true;
        selectAllChk.indeterminate = false;
      } else if (selectedIds.length > 0) {
        selectAllChk.checked = false;
        selectAllChk.indeterminate = true;
      } else {
        selectAllChk.checked = false;
        selectAllChk.indeterminate = false;
      }
    }
  }

  async function safeConfirm(message, options = {}) {
    try {
      if (window.AdminUI && typeof window.AdminUI.confirm === 'function') {
        return await window.AdminUI.confirm(message, options);
      }
    } catch (e) {
      console.warn('AdminUI.confirm error, fallback to confirm:', e);
    }
    return window.confirm(message);
  }

  function buildPageTokens(current, total) {
    if (total <= 7) {
      const all = [];
      for (let i = 1; i <= total; i++) all.push(i);
      return all;
    }
    const pages = [1];
    let start = Math.max(2, current - 1);
    let end = Math.min(total - 1, current + 1);
    if (current <= 3) { start = 2; end = 4; }
    else if (current >= total - 2) { start = total - 3; end = total - 1; }
    if (start > 2) pages.push('…');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < total - 1) pages.push('…');
    pages.push(total);
    return pages;
  }

  function renderPostPagination() {
    const container = document.getElementById('postPaginationControls');
    if (!container) return;

    const pagination = state.postPagination || { page: 1, totalPages: 1, total: 0 };
    const page = Number(pagination.page || 1);
    const totalPages = Math.max(1, Number(pagination.totalPages || 1));

    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }

    const prevDisabled = page <= 1;
    const nextDisabled = page >= totalPages;
    const tokens = buildPageTokens(page, totalPages);

    const numsHtml = tokens.map((tok) => {
      if (tok === '…') {
        return '<span class="px-1.5 text-xs text-slate-400 select-none">…</span>';
      }
      const isCurrent = tok === page;
      const cls = isCurrent
        ? 'min-w-[2rem] h-8 px-2 inline-flex items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-bold cursor-default'
        : 'min-w-[2rem] h-8 px-2 inline-flex items-center justify-center rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer transition-colors';
      return `<button type="button" data-admin-post-page="${tok}" ${isCurrent ? 'disabled aria-current="page"' : ''} class="${cls}">${tok}</button>`;
    }).join('');

    container.innerHTML = `
      <button type="button" data-admin-post-page="${page - 1}" ${prevDisabled ? 'disabled' : ''} class="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer">← 이전</button>
      ${numsHtml}
      <button type="button" data-admin-post-page="${page + 1}" ${nextDisabled ? 'disabled' : ''} class="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer">다음 →</button>
    `;

    container.querySelectorAll('[data-admin-post-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const target = Number(btn.getAttribute('data-admin-post-page'));
        if (!Number.isFinite(target) || target < 1 || target > totalPages || target === state.postPage) return;
        loadPostList({ page: target });
      });
    });
  }

  function renderPostList() {
    const tbody = document.getElementById('postTableBody');
    if (!tbody) return;
    const visiblePosts = state.posts || [];
    const pagination = state.postPagination || { page: 1, totalPages: 1, total: visiblePosts.length };
    const totalCount = Number(pagination.total != null ? pagination.total : visiblePosts.length);
    const currentPage = Number(pagination.page || 1);
    const totalPages = Math.max(1, Number(pagination.totalPages || 1));
    const meta = document.getElementById('postListMeta');

    if (meta) {
      meta.textContent = totalPages > 1
        ? `총 ${totalCount}개 항목 · ${currentPage} / ${totalPages} 페이지`
        : `총 ${totalCount}개 항목`;
    }
    const headerBadge = document.getElementById('postHeaderBadge');
    if (headerBadge) headerBadge.textContent = `${totalCount}개`;

    renderPostPagination();

    if (!visiblePosts.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="p-8 text-center text-slate-400">검색 조건에 맞는 게시글이 없습니다.</td></tr>';
      updateBatchBar();
      return;
    }

    tbody.innerHTML = visiblePosts.map((post) => {
      const plainExcerpt = (post.excerpt || stripHtmlTags(post.content || '')).substring(0, 90);
      const thumbUrl = post.thumbnail || post.thumbnail_url || '';
      const typeMeta = getPostTypeMeta(post.type);
      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50/70 transition-colors group">
          <td class="p-3 text-center">
            <input type="checkbox" class="post-select-chk w-4 h-4 rounded text-slate-900 focus:ring-slate-800 cursor-pointer" data-id="${post.id}">
          </td>
          <td class="p-3 text-center text-slate-400 font-mono text-xs truncate">${post.id}</td>
          <td class="p-2.5 text-center">
            ${thumbUrl
              ? `<img src="${window.AdminUI.escapeHtml(thumbUrl)}" width="36" height="36" alt="썸네일" class="w-9 h-9 object-cover rounded-lg border border-slate-200 mx-auto shadow-2xs">`
              : '<div class="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-400 mx-auto">📷</div>'}
          </td>
          <td class="p-2.5 text-center">
            <span class="type-chip ${typeMeta.chipClass} whitespace-nowrap">${typeMeta.shortLabel}</span>
          </td>
          <td class="p-3 min-w-0">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 min-w-0">
                ${post.type === 'notice' && Number(post.is_pinned) === 1
                  ? '<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold whitespace-nowrap shrink-0">고정</span>'
                  : ''}
                <button type="button" onclick="previewPost(${post.id})" class="table-title-btn truncate" title="${window.AdminUI.escapeHtml(post.title)}">${window.AdminUI.escapeHtml(post.title)}</button>
              </div>
              <p class="text-xs text-slate-400 font-normal truncate mt-0.5 m-0">${window.AdminUI.escapeHtml(plainExcerpt || '내용 없음')}${post.type === 'notice' && post.expires_at ? ` · 마감 ${window.AdminUI.escapeHtml(post.expires_at)}` : ''}</p>
            </div>
          </td>
          <td class="p-3 text-center text-xs text-slate-600 font-mono whitespace-nowrap">${post.created_at ? post.created_at.substring(0, 10) : '-'}</td>
          <td class="p-2.5 text-center">
            <div class="inline-flex items-center justify-center gap-1">
              <button type="button" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold rounded-md border border-slate-300 transition-colors cursor-pointer whitespace-nowrap" onclick="editPost(${post.id})" title="글 수정">수정</button>
              <button type="button" class="px-2 py-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white text-xs font-semibold rounded-md border border-rose-200 hover:border-rose-600 transition-colors cursor-pointer whitespace-nowrap" onclick="deletePost(${post.id})" title="글 삭제">삭제</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    document.querySelectorAll('.post-select-chk').forEach((chk) => {
      chk.addEventListener('change', updateBatchBar);
    });

    updateBatchBar();
  }

  async function loadPostList(options = {}) {
    const searchInput = document.getElementById('postSearchInput');
    const query = searchInput ? searchInput.value.trim() : '';
    const limit = state.postLimit || 12;
    const targetPage = Number.isFinite(Number(options.page)) && Number(options.page) >= 1
      ? Number(options.page)
      : 1;

    if (postListAbortController) {
      postListAbortController.abort();
      postListAbortController = null;
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    postListAbortController = controller;

    try {
      const payload = await window.AdminApi.fetchPosts({
        page: targetPage,
        limit,
        type: state.currentPostType || 'all',
        q: query,
        signal: controller ? controller.signal : undefined
      });

      if (controller && controller.signal.aborted) return;

      const fetchedPosts = Array.isArray(payload?.posts) ? payload.posts : unwrapItems(payload);
      const pagination = payload?.pagination || {
        page: targetPage,
        limit,
        total: fetchedPosts.length,
        totalPages: 1,
        hasMore: false
      };

      if (pagination.totalPages >= 1 && targetPage > pagination.totalPages && !options._clamped) {
        return loadPostList({ page: pagination.totalPages, _clamped: true });
      }

      state.posts = fetchedPosts;
      state.postPage = Number(pagination.page || targetPage);
      state.postPagination = pagination;
      renderPostList();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      const tbody = document.getElementById('postTableBody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-red-500">불러오기 오류 발생</td></tr>';
      }
      window.AdminUI.showToast(err.message || '게시글을 불러오지 못했습니다.', 'error');
    } finally {
      if (postListAbortController === controller) {
        postListAbortController = null;
      }
    }
  }

  async function editPost(id) {
    try {
      const post = await window.AdminApi.api.get(`/api/get-posts?id=${encodeURIComponent(id)}`);
      if (post && post.id) {
        document.getElementById('postId').value = post.id;
        document.getElementById('postType').value = post.type || 'news';
        document.getElementById('postTitle').value = post.title || '';
        const dateInput = document.getElementById('postDate');
        if (dateInput) {
          dateInput.value = post.created_at ? String(post.created_at).substring(0, 10) : getTodayDateString();
        }
        const pinnedInput = document.getElementById('postIsPinned');
        if (pinnedInput) pinnedInput.checked = Number(post.is_pinned || 0) === 1;
        const expiresInput = document.getElementById('postExpiresAt');
        if (expiresInput) expiresInput.value = post.expires_at ? String(post.expires_at).substring(0, 10) : '';
        syncNoticeOptionsVisibility();
        setTiptapContent(post.content || '');
        clearProcessedImage();
        const fileInput = document.getElementById('postImage');
        if (fileInput) fileInput.value = '';
        const bodyFileInput = document.getElementById('postBodyImage');
        if (bodyFileInput) bodyFileInput.value = '';

        const previewImg = document.getElementById('preview-img');
        if (previewImg) {
          if (post.thumbnail_url) {
            previewImg.src = post.thumbnail_url;
            previewImg.style.display = 'block';
            previewImg.classList.remove('hidden');
          } else {
            previewImg.src = '';
            previewImg.style.display = 'none';
            previewImg.classList.add('hidden');
          }
        }

        document.getElementById('postFormTitle').textContent = `글 수정 (ID: #${post.id})`;
        window.showPostEditor({ preserveFields: true });
      }
    } catch (err) {
      window.AdminUI.showToast(err.message || '글 정보를 불러올 수 없습니다.', 'error');
    }
  }

  async function deletePost(id) {
    const confirmed = await safeConfirm(`정말 #${id}번 게시글을 삭제하시겠습니까?\n삭제된 게시글은 복구할 수 없습니다.`, {
      title: '게시글 삭제',
      confirmText: '삭제',
      danger: true
    });
    if (!confirmed) return;

    const formData = new FormData();
    formData.append('id', id);

    try {
      await window.AdminApi.api.post('/api/delete-post', formData, { isFormData: true });
      window.AdminUI.showToast('게시글이 삭제되었습니다.', 'success');
      loadPostList({ page: state.postPage || 1 });
    } catch (err) {
      window.AdminUI.showToast(err.message || '삭제 중 오류가 발생했습니다.', 'error');
    }
  }

  function bindPostEvents() {
    const searchInput = document.getElementById('postSearchInput');
    const typeFilter = document.getElementById('postTypeFilter');
    const resetBtn = document.getElementById('postResetBtn');
    const fileInput = document.getElementById('postImage');
    const bodyFileInput = document.getElementById('postBodyImage');
    const cleanHtmlBtn = document.getElementById('btnCleanPostHtml');
    const restoreDraftBtn = document.getElementById('btnRestorePostDraft');
    const discardDraftBtn = document.getElementById('btnDiscardPostDraft');
    const previewImg = document.getElementById('preview-img');
    const selectAllChk = document.getElementById('selectAllPosts');
    const btnBatchDelete = document.getElementById('btnBatchDeletePosts');
    const btnBatchNews = document.getElementById('btnBatchChangeTypeNews');
    const btnBatchReport = document.getElementById('btnBatchChangeTypeReport');
    const btnBatchNotice = document.getElementById('btnBatchChangeTypeNotice');
    const btnDeselectAll = document.getElementById('btnDeselectAllPosts');

    // Auto-save listeners on post metadata fields
    ['postType', 'postDate', 'postTitle'].forEach((fieldId) => {
      const el = document.getElementById(fieldId);
      if (el) {
        el.addEventListener('input', scheduleDraftSave);
        el.addEventListener('change', scheduleDraftSave);
      }
    });

    if (restoreDraftBtn) {
      restoreDraftBtn.addEventListener('click', () => {
        const draft = readSavedDraft();
        if (!draft) {
          hidePostDraftBanner();
          return;
        }
        const typeEl = document.getElementById('postType');
        const dateEl = document.getElementById('postDate');
        const titleEl = document.getElementById('postTitle');
        if (typeEl && draft.type) typeEl.value = draft.type;
        if (dateEl && draft.date) dateEl.value = draft.date;
        if (titleEl && draft.title != null) titleEl.value = draft.title;
        if (draft.content != null) setTiptapContent(draft.content);
        hidePostDraftBanner();
        window.AdminUI.showToast('임시 저장된 초안을 불러왔습니다.', 'success');
      });
    }

    if (discardDraftBtn) {
      discardDraftBtn.addEventListener('click', () => {
        clearSavedDraft();
        window.AdminUI.showToast('임시 초안을 삭제했습니다.', 'info');
      });
    }

    if (cleanHtmlBtn) {
      cleanHtmlBtn.addEventListener('click', () => {
        const raw = getTiptapContent();
        if (!raw || !raw.trim()) {
          window.AdminUI.showToast('정제할 본문 내용이 없습니다.', 'warning');
          return;
        }
        const postTitle = (document.getElementById('postTitle')?.value || '').trim();
        const cleaned = cleanAiPastedHtml(raw, postTitle);
        setTiptapContent(cleaned);
        scheduleDraftSave();
        window.AdminUI.showToast('외부 스타일 및 불필요한 태그를 정제했습니다.', 'success');
      });
    }

    if (selectAllChk) {
      selectAllChk.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        document.querySelectorAll('.post-select-chk').forEach((chk) => {
          chk.checked = isChecked;
        });
        updateBatchBar();
      });
    }

    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => {
        document.querySelectorAll('.post-select-chk').forEach((chk) => { chk.checked = false; });
        if (selectAllChk) selectAllChk.checked = false;
        updateBatchBar();
      });
    }

    if (btnBatchDelete) {
      btnBatchDelete.addEventListener('click', async () => {
        const selectedIds = getSelectedPostIds();
        if (!selectedIds.length) {
          window.AdminUI.showToast('삭제할 항목을 먼저 선택해주세요.', 'warning');
          return;
        }

        const confirmed = await safeConfirm(`선택한 ${selectedIds.length}개 게시글을 영구 삭제하시겠습니까?`, {
          title: '선택 항목 삭제',
          confirmText: '일괄 삭제',
          danger: true
        });
        if (!confirmed) return;

        const formData = new FormData();
        selectedIds.forEach((id) => formData.append('ids', id));

        try {
          const res = await window.AdminApi.api.post('/api/delete-post', formData, { isFormData: true });
          const count = res?.count || selectedIds.length;
          window.AdminUI.showToast(`${count}개 게시글이 성공적으로 삭제되었습니다.`, 'success');
          if (selectAllChk) selectAllChk.checked = false;
          loadPostList({ page: state.postPage || 1 });
        } catch (e) {
          console.error('Batch delete error:', e);
          window.AdminUI.showToast(e.message || '일괄 삭제 처리 중 문제가 발생했습니다.', 'error');
        }
      });
    }

    const batchChangeType = async (newType) => {
      const selectedIds = getSelectedPostIds();
      if (!selectedIds.length) {
        window.AdminUI.showToast('변경할 항목을 먼저 선택해주세요.', 'warning');
        return;
      }

      const typeName = getPostTypeMeta(newType).label;
      const confirmed = await safeConfirm(`선택한 ${selectedIds.length}개 게시글의 분류를 '${typeName}'(으)로 변경하시겠습니까?`, {
        title: '분류 일괄 변경',
        confirmText: '변경'
      });
      if (!confirmed) return;

      let successCount = 0;
      for (const id of selectedIds) {
        try {
          const fullPost = await window.AdminApi.api.get(`/api/get-posts?id=${encodeURIComponent(id)}`);
          if (!fullPost || !fullPost.id) continue;

          const formData = new FormData();
          formData.append('id', fullPost.id);
          formData.append('type', newType);
          formData.append('title', fullPost.title || '');
          formData.append('content', fullPost.content || '');

          await window.AdminApi.api.post('/api/update-post', formData, { isFormData: true });
          successCount++;
        } catch (e) {
          console.error('Batch type change error:', e);
        }
      }

      window.AdminUI.showToast(`${successCount}개 게시글이 '${typeName}'(으)로 변경되었습니다.`, 'success');
      if (selectAllChk) selectAllChk.checked = false;
      loadPostList({ page: state.postPage || 1 });
    };

    if (btnBatchNews) btnBatchNews.addEventListener('click', () => batchChangeType('news'));
    if (btnBatchReport) btnBatchReport.addEventListener('click', () => batchChangeType('report'));
    if (btnBatchNotice) btnBatchNotice.addEventListener('click', () => batchChangeType('notice'));

    // 1. Thumbnail Image Upload (Fail-Closed EXIF Stripping + WebP 1600px)
    if (fileInput && previewImg) {
      fileInput.addEventListener('change', async (e) => {
        const rawFile = e.target.files && e.target.files[0];
        processedUploadFile = null;

        if (!rawFile) {
          setImageStatus('', 'info');
          return;
        }

        setImageStatus('EXIF 제거 및 WebP 최적화 처리 중...', 'info');
        try {
          const result = await stripExifAndEncodeWebp(rawFile);
          processedUploadFile = result.file;

          const reader = new FileReader();
          reader.onload = (evt) => {
            previewImg.src = evt.target.result;
            previewImg.style.display = 'block';
            previewImg.classList.remove('hidden');
          };
          reader.readAsDataURL(result.file);

          setImageStatus(`EXIF 제거 및 WebP 최적화 완료 (${result.width}×${result.height} · ${result.sizeKb} KB)`, 'success');
        } catch (err) {
          processedUploadFile = null;
          fileInput.value = '';
          previewImg.src = '';
          previewImg.style.display = 'none';
          previewImg.classList.add('hidden');
          const msg = err?.message || 'EXIF 제거 및 WebP 변환에 실패했습니다. 보안 원칙에 따라 원본 이미지는 업로드되지 않습니다.';
          setImageStatus(msg, 'error');
          window.AdminUI.showToast(msg, 'error');
        }
      });
    }

    // 2. Inline Body Image Upload (Fail-Closed EXIF Stripping + WebP 1600px + <figure> HTML Insertion)
    if (bodyFileInput) {
      bodyFileInput.addEventListener('change', async (e) => {
        const rawFile = e.target.files && e.target.files[0];
        if (!rawFile) {
          setBodyImageStatus('', 'info');
          return;
        }

        isBodyImageUploading = true;
        setBodyImageStatus('본문 이미지 EXIF 제거 및 WebP 변환 중...', 'info');
        try {
          const encoded = await stripExifAndEncodeWebp(rawFile);
          setBodyImageStatus(`EXIF 제거 완료 (${encoded.width}×${encoded.height} · ${encoded.sizeKb} KB) · R2 업로드 중...`, 'info');

          const uploadForm = new FormData();
          uploadForm.append('image', encoded.file, encoded.file.name);
          const uploaded = await window.AdminApi.api.post('/api/image/upload', uploadForm, { isFormData: true });
          const imageUrl = uploaded?.url;
          if (!imageUrl) {
            throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');
          }

          const titleFallback = (document.getElementById('postTitle')?.value || '').trim() || 'K-Wave Mission 현장 이미지';
          const safeAlt = window.AdminUI ? window.AdminUI.escapeHtml(titleFallback) : titleFallback.replace(/"/g, '&quot;');
          const safeSrc = window.AdminUI ? window.AdminUI.escapeHtml(imageUrl) : imageUrl.replace(/"/g, '&quot;');
          const currentBody = getTiptapContent();
          const baseBody = currentBody === '<p></p>' ? '' : currentBody.trim();
          const figureSnippet = `<figure>\n  <img src="${safeSrc}" alt="${safeAlt}">\n  <figcaption>사진 출처를 입력하세요 (예: Photo by ...)</figcaption>\n</figure>`;
          setTiptapContent(baseBody ? `${baseBody}\n\n${figureSnippet}` : figureSnippet);
          scheduleDraftSave();

          bodyFileInput.value = '';
          setBodyImageStatus(`EXIF 제거 및 본문 <figure> 삽입 완료 (${encoded.width}×${encoded.height} · ${encoded.sizeKb} KB)`, 'success');
          window.AdminUI.showToast('EXIF가 제거된 WebP 이미지가 본문에 삽입되었습니다.', 'success');
        } catch (err) {
          bodyFileInput.value = '';
          const msg = err?.message || 'EXIF 제거 및 WebP 변환에 실패했습니다. 보안 원칙에 따라 원본 이미지는 업로드되지 않습니다.';
          setBodyImageStatus(msg, 'error');
          window.AdminUI.showToast(msg, 'error');
        } finally {
          isBodyImageUploading = false;
        }
      });
    }

    // 3. Inline YouTube Video Embed Insertion
    const videoUrlInput = document.getElementById('postVideoUrl');
    const insertVideoBtn = document.getElementById('btnInsertPostVideo');
    const handleInsertPostVideo = () => {
      if (!videoUrlInput) return;
      const rawUrl = (videoUrlInput.value || '').trim();
      if (!rawUrl) {
        setVideoStatus('YouTube 영상 공유 링크를 입력해 주세요.', 'error');
        videoUrlInput.focus();
        return;
      }
      const embedUrl = extractYouTubeEmbedUrl(rawUrl);
      if (!embedUrl) {
        const msg = '유효한 YouTube 링크가 아닙니다. (youtu.be, youtube.com/watch, shorts, live 지원)';
        setVideoStatus(msg, 'error');
        window.AdminUI.showToast(msg, 'warning');
        return;
      }
      const titleFallback = (document.getElementById('postTitle')?.value || '').trim() || 'YouTube 동영상 플레이어';
      const safeTitle = window.AdminUI ? window.AdminUI.escapeHtml(titleFallback) : titleFallback.replace(/"/g, '&quot;');
      const safeSrc = window.AdminUI ? window.AdminUI.escapeHtml(embedUrl) : embedUrl.replace(/"/g, '&quot;');
      const currentBody = getTiptapContent();
      const baseBody = currentBody === '<p></p>' ? '' : currentBody.trim();
      const videoSnippet = `<figure>\n  <iframe src="${safeSrc}" title="${safeTitle}" loading="lazy" allow="${YOUTUBE_IFRAME_ALLOW}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>\n</figure>`;
      setTiptapContent(baseBody ? `${baseBody}\n\n${videoSnippet}` : videoSnippet);
      scheduleDraftSave();

      videoUrlInput.value = '';
      setVideoStatus('YouTube 영상 플레이어가 본문에 삽입되었습니다.', 'success');
      window.AdminUI.showToast('YouTube 영상이 본문에 삽입되었습니다.', 'success');
    };

    if (insertVideoBtn) {
      insertVideoBtn.addEventListener('click', handleInsertPostVideo);
    }
    if (videoUrlInput) {
      videoUrlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleInsertPostVideo();
        }
      });
    }

    if (typeFilter) {
      typeFilter.addEventListener('change', () => {
        state.currentPostType = typeFilter.value || 'all';
        loadPostList({ page: 1 });
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        if (postSearchDebounceTimer) clearTimeout(postSearchDebounceTimer);
        postSearchDebounceTimer = setTimeout(() => {
          postSearchDebounceTimer = null;
          loadPostList({ page: 1 });
        }, 300);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (postSearchDebounceTimer) {
          clearTimeout(postSearchDebounceTimer);
          postSearchDebounceTimer = null;
        }
        if (searchInput) searchInput.value = '';
        if (typeFilter) typeFilter.value = 'all';
        state.currentPostType = 'all';
        loadPostList({ page: 1 });
      });
    }

    document.getElementById('postForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isBodyImageUploading) {
        window.AdminUI.showToast('본문 이미지 업로드가 완료될 때까지 잠시만 기다려 주세요.', 'warning');
        return;
      }

      const isEdit = Boolean(document.getElementById('postId').value);
      const endpoint = isEdit ? '/api/update-post' : '/api/write-post';

      const title = document.getElementById('postTitle').value.trim();
      let content = getTiptapContent();
      const autoClean = Boolean(document.getElementById('postAutoCleanOnSave')?.checked);
      if (autoClean && content) {
        content = cleanAiPastedHtml(content, title);
        setTiptapContent(content);
      }

      if (!title) {
        window.AdminUI.showToast('제목을 입력하세요.', 'warning');
        return;
      }
      if (!content || content === '<p></p>') {
        window.AdminUI.showToast('본문 내용을 입력하세요.', 'warning');
        return;
      }

      const formData = new FormData();
      if (isEdit) formData.append('id', document.getElementById('postId').value);
      formData.append('type', document.getElementById('postType').value);
      formData.append('title', title);
      formData.append('content', content);

      const postDateVal = (document.getElementById('postDate')?.value || '').trim();
      if (postDateVal) {
        formData.append('created_at', postDateVal);
      }

      if (document.getElementById('postType').value === 'notice') {
        const isPinned = Boolean(document.getElementById('postIsPinned')?.checked);
        const expiresVal = (document.getElementById('postExpiresAt')?.value || '').trim();
        formData.append('is_pinned', isPinned ? '1' : '0');
        if (expiresVal) {
          formData.append('expires_at', expiresVal);
        }
      }

      const rawSelectedFile = document.getElementById('postImage').files[0];
      if (rawSelectedFile) {
        if (!processedUploadFile) {
          try {
            const result = await stripExifAndEncodeWebp(rawSelectedFile);
            processedUploadFile = result.file;
          } catch (err) {
            const msg = err?.message || '이미지 EXIF 제거 및 WebP 변환에 실패해 업로드를 중단했습니다.';
            setImageStatus(msg, 'error');
            window.AdminUI.showToast(msg, 'error');
            return;
          }
        }
        formData.append('image', processedUploadFile, processedUploadFile.name);
      }

      try {
        const result = await window.AdminApi.api.post(endpoint, formData, { isFormData: true });
        if (result && result.success !== false) {
          clearProcessedImage();
          clearSavedDraft();
          window.AdminUI.showToast(isEdit ? '게시글이 수정되었습니다.' : '게시글이 등록되었습니다.', 'success');
          window.hidePostEditor();
          loadPostList({ page: isEdit ? (state.postPage || 1) : 1 });
        } else {
          window.AdminUI.showToast(result?.message || result?.error || '저장 중 오류가 발생했습니다.', 'error');
        }
      } catch (err) {
        window.AdminUI.showToast(err.message || '통신 실패', 'error');
      }
    });
  }

  function initPostManager() {
    initTiptapEditor();
    bindPostEvents();
    const postTypeSelect = document.getElementById('postType');
    if (postTypeSelect) {
      postTypeSelect.addEventListener('change', syncNoticeOptionsVisibility);
      syncNoticeOptionsVisibility();
    }
  }

  window.PostManager = {
    state,
    renderPostList,
    loadPostList,
    editPost,
    deletePost,
    previewPost,
    getTiptapContent,
    setTiptapContent,
    clearTiptapContent,
    clearProcessedImage,
    stripExifAndEncodeWebp,
    cleanAiPastedHtml,
    sanitizeEditorialHtml,
    renderSanitizedEditorialHtml,
    prepareNewPostForm,
    checkPostDraftBanner,
    hidePostDraftBanner,
    clearSavedDraft,
    init: initPostManager
  };

  window.loadPostList = loadPostList;
  window.editPost = editPost;
  window.deletePost = deletePost;
  window.previewPost = previewPost;
})();
