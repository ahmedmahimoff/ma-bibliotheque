
# Contexte projet — Bibliothèque personnelle (style Letterboxd)

> Ce fichier est lu automatiquement par GitHub Copilot (VS Code / GitHub). Il peut aussi être collé tel quel dans Copilot Chat.

## 1. But de l'application
Appli web perso de gestion de bibliothèque, thème sombre inspiré de Letterboxd, qui doit tourner à **0 €** sur le plan **Firebase Spark**. Un seul administrateur (moi) ; les visiteurs ont un lien public en **lecture seule**.

## 2. Stack (ne pas changer, aucune dépendance payante)
- React 18 + Vite 5 + TypeScript (`strict: true`) + Tailwind CSS 3 + `lucide-react` (icônes)
- Firebase 10 (SDK modulaire) : Authentication (e-mail/mot de passe), Cloud Firestore, Storage, Hosting
- APIs externes gratuites : Google Books (prioritaire) puis Open Library (fallback), sans clé
- Langue de l'UI : français. Pas de React Router, pas de lib d'état (hooks + props uniquement).

## 3. Commandes
- `npm install` · `npm run dev` · `npm run build` (= `tsc --noEmit && vite build`) · `firebase deploy`
- Variables d'environnement dans `.env` (voir `.env.example`) : `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_ADMIN_UID` (optionnel).

## 4. État actuel — IMPORTANT
Le code a été généré **sans pouvoir exécuter `npm install` ni `npm run build`** (environnement sans réseau). Seule une vérification TypeScript partielle (avec stubs) a été faite. **Le premier `npm run build` réel peut donc révéler des erreurs** : c'est le travail à faire. Corriger les erreurs en respectant les règles du §9.

## 5. Arborescence et rôle de chaque fichier
```
firebase.json              Hosting (dist, rewrite SPA) + chemins des règles
.firebaserc                projet par défaut (placeholder REMPLACE_PAR_TON_PROJECT_ID)
firestore.rules            books: lecture publique / écriture admin ; loans: tout admin
storage.rules              covers/**: lecture publique ; create/update admin, webp, < 300 Ko ; delete admin
tailwind.config.js         couleurs custom (voir §7) ; postcss.config.js ; vite.config.ts ; tsconfig.json
index.html                 point d'entrée Vite
src/main.tsx               createRoot(<App/>) (pas de StrictMode, volontairement : économise les lectures Firestore en dev)
src/App.tsx                <App> -> <SetupScreen/> si .env absent, sinon <Library/> (état global : onglet, filtres, modale, toast)
src/index.css              @tailwind + classes composants : .input .btn .btn-primary .btn-ghost .btn-danger .chip .label
src/vite-env.d.ts          types de import.meta.env
src/types/index.ts         Book, BookDraft, Loan, LoanInput, LookupResult, FilterState, Tab, Shelf, ReadingStatus, STATUS_LABELS
src/lib/firebase.ts        initializeApp ; exporte auth, db, storage, isFirebaseConfigured, ADMIN_UID
src/services/bookApi.ts    normalizeIsbn(), lookupIsbn() : Google Books puis Open Library -> LookupResult | null
src/services/bookService.ts fetchBooks (getDocs), createBook, updateBook, deleteBook (+ upload/suppression cover Storage)
src/services/loanService.ts fetchLoans, lendBook, returnLoan (writeBatch : loan + book.activeLoanId)
src/utils/imageCompressor.ts fetchBestCover (CORS direct puis corsproxy.io puis allorigins), compressToWebp (canvas)
src/utils/dates.ts         todayStr, addDays, daysBetween, formatDate, plural (dates "YYYY-MM-DD")
src/utils/filters.ts       normalize, uniqueSorted, applyFilters, EMPTY_FILTERS
src/utils/progress.ts      progressPct
src/hooks/useAuth.ts       onAuthStateChanged ; renvoie { user, ready, isAdmin, login, logout }
src/hooks/useLibrary.ts    état books/loans + addBook, editBook, removeBook, lend, giveBack (état local mis à jour après chaque écriture)
src/components/            Header, FilterBar, BookGrid, BookCard, BookDetailModal, BookFormModal, AddBookModal,
                           LoanModal, LoansView, LoginModal, Modal, Toast
```

