# Maison Séverin — cahier des charges de l'application de réservation

Application web de prise de rendez-vous pour un salon de coiffure et barbier. Projet de démonstration : le salon est fictif, le niveau d'exigence est celui d'une vraie commande.

## 1. Le client (fictif)

- **Maison Séverin**, coiffeur et barbier à Lyon, quatre coiffeurs, ouvert du mardi au samedi.
- Aujourd'hui, les rendez-vous se prennent par téléphone et sur un carnet. Le salon perd des appels pendant les coupes et subit des rendez-vous non honorés.
- Ce qu'il attend : que ses clients réservent seuls, à toute heure, depuis leur téléphone ; que l'équipe voie son planning et le corrige en deux gestes ; des chiffres simples sur l'activité.

## 2. Les deux faces de l'application

### Côté client (public, pensé d'abord pour le téléphone)

- **Accueil du salon** : présentation courte, prestations et tarifs, équipe, horaires, bouton « Prendre rendez-vous ».
- **Réservation en quatre étapes** :
  1. choix d'une ou plusieurs prestations (durée et prix cumulés affichés) ;
  2. choix du coiffeur, ou « sans préférence » ;
  3. choix du jour et de l'heure parmi les créneaux réellement disponibles ;
  4. coordonnées (sans compte obligatoire) et confirmation.
- **Confirmation** : récapitulatif, référence, ajout à l'agenda (fichier `.ics`), lien personnel pour gérer le rendez-vous.
- **Gestion par lien personnel** : déplacer ou annuler jusqu'à la limite fixée par le salon.
- **Compte client** (facultatif) : rendez-vous à venir et passés, reprendre le même rendez-vous en un geste.
- **Installable** sur l'écran d'accueil du téléphone (manifeste, icônes, service worker minimal).

### Côté salon (espace protégé)

- **Tableau de bord** : rendez-vous du jour, chiffre d'affaires du mois, taux de remplissage, nouveaux clients, rendez-vous non honorés, graphiques d'activité.
- **Agenda** : vues jour et semaine, une colonne par coiffeur ; création d'un rendez-vous pris par téléphone ; déplacement par glisser-déposer avec contrôle des conflits ; statuts (confirmé, honoré, non honoré, annulé) ; blocage d'une plage (pause, absence).
- **Clients** : recherche, fiche avec historique, notes, total dépensé.
- **Prestations** : catégories, durée, temps de battement, prix, activation.
- **Équipe** : horaires par jour de la semaine, congés, prestations réalisées par chacun.
- **Réglages** : horaires d'ouverture, pas des créneaux, délai minimal avant un rendez-vous, horizon de réservation, limite d'annulation.
- **Courriels** : aucun envoi réel en démonstration. Les messages (confirmation, rappel, annulation, déplacement) sont rédigés, mis en forme et enregistrés dans une boîte d'envoi consultable depuis l'espace salon.
- **Rôles** : le gérant voit tout ; un coiffeur voit l'agenda et les clients, sans les réglages ni les chiffres.

## 3. Règles métier

- Un créneau est proposé si, pour un coiffeur qui réalise toutes les prestations choisies : la durée totale (prestations et battement) tient dans ses horaires, hors pauses, congés et fermetures ; il ne chevauche aucun rendez-vous non annulé ; il respecte le délai minimal et l'horizon de réservation.
- « Sans préférence » propose l'union des créneaux et attribue le coiffeur le moins chargé ce jour-là.
- Fuseau du salon : `Europe/Paris`. Les instants sont stockés en UTC. Les changements d'heure sont gérés et testés.
- **Aucune double réservation possible**, même si deux personnes valident au même instant : la base de données l'interdit par une contrainte d'exclusion sur le coiffeur et la plage horaire, et l'application traite proprement le refus.
- Annulation et déplacement par le client jusqu'à 12 heures avant (réglable).
- Valeurs par défaut : pas de 15 minutes, délai minimal de 2 heures, horizon de 60 jours.

## 4. Direction artistique

