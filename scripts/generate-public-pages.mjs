// Static public-page generator for COMMERCE OS.
// Produces HTML files with complete, server-rendered social metadata (no client-side
// injection), so WhatsApp/Facebook/LinkedIn/X crawlers always get a rich preview.
// Source of truth: this file + public-pages-data.mjs. Generated *.html files are
// gitignored and rebuilt by `bun run build` (and on Vercel).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES } from './public-pages-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(__dirname, '..');

export const SITE_URL = 'https://commerce-os-vert.vercel.app';
// Bump OG_IMAGE_VERSION (and the file name) to bust platform caches.
const OG_IMAGE_VERSION = '1';
const OG_IMAGE = `${SITE_URL}/og/commerce-os-og-v1.png?v=${OG_IMAGE_VERSION}`;
const OG_IMAGE_ALT =
  'COMMERCE OS — Votre entreprise sous contrôle. Caisse, stock CMP, crédits clients et finances sur une seule plateforme (XAF, Cameroun).';

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });

const NAV_LINKS = [
  ['/presentation', 'Présentation'],
  ['/fonctionnalites', 'Fonctionnalités'],
  ['/tarifs', 'Tarifs'],
  ['/contact', 'Contact'],
];

const HEADER = `
  <header class="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
    <div class="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 sm:px-8">
      <a href="/" class="flex shrink-0 items-center gap-2.5" aria-label="COMMERCE OS — Accueil">
        <img src="/icon.svg" alt="" width="36" height="36" class="h-9 w-9 rounded-lg" />
        <span class="font-display text-sm font-extrabold tracking-[0.18em] text-slate-900">COMMERCE OS</span>
      </a>
      <nav class="order-3 flex w-full flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-slate-600 sm:order-2 sm:w-auto sm:flex-1" aria-label="Navigation principale">
        ${NAV_LINKS.map(
          ([href, label]) =>
            `<a href="${href}" class="transition-colors hover:text-teal-700">${label}</a>`,
        ).join('\n        ')}
      </nav>
      <a href="/" class="order-2 ml-auto shrink-0 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 sm:order-3">Ouvrir l’application</a>
    </div>
  </header>`;

const FOOTER = `
  <footer class="border-t border-slate-200 bg-slate-50">
    <div class="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <div class="grid gap-10 md:grid-cols-4">
        <div class="md:col-span-2">
          <div class="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" width="32" height="32" class="h-8 w-8 rounded-lg" />
            <span class="font-display text-sm font-extrabold tracking-[0.18em] text-slate-900">COMMERCE OS</span>
          </div>
          <p class="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            Copilote opérationnel et financier pour les commerces de proximité au Cameroun :
            caisse, stock au coût moyen pondéré, créances clients, dettes fournisseurs,
            équipe et mode hors-ligne — en FCFA (XAF).
          </p>
        </div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Produit</p>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li><a href="/presentation" class="hover:text-teal-700">Présentation</a></li>
            <li><a href="/fonctionnalites" class="hover:text-teal-700">Fonctionnalités</a></li>
            <li><a href="/tarifs" class="hover:text-teal-700">Tarifs</a></li>
            <li><a href="/contact" class="hover:text-teal-700">Contact</a></li>
          </ul>
        </div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">Accès</p>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li><a href="/" class="hover:text-teal-700">Ouvrir l’application</a></li>
            <li><a href="/inscription" class="hover:text-teal-700">Créer un commerce</a></li>
            <li><a href="/connexion" class="hover:text-teal-700">Se connecter</a></li>
          </ul>
        </div>
      </div>

      <div class="mt-10 rounded-2xl border border-slate-200 bg-white p-5">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="text-sm font-semibold text-slate-900">Partager COMMERCE OS</p>
            <p class="mt-1 text-xs text-slate-500">
              Aperçu professionnel garanti sur WhatsApp, Facebook, Messenger, LinkedIn, X et Telegram.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-share-native class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">Partager…</button>
            <button type="button" data-share-whatsapp class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">WhatsApp</button>
            <button type="button" data-share-facebook class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">Facebook</button>
            <button type="button" data-share-copy class="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800">Copier le lien</button>
          </div>
        </div>
      </div>

      <div class="mt-8 flex flex-col gap-2 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>© <span data-current-year>2026</span> COMMERCE OS — Yaoundé, Cameroun · Montants en FCFA (XAF).</p>
        <p>Indicateurs de gestion estimatifs, sans valeur de comptabilité certifiée OHADA.</p>
      </div>
    </div>
  </footer>`;

function renderPage(page) {
  const url = `${SITE_URL}${page.path}`;
  const ogTitle = page.ogTitle ?? page.title;
  const ogDescription = page.ogDescription ?? page.description;
  const robots = page.robots ?? 'index,follow,max-image-preview:large';
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(page.title)}</title>
    <meta name="description" content="${escapeHtml(page.description)}" />
    <meta name="robots" content="${robots}" />
    <link rel="canonical" href="${url}" />
    <meta name="application-name" content="COMMERCE OS" />
    <meta name="theme-color" content="#0f766e" />
    <meta name="format-detection" content="telephone=no" />

    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="COMMERCE OS" />
    <meta property="og:title" content="${escapeHtml(ogTitle)}" />
    <meta property="og:description" content="${escapeHtml(ogDescription)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:secure_url" content="${OG_IMAGE}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />
    <meta property="og:locale" content="fr_CM" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    <meta name="twitter:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />

    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
    <script type="module" src="/src/pages/public-page.ts"></script>
  </head>
  <body class="bg-white text-slate-900 antialiased">
${HEADER}
    <main>
${page.content}
    </main>
${FOOTER}
  </body>
</html>
`;
}

const written = [];
for (const page of PAGES) {
  fs.writeFileSync(path.join(repo, page.file), renderPage(page), 'utf8');
  written.push(page.file);
}
console.log(`Generated ${written.length} public pages: ${written.join(', ')}`);