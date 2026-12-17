(function () {
  'use strict';

  function create(containerId, toolbarId, hiddenInputId) {
    const container = document.getElementById(containerId);
    const hiddenInput = document.getElementById(hiddenInputId);
    if (!container) return null;

    const toolbar = document.getElementById(toolbarId);
    if (toolbar) toolbar.classList.add('hidden');

    let source = container.parentNode.querySelector('.blogger-html-source');
    if (!source) {
      source = document.createElement('textarea');
      source.spellcheck = false;
      source.setAttribute('spellcheck', 'false');
      source.className = 'blogger-html-source block w-full min-h-[420px] p-4 font-mono text-[13px] leading-[1.65] text-[#181816] bg-white border-0 outline-none shadow-none ring-0 focus:border-0 focus:ring-0 focus:outline-none resize-y';
      source.placeholder = 'HTML 코드 또는 마크다운 본문을 직접 입력하세요.';
      container.parentNode.insertBefore(source, container.nextSibling);
    }

    container.classList.add('hidden');

    function setContent(value) {
      const html = String(value || '');
      source.value = html;
      if (hiddenInput) hiddenInput.value = html;
    }

    function getHTML() {
      return source.value;
    }

    source.addEventListener('input', function () {
      if (hiddenInput) hiddenInput.value = source.value;
    });

    setContent(hiddenInput ? hiddenInput.value : '');
    return { getHTML: getHTML, setContent: setContent, commands: { setContent: setContent }, source: source };
  }

  window.HtmlSourceEditor = { create: create };
})();
