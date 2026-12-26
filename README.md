# Maison Séverin

Application de prise de rendez-vous pour un salon de coiffure et barbier. Les clients réservent en ligne, l'équipe suit son agenda. Le salon est fictif : c'est un projet de démonstration.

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
| `npm run db:migrate` | applique les migrations |
| `npm run db:seed` | **efface** les données et recrée la démonstration |
| `npm run db:reset` | supprime le schéma, puis migre et peuple |
| `npm run screens` | captures d'écran dans `.screens/`, application lancée |
| `npm run icons` | régénère les icônes PNG depuis l'emblème |

## Deux garanties

- **Pas de double réservation.** Une contrainte d'exclusion PostgreSQL interdit deux rendez-vous qui se chevauchent pour un même coiffeur, même si deux personnes valident au même instant. Les tests d'intégration le vérifient.
- **L'heure du salon fait foi.** Les instants sont stockés en UTC, les horaires s'entendent à Paris, et les deux changements d'heure annuels sont testés.

Le fonctionnement interne est décrit dans [docs/architecture.md](docs/architecture.md).