## 6. Modèle de données Firestore
- `books/{id}` : `{ id, isbn, title, author, description, pageCount, themes: string[], coverStoragePath, coverUrl, shelf: 'library'|'wishlist', readingStatus: 'unread'|'reading'|'read', currentPage, review, activeLoanId: string|null, createdAt, updatedAt }` (dates en ISO string)
- `loans/{id}` : `{ id, bookId, bookTitle, borrowerName, borrowedAt, dueDate, returnedAt: string|null, wasLate }` (dates `YYYY-MM-DD`)
- Storage : `covers/{bookId}.webp` (aucune URL d'image externe n'est stockée en base)
- Firestore n'accepte pas `undefined` : tous les champs écrits doivent être définis.

## 7. Design
Fond `#14181C` (`ink`), cartes/modales/inputs `#1E242B` (`card`), bordures `#2C3440` (`line`), texte secondaire `#99AABB` (`muted`), accent `#00E054` (`accent`), ambre `#FF8000` (`ember`), retard `#EF4444` (`danger`). Couvertures au ratio `aspect-[2/3]`. Mobile-first.
Attention : la couleur Tailwind s'appelle `ink` (et non `base`) pour éviter le conflit avec `text-base` (taille de police).

## 8. Comportements à préserver
- **Visiteur non connecté** : voit Ma Bibliothèque + Liste de souhaits, recherche/filtres, fiche détaillée en lecture seule ; badge « Prêté » sans nom d'emprunteur ; **onglet Prêts masqué** ; aucun bouton d'édition.
- **Admin** : CRUD complet, prêts, onglet Prêts, bouton « Ajouter un livre ».
- **Ajout** : ISBN saisi au clavier -> Google Books -> fallback Open Library -> formulaire pré-rempli **obligatoire** avant sauvegarde (formulaire vide si introuvable).
- **Couvertures** : conversion côté client via `<canvas>` -> WebP, max 800×1200, qualité 0,88 puis -0,05 par palier jusqu'à < 200 Ko (min 0,50) ; échec CORS -> message clair + upload manuel possible.
- **Filtres** : 100 % côté client (économie de lectures Firestore) : texte (titre/auteur/ISBN), auteur, thème, statut.
- **Suppression** : supprime le document Firestore ET le fichier `covers/{id}.webp` ; refusée si le livre est prêté.
- **Retards** : `today > dueDate` -> badge rouge « En retard de X jours » ; historique : « Rendu à temps » / « Rendu en retard (X jours) ».
- Une seule modale ouverte à la fois (`ModalState` dans `App.tsx`).

## 9. Règles pour corriger les erreurs
1. Corriger la cause, pas le symptôme : pas de `any`, pas de `// @ts-ignore`, pas de désactivation de `strict`.
2. Ne pas ajouter de dépendances payantes ni de backend hors Firebase Spark ; limiter les nouvelles dépendances au strict nécessaire.
3. Ne **jamais** assouplir `firestore.rules` / `storage.rules` (lecture publique des livres/couvertures uniquement ; tout le reste réservé à l'UID admin).
4. Ne pas ajouter de listener `onSnapshot` sur toute la collection `books` (quota de lectures : 50 000/jour sur Spark).
5. Garder les imports de types en `import type`, le typage strict, et les textes d'UI en français.
6. Faire des changements minimaux et cohérents avec l'architecture ci-dessus ; ne pas réorganiser les dossiers.

## 10. Zones les plus susceptibles de casser au premier build
- **Types/versions** : `lucide-react` (noms d'icônes selon la version : `AlertTriangle`, `Loader2`, `Trash2`, `RotateCcw`…), types `firebase/auth` (`User`), `@types/react` 18.
- **Tailwind** : `@apply` de classes personnalisées dans `src/index.css` (`.btn-primary { @apply btn … }`), classes arbitraires (`shadow-[…]`, `aspect-[2/3]`, `line-clamp-*` qui exige Tailwind ≥ 3.3).
- **tsconfig** : `moduleResolution: "bundler"` exige TypeScript ≥ 5 ; l'import `./index.css` dans `main.tsx` s'appuie sur `vite/client` (référencé dans `src/vite-env.d.ts`).
- **Firebase** : index Firestore (la requête `loans` utilise un seul `orderBy('borrowedAt')`, donc pas d'index composite) ; erreurs `permission-denied` si l'UID admin des règles ne correspond pas à l'utilisateur connecté ; création du bucket Storage qui peut exiger le plan Blaze sur un projet récent.
- **Images** : `createImageBitmap`, `canvas.toBlob('image/webp')` (Safari peut renvoyer du PNG -> erreur explicite déjà gérée) ; blocages CORS gérés par proxies publics.

## 11. Comment me signaler une erreur (modèle)
> Commande lancée : `npm run build`
> Erreur : (coller le message complet avec fichier:ligne)
> Fichier concerné : (coller le contenu si nécessaire)
> Corrige en respectant `.github/copilot-instructions.md`.