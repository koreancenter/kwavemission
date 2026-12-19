(() => {
  const form = document.getElementById('k-alliance-form');
  if (!form) return;

  const pledgeSection = document.getElementById('ka-pledge-section');
  const pledgeTypeInputs = form.querySelectorAll('input[name="pledge_type"]');
  const pledgeUnitsInput = document.getElementById('ka-pledge-units');
  const pledgeAmountLabel = document.getElementById('ka-pledge-amount');
  const roleInputs = form.querySelectorAll('input[name="roles"]');
  const errorBox = document.getElementById('ka-form-error');
  const submitBtn = document.getElementById('ka-submit-btn');
  const submitLabel = document.getElementById('ka-submit-label');
  const successPanel = document.getElementById('ka-form-success');
  const summaryRoles = document.getElementById('ka-summary-roles');
  const summaryPledge = document.getElementById('ka-summary-pledge');
  const summaryName = document.getElementById('ka-summary-name');
  const successBankBox = document.getElementById('ka-success-bank');
  const resetBtn = document.getElementById('ka-reset-btn');
  const UNIT_KRW = 50000;

  function formatKrw(amount) {
    return `${Number(amount).toLocaleString('ko-KR')}원`;
  }

  function getSelectedRoles() {
    return Array.from(roleInputs)
      .filter((input) => input.checked)
      .map((input) => input.value);
  }

  function getSelectedPledgeType() {
    const checked = Array.from(pledgeTypeInputs).find((input) => input.checked);
    return checked ? checked.value : 'regular';
  }

  function updatePledgeVisibility() {
    const hasFinance = getSelectedRoles().includes('재정');
    if (!pledgeSection) return;
    pledgeSection.classList.toggle('hidden', !hasFinance);
    if (pledgeUnitsInput) {
      pledgeUnitsInput.required = hasFinance;
      if (hasFinance && (!pledgeUnitsInput.value || Number(pledgeUnitsInput.value) < 1)) {
        pledgeUnitsInput.value = '1';
      }
    }
    updatePledgeAmount();
  }

  function updatePledgeAmount() {
    if (!pledgeAmountLabel || !pledgeUnitsInput) return;
    const units = Math.max(1, Math.min(1000, parseInt(pledgeUnitsInput.value || '1', 10) || 1));
    const typeLabel = getSelectedPledgeType() === 'regular' ? '매월 정기' : '비정기 지정';
    pledgeAmountLabel.textContent = `${typeLabel} · ${units}구좌 (${formatKrw(units * UNIT_KRW)})`;
  }

  function formatKoreanPhone(value) {
    const raw = String(value || '');
    if (raw.trimStart().startsWith('+')) {
      return raw.replace(/[^\d+\s-]/g, '').slice(0, 24);
    }

    const digits = raw.replace(/\D/g, '').slice(0, 11);
    if (!digits) return '';

    if (digits.startsWith('02')) {
      const capped = digits.slice(0, 10);
      if (capped.length <= 2) return capped;
      if (capped.length <= 5) return `${capped.slice(0, 2)}-${capped.slice(2)}`;
      if (capped.length <= 9) return `${capped.slice(0, 2)}-${capped.slice(2, 5)}-${capped.slice(5)}`;
      return `${capped.slice(0, 2)}-${capped.slice(2, 6)}-${capped.slice(6)}`;
    }

    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }

  const phoneInput = form.querySelector('#ka-phone');
  if (phoneInput) {
    phoneInput.addEventListener('input', () => {
      const formatted = formatKoreanPhone(phoneInput.value);
      if (phoneInput.value !== formatted) {
        phoneInput.value = formatted;
      }
    });
  }

  function showError(message) {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    if (!errorBox) return;
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function setSubmitting(isSubmitting) {
    if (!submitBtn || !submitLabel) return;
    submitBtn.disabled = isSubmitting;
    submitBtn.classList.toggle('opacity-70', isSubmitting);
    submitBtn.classList.toggle('cursor-not-allowed', isSubmitting);
    submitLabel.textContent = isSubmitting ? '신청 접수 중...' : '동역하기';
  }

  roleInputs.forEach((input) => {
    input.addEventListener('change', () => {
      const card = input.closest('[data-role-card]');
      if (card) {
        card.classList.toggle('border-accent', input.checked);
        card.classList.toggle('bg-surface-primary', input.checked);
        card.classList.toggle('border-hairline', !input.checked);
      }
      updatePledgeVisibility();
      clearError();
    });
  });

  pledgeTypeInputs.forEach((input) => {
    input.addEventListener('change', updatePledgeAmount);
  });

  if (pledgeUnitsInput) {
    pledgeUnitsInput.addEventListener('input', updatePledgeAmount);
  }

  // Allow clicking role buttons in other sections to pre-check a role and scroll smoothly
  document.querySelectorAll('[data-select-role]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const role = trigger.getAttribute('data-select-role');
      const targetInput = Array.from(roleInputs).find((input) => input.value === role);
      if (targetInput && !targetInput.checked) {
        targetInput.checked = true;
        targetInput.dispatchEvent(new Event('change'));
      }
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError();

    const roles = getSelectedRoles();
    const name = (form.querySelector('#ka-name')?.value || '').trim();
    const phone = (form.querySelector('#ka-phone')?.value || '').trim();
    const email = (form.querySelector('#ka-email')?.value || '').trim();
    const organization = (form.querySelector('#ka-organization')?.value || '').trim();
    const message = (form.querySelector('#ka-message')?.value || '').trim();
    const website = (form.querySelector('#ka-website')?.value || '').trim();
    const privacyAgreed = Boolean(form.querySelector('#ka-privacy')?.checked);

    if (!roles.length) {
      showError('최소 한 가지 이상의 동역 분야를 선택해 주세요.');
      return;
    }
    if (!name) {
      showError('성함을 입력해 주세요.');
      form.querySelector('#ka-name')?.focus();
      return;
    }
    if (!phone || phone.replace(/[^0-9]/g, '').length < 8) {
      showError('유효한 연락처를 입력해 주세요.');
      form.querySelector('#ka-phone')?.focus();
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('유효한 이메일 주소를 입력해 주세요.');
      form.querySelector('#ka-email')?.focus();
      return;
    }
    if (!privacyAgreed) {
      showError('개인정보 수집 및 이용에 동의해 주세요.');
      form.querySelector('#ka-privacy')?.focus();
      return;
    }

    const payload = {
      name,
      phone,
      email,
      organization,
      roles,
      message,
      privacy_agreed: privacyAgreed,
      website
    };

    const hasFinance = roles.includes('재정');
    if (hasFinance) {
      const units = parseInt(pledgeUnitsInput?.value || '0', 10);
      if (!Number.isInteger(units) || units < 1 || units > 1000) {
        showError('구좌 수는 1 이상 1,000 이하의 정수로 입력해 주세요.');
        pledgeUnitsInput?.focus();
        return;
      }
      payload.pledge_type = getSelectedPledgeType();
      payload.pledge_units = units;
    }

    setSubmitting(true);

    try {
      const res = await fetch('/api/k-alliance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || '신청 접수 중 오류가 발생했습니다.');
      }

      if (summaryName) summaryName.textContent = name;
      if (summaryRoles) summaryRoles.textContent = roles.join(' · ');

      if (summaryPledge) {
        if (hasFinance && payload.pledge_units) {
          const typeText = payload.pledge_type === 'regular' ? '매월 정기' : '비정기 지정';
          summaryPledge.textContent = `${typeText} ${payload.pledge_units}구좌 (${formatKrw(payload.pledge_units * UNIT_KRW)})`;
          summaryPledge.parentElement?.classList.remove('hidden');
        } else {
          summaryPledge.parentElement?.classList.add('hidden');
        }
      }

      if (successBankBox) {
        successBankBox.classList.toggle('hidden', !hasFinance);
      }

      form.classList.add('hidden');
      if (successPanel) {
        successPanel.classList.remove('hidden');
        successPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : '신청 접수 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      form.reset();
      roleInputs.forEach((input) => {
        const card = input.closest('[data-role-card]');
        if (card) {
          card.classList.remove('border-accent', 'bg-surface-primary');
          card.classList.add('border-hairline');
        }
      });
      updatePledgeVisibility();
      clearError();
      if (successPanel) successPanel.classList.add('hidden');
      form.classList.remove('hidden');
    });
  }

  updatePledgeVisibility();
})();
