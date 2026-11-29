'use strict';

// Adds one Copy button above every code block in the docs. The button wraps
// the existing pre, so the markup stays readable without this file. The
// textarea fallback keeps file:// and older browsers working when the async
// clipboard API is unavailable.
(() => {
  const blocks = document.querySelectorAll('pre > code');
  if (!blocks.length) return;

  const copyText = async (text) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copy failed');
  };

  for (const code of blocks) {
    const pre = code.parentElement;
    if (pre.parentElement && pre.parentElement.classList.contains('code-shell')) continue;

    const shell = document.createElement('div');
    shell.className = 'code-shell';
    pre.parentNode.insertBefore(shell, pre);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy code');
    shell.appendChild(button);
    shell.appendChild(pre);

    let timer;
    button.addEventListener('click', async () => {
      const text = code.textContent.replace(/^\n+/, '').replace(/\s+$/, '');
      try {
        await copyText(text);
        button.textContent = 'Copied';
        button.dataset.copied = 'true';
      } catch {
        button.textContent = 'Press Ctrl+C';
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = 'Copy';
        delete button.dataset.copied;
      }, 1600);
    });
  }
})();
