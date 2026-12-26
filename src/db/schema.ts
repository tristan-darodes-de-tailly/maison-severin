/**
 * Modèle de données.
 *
 * Conventions : instants en `timestamptz`, prix en centimes, durées en minutes,
 * heures d'horaires en minutes locales depuis minuit.
 *
 * Trois contraintes d'exclusion ne s'expriment pas avec Drizzle et vivent dans
 * la migration `0001_contraintes_exclusion.sql` : elles interdisent les
 * chevauchements de rendez-vous et de plages horaires.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => instant("created_at").notNull().defaultNow();
const updatedAt = () =>
  instant("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const userRole = pgEnum("user_role", ["owner", "staff", "client"]);
export const timeOffKind = pgEnum("time_off_kind", ["vacation", "absence", "break", "closure"]);
export const appointmentStatus = pgEnum("appointment_status", [
  "confirmed",
  "completed",
  "no_show",
  "cancelled",
]);
export const appointmentOrigin = pgEnum("appointment_origin", ["online", "phone", "walk_in"]);
export const actor = pgEnum("actor", ["client", "salon"]);
export const emailKind = pgEnum("email_kind", [
  "confirmation",
  "reminder",
  "reschedule",
  "cancellation",
]);
export const emailStatus = pgEnum("email_status", ["queued", "discarded"]);

/* ------------------------------------------------------------------ Comptes */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull().default("client"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("users_email_key").on(t.email),
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** Empreinte SHA-256 du jeton : le jeton lui-même n'existe que dans le cookie. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: instant("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

/** Compteurs à fenêtre fixe, partagés par toutes les instances du serveur. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (t) => [index("rate_limits_expires_at_idx").on(t.expiresAt)],
);

/* -------------------------------------------------------------------- Salon */

export const salonSettings = pgTable(
  "salon_settings",
  {
    /** Une seule ligne, garantie par une contrainte. */
    id: smallint("id").primaryKey().default(1),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    address: text("address").notNull(),
    timeZone: text("time_zone").notNull().default("Europe/Paris"),
    slotStepMinutes: smallint("slot_step_minutes").notNull().default(15),
    minNoticeMinutes: integer("min_notice_minutes").notNull().default(120),
    horizonDays: smallint("horizon_days").notNull().default(60),
    cancellationLimitMinutes: integer("cancellation_limit_minutes")
      .notNull()
      .default(12 * 60),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("salon_settings_singleton", sql`${t.id} = 1`),
    check("salon_settings_slot_step", sql`${t.slotStepMinutes} in (5, 10, 15, 20, 30, 60)`),
    check("salon_settings_min_notice", sql`${t.minNoticeMinutes} >= 0`),
    check("salon_settings_horizon", sql`${t.horizonDays} between 1 and 365`),
    check("salon_settings_cancellation", sql`${t.cancellationLimitMinutes} >= 0`),
  ],
);

export const openingHours = pgTable(
  "opening_hours",
  {
    id: id(),
    /** Jour ISO : 1 = lundi, 7 = dimanche. */
    weekday: smallint("weekday").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
  },
  (t) => [
    check("opening_hours_weekday", sql`${t.weekday} between 1 and 7`),
    check(
      "opening_hours_range",
      sql`${t.startMinute} >= 0 and ${t.startMinute} < ${t.endMinute} and ${t.endMinute} <= 1440`,
    ),
  ],
);

/* ------------------------------------------------------------------- Équipe */

export const stylists = pgTable(
  "stylists",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    slug: text("slug").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    title: text("title").notNull(),
    bio: text("bio").notNull().default(""),
    /** Motif et couleur d'identité (portrait, colonne d'agenda). */
    pattern: text("pattern", { enum: ["straight", "wave", "fade", "curl"] })
      .notNull()
      .default("straight"),
    position: smallint("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("stylists_slug_key").on(t.slug),
    uniqueIndex("stylists_user_id_key").on(t.userId),
  ],
);

/** Plusieurs plages par jour : une pause est le trou entre deux plages. */
export const workingHours = pgTable(
  "working_hours",
  {
    id: id(),
    stylistId: uuid("stylist_id")
      .notNull()
      .references(() => stylists.id, { onDelete: "cascade" }),
    weekday: smallint("weekday").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
  },
  (t) => [
    index("working_hours_stylist_id_idx").on(t.stylistId),
    check("working_hours_weekday", sql`${t.weekday} between 1 and 7`),
    check(
      "working_hours_range",
      sql`${t.startMinute} >= 0 and ${t.startMinute} < ${t.endMinute} and ${t.endMinute} <= 1440`,
    ),
  ],
);

/** Congés et absences d'un coiffeur, ou fermeture du salon (sans coiffeur). */
export const timeOff = pgTable(
  "time_off",
  {
    id: id(),
    stylistId: uuid("stylist_id").references(() => stylists.id, { onDelete: "cascade" }),
    kind: timeOffKind("kind").notNull(),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("time_off_stylist_id_starts_at_idx").on(t.stylistId, t.startsAt),
    index("time_off_ends_at_idx").on(t.endsAt),
    check("time_off_range", sql`${t.startsAt} < ${t.endsAt}`),
    check("time_off_closure", sql`(${t.kind} = 'closure') = (${t.stylistId} is null)`),
  ],
);

/* -------------------------------------------------------------- Prestations */

export const serviceCategories = pgTable(
  "service_categories",
  {
    id: id(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    position: smallint("position").notNull().default(0),
  },
  (t) => [uniqueIndex("service_categories_slug_key").on(t.slug)],
);

export const services = pgTable(
  "services",
  {
    id: id(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => serviceCategories.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    durationMinutes: smallint("duration_minutes").notNull(),
    /** Battement après la prestation : agenda occupé, client déjà parti. */
    bufferMinutes: smallint("buffer_minutes").notNull().default(0),
    priceCents: integer("price_cents").notNull(),
    active: boolean("active").notNull().default(true),
    position: smallint("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("services_slug_key").on(t.slug),
    index("services_category_id_idx").on(t.categoryId),
    check("services_duration", sql`${t.durationMinutes} between 5 and 480`),
    check("services_buffer", sql`${t.bufferMinutes} between 0 and 120`),
    check("services_price", sql`${t.priceCents} >= 0`),
  ],
);

export const stylistServices = pgTable(
  "stylist_services",
  {
    stylistId: uuid("stylist_id")
      .notNull()
      .references(() => stylists.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.stylistId, t.serviceId] }),
    index("stylist_services_service_id_idx").on(t.serviceId),
  ],
);

/* ------------------------------------------------------------------ Clients */

/**
 * Fiche client, avec ou sans compte. Le courriel n'est pas unique : deux
 * personnes d'un même foyer peuvent le partager.
 */
export const customers = pgTable(
  "customers",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    /** Notes internes du salon, jamais montrées au client. */
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("customers_user_id_key").on(t.userId),
    index("customers_email_idx").on(t.email),
    index("customers_name_idx").on(sql`lower(${t.lastName})`, sql`lower(${t.firstName})`),
    index("customers_created_at_idx").on(t.createdAt),
    check("customers_email_lowercase", sql`${t.email} = lower(${t.email})`),
  ],
);

/* -------------------------------------------------------------- Rendez-vous */

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    /** Référence lisible au téléphone, par exemple `MS-7K4D2Q`. */
    reference: text("reference").notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    stylistId: uuid("stylist_id")
      .notNull()
      .references(() => stylists.id, { onDelete: "restrict" }),
    startsAt: instant("starts_at").notNull(),
    /** Fin annoncée au client. */
    endsAt: instant("ends_at").notNull(),
    /** Fin d'occupation du coiffeur, battement compris. */
    blockedUntil: instant("blocked_until").notNull(),
    status: appointmentStatus("status").notNull().default("confirmed"),
    origin: appointmentOrigin("origin").notNull(),
    /** Vrai si le client n'avait pas de préférence de coiffeur. */
    anyStylist: boolean("any_stylist").notNull().default(false),
    /** Secret du lien personnel qui permet de gérer le rendez-vous sans compte. */
    manageToken: text("manage_token").notNull(),
    totalPriceCents: integer("total_price_cents").notNull(),
    /** Message laissé par le client à la réservation. */
    customerNote: text("customer_note").notNull().default(""),
    cancelledAt: instant("cancelled_at"),
    cancelledBy: actor("cancelled_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("appointments_reference_key").on(t.reference),
    uniqueIndex("appointments_manage_token_key").on(t.manageToken),
    index("appointments_starts_at_idx").on(t.startsAt),
    index("appointments_stylist_id_starts_at_idx").on(t.stylistId, t.startsAt),
    index("appointments_customer_id_starts_at_idx").on(t.customerId, t.startsAt),
    check(
      "appointments_range",
      sql`${t.startsAt} < ${t.endsAt} and ${t.endsAt} <= ${t.blockedUntil}`,
    ),
    check("appointments_price", sql`${t.totalPriceCents} >= 0`),
    check(
      "appointments_cancellation",
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)`,
    ),
  ],
);

/**
 * Instantané des prestations au moment de la réservation : modifier le
 * catalogue ne réécrit jamais un rendez-vous passé.
 */
export const appointmentLines = pgTable(
  "appointment_lines",
  {
    id: id(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
    position: smallint("position").notNull(),
    name: text("name").notNull(),
    durationMinutes: smallint("duration_minutes").notNull(),
    bufferMinutes: smallint("buffer_minutes").notNull(),
    priceCents: integer("price_cents").notNull(),
  },
  (t) => [
    uniqueIndex("appointment_lines_appointment_id_position_key").on(t.appointmentId, t.position),
    index("appointment_lines_service_id_idx").on(t.serviceId),
  ],
);

/* ---------------------------------------------------------------- Courriels */

/** Boîte d'envoi : les messages sont rédigés et conservés, jamais expédiés. */
export const emails = pgTable(
  "emails",
  {
    id: id(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "cascade",
    }),
    kind: emailKind("kind").notNull(),
    status: emailStatus("status").notNull().default("queued"),
    recipientName: text("recipient_name").notNull(),
    recipientEmail: text("recipient_email").notNull(),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    text: text("text").notNull(),
    /** Date d'envoi prévue ; dans le futur pour un rappel. */
    scheduledFor: instant("scheduled_for").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("emails_scheduled_for_idx").on(t.scheduledFor),
    index("emails_appointment_id_idx").on(t.appointmentId),
  ],
);

/* ---------------------------------------------------------------- Relations */

export const usersRelations = relations(users, ({ one, many }) => ({
  sessions: many(sessions),
  stylist: one(stylists, { fields: [users.id], references: [stylists.userId] }),
  customer: one(customers, { fields: [users.id], references: [customers.userId] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const stylistsRelations = relations(stylists, ({ one, many }) => ({
  user: one(users, { fields: [stylists.userId], references: [users.id] }),
  workingHours: many(workingHours),
  timeOff: many(timeOff),
  services: many(stylistServices),
  appointments: many(appointments),
}));

export const workingHoursRelations = relations(workingHours, ({ one }) => ({
  stylist: one(stylists, { fields: [workingHours.stylistId], references: [stylists.id] }),
}));

export const timeOffRelations = relations(timeOff, ({ one }) => ({
  stylist: one(stylists, { fields: [timeOff.stylistId], references: [stylists.id] }),
}));

export const serviceCategoriesRelations = relations(serviceCategories, ({ many }) => ({
  services: many(services),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  category: one(serviceCategories, {
    fields: [services.categoryId],
    references: [serviceCategories.id],
  }),
  stylists: many(stylistServices),
}));

export const stylistServicesRelations = relations(stylistServices, ({ one }) => ({
  stylist: one(stylists, { fields: [stylistServices.stylistId], references: [stylists.id] }),
  service: one(services, { fields: [stylistServices.serviceId], references: [services.id] }),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  user: one(users, { fields: [customers.userId], references: [users.id] }),
  appointments: many(appointments),
}));

export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  customer: one(customers, { fields: [appointments.customerId], references: [customers.id] }),
  stylist: one(stylists, { fields: [appointments.stylistId], references: [stylists.id] }),
  lines: many(appointmentLines),
  emails: many(emails),
}));

export const appointmentLinesRelations = relations(appointmentLines, ({ one }) => ({
  appointment: one(appointments, {
    fields: [appointmentLines.appointmentId],
    references: [appointments.id],
  }),
  service: one(services, { fields: [appointmentLines.serviceId], references: [services.id] }),
}));

export const emailsRelations = relations(emails, ({ one }) => ({
  appointment: one(appointments, {
    fields: [emails.appointmentId],
    references: [appointments.id],
  }),
}));

export type UserRole = (typeof userRole.enumValues)[number];
export type AppointmentStatus = (typeof appointmentStatus.enumValues)[number];
export type AppointmentOrigin = (typeof appointmentOrigin.enumValues)[number];
export type EmailKind = (typeof emailKind.enumValues)[number];
export type StylistPattern = (typeof stylists.$inferSelect)["pattern"];
export type Appointment = typeof appointments.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type TimeOff = typeof timeOff.$inferSelect;
export type TimeOffKind = (typeof timeOffKind.enumValues)[number];
export type Service = typeof services.$inferSelect;
export type Stylist = typeof stylists.$inferSelect;
export type SalonSettings = typeof salonSettings.$inferSelect;
