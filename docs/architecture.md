# Architecture

Guide pour reprendre le code. Le besoin et les règles métier sont dans [cahier-des-charges.md](cahier-des-charges.md).

## Arborescence

```
drizzle/                    migrations SQL versionnées
scripts/                    migration, peuplement, remise à zéro, captures
src/
  app/
    (public)/               site public : accueil, compte, réservation
    salon/                  espace salon, protégé par rôle
    api/demo/reinitialiser  remise à zéro nocturne
  components/
    ui/                     composants de base (visibles sur /composants)
    brand/                  emblème et portraits
    public/ salon/ account/ composants propres à une face
  db/                       schéma Drizzle, connexion, migrations
  domain/booking/           moteur de créneaux, fonctions pures
  lib/                      dates, formats, validation zod, environnement
  server/
    booking/                service de réservation et disponibilités
    salon/public-data.ts    lectures publiques mises en cache
    auth/                   comptes, sessions, rôles, actions de connexion
    mail/                   rédaction et boîte d'envoi
    security/               limitation de débit
    demo/                   peuplement
  proxy.ts                  premier filtre des pages protégées
tests/unit, tests/integration
```

Les dépendances vont dans un seul sens : `app` et `components` appellent `server`, qui appelle `domain`, `db` et `lib`. `domain` ne connaît ni la base ni Next.js.

## Conventions

- Code en anglais, commentaires et textes affichés en français, apostrophes typographiques (`’`) dans les textes affichés.
- Instants en `timestamptz`, manipulés comme des `Date`. Dates de calendrier en chaîne `AAAA-MM-JJ` (`LocalDate`). Heures d'horaires en minutes depuis minuit, heure de Paris. Seul `lib/time.ts` convertit entre les deux ; ne jamais utiliser `getHours()` ou `toLocaleString()` directement.
- Prix en centimes, affichés avec `formatPrice`.
- Jours de semaine ISO : 1 = lundi, 7 = dimanche.
- Couleurs, tailles et rayons : uniquement les jetons de `app/globals.css`. Les échelles par défaut de Tailwind sont vidées, donc `bg-red-500` n'existe pas. Le vermillon porte du texte noir, jamais blanc ; pour écrire en vermillon sur fond clair, utiliser `text-ember`.

## Moteur de créneaux (`domain/booking`)

`SalonPlanning` est la photographie de ce qui détermine les disponibilités. `loadPlanning` (dans `server/booking/planning.ts`) la lit en base ; les tests la construisent à la main.

| Fonction | Rôle |
| --- | --- |
| `computeDaySlots` | créneaux d'une journée, avec les coiffeurs libres pour chacun |
| `computeAvailability` | nombre de créneaux par jour, pour un calendrier |
| `findNextSlot` | premier créneau à partir d'une date |
| `findRefusal` | `null` si un instant est réservable, sinon le motif |
| `leastBusyStylist` | attribution « sans préférence » |

Les battements de toutes les prestations sont regroupés après la dernière : `ends_at` est l'heure annoncée au client, `blocked_until` la fin d'occupation du coiffeur. Les pauses sont les trous entre deux plages de travail.

## Réserver (`server/booking`)

Lectures, dans `availability.ts` : `getDaySlots`, `getAvailableDays` (62 jours au plus), `getNextSlot`.

Écritures, dans `service.ts`, **seule porte d'entrée** pour modifier un rendez-vous : `createAppointment`, `rescheduleAppointment`, `cancelAppointment`, `setAttendance`. Un refus attendu lève une `BookingError` dont le `message` est affichable tel quel et le `code` exploitable.

- `channel: "client"` applique le délai minimal, l'horizon, la grille et la limite d'annulation. `channel: "salon"` les lève, mais jamais les horaires ni les chevauchements. À la création, le canal se déduit de `origin`.
- Ces fonctions ne vérifient **pas** les droits. L'action appelante s'en charge.

### Validations simultanées

