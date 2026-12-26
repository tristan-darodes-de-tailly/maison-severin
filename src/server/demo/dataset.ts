/** Données fixes de la démonstration : salon, équipe, catalogue, prénoms et noms. */
import type { StylistPattern } from "@/db/schema";
import type { Weekday } from "@/lib/time";
import { DEMO_ACCOUNTS } from "./accounts";

/** « 9 h 30 » s'écrit `hour(9, 30)`. */
const hour = (hours: number, minutes = 0) => hours * 60 + minutes;
type Range = [start: number, end: number];

export const SALON = {
  name: "Maison Séverin",
  // Tranche réservée aux œuvres de fiction.
  phone: "0465710017",
  email: "bonjour@maison-severin.example",
  address: "Lyon 1er",
};

export const OPENING_HOURS: Partial<Record<Weekday, Range[]>> = {
  2: [[hour(9), hour(19)]],
  3: [[hour(9), hour(19)]],
  4: [[hour(10), hour(21)]],
  5: [[hour(9), hour(19)]],
  6: [[hour(9), hour(18)]],
};

export type Audience = "men" | "women" | "children";

export const CATEGORIES = [
  {
    slug: "coupes",
    name: "Coupes",
    description: "Diagnostic, shampoing et coiffage compris.",
    services: [
      { slug: "coupe-courte", name: "Coupe cheveux courts ou mi-longs", description: "Jusqu’aux épaules.", duration: 45, buffer: 5, price: 4800 },
      { slug: "coupe-longue", name: "Coupe cheveux longs", description: "Sous les épaules, séchage compris.", duration: 60, buffer: 5, price: 5800 },
      { slug: "coupe-homme", name: "Coupe homme", description: "Ciseaux ou tondeuse, contours au rasoir.", duration: 30, buffer: 5, price: 2900 },
      { slug: "coupe-enfant", name: "Coupe enfant", description: "Moins de 12 ans.", duration: 30, buffer: 0, price: 2000 },
      { slug: "frange", name: "Retouche de frange", description: "Entre deux coupes.", duration: 15, buffer: 0, price: 1000 },
    ],
  },
  {
    slug: "barbe",
    name: "Barbe",
    description: "Serviette chaude à chaque passage.",
    services: [
      { slug: "barbe", name: "Taille de barbe", description: "Forme, contours et huile de soin.", duration: 20, buffer: 5, price: 1800 },
      { slug: "rasage", name: "Rasage à l’ancienne", description: "Coupe-chou, mousse montée au blaireau.", duration: 35, buffer: 10, price: 3000 },
      { slug: "coupe-barbe", name: "Coupe et barbe", description: "Les deux, d’un seul geste.", duration: 50, buffer: 5, price: 4400 },
    ],
  },
  {
    slug: "couleur",
    name: "Couleur",
    description: "Coloration sans ammoniaque, coiffage en supplément.",
    services: [
      { slug: "racines", name: "Racines", description: "Jusqu’à trois centimètres de repousse.", duration: 75, buffer: 10, price: 5200 },
      { slug: "couleur", name: "Couleur complète", description: "Des racines aux pointes.", duration: 105, buffer: 10, price: 7800 },
      { slug: "balayage", name: "Balayage", description: "Éclaircissement à main levée et patine.", duration: 150, buffer: 15, price: 12500 },
      { slug: "patine", name: "Patine", description: "Ravive un reflet entre deux couleurs.", duration: 30, buffer: 5, price: 2800 },
    ],
  },
  {
    slug: "soins",
    name: "Soins et coiffage",
    description: "Seuls, ou en complément d’une coupe.",
    services: [
      { slug: "soin", name: "Soin profond", description: "Hydratation ou réparation, massage au bac.", duration: 30, buffer: 5, price: 2600 },
      { slug: "boucles", name: "Rituel boucles", description: "Lavage doux, définition et séchage au diffuseur.", duration: 50, buffer: 5, price: 4200 },
      { slug: "brushing", name: "Brushing", description: "Lisse, souple ou volume.", duration: 30, buffer: 5, price: 3000 },
      { slug: "attache", name: "Attache de cérémonie", description: "Essai sur demande.", duration: 60, buffer: 10, price: 7200 },
    ],
  },
] as const;

export type ServiceSlug = (typeof CATEGORIES)[number]["services"][number]["slug"];

