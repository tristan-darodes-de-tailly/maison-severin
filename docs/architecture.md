# Architecture

Guide pour reprendre le code. Le besoin et les règles métier sont dans [cahier-des-charges.md](cahier-des-charges.md).

## Arborescence

```
drizzle/                    migrations SQL versionnées
scripts/                    migration, peuplement, remise à zéro, captures
src/
  app/
    (public)/               accueil, connexion, compte, page d'un rendez-vous
    (parcours)/             réserver et déplacer : en-tête réduit, sans pied de page
    salon/                  espace salon, protégé par rôle
    api/disponibilites      créneaux d'une sélection de prestations
    api/salon/              agenda, planning et recherche de clients, réservés à l'équipe
    api/demo/reinitialiser  remise à zéro nocturne
    manifest.ts             application installable
  components/
    ui/                     composants de base (visibles sur /composants)
    brand/                  emblème et portraits
    booking/                parcours de réservation et sélecteur d'horaire
    appointment/            billet, déplacement, annulation, aperçu de courriel
    salon/                  agenda/, dashboard/, clients/, catalogue/, team/, settings/
    public/ account/        composants propres à une face
  db/                       schéma Drizzle, connexion, migrations
  domain/booking/           moteur de créneaux, fonctions pures
  lib/                      dates, formats, validation zod, environnement
  server/
    booking/                service de réservation et disponibilités
    salon/                  lectures et écritures de l'espace salon ; public-data.ts est en cache
    account/                rendez-vous et réglages du client connecté
    auth/                   comptes, sessions, rôles, actions de connexion
    mail/                   rédaction et boîte d'envoi
    security/               limitation de débit
    demo/                   peuplement
  proxy.ts                  filtre des pages protégées, 404 des liens inconnus
public/sw.js, hors-ligne.html
tests/unit, tests/integration, tests/e2e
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
| `computeCalendar` | tous les créneaux de l'horizon, avec les jours de repos, pour le sélecteur |
| `findRefusal` | `null` si un instant est réservable, sinon le motif |
| `leastBusyStylist` | attribution « sans préférence » |

Les battements de toutes les prestations sont regroupés après la dernière : `ends_at` est l'heure annoncée au client, `blocked_until` la fin d'occupation du coiffeur. Les pauses sont les trous entre deux plages de travail.

## Réserver (`server/booking`)

Lectures, dans `calendar.ts` : `getBookingCalendar` et `getRescheduleCalendar`, tous les créneaux de l'horizon en une fois.

Écritures, dans `service.ts`, **seule porte d'entrée** pour modifier un rendez-vous : `createAppointment`, `rescheduleAppointment`, `cancelAppointment`, `setAttendance`. Un refus attendu lève une `BookingError` dont le `message` est affichable tel quel et le `code` exploitable.

- `channel: "client"` applique le délai minimal, l'horizon, la grille et la limite d'annulation. `channel: "salon"` les lève, mais jamais les horaires ni les chevauchements. À la création, le canal se déduit de `origin`.
- Ces fonctions ne vérifient **pas** les droits. L'action appelante s'en charge.

### Validations simultanées

1. `pg_advisory_xact_lock` par jour : les réservations d'une même date passent l'une après l'autre.
2. Contrainte d'exclusion `appointments_no_overlap` : dernier mot, quel que soit le chemin d'écriture. Le service rejoue la transaction, qui voit alors l'état à jour et répond « créneau pris ».
3. `lockTeam` : les réservations prennent un verrou partagé sur l'équipe. **Toute écriture d'horaires, de congés, de fermetures ou de blocage doit commencer par `lockTeam(transaction, "update")`**, puis vérifier les rendez-vous déjà pris.

## Parcours client

### L'adresse porte l'état

`/reserver?prestation=a,b&coiffeur=malo&jour=2027-01-12&heure=14:30&etape=coordonnees`. `lib/booking-draft.ts` est le seul endroit qui lit (`readDraft`) et écrit (`bookingHref`) cette adresse. `readDraft` écarte ce qui est inconnu et ramène à la première étape encore incomplète : un lien modifié à la main reste sans danger.

- Choisir remplace l'entrée d'historique, changer d'étape en ajoute une : le bouton retour remonte étape par étape.
- Les coordonnées saisies n'entrent jamais dans l'adresse. Elles restent en mémoire, y compris quand le créneau vient d'être pris.
- Le navigateur reçoit tout le calendrier en une fois (`server/booking/calendar.ts`) : changer de jour ou de coiffeur est immédiat. Il est relu quand la personne revient sur l'onglet. Cette lecture n'est qu'indicative, `createAppointment` revérifie tout.

`SchedulePicker` sert à réserver comme à déplacer, avec une source différente (`useCalendar(url)`).

### Lien personnel

`/rendez-vous/[token]` et ses sous-pages passent par `getAppointmentByToken`, qui donne aussi la phase : `open`, `locked` (limite dépassée), `past` ou `cancelled`.

- Un jeton inconnu reçoit son 404 dans `proxy.ts`. `notFound()` dans une page prérendue arriverait après l'envoi du code 200.
- Le jeton est un secret : ces pages posent `referrer: "no-referrer"` et n'affichent pas le téléphone du client. Toute nouvelle page sous ce chemin doit faire de même.
- `agenda.ics` est produit par `server/booking/ics.ts`, à l'heure de Paris avec la définition du fuseau. `SEQUENCE` augmente à chaque modification.

### Compte

`changeCredentials` exige le mot de passe actuel, limite les essais et ferme les autres sessions. En démonstration, les comptes partagés gardent leurs identifiants, le nom et le téléphone restent modifiables. `rebookHref` compose le lien « Reprendre le même » en laissant de côté ce qui n'est plus proposé.

### Courriels

`server/mail/templates.ts` écrit en tableaux et styles en ligne, sans image ni feuille de style : c'est ce que les messageries respectent. En démonstration, `/rendez-vous/[token]/courriel` les affiche dans un cadre isolé.

### Application installée

`public/sw.js` ne sert qu'une page hors ligne et ne garde aucune page ni aucun créneau. Il n'est enregistré qu'en production ; en développement, celui d'un build précédent est retiré. Après une modification de `hors-ligne.html`, changer le nom `CACHE`. Les icônes se régénèrent avec `npm run icons`.

## Espace salon

### Agenda (`components/salon/agenda`)

- L'adresse porte le jour, la vue et le coiffeur (`lib/agenda-link.ts`). `use-agenda.ts` lit `/api/salon/agenda`, garde les jours voisins et relit régulièrement, sauf pendant un glissement.
- `geometry.ts` contient les calculs de la grille, sans React : position, aimantation, zones hachurées, taux, signalements (`markOf`). `slot-check.ts` juge une heure saisie dans un formulaire. Les deux appellent `findRefusal`, le moteur du serveur : l'écran et le service donnent le même motif.
- Un déplacement passe par `move()`, qu'il vienne de la souris ou du panneau « Déplacer… ». `useOptimistic` change l'écran tout de suite ; si le serveur refuse, le bloc revient à sa place et une notification dit pourquoi.
- Le glissement (`use-drag.ts`) part aussitôt à la souris, et après un appui long au doigt pour laisser défiler la grille. Au clavier, on ouvre le rendez-vous puis « Déplacer… ».
- Sous 768 px, `DayList` et `WeekList` remplacent la grille.

### Modifier la présence de l'équipe

Horaires, congés, ouverture, fermetures, prestations réalisées et activation passent par `changeStaffing` (`server/salon/impact.ts`), qui prend le verrou d'équipe, écrit, puis cherche les rendez-vous à venir qui ne tiennent plus. S'il y en a, la transaction est annulée et l'action rend leur liste. L'écran la montre (`ImpactDialog`) et renvoie la demande avec leurs identifiants dans `acceptedIds`. Un rendez-vous apparu entre-temps n'est pas dans la liste acceptée : la confirmation est redemandée. Un rendez-vous accepté reste à l'agenda, signalé « À replacer ».

### Catalogue

Une prestation déjà réservée ne se supprime pas, elle se désactive. Les lignes d'un rendez-vous gardent le nom, la durée et le prix du jour de la réservation.

### Chiffres (`server/salon/stats.ts`)

Les définitions sont en tête du fichier. Le mois en cours se compare aux mêmes jours du mois précédent. Il n'y a pas de comparaison si l'historique ne couvre pas la période. Limite connue : le remplissage d'une période passée se calcule avec les horaires d'aujourd'hui, car les anciens ne sont pas conservés.

Graphiques : une teinte par série, valeurs écrites, et un tableau équivalent (`ChartTable`).

## Droits

- `requireStaff()`, `requireOwner()` et `requireRole("client")` (dans `server/auth/session.ts`) s'appellent au début de **chaque page protégée et de chaque action serveur**. La mise en page n'est pas réévaluée à chaque navigation et `proxy.ts` ne regarde que la présence du cookie : ni l'un ni l'autre ne protège une donnée.
- Côté client, un rendez-vous s'atteint par son jeton (`findByManageToken`) ou par `user.customerId`, jamais par un identifiant reçu du navigateur.
- Les routes `api/salon/*` commencent par `refuseUnlessStaff()`, qui répond 401 ou 403.
- Un coiffeur voit tout l'agenda et peut y prendre, déplacer, annuler et pointer. Il ne bloque que sa colonne, et ne voit ni les chiffres ni le total dépensé d'un client.
- `tests/integration/salon-access.test.ts` appelle chaque action exportée comme inconnu, client et coiffeur. Une action ajoutée sans entrée dans `validInputs` fait échouer le test.
- Avant une réservation en ligne, appeler `consumeRateLimit(db(), RATE_LIMITS.booking, await clientAddress())`.
- Un coiffeur désactivé perd son accès : `isAccessCut` est vérifié à chaque lecture de session et à la connexion, après le mot de passe. Le gérant n'est jamais enfermé dehors.
- En ligne, un même client n'a qu'un rendez-vous à la fois (`already_booked`) ; le salon, lui, peut en prendre deux pour une même fiche.
- `APP_URL` est obligatoire, en `https` hors du poste local : le cookie de session « secure » en dépend.
- `next.config.ts` pose la politique de sécurité du contenu. Une ressource d'un autre domaine y serait bloquée : l'y déclarer.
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
4. Appeler l'action avec `useSalonAction()`, qui gère l'attente, la notification, les erreurs de champ et la confirmation d'impact.
5. Afficher les erreurs avec `Alert` ou l'attribut `error` des champs, les réussites avec `useToast()`.

Composants disponibles dans `components/ui` : `Button`, `SubmitButton`, `TextField`, `TextAreaField`, `SelectField`, `Checkbox`, `Switch`, `SegmentedButtons`, `Pagination`, `Dialog`, `useToast`, `Tabs`, `Card`, `StatusBadge`, `Alert`, `EmptyState`, `Skeleton`, `useFocusFirstError`.

## Modifier le schéma

1. Modifier `src/db/schema.ts`.
2. `npm run db:generate -- --name=<description>`, puis relire le SQL produit.
3. `npm run db:migrate`.

Les contraintes d'exclusion ne sont pas décrites dans le schéma Drizzle : elles sont écrites à la main dans `0001_contraintes_exclusion.sql`.

## Tests

- `npm run test:unit` : moteur, dates, formats, mots de passe. Sans base.
- `npm run test:integration` : service, comptes, peuplement, sur la base `TEST_DATABASE_URL`, créée au besoin et **vidée** à chaque lancement. Son nom doit finir par `_test`.
- Toutes les fonctions de service acceptent `now` : les tests fixent l'heure au lieu de la simuler.
- `npm run test:e2e` : parcours complets en gabarit téléphone, avec le Chrome de la machine. `tests/e2e/server.ts` repeuple la base de test, construit dans `.next/e2e` et sert sur le port 3201. Ne pas lancer en même temps que les tests d'intégration, qui vident la même base. Chaque test a sa propre adresse IP fictive, pour la limitation de débit. Rapport dans `.playwright/`. `E2E_WEBKIT=1` les rejoue sous WebKit en gabarit iPhone 13, `E2E_WEBKIT="iPhone SE"` sur un autre appareil ; `WEBKIT_EXECUTABLE` désigne un lanceur si des bibliothèques manquent au système.
- `npm run screens` : captures dans `.screens/`, l'application étant lancée. Ajouter les nouveaux écrans à `SCENES`, ou à `SALON_SCENES` pour l'espace salon, capturé aussi en 1024 px.
