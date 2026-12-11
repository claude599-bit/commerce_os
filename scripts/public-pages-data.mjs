// Content of the COMMERCE OS public marketing pages.
// Prices are intentionally not invented: the pricing page states "sur devis".

const CTA_APP = `<a href="/" class="inline-flex items-center justify-center rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800">Ouvrir l’application</a>`;
const CTA_CONTACT = `<a href="/contact" class="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">Nous contacter</a>`;
const CHECK = `<svg class="mt-0.5 h-4 w-4 shrink-0 text-teal-600" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/></svg>`;
const FEATURE = (title, text) =>
  `<div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h3 class="font-display text-base font-bold text-slate-900">${title}</h3><p class="mt-2 text-sm leading-relaxed text-slate-600">${text}</p></div>`;

export const PAGES = [
  {
    file: 'presentation.html',
    path: '/presentation',
    title: 'Présentation — COMMERCE OS | Gestion commerciale pour commerces au Cameroun',
    description:
      'COMMERCE OS centralise la caisse, le stock au coût moyen pondéré, les crédits clients et les finances de votre commerce de proximité au Cameroun. Conçu pour le terrain, en FCFA, avec mode hors-ligne.',
    content: `
      <section class="border-b border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">La plateforme</p>
          <h1 class="mt-4 max-w-3xl font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Pensée pour les commerces qui font tourner les quartiers.
          </h1>
          <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            COMMERCE OS réunit la caisse, le stock, les crédits clients et les finances de
            votre commerce dans une seule application — simple sur mobile, fiable même quand
            la connexion saute.
          </p>
          <div class="mt-8 flex flex-wrap gap-3">${CTA_APP}${CTA_CONTACT}</div>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Le quotidien d’un commerce, sans le chaos
        </h2>
        <p class="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
          Un cahier qui se perd, des crédits oubliés, un stock qui ne correspond plus, une
          coupure de réseau au mauvais moment : COMMERCE OS a été construit pour absorber
          ces réalités du terrain.
        </p>
        <div class="mt-10 grid gap-5 sm:grid-cols-2">
          <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 class="font-display text-base font-bold text-slate-900">Chaque vente est traçable</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">
              Ventes, annulations, paiements et ajustements de stock laissent une trace
              horodatée dans un journal d’audit consultable par le propriétaire.
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 class="font-display text-base font-bold text-slate-900">Le crédit client reste sous contrôle</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">
              Plafonds par client, solde dû permanent et encaissements affectés
              automatiquement aux créances les plus anciennes.
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 class="font-display text-base font-bold text-slate-900">Un stock qui reflète le vrai coût</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">
              Valorisation au coût moyen pondéré à chaque réception : votre marge
              ne dépend pas d’un prix d’achat saisi une fois pour toutes.
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 class="font-display text-base font-bold text-slate-900">La caisse continue hors-ligne</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">
              Une file locale idempotente enregistre les ventes pendant les coupures ;
              la synchronisation reprend dès le retour du réseau, sans doublon.
            </p>
          </div>
        </div>
      </section>

      <section class="border-y border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Pour qui ?
          </h2>
          <ul class="mt-8 grid gap-4 text-sm leading-relaxed text-slate-700 sm:grid-cols-2">
            <li class="flex gap-3">${CHECK}<span><strong class="text-slate-900">Épiceries et alimentations</strong> — produits à l’unité ou au sac, prix d’achat qui bougent, clients du quartier à crédit.</span></li>
            <li class="flex gap-3">${CHECK}<span><strong class="text-slate-900">Quincailleries et boutiques</strong> — catalogue large, remises contrôlées, inventaire au quotidien.</span></li>
            <li class="flex gap-3">${CHECK}<span><strong class="text-slate-900">Commerces multi-établissements</strong> — plusieurs points de vente, caisses distinctes, équipes par branche.</span></li>
            <li class="flex gap-3">${CHECK}<span><strong class="text-slate-900">Boutiques avec Mobile Money</strong> — encaissements MTN MoMo, Orange Money, espèces, virements et carte.</span></li>
          </ul>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Nos engagements</h2>
        <div class="mt-8 grid gap-5 sm:grid-cols-3">
          <div class="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 class="font-display text-base font-bold text-slate-900">Données isolées par entreprise</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">Chaque requête est contrôlée côté serveur : un membre n’accède qu’aux commerces et établissements auxquels il appartient.</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 class="font-display text-base font-bold text-slate-900">Conçu pour le Cameroun</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">FCFA (XAF), Mobile Money du marché et vocabulaire du terrain — pas une traduction d’un logiciel étranger.</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 class="font-display text-base font-bold text-slate-900">Transparent par construction</h3>
            <p class="mt-2 text-sm leading-relaxed text-slate-600">Indicateurs estimatifs, exports CSV à tout moment et journal d’audit consultable par le propriétaire.</p>
          </div>
        </div>
        <div class="mt-12 flex flex-wrap gap-3">${CTA_APP}${CTA_CONTACT}</div>
      </section>`,
  },
  {
    file: 'fonctionnalites.html',
    path: '/fonctionnalites',
    title: 'Fonctionnalités — COMMERCE OS | Caisse, stock CMP, crédit clients, hors-ligne',
    description:
      'Ventes au comptant ou à crédit, encaissements espèces et Mobile Money, stock au coût moyen pondéré, achats fournisseurs, dépenses, rôles d’équipe, journal d’audit, exports CSV et mode hors-ligne.',
    content: `
      <section class="border-b border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Fonctionnalités</p>
          <h1 class="mt-4 max-w-3xl font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Tout ce qu’il faut pour tenir vos comptes, sans tableur.
          </h1>
          <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            De la première vente du matin à la clôture de caisse du soir : chaque geste est
            enregistré, contrôlé et consolidé — en FCFA, sur mobile comme sur ordinateur.
          </p>
          <div class="mt-8 flex flex-wrap gap-3">${CTA_APP}</div>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Le socle opérationnel</h2>
        <div class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          ${FEATURE('Caisse & encaissements', 'Panier rapide, paiements multiples (espèces, MTN MoMo, Orange Money, virement, carte) et remises plafonnées par rôle.')}
          ${FEATURE('Ventes à crédit encadrées', 'Client identifié obligatoire, plafond vérifié sur le solde projeté avant validation : pas de crédit accordé à l’aveugle.')}
          ${FEATURE('Stock au coût moyen pondéré', 'Décrément atomique à la vente, valorisation CMP à chaque réception et alertes de stock faible par produit.')}
          ${FEATURE('Achats fournisseurs', 'Réceptions avec frais annexes répartis par ligne, mise à jour du stock et de la dette fournisseur dans la même opération.')}
          ${FEATURE('Créances clients', 'Journal client par journal, encaissements affectés en priorité aux créances les plus anciennes et solde dû toujours visible.')}
          ${FEATURE('Dettes fournisseurs', 'Règlements partiels ou complets affectés aux achats, historique des paiements et solde restant par fournisseur.')}
          ${FEATURE('Sessions de caisse', 'Ouverture avec fond de caisse, clôture avec écart obligatoirement motivé et réouverture contrôlée pour vérification.')}
          ${FEATURE('Dépenses & retraits', 'Catégories adaptées au terrain (loyer, ENEO, transport, téléphone…), plafonds de petite caisse par rôle.')}
          ${FEATURE('Équipe & permissions', 'Cinq rôles (propriétaire, gérant, caissier, magasinier, comptable) avec plafonds de remise, crédit et branches assignées.')}
          ${FEATURE('Journal d’audit', 'Chaque opération sensible est horodatée avec son acteur : ventes annulées, ajustements de stock, paramètres, invitations.')}
          ${FEATURE('Hors-ligne & synchronisation', 'Application installable (PWA) : les ventes restent saisissables sans réseau et se synchronisent sans doublon au retour.')}
          ${FEATURE('Exports CSV', 'Exportez ventes, produits, clients et mouvements à tout moment — vos données restent les vôtres.')}
        </div>
      </section>

      <section class="border-t border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Sécurité & fiabilité</h2>
          <div class="mt-8 grid gap-5 sm:grid-cols-3">
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-base font-bold text-slate-900">Jetons vérifiés côté serveur</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Chaque requête API valide le jeton Firebase avant toute opération : impossible de lire les données d’autrui avec un identifiant inventé.</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-base font-bold text-slate-900">Isolation par entreprise</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Le serveur contrôle l’appartenance à l’entreprise et à l’établissement, avec des permissions calculées par rôle et par branche.</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-base font-bold text-slate-900">Aucun mot de passe stocké</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">La connexion passe par Google Sign-In : nous ne conservons jamais de mot de passe, et la base n’est jamais exposée au navigateur.</p>
            </div>
          </div>
          <div class="mt-12 flex flex-wrap gap-3">${CTA_APP}${CTA_CONTACT}</div>
        </div>
      </section>`,
  },
  {
    file: 'tarifs.html',
    path: '/tarifs',
    title: 'Tarifs — COMMERCE OS | Un abonnement simple par commerce',
    description:
      'Une offre unique pour équiper votre commerce : caisse, stock au coût moyen pondéré, crédits clients, équipe et mode hors-ligne. Tarification sur devis, adaptée à la taille de votre commerce, en FCFA (XAF).',
    content: `
      <section class="border-b border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Tarifs</p>
          <h1 class="mt-4 max-w-3xl font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Un abonnement simple. Sans surprise.
          </h1>
          <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            La tarification est établie sur devis, selon la taille de votre commerce et le
            nombre d’établissements. Pas de frais cachés, pas de module payant en plus :
            l’ensemble des fonctionnalités est inclus.
          </p>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="rounded-2xl border border-teal-200 bg-teal-50/50 p-7 lg:col-span-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-teal-800">Offre Commerce</p>
            <h2 class="mt-2 font-display text-2xl font-extrabold text-slate-900">Tout COMMERCE OS, pour un commerce</h2>
            <p class="mt-2 text-sm text-slate-600">Le tarif est communiqué sur devis, en FCFA, après un échange sur votre activité.</p>
            <ul class="mt-6 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
              <li class="flex gap-3">${CHECK}<span>Caisse, ventes comptant et à crédit</span></li>
              <li class="flex gap-3">${CHECK}<span>Encaissements espèces &amp; Mobile Money</span></li>
              <li class="flex gap-3">${CHECK}<span>Stock valorisé au coût moyen pondéré</span></li>
              <li class="flex gap-3">${CHECK}<span>Créances clients et dettes fournisseurs</span></li>
              <li class="flex gap-3">${CHECK}<span>Sessions de caisse et dépenses</span></li>
              <li class="flex gap-3">${CHECK}<span>Rôles d’équipe et journal d’audit</span></li>
              <li class="flex gap-3">${CHECK}<span>Exports CSV à tout moment</span></li>
              <li class="flex gap-3">${CHECK}<span>Mode hors-ligne et application installable</span></li>
            </ul>
            <div class="mt-7 flex flex-wrap gap-3">${CTA_CONTACT}${CTA_APP}</div>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-7">
            <h3 class="font-display text-base font-bold text-slate-900">Comment ça se passe</h3>
            <ol class="mt-4 space-y-3 text-sm leading-relaxed text-slate-600">
              <li><strong class="text-slate-900">1.</strong> Vous décrivez votre commerce et vos besoins.</li>
              <li><strong class="text-slate-900">2.</strong> Vous recevez une proposition claire, en FCFA.</li>
              <li><strong class="text-slate-900">3.</strong> Votre espace est configuré et votre équipe formée.</li>
            </ol>
            <p class="mt-6 text-xs leading-relaxed text-slate-500">
              Aucun engagement de durée n’est affiché tant que les conditions commerciales
              définitives ne sont pas établies avec vous.
            </p>
          </div>
        </div>
      </section>

      <section class="border-t border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
          <h2 class="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Questions fréquentes</h2>
          <div class="mt-8 grid gap-5 sm:grid-cols-2">
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-sm font-bold text-slate-900">Mes données m’appartiennent-elles ?</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Oui. Vous pouvez exporter ventes, produits, clients et mouvements en CSV à tout moment.</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-sm font-bold text-slate-900">Faut-il une connexion permanente ?</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Non. L’application fonctionne hors-ligne pour la saisie des ventes et se synchronise au retour du réseau.</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-sm font-bold text-slate-900">Combien d’utilisateurs ?</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Votre équipe est invitée par e-mail avec des rôles et des plafonds — le nombre d’utilisateurs est défini dans votre proposition.</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 class="font-display text-sm font-bold text-slate-900">Comment démarrer ?</h3>
              <p class="mt-2 text-sm leading-relaxed text-slate-600">Écrivez-nous : nous organisons une démonstration et configurons votre commerce avec vous.</p>
            </div>
          </div>
        </div>
      </section>`,
  },
  {
    file: 'contact.html',
    path: '/contact',
    title: 'Contact — COMMERCE OS | Parlons de votre commerce',
    description:
      'Écrivez-nous pour une démonstration, un devis ou une question sur COMMERCE OS : caisse, stock au coût moyen pondéré, crédits clients et finances de votre commerce. Yaoundé, Cameroun.',
    content: `
      <section class="border-b border-slate-100 bg-slate-50">
        <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
          <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Contact</p>
          <h1 class="mt-4 max-w-3xl font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Parlons de votre commerce.
          </h1>
          <p class="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            Une démonstration, un devis, une question sur la caisse ou le stock :
            écrivez-nous — nous répondons sous 48 h ouvrées.
          </p>
          <div class="mt-8 flex flex-wrap gap-3">
            <a href="mailto:claude599b@gmail.com?subject=COMMERCE%20OS%20%E2%80%94%20Demande%20de%20d%C3%A9monstration" class="inline-flex items-center justify-center rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800">Écrire à l’équipe</a>
            ${CTA_APP}
          </div>
        </div>
      </section>

      <section class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="rounded-2xl border border-slate-200 bg-white p-7 lg:col-span-2">
            <h2 class="font-display text-xl font-extrabold text-slate-900">Ce qui se passe ensuite</h2>
            <ol class="mt-6 space-y-5 text-sm leading-relaxed text-slate-600">
              <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">1</span><span><strong class="text-slate-900">Vous décrivez votre activité</strong> — type de commerce, nombre d’établissements, taille de l’équipe.</span></li>
              <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">2</span><span><strong class="text-slate-900">Nous configurons votre espace</strong> — catégories, produits, caisses et utilisateurs avec les bons rôles.</span></li>
              <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">3</span><span><strong class="text-slate-900">Votre équipe démarre</strong> — première vente, première clôture de caisse, premiers indicateurs.</span></li>
            </ol>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-7">
            <h3 class="font-display text-base font-bold text-slate-900">Nous joindre</h3>
            <ul class="mt-4 space-y-3 text-sm text-slate-600">
              <li><a href="mailto:claude599b@gmail.com" class="font-medium text-teal-700 hover:underline">claude599b@gmail.com</a></li>
              <li>Yaoundé, Cameroun</li>
              <li>Réponse sous 48 h ouvrées</li>
            </ul>
            <p class="mt-6 text-xs leading-relaxed text-slate-500">
              Merci de ne jamais transmettre d’informations sensibles (mots de passe,
              coordonnées bancaires) par e-mail.
            </p>
          </div>
        </div>
      </section>`,
  },
  {
    file: 'inscription.html',
    path: '/inscription',
    title: 'Créer votre commerce — COMMERCE OS',
    description:
      'Créez votre commerce sur COMMERCE OS en quelques minutes avec votre compte Google : caisse, stock, crédits clients et finances, prêts à l’emploi en FCFA.',
    robots: 'noindex,follow',
    content: `
      <section class="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Inscription</p>
        <h1 class="mt-4 font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Créez votre commerce en quelques minutes.
        </h1>
        <p class="mt-5 text-lg leading-relaxed text-slate-600">
          La connexion se fait avec votre compte Google. Votre espace propriétaire, votre
          établissement principal et votre caisse sont créés immédiatement — sans données de
          démonstration, uniquement les vôtres.
        </p>
        <div class="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <ol class="space-y-4 text-sm leading-relaxed text-slate-600">
            <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">1</span><span>Connectez-vous avec Google depuis l’application.</span></li>
            <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">2</span><span>Renseignez le nom de votre commerce et votre établissement.</span></li>
            <li class="flex gap-4"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 font-display text-sm font-bold text-teal-700">3</span><span>Ajoutez vos produits et encaissez votre première vente.</span></li>
          </ol>
          <a href="/" class="mt-7 inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800">Continuer avec Google</a>
          <p class="mt-3 text-center text-xs text-slate-500">Vous avez déjà un accès ? <a href="/connexion" class="font-medium text-teal-700 hover:underline">Se connecter</a></p>
        </div>
      </section>`,
  },
  {
    file: 'connexion.html',
    path: '/connexion',
    title: 'Connexion — COMMERCE OS',
    description:
      'Connectez-vous à votre espace COMMERCE OS avec votre compte Google pour retrouver votre caisse, votre stock et vos finances.',
    robots: 'noindex,follow',
    content: `
      <section class="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Connexion</p>
        <h1 class="mt-4 font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Accédez à votre espace.
        </h1>
        <p class="mt-5 text-lg leading-relaxed text-slate-600">
          Si un propriétaire vous a invité avec votre adresse e-mail, votre accès s’active
          automatiquement dès la connexion Google.
        </p>
        <div class="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <a href="/" class="inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800">Se connecter avec Google</a>
          <p class="mt-3 text-center text-xs text-slate-500">Pas encore de commerce ? <a href="/inscription" class="font-medium text-teal-700 hover:underline">Créer un commerce</a></p>
        </div>
      </section>`,
  },
];