/** Ce qu'un client demande en une visite, avec sa fréquence relative. */
interface Visit {
  audience: Audience;
  services: ServiceSlug[];
  weight: number;
}

interface TeamMember {
  slug: string;
  email: string;
  firstName: string;
  lastName: string;
  title: string;
  bio: string;
  pattern: StylistPattern;
  hours: Partial<Record<Weekday, Range[]>>;
  services: ServiceSlug[];
  visits: Visit[];
}

export const TEAM: TeamMember[] = [
  {
    slug: "severin",
    email: DEMO_ACCOUNTS.owner,
    firstName: "Séverin",
    lastName: "Aubrac",
    title: "Fondateur, barbier",
    bio: "Vingt ans de ciseaux. Il coupe net et parle peu, sauf de vélo.",
    pattern: "straight",
    hours: {
      2: [[hour(9), hour(13)], [hour(14), hour(18)]],
      3: [[hour(9), hour(13)]],
      5: [[hour(9), hour(13)], [hour(14), hour(19)]],
      6: [[hour(9), hour(13)], [hour(13, 45), hour(18)]],
    },
    services: ["coupe-homme", "coupe-courte", "coupe-enfant", "barbe", "rasage", "coupe-barbe"],
    visits: [
      { audience: "men", services: ["coupe-homme"], weight: 5 },
      { audience: "men", services: ["coupe-barbe"], weight: 4 },
      { audience: "men", services: ["rasage"], weight: 3 },
      { audience: "women", services: ["coupe-courte"], weight: 2 },
    ],
  },
  {
    slug: "nina",
    email: "nina@maison-severin.example",
    firstName: "Nina",
    lastName: "Morvan",
    title: "Coloriste",
    bio: "Elle regarde la lumière avant les cheveux. Balayages et blonds discrets.",
    pattern: "wave",
    hours: {
      2: [[hour(10), hour(14)], [hour(15), hour(19)]],
      3: [[hour(9), hour(13)], [hour(14), hour(18)]],
      4: [[hour(12), hour(16)], [hour(17), hour(21)]],
      6: [[hour(9), hour(13)], [hour(14), hour(18)]],
    },
    services: ["coupe-courte", "coupe-longue", "frange", "racines", "couleur", "balayage", "patine", "soin", "brushing"],
    visits: [
      { audience: "women", services: ["racines", "brushing"], weight: 4 },
      { audience: "women", services: ["balayage"], weight: 4 },
      { audience: "women", services: ["couleur", "brushing"], weight: 3 },
      { audience: "women", services: ["patine", "coupe-courte"], weight: 2 },
      { audience: "women", services: ["coupe-longue"], weight: 2 },
    ],
  },
  {
    slug: "malo",
    email: DEMO_ACCOUNTS.staff,
    firstName: "Malo",
    lastName: "Kerdoncuff",
    title: "Barbier",
    bio: "Le spécialiste du dégradé. Précis au millimètre, ponctuel à la minute.",
    pattern: "fade",
    hours: {
      3: [[hour(10), hour(14)], [hour(15), hour(19)]],
      4: [[hour(10), hour(14)], [hour(15), hour(20)]],
      5: [[hour(10), hour(14)], [hour(15), hour(19)]],
      6: [[hour(9), hour(12, 30)], [hour(13, 30), hour(18)]],
    },
    services: ["coupe-homme", "coupe-enfant", "barbe", "rasage", "coupe-barbe"],
    visits: [
      { audience: "men", services: ["coupe-homme"], weight: 5 },
      { audience: "men", services: ["coupe-barbe"], weight: 5 },
      { audience: "men", services: ["barbe"], weight: 2 },
      { audience: "children", services: ["coupe-enfant"], weight: 2 },
    ],
  },
  {
    slug: "lila",
    email: "lila@maison-severin.example",
    firstName: "Lila",
    lastName: "Benhaddou",
    title: "Coupe et boucles",
    bio: "Formée à la coupe sur cheveux secs. Les boucles, elle les laisse vivre.",
    pattern: "curl",
    hours: {
      2: [[hour(9), hour(12, 30)], [hour(13, 30), hour(17)]],
      4: [[hour(13), hour(17)], [hour(17, 30), hour(21)]],
      5: [[hour(9), hour(12, 30)], [hour(13, 30), hour(17, 30)]],
      6: [[hour(10), hour(14)], [hour(15), hour(18)]],
    },
    services: ["coupe-courte", "coupe-longue", "coupe-homme", "coupe-enfant", "frange", "patine", "soin", "boucles", "brushing", "attache"],
    visits: [
      { audience: "women", services: ["coupe-longue"], weight: 5 },
      { audience: "women", services: ["coupe-courte", "soin"], weight: 4 },
      { audience: "women", services: ["boucles", "soin"], weight: 4 },
      { audience: "women", services: ["attache"], weight: 1 },
      { audience: "children", services: ["coupe-enfant"], weight: 2 },
    ],
  },
];

