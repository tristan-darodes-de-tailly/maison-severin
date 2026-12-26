-- Contraintes d'exclusion : garanties que l'application ne peut pas contourner,
-- même quand deux requêtes valident au même instant.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

-- Un coiffeur ne peut pas avoir deux rendez-vous non annulés qui se chevauchent.
-- La plage inclut le battement et exclut sa borne de fin : deux rendez-vous
-- peuvent se suivre à la minute près.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "stylist_id" WITH =,
    tstzrange("starts_at", "blocked_until", '[)') WITH &&
  ) WHERE ("status" <> 'cancelled');--> statement-breakpoint

-- Les plages d'un même jour ne se recouvrent pas.
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_no_overlap"
  EXCLUDE USING gist (
    "stylist_id" WITH =,
    "weekday" WITH =,
    int4range("start_minute", "end_minute", '[)') WITH &&
  );--> statement-breakpoint

ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_no_overlap"
  EXCLUDE USING gist (
    "weekday" WITH =,
    int4range("start_minute", "end_minute", '[)') WITH &&
  );
