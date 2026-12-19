(() => {
  const STATUS_META = {
    new: { label: '신규', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    contacting: { label: '연락중', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    completed: { label: '완료', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    hold: { label: '보류', cls: 'bg-stone-100 text-stone-700 border-stone-200' }
  };

  let allApplications = [];
  let activeFilterStatus = '';
  let activeSearch = '';
  let activeApplicationId = null;
  let initialized = false;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    if (window.AdminUI?.showToast) window.AdminUI.showToast(message, type);
    else if (window.AdminApi?.toast?.show) window.AdminApi.toast.show(message, type);
  }

  async function apiFetch(url, options = {}) {
    if (window.AdminApi?.authFetch) {
      return window.AdminApi.authFetch(url, options);
    }
    return fetch(url, {
      credentials: 'include',
      ...options
    });
  }

  function formatDate(raw) {
    if (!raw) return '-';
    const s = String(raw).replace('T', ' ').slice(0, 16);
    return s;
  }

  function formatPledge(item) {
    if (!item.pledge_type && !item.pledge_units) return '-';
    const typeLabel = item.pledge_type === 'regular' ? '정기' : item.pledge_type === 'one-time' ? '비정기' : '';
    const units = Number(item.pledge_units || 0);
    if (!units) return typeLabel || '-';
    return `${typeLabel ? typeLabel + ' ' : ''}${units}구좌 (${(units * 50000).toLocaleString('ko-KR')}원)`;
  }

  function getFiltered() {
    const q = activeSearch.trim().toLowerCase();
    return allApplications.filter((item) => {
      if (activeFilterStatus && item.status !== activeFilterStatus) return false;
      if (!q) return true;
      const haystack = [
        item.name,
        item.phone,
        item.email,
        item.organization,
        (item.roles || []).join(' '),
        item.message
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function updateSummaryCounts() {
    const counts = { all: allApplications.length, new: 0, contacting: 0, completed: 0, hold: 0 };
    allApplications.forEach((item) => {
      if (Object.prototype.hasOwnProperty.call(counts, item.status)) {
        counts[item.status] += 1;
      }
    });

    const elTotal = document.getElementById('kaCountAll');
    const elNew = document.getElementById('kaCountNew');
    const elContacting = document.getElementById('kaCountContacting');
    const elCompleted = document.getElementById('kaCountCompleted');
    const elHold = document.getElementById('kaCountHold');
    if (elTotal) elTotal.textContent = String(counts.all);
    if (elNew) elNew.textContent = String(counts.new);
    if (elContacting) elContacting.textContent = String(counts.contacting);
    if (elCompleted) elCompleted.textContent = String(counts.completed);
    if (elHold) elHold.textContent = String(counts.hold);
  }

  function renderTable() {
    const tbody = document.getElementById('kaTableBody');
    const emptyEl = document.getElementById('kaEmptyState');
    const tableWrap = document.getElementById('kaTableWrap');
    if (!tbody) return;

    const list = getFiltered();
    if (!list.length) {
      tbody.innerHTML = '';
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (tableWrap) tableWrap.classList.add('hidden');
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    if (tableWrap) tableWrap.classList.remove('hidden');

    tbody.innerHTML = list
      .map((item) => {
        const meta = STATUS_META[item.status] || STATUS_META.new;
        const rolesHtml = (item.roles || [])
          .map(
            (role) =>
              `<span class="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded bg-[#F5F2EB] text-[#3F3A32] border border-[#E2DDD2]">${escapeHtml(role)}</span>`
          )
          .join(' ');

        return `
          <tr class="hover:bg-[#FAF8F4] transition-colors border-b border-[#EFECE4] last:border-b-0">
            <td class="px-4 py-3 text-xs font-mono text-[#6B645A] whitespace-nowrap">${escapeHtml(formatDate(item.created_at))}</td>
            <td class="px-4 py-3 text-sm font-semibold text-[#1E1B18] whitespace-nowrap">${escapeHtml(item.name)}</td>
            <td class="px-4 py-3 text-xs text-[#4A443C]">
              <div>${escapeHtml(item.phone || '-')}</div>
              <div class="text-[#787167]">${escapeHtml(item.email)}</div>
            </td>
            <td class="px-4 py-3 text-xs text-[#4A443C]">${escapeHtml(item.organization || '-')}</td>
            <td class="px-4 py-3">
              <div class="flex flex-wrap gap-1">${rolesHtml}</div>
            </td>
            <td class="px-4 py-3 text-xs text-[#4A443C] whitespace-nowrap tabular-nums">${escapeHtml(formatPledge(item))}</td>
            <td class="px-4 py-3 whitespace-nowrap">
              <span class="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.cls}">${escapeHtml(meta.label)}</span>
            </td>
            <td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
              <button type="button" data-ka-view="${item.id}" class="h-7 px-2.5 text-xs font-medium rounded border border-[#D8D1C4] bg-white hover:bg-[#F5F2EB] text-[#1E1B18] cursor-pointer">상세/관리</button>
              <button type="button" data-ka-delete="${item.id}" class="h-7 px-2.5 text-xs font-medium rounded border border-red-200 bg-white hover:bg-red-50 text-red-700 cursor-pointer">삭제</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  async function loadList() {
    const loadingEl = document.getElementById('kaLoadingState');
    if (loadingEl) loadingEl.classList.remove('hidden');

    try {
      const res = await apiFetch('/api/k-alliance');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || '신청 목록을 불러오지 못했습니다.');
      }
      allApplications = Array.isArray(data.applications) ? data.applications : [];
      updateSummaryCounts();
      renderTable();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '신청 목록 조회 실패', 'error');
    } finally {
      if (loadingEl) loadingEl.classList.add('hidden');
    }
  }

  function openDetailModal(id) {
    const item = allApplications.find((row) => Number(row.id) === Number(id));
    if (!item) return;
    activeApplicationId = item.id;

    const modal = document.getElementById('kaDetailModal');
    if (!modal) return;

    document.getElementById('kaDetailName').textContent = item.name || '-';
    document.getElementById('kaDetailDate').textContent = formatDate(item.created_at);
    document.getElementById('kaDetailPhone').textContent = item.phone || '-';
    document.getElementById('kaDetailEmail').textContent = item.email || '-';
    document.getElementById('kaDetailOrg').textContent = item.organization || '-';
    document.getElementById('kaDetailRoles').textContent = (item.roles || []).join(', ') || '-';
    document.getElementById('kaDetailPledge').textContent = formatPledge(item);
    document.getElementById('kaDetailMessage').textContent = item.message || '(남긴 메시지 없음)';
    document.getElementById('kaDetailStatus').value = item.status || 'new';
    document.getElementById('kaDetailMemo').value = item.admin_memo || '';

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }

  function closeDetailModal() {
    const modal = document.getElementById('kaDetailModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
    activeApplicationId = null;
  }

  async function saveDetail() {
    if (!activeApplicationId) return;
    const status = document.getElementById('kaDetailStatus')?.value || 'new';
    const adminMemo = document.getElementById('kaDetailMemo')?.value || '';
    const saveBtn = document.getElementById('kaDetailSaveBtn');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const res = await apiFetch('/api/k-alliance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeApplicationId,
          status,
          admin_memo: adminMemo
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || '저장에 실패했습니다.');
      }

      const idx = allApplications.findIndex((row) => Number(row.id) === Number(activeApplicationId));
      if (idx !== -1 && data.application) {
        allApplications[idx] = data.application;
      }
      updateSummaryCounts();
      renderTable();
      closeDetailModal();
      showToast('신청 상태 및 메모가 저장되었습니다.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장 중 오류 발생', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  async function deleteApplication(id) {
    const item = allApplications.find((row) => Number(row.id) === Number(id));
    if (!item) return;
    if (!confirm(`'${item.name}'님의 K-Alliance 신청 내역을 삭제하시겠습니까?`)) return;

    try {
      const res = await apiFetch(`/api/k-alliance?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || '삭제에 실패했습니다.');
      }
      allApplications = allApplications.filter((row) => Number(row.id) !== Number(id));
      updateSummaryCounts();
      renderTable();
      if (activeApplicationId === Number(id)) closeDetailModal();
      showToast('신청 내역이 삭제되었습니다.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '삭제 중 오류 발생', 'error');
    }
  }

  function csvCell(value) {
    const text = String(value ?? '').replace(/"/g, '""');
    return `"${text}"`;
  }

  function exportCsv() {
    const rows = getFiltered();
    if (!rows.length) {
      showToast('내보낼 신청 내역이 없습니다.', 'warning');
      return;
    }

    const header = [
      'ID',
      '신청일시',
      '상태',
      '성함',
      '연락처',
      '이메일',
      '소속',
      '동역분야',
      '재정방식',
      '구좌수',
      '약정금액(원)',
      '메시지',
      '관리자메모'
    ];

    const lines = [header.map(csvCell).join(',')];
    rows.forEach((item) => {
      const statusLabel = (STATUS_META[item.status] || STATUS_META.new).label;
      const pledgeTypeLabel =
        item.pledge_type === 'regular' ? '정기' : item.pledge_type === 'one-time' ? '비정기' : '';
      const units = item.pledge_units ? Number(item.pledge_units) : '';
      const amount = units ? units * 50000 : '';

      lines.push(
        [
          item.id,
          formatDate(item.created_at),
          statusLabel,
          item.name,
          item.phone,
          item.email,
          item.organization || '',
          (item.roles || []).join('/'),
          pledgeTypeLabel,
          units,
          amount,
          item.message || '',
          item.admin_memo || ''
        ]
          .map(csvCell)
          .join(',')
      );
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `k-alliance-applications-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`${rows.length}건의 신청 내역을 CSV로 내보냈습니다.`, 'success');
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const statusFilter = document.getElementById('kaStatusFilter');
    const searchInput = document.getElementById('kaSearchInput');
    const refreshBtn = document.getElementById('kaRefreshBtn');
    const exportBtn = document.getElementById('kaExportCsvBtn');
    const tableBody = document.getElementById('kaTableBody');
    const modal = document.getElementById('kaDetailModal');
    const closeBtn = document.getElementById('kaDetailCloseBtn');
    const cancelBtn = document.getElementById('kaDetailCancelBtn');
    const saveBtn = document.getElementById('kaDetailSaveBtn');

    if (statusFilter) {
      statusFilter.addEventListener('change', () => {
        activeFilterStatus = statusFilter.value;
        renderTable();
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        activeSearch = searchInput.value;
        renderTable();
      });
    }

    if (refreshBtn) refreshBtn.addEventListener('click', loadList);
    if (exportBtn) exportBtn.addEventListener('click', exportCsv);

    if (tableBody) {
      tableBody.addEventListener('click', (e) => {
        const viewBtn = e.target.closest('[data-ka-view]');
        if (viewBtn) {
          openDetailModal(viewBtn.getAttribute('data-ka-view'));
          return;
        }
        const delBtn = e.target.closest('[data-ka-delete]');
        if (delBtn) {
          deleteApplication(delBtn.getAttribute('data-ka-delete'));
        }
      });
    }

    if (closeBtn) closeBtn.addEventListener('click', closeDetailModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeDetailModal);
    if (saveBtn) saveBtn.addEventListener('click', saveDetail);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeDetailModal();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  window.KAllianceManager = {
    loadList,
    exportCsv
  };
})();
