# Maison Séverin

Application de prise de rendez-vous pour un salon de coiffure et barbier. Les clients réservent en ligne, l'équipe suit son agenda. Le salon est fictif : c'est un projet de démonstration.

![Accueil : disponibilités du jour, coiffeur par coiffeur](docs/captures/accueil.webp)

| Réserver | Confirmation | Agenda au téléphone |
| --- | --- | --- |
| ![Choix du jour et de l'heure](docs/captures/reserver.webp) | ![Rendez-vous confirmé](docs/captures/confirmation.webp) | ![Agenda du jour en liste](docs/captures/agenda-telephone.webp) |

![Agenda de l'équipe, une colonne par coiffeur](docs/captures/agenda.webp)

![Tableau de bord du gérant](docs/captures/tableau-de-bord.webp)

## Ce que fait la face client

- Réservation en quatre étapes, sans compte obligatoire : prestations, coiffeur ou « sans préférence », horaire, coordonnées.
- Confirmation avec fichier d'agenda et lien personnel pour déplacer ou annuler, dans la limite fixée par le salon.
- Compte avec rendez-vous à venir, visites passées et reprise d'un rendez-vous en un geste.
- Courriels de confirmation, rappel, déplacement et annulation, rédigés et consultables, jamais envoyés.
- Application installable sur téléphone, avec une page hors ligne.

## Ce que fait l'espace salon

- Agenda par jour ou par semaine : glisser-déposer, prise de rendez-vous au téléphone, pointage, blocage d'une plage. Une liste prend le relais sur téléphone.
- Tableau de bord du gérant : chiffre d'affaires, remplissage, nouveaux clients, rendez-vous non honorés.
- Fichier client avec recherche, historique et notes.
- Équipe : ajout d'un coiffeur avec son accès, mot de passe renouvelable, accès coupé dès qu'il est désactivé.
- Prestations, horaires, congés et réglages modifiables. Avant de toucher à des rendez-vous déjà pris, l'application les liste et demande confirmation.
- Deux rôles : le coiffeur travaille dans l'agenda, seul le gérant voit les chiffres et modifie les réglages.

## Pile technique

Next.js 16 (App Router, composants et actions serveur), TypeScript strict, Tailwind CSS v4, PostgreSQL 17, Drizzle ORM, zod, Radix pour l'accessibilité des dialogues, onglets et notifications, Vitest, Playwright.

## Lancer en local

Il faut Node.js 22 ou plus récent, et Docker ou Podman.

```bash
npm install
cp .env.example .env
docker compose up -d     # ou : podman compose up -d
npm run db:reset         # crée le schéma et les données de démonstration
npm run dev              # http://localhost:3200
```

Les données sont ancrées sur la date du jour. Relancer `npm run db:reset` pour les rafraîchir.

## Comptes de démonstration

La page `/connexion` propose trois accès en un clic. Tous les comptes ont le mot de passe `maison-severin`.

| Rôle | Courriel |
| --- | --- |
| Gérant | `severin@maison-severin.example` |
| Coiffeur | `malo@maison-severin.example` |
| Client | `camille.vasseur@courriel.example` |

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | serveur de développement, port 3200 |
| `npm run build` puis `npm start` | version de production (base peuplée requise) |
| `npm run lint`, `npm run typecheck` | contrôles statiques |
| `npm test` | tests unitaires et d'intégration |
| `npm run test:e2e` | parcours complets dans Chrome, sur un build servi au port 3201 |
| `E2E_WEBKIT=1 npm run test:e2e` | les mêmes sous WebKit, le moteur de Safari, en gabarit iPhone (`npx playwright install webkit` au préalable) |
| `npm run db:migrate` | applique les migrations |
| `npm run db:seed` | **efface** les données et recrée la démonstration |
| `npm run db:reset` | supprime le schéma, puis migre et peuple |
| `npm run screens` | captures d'écran dans `.screens/`, application lancée |
| `npm run video` | enregistre les deux vidéos de démonstration dans `../videos` (application en production sur une base fraîche, `ffmpeg` requis) |
| `npm run icons` | régénère les icônes PNG depuis l'emblème |

## Mettre en ligne

Exemple avec Vercel et une base PostgreSQL gérée (Neon, Supabase…). Tout hébergeur Node.js convient.

1. **Base.** Créer une base PostgreSQL 17 dont le rôle peut installer les extensions `btree_gist` et `unaccent`. Une adresse de pooler en mode transaction convient.
2. **Variables d'environnement**, à déclarer chez l'hébergeur :

   | Variable | Valeur |
   | --- | --- |
   | `DATABASE_URL` | adresse de la base, avec `?sslmode=require` si l'hébergeur l'exige |
   | `APP_URL` | adresse publique en `https` : elle sert aux liens des courriels et au cookie de session |
   | `DEMO_MODE` | `true` pour la démonstration |
   | `CRON_SECRET` | secret d'au moins 24 caractères, par exemple `openssl rand -hex 24` |

3. **Migrations et données**, depuis un poste local, **avant le premier build**, qui lit la base pour prérendre l'accueil :

   ```bash
   export DATABASE_URL='postgres://…' APP_URL='https://…' DEMO_MODE=true
   npm run db:migrate
   npm run db:seed        # efface tout : première mise en ligne seulement
   ```

   Rejouer `npm run db:migrate` avant chaque déploiement qui contient une nouvelle migration.
4. **Déployer.** `vercel.json` fixe la région (Paris, à rapprocher de celle de la base) et la remise à zéro nocturne : chaque nuit à 3 h UTC, Vercel appelle `/api/demo/reinitialiser` avec `CRON_SECRET`. Ailleurs, une tâche planifiée fait de même :

   ```bash
   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://…/api/demo/reinitialiser
   ```

La limitation de débit identifie un visiteur par l'en-tête `x-real-ip`, sinon `x-forwarded-for`. Vercel les écrit lui-même ; derrière un autre serveur frontal, vérifier qu'il écrase les valeurs envoyées par le navigateur.

Sans `DEMO_MODE`, les accès en un clic, le bandeau et la remise à zéro disparaissent, et le premier compte gérant reste à créer dans la base. Les courriels, eux, restent rédigés sans être envoyés : il faudrait brancher un service d'envoi sur la table `emails`.

## Deux garanties

- **Pas de double réservation.** Une contrainte d'exclusion PostgreSQL interdit deux rendez-vous qui se chevauchent pour un même coiffeur, même si deux personnes valident au même instant. Les tests d'intégration le vérifient.
- **L'heure du salon fait foi.** Les instants sont stockés en UTC, les horaires s'entendent à Paris, et les deux changements d'heure annuels sont testés.

Le fonctionnement interne est décrit dans [docs/architecture.md](docs/architecture.md).