1. `pg_advisory_xact_lock` par jour : les réservations d'une même date passent l'une après l'autre.
2. Contrainte d'exclusion `appointments_no_overlap` : dernier mot, quel que soit le chemin d'écriture. Le service rejoue la transaction, qui voit alors l'état à jour et répond « créneau pris ».
3. `lockTeam` : les réservations prennent un verrou partagé sur l'équipe. **Toute écriture d'horaires, de congés, de fermetures ou de blocage doit commencer par `lockTeam(transaction, "update")`**, puis vérifier les rendez-vous déjà pris.

## Droits

- `requireStaff()`, `requireOwner()` et `requireRole("client")` (dans `server/auth/session.ts`) s'appellent au début de **chaque page protégée et de chaque action serveur**. La mise en page n'est pas réévaluée à chaque navigation et `proxy.ts` ne regarde que la présence du cookie : ni l'un ni l'autre ne protège une donnée.
- Côté client, un rendez-vous s'atteint par son jeton (`findByManageToken`) ou par `user.customerId`, jamais par un identifiant reçu du navigateur.
- Avant une réservation en ligne, appeler `consumeRateLimit(db(), RATE_LIMITS.booking, await clientAddress())`.
- Une inscription ne reprend pas les rendez-vous pris auparavant sans compte avec la même adresse, puisque celle-ci n'est pas vérifiée.

## Cache et rendu

Le projet utilise les *Cache Components* de Next.js 16 : une page est prérendue, sauf ce qui dépend de la requête.

- Une lecture non mise en cache, `cookies()`, `searchParams`, `params` ou `new Date()` doit se trouver dans un composant placé sous `<Suspense>`. Pour l'heure courante, appeler d'abord `await connection()`.
- Les lectures publiques de `server/salon/public-data.ts` sont en cache. Après une écriture, l'action appelle `updateTag(CACHE_TAGS.catalogue | team | salon)`.
- Les données privées et l'agenda ne sont pas mis en cache.
- Le routeur garde les pages visitées dans le document, masquées : l'état d'un formulaire survit à une navigation. Dans Playwright, préférer `getByRole`, qui ignore les éléments masqués.
- Le build lit la base pour prérendre l'accueil : elle doit être migrée et peuplée avant `npm run build`.

## Ajouter un écran à l'espace salon

1. Créer `src/app/salon/<nom>/page.tsx` sur le modèle des pages existantes : un composant de page synchrone, un `<Suspense>`, puis un composant asynchrone qui commence par `await requireStaff()` ou `await requireOwner()`.
2. Déclarer le lien dans `components/salon/navigation.ts`, avec `ownerOnly`.
3. Placer les lectures dans `server/`, et les actions dans un fichier `"use server"` : droits, validation zod (`lib/validation.ts`), appel du service, puis `refresh()` ou `updateTag`.
4. Afficher les erreurs avec `Alert` ou l'attribut `error` des champs, les réussites avec `useToast()`.

Composants disponibles dans `components/ui` : `Button`, `SubmitButton`, `TextField`, `TextAreaField`, `SelectField`, `Checkbox`, `Dialog`, `useToast`, `Tabs`, `Card`, `StatusBadge`, `Alert`, `EmptyState`, `Skeleton`, `useFocusFirstError`.

## Modifier le schéma

1. Modifier `src/db/schema.ts`.
2. `npm run db:generate -- --name=<description>`, puis relire le SQL produit.
3. `npm run db:migrate`.

Les contraintes d'exclusion ne sont pas décrites dans le schéma Drizzle : elles sont écrites à la main dans `0001_contraintes_exclusion.sql`.

## Tests

- `npm run test:unit` : moteur, dates, formats, mots de passe. Sans base.
- `npm run test:integration` : service, comptes, peuplement, sur la base `TEST_DATABASE_URL`, créée au besoin et **vidée** à chaque lancement. Son nom doit finir par `_test`.
- Toutes les fonctions de service acceptent `now` : les tests fixent l'heure au lieu de la simuler.
- `npm run screens` : captures dans `.screens/`, l'application étant lancée. Ajouter les nouveaux écrans à `SCENES`.
