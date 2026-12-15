(function () {
  'use strict';

  function showToast(message, type = 'error', duration = 4000) {
    if (!message) return;
    if (window.AdminApi && window.AdminApi.toast) {
      window.AdminApi.toast.show(message, type, duration);
      return;
    }
    console.warn(message);
  }

  function escapeHtml(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function parseSearchTokens(searchText) {
    const raw = String(searchText || '').trim();
    if (!raw) return { keywords: [], dateTerms: [], statuses: [], types: [] };

    const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);
    const keywords = [];
    const dateTerms = [];
    const statuses = [];
    const types = [];

    tokens.forEach((token) => {
      if (token.startsWith('status:')) {
        statuses.push(token.replace(/^status:/, ''));
      } else if (token.startsWith('type:')) {
        types.push(token.replace(/^type:/, ''));
      } else if (token.startsWith('date:')) {
        dateTerms.push(token.replace(/^date:/, ''));
      } else if (/^\d{4}[-/]\d{2}([-/]\d{2})?$/.test(token)) {
        dateTerms.push(token.replace(/\//g, '-'));
      } else if (['news', 'report', 'notice', 'recruiting', 'ongoing', 'preparing'].includes(token)) {
        statuses.push(token);
        types.push(token);
      } else {
        keywords.push(token);
      }
    });

    return { keywords, dateTerms, statuses, types };
  }

  function matchSearch(item, searchText) {
    const { keywords, dateTerms, statuses, types } = parseSearchTokens(searchText);
    if (!keywords.length && !dateTerms.length && !statuses.length && !types.length) {
      return true;
    }

    const haystack = [
      item.title || '',
      item.excerpt || '',
      item.content || '',
      item.description || '',
      item.slug || '',
      item.category || '',
      item.status || '',
      item.type || '',
      item.created_at || '',
      item.updated_at || '',
      String(item.id || '')
    ].join(' ').toLowerCase();

    const matchesKeyword = keywords.every((word) => haystack.includes(word));
    const matchesDate = dateTerms.every((datePortion) => {
      const normalized = String(item.created_at || item.date || '').toLowerCase().replace(/\//g, '-');
      return normalized.includes(datePortion);
    });
    const matchesStatus = statuses.every((status) => {
      const target = String(item.status || item.type || '').toLowerCase();
      return target.includes(status);
    });
    const matchesType = types.every((typeValue) => {
      const target = String(item.type || item.status || '').toLowerCase();
      return target.includes(typeValue);
    });

    return matchesKeyword && matchesDate && matchesStatus && matchesType;
  }

  function confirmModal(message, { title = '확인', confirmText = '확인', cancelText = '취소', danger = false } = {}) {
    return new Promise((resolve) => {
      try {
        const dialog = document.createElement('dialog');
        dialog.id = 'adminConfirmDialog';
        dialog.style.cssText = 'border:1px solid #e2e8f0;border-radius:1rem;box-shadow:0 25px 50px -12px rgba(15,23,42,0.28);max-width:380px;width:calc(100% - 2rem);padding:1.5rem;background:#ffffff;color:#1e293b;margin:auto;font-family:inherit;';

        dialog.innerHTML = `
          <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.75rem;">
            <span style="font-size:1.15rem;" aria-hidden="true">${danger ? '⚠️' : '❓'}</span>
            <h3 style="margin:0;font-size:1rem;font-weight:700;color:#0f172a;line-height:1.4;">${escapeHtml(title)}</h3>
          </div>
          <p style="margin:0 0 1.25rem 0;font-size:0.875rem;color:#475569;line-height:1.6;white-space:pre-line;">${escapeHtml(message)}</p>
          <div style="display:flex;align-items:center;justify-content:flex-end;gap:0.5rem;">
            <button type="button" class="btn-cancel" style="display:inline-flex;align-items:center;justify-content:center;padding:0.5rem 0.85rem;border-radius:0.5rem;font-size:0.75rem;font-weight:600;color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;cursor:pointer;min-height:unset;box-shadow:none;">${escapeHtml(cancelText)}</button>
            <button type="button" class="btn-confirm" style="display:inline-flex;align-items:center;justify-content:center;padding:0.5rem 1rem;border-radius:0.5rem;font-size:0.75rem;font-weight:600;color:#ffffff;background:${danger ? '#e11d48' : '#0f172a'};border:none;cursor:pointer;min-height:unset;box-shadow:none;">${escapeHtml(confirmText)}</button>
          </div>
        `;

        document.body.appendChild(dialog);

        let resolved = false;
        const cleanup = (result) => {
          if (resolved) return;
          resolved = true;
          try {
            if (dialog.open && typeof dialog.close === 'function') dialog.close();
          } catch (_) {}
          dialog.remove();
          resolve(result);
        };

        const cancelBtn = dialog.querySelector('.btn-cancel');
        const confirmBtn = dialog.querySelector('.btn-confirm');

        if (cancelBtn) cancelBtn.addEventListener('click', (e) => { e.preventDefault(); cleanup(false); });
        if (confirmBtn) confirmBtn.addEventListener('click', (e) => { e.preventDefault(); cleanup(true); });
        dialog.addEventListener('cancel', (e) => { e.preventDefault(); cleanup(false); });
        dialog.addEventListener('click', (e) => {
          if (e.target === dialog) cleanup(false);
        });

        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
          if (confirmBtn) confirmBtn.focus();
        } else {
          dialog.setAttribute('open', '');
        }
      } catch (err) {
        console.error('confirmModal error, fallback to confirm:', err);
        resolve(window.confirm(message));
      }
    });
  }

  window.AdminUI = {
    showToast,
    escapeHtml,
    parseSearchTokens,
    matchSearch,
    confirm: confirmModal
  };
})();

// uiHelper.js 또는 api.js 상단/하단
window.unwrapItems = function(response) {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  if (Array.isArray(response.posts)) return response.posts;
  if (response.data && Array.isArray(response.data)) return response.data;
  if (response.data && Array.isArray(response.data.posts)) return response.data.posts;
  if (response.items && Array.isArray(response.items)) return response.items;
  return [];
};