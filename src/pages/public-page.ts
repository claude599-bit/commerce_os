import '../index.css';

// Public marketing pages: sharing + tiny progressive enhancements only.
// Never exposes private business data: only public title/description/canonical URL.

const canonical =
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ??
  window.location.origin;
const shareTitle = document.title;
const shareDescription =
  document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? '';

function showToast(message: string): void {
  let toast = document.querySelector<HTMLDivElement>('[data-share-toast]');
  if (!toast) {
    toast = document.createElement('div');
    toast.setAttribute('data-share-toast', '');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.className =
      'fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-lg transition-opacity duration-200';
    toast.style.opacity = '0';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.opacity = '1';
  window.setTimeout(() => {
    if (toast) toast.style.opacity = '0';
  }, 2400);
}

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(canonical);
    showToast('Lien copié dans le presse-papiers.');
    return;
  } catch {
    const input = document.createElement('textarea');
    input.value = canonical;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand('copy');
      showToast('Lien copié dans le presse-papiers.');
    } catch {
      showToast('Copie impossible : copiez l’URL manuellement.');
    } finally {
      input.remove();
    }
  }
}

async function shareNative(): Promise<void> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: shareTitle, text: shareDescription, url: canonical });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  // Automatic fallback when the Web Share API is unavailable or fails.
  await copyLink();
}

function openShareWindow(url: string, features = 'noopener,noreferrer'): void {
  window.open(url, '_blank', features);
}

// Progressive enhancement labels: without Web Share support, the primary
// button becomes an explicit "copy link" action.
if (typeof navigator.share !== 'function') {
  document.querySelectorAll<HTMLButtonElement>('[data-share-native]').forEach((button) => {
    button.textContent = 'Copier le lien';
    button.setAttribute('aria-label', 'Copier le lien de la page');
  });
}

document.querySelectorAll('[data-share-native]').forEach((button) => {
  button.addEventListener('click', () => {
    void shareNative();
  });
});

document.querySelectorAll('[data-share-whatsapp]').forEach((button) => {
  button.addEventListener('click', () => {
    openShareWindow(`https://wa.me/?text=${encodeURIComponent(`${shareTitle} — ${canonical}`)}`);
  });
});

document.querySelectorAll('[data-share-facebook]').forEach((button) => {
  button.addEventListener('click', () => {
    openShareWindow(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonical)}`,
      'noopener,noreferrer,width=600,height=520',
    );
  });
});

document.querySelectorAll('[data-share-copy]').forEach((button) => {
  button.addEventListener('click', () => {
    void copyLink();
  });
});

const yearElement = document.querySelector('[data-current-year]');
if (yearElement) {
  yearElement.textContent = String(new Date().getFullYear());
}