- **Ambiance** : nette, lumineuse, contemporaine ; l'application d'un salon qui a du style, pas un logiciel de gestion gris.
- **Couleurs** : blanc froid et gamme de gris neutres, noir franc pour les titres, **vermillon `#ff4a1c`** comme couleur de marque et d'action. Les statuts ont leurs propres couleurs, distinctes du vermillon, et ne reposent jamais sur la seule couleur (icône ou libellé).
- **Typographie** : une linéale de caractère pour la marque et les grands titres côté client (Bricolage Grotesque ou équivalent), une linéale d'interface très lisible pour le reste (Geist ou équivalent), chiffres tabulaires dans les tableaux et l'agenda.
- **Côté client** : généreux, gros boutons, une action principale par écran, transitions courtes entre les étapes.
- **Côté salon** : dense mais aéré, pensé pour une tablette posée à la caisse et pour un écran d'ordinateur ; utilisable au téléphone pour consulter.
- Thème sombre : seulement si le temps le permet, et sans dégrader le thème clair.

Cette direction doit trancher avec un site vitrine sombre et dessiné au trait, et avec un portfolio clair aux tons pastel.

## 5. Exigences techniques

- **Socle** : Next.js (dernière version stable, App Router, composants serveur, actions serveur), TypeScript strict, Tailwind CSS v4.
- **Données** : PostgreSQL, Drizzle ORM, migrations versionnées. En local, la base tourne dans un conteneur ; en production, n'importe quel PostgreSQL géré (Neon, Supabase, Vercel Postgres).
- **Authentification** : comptes par courriel et mot de passe, mots de passe hachés (scrypt ou argon2), sessions en base avec cookie `httpOnly`, rôles `owner`, `staff`, `client`. Chaque action serveur revérifie les droits.
- **Validation** : zod sur toutes les entrées, côté serveur.
- **Sécurité** : limitation du nombre de tentatives de connexion et de réservations par adresse, jetons de gestion non devinables, aucune donnée d'un client visible par un autre, aucun secret dans le dépôt (`.env.example` fourni).
- **Tests** :
  - unitaires (Vitest) sur le moteur de créneaux : horaires, pauses, congés, battement, chevauchements, délai, horizon, « sans préférence », changements d'heure ;
  - d'intégration sur la création de rendez-vous, dont le cas de deux validations simultanées ;
  - de bout en bout (Playwright, avec le Chrome installé sur la machine) sur le parcours de réservation et sur la connexion à l'espace salon.
- **Accessibilité** : navigation au clavier, focus visible, contrastes AA, formulaires étiquetés, erreurs annoncées, glisser-déposer doublé d'une alternative au clavier ou par menu.
- **Adaptatif** : de 360 px à 1920 px.
- **Qualité** : ESLint et `tsc` sans erreur, build de production qui passe, intégration continue décrite dans un workflow GitHub Actions (lint, types, tests avec un service PostgreSQL).

## 6. Mode démonstration

- Un bandeau discret indique que les données sont fictives.
- La page de connexion propose deux accès en un clic : « Entrer comme gérant » et « Entrer comme coiffeur ».
- Un script de peuplement crée des données réalistes **ancrées sur la date du jour** : environ 460 clients (pour des visites espacées de façon crédible), 60 jours d'historique pour les statistiques, 14 jours de rendez-vous à venir. Le générateur est déterministe (graine fixe).
- Une route protégée par un secret réinitialise les données, pour une tâche planifiée nocturne une fois l'application en ligne.

## 7. Données fictives

- Téléphone : `04 65 71 00 17` (tranche réservée aux œuvres de fiction).
- Courriels en `.example`.
- Adresse : « Lyon 1er », sans numéro de rue.
- Noms de clients et de coiffeurs inventés ; aucune photo de personne réelle (initiales ou illustrations).
- Pied de page public : « Application de démonstration. Maison Séverin est un salon fictif. Conception et développement : Tristan Darodes de Tailly », avec un lien vers `https://tristan-darodes-de-tailly-portfolio.vercel.app/`.

## 8. Livrables

- Le code, versionné par petits commits lisibles.
- Un `README.md` en français : présentation, captures, pile technique, schéma des données, lancement local, tests, déploiement.
- `.env.example`, fichier `compose.yaml` pour la base locale, script de peuplement.
