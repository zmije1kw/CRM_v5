const toastEl = document.getElementById('toast');
let hideTimeout = null;

export function showToast(message, variant = 'info') {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.dataset.variant = variant;
  toastEl.classList.add('show');
  clearTimeout(hideTimeout);
  hideTimeout = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2800);
}
