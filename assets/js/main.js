(function () {
  'use strict';

  const PREVIEW_THEME_KEY = 'kwave-admin-preview-theme';

  const listState = window.AdminState || (window.AdminState = {
    posts: [],
    programs: [],
    postVisibleCount: 12,
    programVisibleCount: 12,
    currentPostType: 'all'
  });

  function hasSessionCookie() {
    return document.cookie.split(';').some((cookie) => cookie.trim().startsWith('admin_session=active'));
  }

  function getAccessToken() {
    const stored = sessionStorage.getItem('adminAccessToken') || '';
    if (stored) return stored;
    return hasSessionCookie() ? 'cookie-based-session' : '';
  }

  function getRefreshToken() {
    return sessionStorage.getItem('adminRefreshToken') || '';
  }

  function setAuthTokens({ accessToken, refreshToken }) {
    document.cookie = 'admin_session=active; Path=/; SameSite=Lax; max-age=900';
    if (accessToken) sessionStorage.setItem('adminAccessToken', accessToken);
    if (refreshToken) sessionStorage.setItem('adminRefreshToken', refreshToken);
    if (window.AdminApi && window.AdminApi.api) {
      window.AdminApi.api.setAccessToken(accessToken || sessionStorage.getItem('adminAccessToken') || '');
      window.AdminApi.api.setRefreshToken(refreshToken || getRefreshToken());
    }
  }

  function clearAuthTokens() {
    sessionStorage.removeItem('adminAccessToken');
    sessionStorage.removeItem('adminRefreshToken');
    document.cookie = 'admin_session=; Path=/; SameSite=Lax; Max-Age=0';
    if (window.AdminApi && window.AdminApi.api) {
      window.AdminApi.api.clearTokens();
    }
  }

  const loginOverlay = document.getElementById('loginOverlay');
  const loginForm = document.getElementById('loginForm');
  const adminWorkspace = document.getElementById('adminWorkspace');

  function showAdminWorkspace() {
    if (adminWorkspace) {
      adminWorkspace.classList.remove('hidden');
    }
  }

  function hideAdminWorkspace() {
    if (adminWorkspace) {
      adminWorkspace.classList.add('hidden');
    }
  }

  function showLoginOverlay() {
    hideAdminWorkspace();
    if (!loginOverlay) return;
    loginOverlay.style.display = 'flex';
    const passwordInput = document.getElementById('loginPassword');
    if (passwordInput) {
      passwordInput.value = '';
      setTimeout(() => passwordInput.focus(), 50);
    }
  }

  function hideLoginOverlay() {
    if (!loginOverlay) return;
    loginOverlay.style.display = 'none';
  }

  function switchTab(tabName) {
    const validTabs = ['posts', 'programs', 'official', 'k-alliance'];
    if (!validTabs.includes(tabName)) {
      tabName = 'posts';
    }

    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      const target = btn.dataset.tab || btn.getAttribute('data-tab');
      btn.classList.toggle('active', target === tabName);
    });

    validTabs.forEach((t) => {
      const tabEl = document.getElementById(`tab-${t}`);
      if (tabEl) {
        if (t === tabName) {
          tabEl.classList.add('active');
          tabEl.classList.remove('hidden');
          tabEl.style.display = 'block';
        } else {
          tabEl.classList.remove('active');
          tabEl.classList.add('hidden');
          tabEl.style.display = 'none';
        }
      }
    });

    if (adminWorkspace && adminWorkspace.classList.contains('hidden')) {
      return;
    }

    try {
      if (tabName === 'posts') {
        if (typeof window.loadPostList === 'function') window.loadPostList();
        else if (window.PostManager?.loadPostList) window.PostManager.loadPostList();
      } else if (tabName === 'programs') {
        if (typeof window.loadProgramList === 'function') window.loadProgramList();
        else if (window.ProgramManager?.loadProgramList) window.ProgramManager.loadProgramList();
      } else if (tabName === 'official') {
        if (typeof window.loadOfficialList === 'function') {
          window.loadOfficialList();
        } else if (window.OfficialManager?.loadOfficialList) {
          window.OfficialManager.loadOfficialList();
        }
      } else if (tabName === 'k-alliance') {
        if (window.KAllianceManager?.loadList) {
          window.KAllianceManager.loadList();
        }
      }
    } catch (err) {
      console.error('Error during tab switch to ' + tabName, err);
    }
  }

  function showPostEditor(options = {}) {
    const listView = document.getElementById('postListView');
    const editorView = document.getElementById('postEditorView');
    if (listView) listView.classList.remove('active');
    if (editorView) editorView.classList.add('active');

    const isEditing = Boolean(document.getElementById('postId')?.value);
    if (!isEditing && !options.preserveFields && window.PostManager?.prepareNewPostForm) {
      window.PostManager.prepareNewPostForm();
    } else if (window.PostManager?.checkPostDraftBanner) {
      window.PostManager.checkPostDraftBanner();
    }
  }

  function hidePostEditor() {
    const form = document.getElementById('postForm');
    if (form) form.reset();
    const idInput = document.getElementById('postId');
    if (idInput) idInput.value = '';
    const preview = document.getElementById('preview-img');
    if (preview) {
      preview.src = '';
      preview.style.display = 'none';
      preview.classList.add('hidden');
    }
    const fileInput = document.getElementById('postImage');
    if (fileInput) fileInput.value = '';
    const bodyFileInput = document.getElementById('postBodyImage');
    if (bodyFileInput) bodyFileInput.value = '';
    if (window.PostManager && window.PostManager.clearProcessedImage) {
      window.PostManager.clearProcessedImage();
    }
    if (window.PostManager && window.PostManager.setTiptapContent) {
      window.PostManager.setTiptapContent('');
    }
    if (window.PostManager && window.PostManager.hidePostDraftBanner) {
      window.PostManager.hidePostDraftBanner();
    }
    const autoCleanChk = document.getElementById('postAutoCleanOnSave');
    if (autoCleanChk) autoCleanChk.checked = true;
    const title = document.getElementById('postFormTitle');
    if (title) title.textContent = '새 글 작성';
    const listView = document.getElementById('postListView');
    const editorView = document.getElementById('postEditorView');
    if (editorView) editorView.classList.remove('active');
    if (listView) listView.classList.add('active');
  }

  function showProgramEditor() {
    const listView = document.getElementById('programListView');
    const editorView = document.getElementById('programEditorView');
    if (listView) listView.classList.remove('active');
    if (editorView) editorView.classList.add('active');
  }

  function hideProgramEditor() {
    if (window.ProgramManager && typeof window.ProgramManager.hideProgramEditor === 'function') {
      window.ProgramManager.hideProgramEditor();
      return;
    }
    const form = document.getElementById('programForm');
    if (form) form.reset();
    const idInput = document.getElementById('programId');
    if (idInput) idInput.value = '';
    const title = document.getElementById('programFormTitle');
    if (title) title.textContent = '새 프로그램 등록';
    const listView = document.getElementById('programListView');
    const editorView = document.getElementById('programEditorView');
    if (editorView) editorView.classList.remove('active');
    if (listView) listView.classList.add('active');
  }

  function showToast(message, type = 'error', duration = 4000) {
    if (!message) return;
    if (window.AdminUI && window.AdminUI.showToast) {
      window.AdminUI.showToast(message, type, duration);
    } else if (window.AdminApi && window.AdminApi.toast) {
      window.AdminApi.toast.show(message, type, duration);
    }
  }

  function bindStaticActions() {
    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('.nav-tab-btn');
      if (tabBtn && tabBtn.dataset.tab) {
        switchTab(tabBtn.dataset.tab);
        return;
      }

      const showOfficial = e.target.closest('[data-action="show-official-editor"]');
      if (showOfficial) {
        if (window.OfficialManager?.showOfficialEditor) window.OfficialManager.showOfficialEditor();
        return;
      }

      const hideOfficial = e.target.closest('[data-action="hide-official-editor"]');
      if (hideOfficial) {
        if (window.OfficialManager?.hideOfficialEditor) window.OfficialManager.hideOfficialEditor();
        return;
      }
    });

    document.querySelectorAll('[data-action="show-post-editor"]').forEach((button) => {
      button.addEventListener('click', () => {
        hidePostEditor();
        showPostEditor();
      });
    });
    document.querySelectorAll('[data-action="hide-post-editor"]').forEach((button) => {
      button.addEventListener('click', hidePostEditor);
    });
    document.querySelectorAll('[data-action="show-program-editor"]').forEach((button) => {
      button.addEventListener('click', showProgramEditor);
    });
    document.querySelectorAll('[data-action="hide-program-editor"]').forEach((button) => {
      button.addEventListener('click', hideProgramEditor);
    });
  }

  function initLoginFlow() {
    if (!loginForm) return;

    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value.trim();

      if (!password) {
        showToast('비밀번호를 입력하세요.', 'warning');
        return;
      }

      clearAuthTokens();

      try {
        const response = await window.AdminApi.api.post('/api/login', {
          email,
          password
        }, {
          skipAuth: true,
          headers: { 'Content-Type': 'application/json' }
        });

        const payload = response && response.data ? response.data : response;
        if (!payload?.accessToken) {
          throw new Error('로그인 토큰을 받지 못했습니다.');
        }

        setAuthTokens(payload);
        hideLoginOverlay();
        showAdminWorkspace();
        switchTab('posts');
        showToast('로그인되었습니다.', 'success');
      } catch (error) {
        clearAuthTokens();
        showLoginOverlay();
        showToast(error.message || '로그인에 실패했습니다.', 'error');
      }
    });

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await fetch('/api/logout', {
            method: 'POST',
            credentials: 'same-origin'
          });
        } catch (_) {}
        clearAuthTokens();
        showLoginOverlay();
      });
    }
  }

  function applyPreviewTheme(theme) {
    const modal = document.getElementById('previewModal');
    const lightBtn = document.getElementById('previewThemeLightBtn');
    const darkBtn = document.getElementById('previewThemeDarkBtn');
    const nextTheme = theme === 'dark' ? 'dark' : 'light';

    if (modal) {
      modal.setAttribute('data-preview-theme', nextTheme);
    }
    if (lightBtn) lightBtn.classList.toggle('is-active', nextTheme === 'light');
    if (darkBtn) darkBtn.classList.toggle('is-active', nextTheme === 'dark');

    try {
      localStorage.setItem(PREVIEW_THEME_KEY, nextTheme);
    } catch (_) {}
  }

  function setPreviewModalPostActions(postId) {
    const openLink = document.getElementById('modalOpenPublicLink');
    const quickEditBtn = document.getElementById('modalQuickEditBtn');
    const modal = document.getElementById('previewModal');

    if (postId && /^\d+$/.test(String(postId))) {
      if (openLink) {
        openLink.href = `/blog/${encodeURIComponent(postId)}`;
        openLink.classList.remove('hidden');
      }
      if (quickEditBtn) {
        quickEditBtn.dataset.postId = String(postId);
        quickEditBtn.classList.remove('hidden');
      }
    } else {
      if (openLink) {
        openLink.href = '/blog/';
        openLink.classList.add('hidden');
      }
      if (quickEditBtn) {
        delete quickEditBtn.dataset.postId;
        quickEditBtn.classList.add('hidden');
      }
      if (modal && !postId) {
        // Keep user's chosen preview theme for post drafts & programs
      }
    }
  }

  function closePreviewModal() {
    const modal = document.getElementById('previewModal');
    if (modal) {
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }
  }

  function initModalPreview() {
    const modal = document.getElementById('previewModal');
    const closeBtn = document.getElementById('modalCloseBtn');
    const previewBtn = document.getElementById('formPreviewBtn');
    const lightBtn = document.getElementById('previewThemeLightBtn');
    const darkBtn = document.getElementById('previewThemeDarkBtn');
    const quickEditBtn = document.getElementById('modalQuickEditBtn');

    try {
      const savedTheme = localStorage.getItem(PREVIEW_THEME_KEY);
      applyPreviewTheme(savedTheme === 'dark' ? 'dark' : 'light');
    } catch (_) {
      applyPreviewTheme('light');
    }

    if (lightBtn) lightBtn.addEventListener('click', () => applyPreviewTheme('light'));
    if (darkBtn) darkBtn.addEventListener('click', () => applyPreviewTheme('dark'));

    if (quickEditBtn) {
      quickEditBtn.addEventListener('click', () => {
        const targetId = quickEditBtn.dataset.postId;
        closePreviewModal();
        if (targetId && typeof window.editPost === 'function') {
          window.editPost(Number(targetId));
        }
      });
    }

    if (closeBtn) {
      closeBtn.onclick = closePreviewModal;
    }

    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closePreviewModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
        closePreviewModal();
      }
    });

    if (previewBtn) {
      previewBtn.addEventListener('click', () => {
        const type = document.getElementById('postType').value;
        const title = document.getElementById('postTitle').value || '(제목 없음)';
        const dateVal = document.getElementById('postDate')?.value || '';
        const rawContent = window.PostManager?.getTiptapContent
          ? window.PostManager.getTiptapContent()
          : (document.getElementById('postContent').value || '');

        const sanitizedHtml = window.PostManager?.renderSanitizedEditorialHtml
          ? window.PostManager.renderSanitizedEditorialHtml(rawContent)
          : rawContent;

        const modalTypeChip = document.getElementById('modalTypeChip');
        const modalTitle = document.getElementById('modalTitle');
        const modalDate = document.getElementById('modalDate');
        const modalContent = document.getElementById('modalContent');
        const modalImg = document.getElementById('modalImg');

        const typeLabels = { news: '인도네시아 소식', report: '주간 리포트', notice: '공지사항' };
        const typeClasses = { news: 'type-news', report: 'type-report', notice: 'type-notice' };
        if (modalTypeChip) {
          modalTypeChip.textContent = typeLabels[type] || '인도네시아 소식';
          modalTypeChip.className = `type-chip ${typeClasses[type] || 'type-news'} px-2.5 py-0.5 text-xs font-semibold rounded-full`;
        }
        if (modalTitle) modalTitle.textContent = title;
        if (modalDate) modalDate.textContent = dateVal ? `${dateVal} (미리보기)` : '미리보기';
        if (modalContent) modalContent.innerHTML = sanitizedHtml;

        const previewImg = document.getElementById('preview-img');
        if (modalImg) {
          if (previewImg && previewImg.src && previewImg.style.display !== 'none' && !previewImg.classList.contains('hidden')) {
            modalImg.src = previewImg.src;
            modalImg.style.display = 'block';
            modalImg.classList.remove('hidden');
          } else {
            modalImg.src = '';
            modalImg.style.display = 'none';
            modalImg.classList.add('hidden');
          }
        }

        const editingId = document.getElementById('postId')?.value || '';
        setPreviewModalPostActions(editingId ? Number(editingId) : null);

        if (modal) {
          modal.style.display = 'flex';
          document.body.style.overflow = 'hidden';
        }
      });
    }
  }

  async function verifyAndRevealSession() {
    const hasAnyCandidate = Boolean(
      sessionStorage.getItem('adminAccessToken') ||
      sessionStorage.getItem('adminRefreshToken') ||
      hasSessionCookie()
    );

    if (!hasAnyCandidate) {
      hideAdminWorkspace();
      showLoginOverlay();
      return;
    }

    hideAdminWorkspace();
    if (window.AdminApi?.api?.refreshSession) {
      const ok = await window.AdminApi.api.refreshSession();
      if (ok) {
        hideLoginOverlay();
        showAdminWorkspace();
        switchTab('posts');
        return;
      }
    }

    clearAuthTokens();
    showLoginOverlay();
  }

  function initCustomDropzones() {
    document.querySelectorAll('[data-dropzone-for]').forEach((zone) => {
      const inputId = zone.getAttribute('data-dropzone-for');
      const input = inputId ? document.getElementById(inputId) : null;
      if (!input) return;

      const nameEl = document.querySelector(`[data-dropzone-filename="${inputId}"]`);
      const clearBtn = document.querySelector(`[data-dropzone-clear="${inputId}"]`);
      const defaultLabel = nameEl ? nameEl.textContent : '선택된 파일 없음';

      const syncFilename = () => {
        const file = input.files && input.files[0];
        if (nameEl) {
          nameEl.textContent = file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : defaultLabel;
        }
        if (clearBtn) {
          clearBtn.classList.toggle('hidden', !file);
        }
      };

      input.addEventListener('change', syncFilename);

      if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
          e.preventDefault();
          input.value = '';
          if (inputId === 'postImage') {
            const preview = document.getElementById('preview-img');
            if (preview) {
              preview.src = '';
              preview.style.display = 'none';
              preview.classList.add('hidden');
            }
          }
          syncFilename();
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }

      ['dragenter', 'dragover'].forEach((evt) => {
        zone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          zone.classList.add('is-dragover');
        });
      });

      ['dragleave', 'drop'].forEach((evt) => {
        zone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          zone.classList.remove('is-dragover');
        });
      });

      zone.addEventListener('drop', (e) => {
        const files = e.dataTransfer && e.dataTransfer.files;
        if (!files || !files.length) return;
        try {
          const dt = new DataTransfer();
          dt.items.add(files[0]);
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (_) {
          syncFilename();
        }
      });
    });

    document.querySelectorAll('[data-trigger-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-trigger-preview');
        const target = targetId ? document.getElementById(targetId) : null;
        if (target) target.click();
      });
    });
  }

  function initAdminShell() {
    hideAdminWorkspace();

    window.addEventListener('admin:require-login', () => {
      clearAuthTokens();
      showLoginOverlay();
    });

    if (window.PostManager && window.PostManager.init) {
      window.PostManager.init();
    }
    if (window.ProgramManager && window.ProgramManager.init) {
      window.ProgramManager.init();
    }
    if (window.OfficialManager && window.OfficialManager.init) {
      window.OfficialManager.init();
    }

    bindStaticActions();
    initCustomDropzones();
    initLoginFlow();
    initModalPreview();
    hidePostEditor();

    verifyAndRevealSession();

    if (typeof window.initBackToTop === 'function') {
      window.initBackToTop();
    } else {
      let btn = document.getElementById('back-to-top-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'back-to-top-btn';
        btn.type = 'button';
        btn.setAttribute('aria-label', '맨 위로 이동');
        btn.className = 'fixed bottom-6 left-6 z-40 w-10 h-10 rounded-full bg-slate-900/50 text-slate-100 border border-slate-700/50 shadow-lg backdrop-blur-sm opacity-0 pointer-events-none transition-all duration-300 hover:bg-slate-800 hover:text-white flex items-center justify-center cursor-pointer';
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>';
        document.body.appendChild(btn);
      }

      const toggleVisibility = () => {
        if (window.scrollY > 300) {
          btn.classList.remove('opacity-0', 'pointer-events-none');
          btn.classList.add('opacity-100', 'pointer-events-auto');
        } else {
          btn.classList.remove('opacity-100', 'pointer-events-auto');
          btn.classList.add('opacity-0', 'pointer-events-none');
        }
      };

      window.addEventListener('scroll', toggleVisibility, { passive: true });
      btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      toggleVisibility();
    }
  }

  window.AdminApp = {
    listState,
    getAccessToken,
    getRefreshToken,
    setAuthTokens,
    clearAuthTokens,
    showAdminWorkspace,
    hideAdminWorkspace,
    showLoginOverlay,
    hideLoginOverlay,
    switchTab,
    showPostEditor,
    hidePostEditor,
    showProgramEditor,
    hideProgramEditor,
    applyPreviewTheme,
    setPreviewModalPostActions,
    showToast,
    init: initAdminShell
  };

  window.showPostEditor = showPostEditor;
  window.hidePostEditor = hidePostEditor;
  window.showProgramEditor = showProgramEditor;
  window.hideProgramEditor = hideProgramEditor;
  window.switchTab = switchTab;
  window.setPreviewModalPostActions = setPreviewModalPostActions;

  initAdminShell();
})();
