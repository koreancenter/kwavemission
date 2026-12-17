(function () {
  'use strict';

  const state = window.AdminState || (window.AdminState = {
    posts: [],
    programs: [],
    postVisibleCount: 12,
    programVisibleCount: 12,
    currentPostType: 'all',
    currentProgCategory: 'all'
  });

  function unwrapItems(payload) {
    if (Array.isArray(payload)) return payload;
    return payload && Array.isArray(payload.data) ? payload.data : [];
  }

  function stripHtmlTags(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent || "";
  }

  function getStatusLabel(status) {
    switch (status) {
      case 'recruiting': return '<span class="type-chip type-news">모집중</span>';
      case 'ongoing': return '<span class="type-chip type-notice">진행중</span>';
      case 'preparing': return '<span class="type-chip" style="border-color:#cbd5e1; background:#f8fafc; color:#64748b;">준비중</span>';
      default: return `<span class="type-chip">${window.AdminUI.escapeHtml(status || '')}</span>`;
    }
  }

  function previewProgram(id) {
    const program = state.programs.find(p => Number(p.id) === Number(id));
    if (!program) return;

    const modal = document.getElementById('previewModal');
    const modalTypeChip = document.getElementById('modalTypeChip');
    const modalTitle = document.getElementById('modalTitle');
    const modalDate = document.getElementById('modalDate');
    const modalContent = document.getElementById('modalContent');
    const modalImg = document.getElementById('modalImg');

    if (modalTypeChip) {
      modalTypeChip.textContent = program.category || '프로그램';
      modalTypeChip.className = 'type-chip type-news px-2.5 py-0.5 text-xs font-semibold rounded-full';
    }
    if (modalTitle) modalTitle.textContent = `${program.icon || '🎓'} ${program.title || '(제목 없음)'}`;
    if (modalDate) modalDate.textContent = `슬러그: /programs/${program.slug || 'program'}`;

    let htmlContent = program.description || '(설명 내용 없음)';
    if (window.PostManager && typeof window.PostManager.renderSanitizedEditorialHtml === 'function') {
      htmlContent = window.PostManager.renderSanitizedEditorialHtml(program.description || '');
    } else {
      const hasHtml = htmlContent.trim().startsWith('<') || /<(?:div|span|table|tbody|thead|tr|th|td|p|h[1-6]|ul|ol|li|section|article|header|footer|style|iframe|svg|!--|img|b|strong|i|em|a)\b/i.test(htmlContent);
      if (!htmlContent.trim().startsWith('<') && !hasHtml && window.marked && typeof window.marked.parse === 'function') {
        htmlContent = window.marked.parse(htmlContent);
      }
    }
    if (modalContent) modalContent.innerHTML = htmlContent;
    if (typeof window.setPreviewModalPostActions === 'function') {
      window.setPreviewModalPostActions(null);
    }

    if (modalImg) {
      modalImg.src = '';
      modalImg.style.display = 'none';
      modalImg.classList.add('hidden');
    }

    if (modal) {
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }
  }

  function previewCurrentProgramForm() {
    const title = (document.getElementById('programTitle')?.value || '').trim() || '(제목 없음)';
    const category = (document.getElementById('programCategory')?.value || '').trim() || '프로그램';
    const icon = (document.getElementById('programIcon')?.value || '🎓').trim();
    const slug = (document.getElementById('programSlug')?.value || '').trim() || 'program';
    const status = document.getElementById('programStatus')?.value || 'ongoing';

    let statusText = '진행중';
    if (status === 'recruiting') statusText = '모집중';
    else if (status === 'preparing') statusText = '준비중';

    const rawContent = getProgramTiptapContent();
    let htmlContent = (rawContent === '<p></p>' || !rawContent) ? '<p>(설명 내용 없음)</p>' : rawContent;
    if (window.PostManager && typeof window.PostManager.renderSanitizedEditorialHtml === 'function') {
      htmlContent = window.PostManager.renderSanitizedEditorialHtml(rawContent || '');
    } else {
      const hasHtml = htmlContent.trim().startsWith('<') || /<(?:div|span|table|tbody|thead|tr|th|td|p|h[1-6]|ul|ol|li|section|article|header|footer|style|iframe|svg|!--|img|b|strong|i|em|a)\b/i.test(htmlContent);
      if (!htmlContent.trim().startsWith('<') && !hasHtml && window.marked && typeof window.marked.parse === 'function') {
        htmlContent = window.marked.parse(htmlContent);
      }
    }

    const modal = document.getElementById('previewModal');
    const modalTypeChip = document.getElementById('modalTypeChip');
    const modalTitle = document.getElementById('modalTitle');
    const modalDate = document.getElementById('modalDate');
    const modalContent = document.getElementById('modalContent');
    const modalImg = document.getElementById('modalImg');

    if (modalTypeChip) {
      modalTypeChip.textContent = category;
      modalTypeChip.className = 'type-chip type-news px-2.5 py-0.5 text-xs font-semibold rounded-full';
    }
    if (modalTitle) modalTitle.textContent = `${icon} ${title}`;
    if (modalDate) modalDate.textContent = `슬러그: /programs/${slug} • 상태: ${statusText} (미리보기)`;
    if (modalContent) modalContent.innerHTML = htmlContent;
    if (typeof window.setPreviewModalPostActions === 'function') {
      window.setPreviewModalPostActions(null);
    }

    if (modalImg) {
      modalImg.src = '';
      modalImg.style.display = 'none';
      modalImg.classList.add('hidden');
    }

    if (modal) {
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }
  }

  function getSelectedProgramIds() {
    const checkboxes = document.querySelectorAll('.program-select-chk:checked');
    return Array.from(checkboxes).map(chk => Number(chk.dataset.id));
  }

  function updateProgramBatchBar() {
    const selectedIds = getSelectedProgramIds();
    const batchBar = document.getElementById('programBatchBar');
    const countText = document.getElementById('selectedProgramCountText');
    const selectAllChk = document.getElementById('selectAllPrograms');

    if (batchBar) {
      if (selectedIds.length > 0) {
        batchBar.classList.remove('hidden');
        if (countText) countText.textContent = `${selectedIds.length}개 항목 선택됨`;
      } else {
        batchBar.classList.add('hidden');
      }
    }

    if (selectAllChk) {
      const allCheckboxes = document.querySelectorAll('.program-select-chk');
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

  function renderProgramList() {
    const tbody = document.getElementById('programTableBody');
    const filteredPrograms = getFilteredPrograms();
    const visiblePrograms = filteredPrograms.slice(0, state.programVisibleCount);
    const meta = document.getElementById('programListMeta');

    if (meta) meta.textContent = `${filteredPrograms.length}개 항목`;
    const headerBadge = document.getElementById('programHeaderBadge');
    if (headerBadge) headerBadge.textContent = `${filteredPrograms.length}개`;
    const loadMoreBtn = document.getElementById('programLoadMoreBtn');
    if (loadMoreBtn) loadMoreBtn.disabled = visiblePrograms.length >= filteredPrograms.length;

    if (!filteredPrograms.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="p-8 text-center text-slate-400">검색 조건에 맞는 프로그램이 없습니다.</td></tr>';
      updateProgramBatchBar();
      return;
    }

    tbody.innerHTML = visiblePrograms.map((program) => {
      const plainExcerpt = stripHtmlTags(program.description || '').substring(0, 75);
      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50/70 transition-colors group">
          <td class="p-3 text-center">
            <input type="checkbox" class="program-select-chk w-4 h-4 rounded text-slate-900 focus:ring-slate-800 cursor-pointer" data-id="${program.id}">
          </td>
          <td class="p-3 text-center text-slate-400 font-mono text-xs truncate">${program.id}</td>
          <td class="p-3 text-center text-lg">${program.icon || '🎓'}</td>
          <td class="p-3 font-mono text-xs text-slate-600 truncate"><code class="truncate block max-w-full">${window.AdminUI.escapeHtml(program.slug)}</code></td>
          <td class="p-2.5 text-center"><span class="px-2 py-0.5 text-xs font-semibold rounded-md bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">${window.AdminUI.escapeHtml(program.category || 'DEGREE')}</span></td>
          <td class="p-3 min-w-0">
            <div class="min-w-0">
              <button type="button" onclick="previewProgram(${program.id})" class="table-title-btn truncate" title="${window.AdminUI.escapeHtml(program.title)}">${window.AdminUI.escapeHtml(program.title)}</button>
              <p class="text-xs text-slate-400 font-normal truncate mt-0.5 m-0">${window.AdminUI.escapeHtml(plainExcerpt || '설명 없음')}</p>
            </div>
          </td>
          <td class="p-2.5 text-center whitespace-nowrap">${getStatusLabel(program.status)}</td>
          <td class="p-2.5 text-center">
            <div class="inline-flex items-center justify-center gap-1">
              <button type="button" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 text-xs font-semibold rounded-md border border-slate-300 transition-colors cursor-pointer whitespace-nowrap" onclick="editProgram(${program.id})" title="프로그램 수정">수정</button>
              <button type="button" class="px-2 py-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white text-xs font-semibold rounded-md border border-rose-200 hover:border-rose-600 transition-colors cursor-pointer whitespace-nowrap" onclick="deleteProgram(${program.id})" title="프로그램 삭제">삭제</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Attach row checkbox listeners
    document.querySelectorAll('.program-select-chk').forEach(chk => {
      chk.addEventListener('change', updateProgramBatchBar);
    });

    updateProgramBatchBar();
  }

  function getFilteredPrograms() {
    const searchInput = document.getElementById('programSearchInput');
    const searchText = searchInput ? searchInput.value : '';

    return state.programs.filter((program) => {
      return window.AdminUI.matchSearch(program, searchText);
    });
  }

  async function loadProgramList() {
    try {
      const programs = unwrapItems(await window.AdminApi.api.get('/api/get-programs'));
      state.programs = programs;
      state.programVisibleCount = 12;
      renderProgramList();
    } catch (err) {
      document.getElementById('programTableBody').innerHTML = '<tr><td colspan="7" style="text-align:center; color:red;">불러오기 실패</td></tr>';
      window.AdminUI.showToast(err.message || '프로그램 목록을 불러오지 못했습니다.', 'error');
    }
  }

  let programTiptapInstance = null;
  let isProgramImageUploading = false;

  function setProgramImageStatus(message, tone) {
    const statusEl = document.getElementById('programImageStatus');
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

  function clearProgramImageState() {
    isProgramImageUploading = false;
    const fileInput = document.getElementById('programImage');
    if (fileInput) fileInput.value = '';
    setProgramImageStatus('', 'info');
  }

  /**
   * Fail-closed client-side Canvas WebP re-encoding for program images.
   * Strips all EXIF/GPS/device metadata and resizes to max 1600px at quality 0.85.
   * Throws on any failure — never falls back to uploading raw image bytes.
   */
  async function stripExifAndEncodeWebp(file) {
    if (window.PostManager && typeof window.PostManager.stripExifAndEncodeWebp === 'function') {
      return window.PostManager.stripExifAndEncodeWebp(file);
    }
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

      const baseName = String(file.name || 'program-image').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'program-image';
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

  function initProgramTiptapEditor() {
    const container = document.getElementById('programTiptapEditor');
    if (!container || programTiptapInstance) return;

    if (!window.HtmlSourceEditor) {
      document.addEventListener('DOMContentLoaded', initProgramTiptapEditor, { once: true });
      return;
    }

    programTiptapInstance = window.HtmlSourceEditor.create('programTiptapEditor', 'programTiptapToolbar', 'programDescription');
  }

  function hasComplexHtml(html) {
    if (!html || typeof html !== 'string') return false;
    return /<(?:table|thead|tbody|tr|th|td|div|style|section|article|header|footer|iframe|svg|span\s+style|p\s+style|h[1-6]\s+style|!--)/i.test(html);
  }

  function getProgramTiptapContent() {
    const hiddenInput = document.getElementById('programDescription');
    const container = document.getElementById('programTiptapEditor');
    const sourceTextarea = container && container.parentNode ? container.parentNode.querySelector('.blogger-html-source') : null;

    if (sourceTextarea && !sourceTextarea.classList.contains('hidden')) {
      return sourceTextarea.value || '';
    }
    if (hiddenInput && hasComplexHtml(hiddenInput.value)) {
      return hiddenInput.value;
    }
    if (sourceTextarea && hasComplexHtml(sourceTextarea.value)) {
      return sourceTextarea.value;
    }
    if (programTiptapInstance) {
      const html = programTiptapInstance.getHTML();
      if (html && html !== '<p></p>') return html;
    }
    return hiddenInput ? hiddenInput.value || '' : '';
  }

  function setProgramTiptapContent(html) {
    const hiddenInput = document.getElementById('programDescription');
    const container = document.getElementById('programTiptapEditor');
    const sourceTextarea = container && container.parentNode ? container.parentNode.querySelector('.blogger-html-source') : null;
    const safeHtml = html || '';

    if (hiddenInput) hiddenInput.value = safeHtml;
    if (sourceTextarea) sourceTextarea.value = safeHtml;
    if (programTiptapInstance) {
      try {
        programTiptapInstance.commands.setContent(safeHtml);
      } catch (err) {
        console.warn('Tiptap program editor setContent fallback:', err);
      }
    }
  }


  function showProgramEditor() {
    document.getElementById('programListView').classList.remove('active');
    document.getElementById('programEditorView').classList.add('active');
  }

  function hideProgramEditor() {
    document.getElementById('programForm').reset();
    document.getElementById('programId').value = '';
    setProgramTiptapContent('');
    clearProgramImageState();
    document.getElementById('programFormTitle').textContent = '새 프로그램 등록';
    document.getElementById('programEditorView').classList.remove('active');
    document.getElementById('programListView').classList.add('active');
  }

  async function editProgram(id) {
    try {
      let program = await window.AdminApi.api.get(`/api/get-programs?id=${encodeURIComponent(id)}`);
      if (!program || !program.id) {
        const programs = unwrapItems(await window.AdminApi.api.get('/api/get-programs'));
        program = programs.find((item) => Number(item.id) === Number(id));
      }
      if (!program) return;
      document.getElementById('programId').value = program.id;
      document.getElementById('programSlug').value = program.slug || '';
      document.getElementById('programCategory').value = program.category || '';
      document.getElementById('programTitle').value = program.title || '';
      document.getElementById('programIcon').value = program.icon || '🎓';
      document.getElementById('programStatus').value = program.status || 'recruiting';
      document.getElementById('programOrder').value = program.display_order || 0;
      setProgramTiptapContent(program.description || '');
      clearProgramImageState();
      document.getElementById('programFormTitle').textContent = `프로그램 수정 (ID: #${program.id})`;
      showProgramEditor();
    } catch (err) {
      window.AdminUI.showToast(err.message || '프로그램 정보를 불러오지 못했습니다.', 'error');
    }
  }

  async function deleteProgram(id) {
    const confirmed = await safeConfirm(`정말 #${id}번 프로그램을 삭제하시겠습니까?`, {
      title: '프로그램 삭제',
      confirmText: '삭제',
      danger: true
    });
    if (!confirmed) return;

    const formData = new FormData();
    formData.append('id', id);

    try {
      await window.AdminApi.api.post('/api/delete-program', formData, { isFormData: true });
      window.AdminUI.showToast('프로그램이 삭제되었습니다.', 'success');
      loadProgramList();
    } catch (err) {
      window.AdminUI.showToast(err.message || '삭제 처리 중 오류가 발생했습니다.', 'error');
    }
  }

  function bindProgramEvents() {
    const searchInput = document.getElementById('programSearchInput');
    const resetBtn = document.getElementById('programResetBtn');
    const loadMoreBtn = document.getElementById('programLoadMoreBtn');
    const selectAllChk = document.getElementById('selectAllPrograms');
    const btnBatchDelete = document.getElementById('btnBatchDeletePrograms');
    const btnDeselectAll = document.getElementById('btnDeselectAllPrograms');

    if (selectAllChk) {
      selectAllChk.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        document.querySelectorAll('.program-select-chk').forEach(chk => {
          chk.checked = isChecked;
        });
        updateProgramBatchBar();
      });
    }

    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => {
        document.querySelectorAll('.program-select-chk').forEach(chk => chk.checked = false);
        if (selectAllChk) selectAllChk.checked = false;
        updateProgramBatchBar();
      });
    }

    if (btnBatchDelete) {
      btnBatchDelete.addEventListener('click', async () => {
        const selectedIds = getSelectedProgramIds();
        if (!selectedIds.length) {
          window.AdminUI.showToast('삭제할 항목을 먼저 선택해주세요.', 'warning');
          return;
        }

        const confirmed = await safeConfirm(`선택한 ${selectedIds.length}개 프로그램을 영구 삭제하시겠습니까?`, {
          title: '선택 항목 삭제',
          confirmText: '일괄 삭제',
          danger: true
        });
        if (!confirmed) return;

        const formData = new FormData();
        selectedIds.forEach(id => formData.append('ids', id));

        try {
          const res = await window.AdminApi.api.post('/api/delete-program', formData, { isFormData: true });
          const count = res?.count || selectedIds.length;
          window.AdminUI.showToast(`${count}개 프로그램이 성공적으로 삭제되었습니다.`, 'success');
          if (selectAllChk) selectAllChk.checked = false;
          loadProgramList();
        } catch (e) {
          console.error('Batch delete program error:', e);
          window.AdminUI.showToast(e.message || '프로그램 일괄 삭제 중 오류가 발생했습니다.', 'error');
        }
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.programVisibleCount = 12;
        renderProgramList();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        state.programVisibleCount = 12;
        renderProgramList();
      });
    }

    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => {
        const filteredPrograms = getFilteredPrograms();
        state.programVisibleCount = Math.min(state.programVisibleCount + 12, filteredPrograms.length);
        renderProgramList();
      });
    }

    const previewBtn = document.getElementById('programPreviewBtn');
    if (previewBtn) {
      previewBtn.addEventListener('click', previewCurrentProgramForm);
    }

    const programImageInput = document.getElementById('programImage');
    if (programImageInput) {
      programImageInput.addEventListener('change', async (e) => {
        const rawFile = e.target.files && e.target.files[0];
        if (!rawFile) {
          setProgramImageStatus('', 'info');
          return;
        }

        isProgramImageUploading = true;
        setProgramImageStatus('EXIF 제거 및 WebP 최적화 처리 중...', 'info');
        try {
          const encoded = await stripExifAndEncodeWebp(rawFile);
          setProgramImageStatus(`EXIF 제거 완료 (${encoded.width}×${encoded.height} · ${encoded.sizeKb} KB) · R2 업로드 중...`, 'info');

          const uploadForm = new FormData();
          uploadForm.append('image', encoded.file, encoded.file.name);
          const uploaded = await window.AdminApi.api.post('/api/image/upload', uploadForm, { isFormData: true });
          const imageUrl = uploaded?.url;
          if (!imageUrl) {
            throw new Error('업로드된 이미지 URL을 확인할 수 없습니다.');
          }

          const titleFallback = (document.getElementById('programTitle')?.value || '').trim() || 'K-Wave Mission 프로그램 이미지';
          const safeAlt = window.AdminUI ? window.AdminUI.escapeHtml(titleFallback) : titleFallback.replace(/"/g, '&quot;');
          const safeSrc = window.AdminUI ? window.AdminUI.escapeHtml(imageUrl) : imageUrl.replace(/"/g, '&quot;');
          const currentDesc = getProgramTiptapContent();
          const baseDesc = currentDesc === '<p></p>' ? '' : currentDesc;
          const figureSnippet = `<figure><img src="${safeSrc}" alt="${safeAlt}"></figure>`;
          setProgramTiptapContent(baseDesc ? `${baseDesc}\n${figureSnippet}` : figureSnippet);

          programImageInput.value = '';
          setProgramImageStatus(`EXIF 제거 및 본문 이미지 삽입 완료 (${encoded.width}×${encoded.height} · ${encoded.sizeKb} KB)`, 'success');
          window.AdminUI.showToast('EXIF가 제거된 WebP 이미지가 본문에 삽입되었습니다.', 'success');
        } catch (err) {
          // Fail-closed: clear input, never fall back to uploading raw image bytes
          programImageInput.value = '';
          const msg = err?.message || 'EXIF 제거 및 WebP 변환에 실패했습니다. 보안 원칙에 따라 원본 이미지는 업로드되지 않습니다.';
          setProgramImageStatus(msg, 'error');
          window.AdminUI.showToast(msg, 'error');
        } finally {
          isProgramImageUploading = false;
        }
      });
    }

    document.getElementById('programForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isProgramImageUploading) {
        window.AdminUI.showToast('본문 이미지 EXIF 제거 및 업로드가 완료될 때까지 잠시만 기다려 주세요.', 'warning');
        return;
      }
      const isEdit = Boolean(document.getElementById('programId').value);

      const slug = (document.getElementById('programSlug').value || '').trim();
      const category = (document.getElementById('programCategory').value || '').trim();
      const title = (document.getElementById('programTitle').value || '').trim();
      const status = document.getElementById('programStatus').value || 'active';
      const icon = (document.getElementById('programIcon').value || '🎓').trim();
      const display_order = document.getElementById('programOrder').value || '0';
      const rawDescription = getProgramTiptapContent();
      const description = (rawDescription === '<p></p>' || !rawDescription) ? '' : rawDescription;

      if (!slug) {
        window.AdminUI.showToast('슬러그(영문)를 입력하세요.', 'warning');
        return;
      }
      if (!category) {
        window.AdminUI.showToast('카테고리를 입력하세요.', 'warning');
        return;
      }
      if (!title) {
        window.AdminUI.showToast('프로그램명을 입력하세요.', 'warning');
        return;
      }

      const formData = new FormData();
      if (isEdit) formData.append('id', document.getElementById('programId').value);
      formData.append('slug', slug);
      formData.append('category', category);
      formData.append('title', title);
      formData.append('status', status);
      formData.append('icon', icon || '🎓');
      formData.append('description', description);
      formData.append('display_order', display_order);

      try {
        const result = await window.AdminApi.api.post('/api/write-program', formData, { isFormData: true });
        if (result && result.success) {
          window.AdminUI.showToast(isEdit ? '프로그램이 수정되었습니다.' : '프로그램이 등록되었습니다.', 'success');
          hideProgramEditor();
          loadProgramList();
        } else {
          window.AdminUI.showToast(result?.message || result?.error || '프로그램 저장에 실패했습니다.', 'error');
        }
      } catch (err) {
        window.AdminUI.showToast(err.message || '프로그램 저장 중 오류가 발생했습니다.', 'error');
      }
    });

  }

  function initProgramManager() {
    initProgramTiptapEditor();
    bindProgramEvents();
  }

  window.ProgramManager = {
    state,
    renderProgramList,
    loadProgramList,
    showProgramEditor,
    hideProgramEditor,
    editProgram,
    deleteProgram,
    previewProgram,
    previewCurrentProgramForm,
    getProgramTiptapContent,
    setProgramTiptapContent,
    clearProgramImageState,
    stripExifAndEncodeWebp,
    init: initProgramManager
  };

  window.showProgramEditor = showProgramEditor;
  window.hideProgramEditor = hideProgramEditor;
  window.editProgram = editProgram;
  window.deleteProgram = deleteProgram;
  window.loadProgramList = loadProgramList;
  window.previewProgram = previewProgram;
  window.previewCurrentProgramForm = previewCurrentProgramForm;
  window.getProgramTiptapContent = getProgramTiptapContent;
  window.setProgramTiptapContent = setProgramTiptapContent;
})();
