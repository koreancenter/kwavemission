(function () {
  'use strict';

  var STORAGE_KEY = 'kwave-theme';
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getStoredScheme() {
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      return (stored === 'dark' || stored === 'light') ? stored : null;
    } catch (_) {
      return null;
    }
  }

  function getSystemScheme() {
    return (darkQuery && darkQuery.matches) ? 'dark' : 'light';
  }

  function getEffectiveScheme() {
    return getStoredScheme() || getSystemScheme();
  }

  function applyScheme(scheme) {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (scheme === 'dark' || scheme === 'light') {
      if (meta) meta.content = scheme;
      document.documentElement.dataset.theme = scheme;
    } else {
      if (meta) meta.content = 'light dark';
      delete document.documentElement.dataset.theme;
    }
  }

  function persistScheme(scheme) {
    try {
      if (scheme === 'dark' || scheme === 'light') {
        localStorage.setItem(STORAGE_KEY, scheme);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {
      // Storage blocked: scheme still applies in-memory for current document
    }
  }

  function toggleTheme() {
    var current = getEffectiveScheme();
    var target = current === 'dark' ? 'light' : 'dark';
    var system = getSystemScheme();

    if (target === system) {
      persistScheme(null);
      applyScheme(null);
    } else {
      persistScheme(target);
      applyScheme(target);
    }
  }

  function showEditorialToast(message) {
    if (!message) return;
    var toast = document.getElementById('editorial-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'editorial-toast';
      toast.className = 'editorial-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(showEditorialToast._timer);
    showEditorialToast._timer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2200);
  }

  async function copyText(text, successMessage) {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch (_) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (__) {}
      document.body.removeChild(ta);
    }
    showEditorialToast(successMessage || '클립보드에 복사되었습니다.');
  }

  function initThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', toggleTheme);
    }

    window.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEY) {
        applyScheme(getStoredScheme());
      }
    });
  }

  function initMobileMenu() {
    var toggle = document.getElementById('menu-toggle');
    var menu = document.getElementById('mobile-menu');
    var iconOpen = document.getElementById('menu-icon-open');
    var iconClose = document.getElementById('menu-icon-close');
    if (!toggle || !menu) return;

    function setOpen(open) {
      menu.classList.toggle('hidden', !open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
      if (iconOpen) iconOpen.classList.toggle('hidden', open);
      if (iconClose) iconClose.classList.toggle('hidden', !open);
    }

    toggle.addEventListener('click', function () {
      setOpen(menu.classList.contains('hidden'));
    });

    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !menu.classList.contains('hidden')) {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  function initScrollProgress() {
    var bar = document.getElementById('scroll-progress-bar');
    if (!bar) return;

    var rafId = null;
    function update() {
      rafId = null;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var progress = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
      bar.style.transform = 'scaleX(' + progress + ')';
    }

    function onScroll() {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(update);
      }
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function initCopyTriggers() {
    document.addEventListener('click', function (event) {
      var trigger = event.target.closest('[data-copy-text]');
      if (!trigger) return;
      var value = trigger.getAttribute('data-copy-text');
      var feedback = trigger.getAttribute('data-copy-message') || '클립보드에 복사되었습니다.';
      copyText(value, feedback);
    });
  }

  function hydrateSeasonEditionLabels() {
    var labels = {
      spring: 'SPRING EDITION',
      summer: 'SUMMER EDITION',
      autumn: 'AUTUMN EDITION',
      winter: 'WINTER EDITION'
    };
    var season = document.documentElement.dataset.season || 'winter';
    var edition = labels[season] || 'WINTER EDITION';
    var year = new Date().getFullYear();

    document.querySelectorAll('[data-season-edition]').forEach(function (el) {
      var prefix = el.getAttribute('data-season-prefix') || 'K-WAVE JOURNAL';
      el.textContent = prefix + ' · ' + year + ' ' + edition;
    });
  }

  function init() {
    hydrateSeasonEditionLabels();
    initThemeToggle();
    initMobileMenu();
    initScrollProgress();
    initCopyTriggers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.KWaveTheme = {
    toggle: toggleTheme,
    getEffectiveScheme: getEffectiveScheme,
    copyText: copyText,
    showToast: showEditorialToast
  };
  window.showShareToast = showEditorialToast;
})();
