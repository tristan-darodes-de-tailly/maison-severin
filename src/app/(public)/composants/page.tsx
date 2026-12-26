import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { StylistPortrait } from "@/components/brand/stylist-portrait";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_DISPLAY, StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AppointmentStatus, StylistPattern } from "@/db/schema";
import { DialogExample, SwitchExample, ToastExample } from "./examples";

export const metadata: Metadata = { title: "Composants" };

const COLORS = [
  ["ink", "bg-ink"],
  ["soft", "bg-soft"],
  ["muted", "bg-muted"],
  ["line-strong", "bg-line-strong"],
  ["line", "bg-line"],
  ["sunken", "bg-sunken"],
  ["canvas", "bg-canvas"],
  ["vermilion", "bg-vermilion"],
  ["vermilion-wash", "bg-vermilion-wash"],
  ["ember", "bg-ember"],
] as const;

const PATTERNS: [StylistPattern, string][] = [
  ["straight", "Raide"],
  ["wave", "Ondulé"],
  ["fade", "Dégradé"],
  ["curl", "Bouclé"],
];

/** Vitrine interne du système de design : chaque composant dans ses états. */
export default function ComponentsPage() {
  return (
    <div className="container-page grid max-w-6xl gap-14 py-10 md:py-16">
      <h1 className="font-brand text-title">Composants</h1>

      <Example title="Couleurs">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {COLORS.map(([name, background]) => (
            <li key={name} className="text-sm">
              <span className={`mb-1.5 block h-16 rounded-md ring-1 ring-ink/10 ring-inset ${background}`} />
              {name}
            </li>
          ))}
        </ul>
      </Example>

      <Example title="Typographie">
        <p className="font-brand text-display">Coupe nette</p>
        <p className="font-brand text-title">Titre de section</p>
        <p className="text-2xl font-semibold tracking-tight">Titre d’écran</p>
        <p className="text-lg">Texte d’introduction, un peu plus grand que le reste.</p>
        <p>Texte courant. Les chiffres s’alignent&nbsp;: <span className="tabular-nums">09:15, 11:45</span>.</p>
        <p className="text-sm text-muted">Texte secondaire.</p>
      </Example>

      <Example title="Boutons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Principal</Button>
          <Button variant="solid">Plein</Button>
          <Button variant="outline">Contour</Button>
          <Button variant="ghost">Discret</Button>
          <Button variant="danger">Annuler le rendez-vous</Button>
          <Button disabled>Indisponible</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg">
            Grand <ArrowRight aria-hidden />
          </Button>
          <Button>Moyen</Button>
          <Button size="sm">Petit</Button>
        </div>
      </Example>

      <Example title="Champs">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Prénom" placeholder="Camille" />
          <TextField label="Courriel" defaultValue="camille@" error="Indiquez une adresse complète." />
          <TextField label="Téléphone" optional hint="Pour vous prévenir en cas d’imprévu." />
          <SelectField label="Coiffeur" defaultValue="">
            <option value="">Sans préférence</option>
            <option>Nina</option>
            <option>Malo</option>
          </SelectField>
          <TextAreaField label="Message" optional className="sm:col-span-2" rows={3} />
          <div>
            <Checkbox label="Me rappeler la veille" hint="Par courriel, 24 heures avant." defaultChecked />
            <Checkbox label="Option indisponible" disabled />
            <SwitchExample />
          </div>
        </div>
      </Example>

      <Example title="Statuts">
        <div className="flex flex-wrap gap-3">
          {(Object.keys(STATUS_DISPLAY) as AppointmentStatus[]).map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </div>
      </Example>

      <Example title="Messages, dialogue et notifications">
        <Alert>Votre rendez-vous se modifie en ligne jusqu’à 12 heures avant.</Alert>
        <Alert tone="success">Rendez-vous déplacé.</Alert>
        <Alert tone="error">Ce créneau vient d’être pris. Choisissez un autre horaire.</Alert>
        <div className="flex flex-wrap gap-3">
          <DialogExample />
          <ToastExample />
        </div>
      </Example>

      <Example title="Onglets et cartes">
        <Tabs defaultValue="upcoming">
          <TabsList aria-label="Rendez-vous">
            <TabsTrigger value="upcoming">À venir</TabsTrigger>
            <TabsTrigger value="past">Passés</TabsTrigger>
          </TabsList>
          <TabsContent value="upcoming" className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardTitle>Mardi 12 janvier à 14:30</CardTitle>
              <p className="mt-1 text-muted">Balayage avec Nina, 2 h 30</p>
              <StatusBadge status="confirmed" className="mt-4" />
            </Card>
            <Card>
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="mt-3 h-4 w-1/2" />
              <Skeleton className="mt-5 h-7 w-28" />
            </Card>
          </TabsContent>
          <TabsContent value="past">
            <EmptyState title="Aucune visite pour l’instant" action={<Button>Prendre rendez-vous</Button>}>
              Vos visites passées s’afficheront ici.
            </EmptyState>
          </TabsContent>
        </Tabs>
      </Example>

      <Example title="Matières de l’équipe">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {PATTERNS.map(([pattern, label]) => (
            <li key={pattern} className="text-sm">
              <StylistPortrait slug={`exemple-${pattern}`} firstName="R" pattern={pattern} className="mb-1.5 rounded-md" />
              {label}
            </li>
          ))}
        </ul>
      </Example>
    </div>
  );
}

function Example({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-line pt-6">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