export const FIRST_NAMES: Record<Audience, string[]> = {
  women: ["Adèle", "Agathe", "Alice", "Amina", "Anaïs", "Aurore", "Capucine", "Chloé", "Clémence", "Coline", "Diane", "Elsa", "Émilie", "Fatou", "Flore", "Hanna", "Héloïse", "Jeanne", "Joséphine", "Justine", "Leïla", "Louise", "Lucie", "Madeleine", "Manon", "Margaux", "Mathilde", "Nadia", "Noémie", "Olivia", "Pauline", "Rose", "Salomé", "Sarah", "Solène", "Suzanne", "Valentine", "Yasmine", "Zoé"],
  men: ["Adrien", "Amir", "Antoine", "Arthur", "Baptiste", "Bastien", "Clément", "Côme", "Damien", "Étienne", "Félix", "Gabriel", "Guillaume", "Hugo", "Idriss", "Jules", "Karim", "Léon", "Lucas", "Marius", "Mathieu", "Nathan", "Nicolas", "Noé", "Oscar", "Paul", "Quentin", "Rayan", "Robin", "Romain", "Samuel", "Simon", "Théo", "Victor", "Yanis"],
  children: ["Augustin", "Billie", "Éden", "Gaspard", "Iris", "Lou", "Mila", "Naël", "Sacha", "Timothé"],
};

export const LAST_NAMES = ["Achard", "Barbier", "Bellanger", "Benali", "Berthet", "Blanchard", "Bonnefoy", "Bouvard", "Carlier", "Chambon", "Charvet", "Chevrier", "Cissé", "Collet", "Cordier", "Dalmasso", "Delorme", "Desmoulins", "Diallo", "Dufour", "Dumortier", "Fabre", "Faucher", "Ferrand", "Fontanel", "Gaillard", "Garnier", "Giraudon", "Gonnet", "Guichard", "Haddad", "Jacquemin", "Jourdan", "Kaci", "Lacombe", "Lambert", "Laurencin", "Lefort", "Mallet", "Marchetti", "Mercier", "Meunier", "Monnet", "Nguyen", "Ollier", "Pasquier", "Pelletier", "Perrachon", "Poncet", "Rambaud", "Revol", "Rivoire", "Rochas", "Roussel", "Sabatier", "Savary", "Tissot", "Traoré", "Vallet", "Verdier", "Vialle", "Zerbib"];

const SHARED_NOTES = [
  "Préfère le silence pendant la coupe.",
  "Cuir chevelu sensible : eau tiède.",
  "Allergie au parfum. Produits neutres uniquement.",
  "Épi marqué à l’arrière gauche.",
  "Toujours en avance de dix minutes.",
  "Prévenir par SMS plutôt que par téléphone.",
];

export const CUSTOMER_NOTES: Record<Audience, string[]> = {
  women: [
    ...SHARED_NOTES,
    "Café allongé, sans sucre.",
    "Couleur : base 6, reflet doré. Voir fiche technique.",
    "Test de sensibilité fait en septembre.",
    "Vient souvent avec son chien, prévoir le tapis.",
  ],
  men: [
    ...SHARED_NOTES,
    "Laisser de la longueur sur le dessus.",
    "Demande en général un dégradé bas, contours au rasoir.",
    "Vient souvent avec son chien, prévoir le tapis.",
  ],
  children: [
    "Épi marqué à l’arrière gauche.",
    "N’aime pas le bruit de la tondeuse : ciseaux seulement.",
    "Vient avec son frère, prévoir deux créneaux de suite.",
  ],
};

export const BOOKING_NOTES = [
  "Je risque d’avoir cinq minutes de retard.",
  "J’aimerais raccourcir de cinq centimètres environ.",
  "Première visite, sur les conseils d’une amie.",
  "Est-il possible d’avoir le fauteuil près de la fenêtre ?",
  "C’est pour un mariage le lendemain.",
  "Je viens avec une photo pour vous montrer.",
];
