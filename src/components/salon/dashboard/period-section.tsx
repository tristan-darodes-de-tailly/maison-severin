import Link from "next/link";
import { db } from "@/db";
import { capitalize, formatLocalDateShort, formatMonth, formatPrice } from "@/lib/format";
import { readPeriod, type DateRange, type PeriodKey } from "@/lib/period";
import { requireOwner } from "@/server/auth/session";
import { getPeriodReport } from "@/server/salon/stats";
import { Card, CardTitle } from "../../ui/card";
import { SegmentedLinks } from "../../ui/segmented";
import { ChartTable } from "./chart-table";
import { countTrend, FigureTile, pointsTrend, relativeTrend } from "./figure-tile";
import { OccupancyTable } from "./occupancy-table";
import { RankedBars } from "./ranked-bars";

const OPTIONS: { key: PeriodKey; label: string; name?: string }[] = [
  { key: "mois", label: "Ce mois" },
  { key: "mois-dernier", label: "Mois dernier" },
  { key: "30-jours", label: "30 jours", name: "30 derniers jours" },
];
const TOP = 6;

/** « 1er nov. », « 26 nov. » */
const shortDay = (date: string) =>
  formatLocalDateShort(date).replace(/^\S+\s/, "").replace(/^1\s/, "1er\u00a0");
const rangeOf = ({ from, to }: DateRange) => `${shortDay(from)} au ${shortDay(to)}`;
/** Au-delà de la centaine d'euros, les centimes n'apprennent rien. */
const wholeEuros = (cents: number) => formatPrice(Math.round(cents / 100) * 100);
const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}\u00a0%`);

export async function PeriodSection({ searchParams }: { searchParams: Promise<{ periode?: string | string[] }> }) {
  await requireOwner();
  const key = readPeriod((await searchParams).periode);
  const report = await getPeriodReport(db(), key);
  const { period, figures, previous, ahead } = report;
  const sold = report.categories.reduce((sum, { revenueCents }) => sum + revenueCents, 0);

  return (
    <section aria-labelledby="periode">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="periode" className="text-xl font-semibold tracking-tight">
            {key === "30-jours" ? "30 derniers jours" : capitalize(formatMonth(period.from))}
          </h2>
          <p className="text-sm text-muted">
            Du {rangeOf(period)}
            {previous
              ? `, comparé à la période du ${rangeOf(period.previous)}`
              : ". Pas de comparaison : l’historique ne remonte pas assez loin"}
          </p>
        </div>
        <SegmentedLinks
          label="Période"
          scroll={false}
          options={OPTIONS.map(({ key: option, label, name }) => ({
            href: option === "mois" ? "/salon" : `/salon?periode=${option}`,
            label,
            name,
            current: option === key,
          }))}
        />
      </header>

      <dl className="grid gap-px overflow-hidden rounded-lg bg-line ring-1 ring-line sm:grid-cols-2 xl:grid-cols-4">
        <FigureTile
          label="Chiffre d’affaires"
          value={wholeEuros(figures.revenueCents)}
          trend={relativeTrend(figures.revenueCents, previous?.revenueCents)}
        >
          {figures.completed} rendez-vous honorés
          {ahead && ahead.count > 0 && (
            <>
              <br />{wholeEuros(ahead.revenueCents)} de plus réservés ce mois-ci
            </>
          )}
        </FigureTile>
        <FigureTile
          label="Taux de remplissage"
          value={percent(figures.occupancyRate)}
          trend={pointsTrend(figures.occupancyRate, previous?.occupancyRate, true)}
        >
          du temps de présence de l’équipe
        </FigureTile>
        <FigureTile
          label="Nouveaux clients"
          value={String(figures.newCustomers)}
          trend={countTrend(figures.newCustomers, previous?.newCustomers)}
        >
          <Link
            href="/salon/clients?tri=nouveaux"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Voir les fiches
          </Link>
        </FigureTile>
        <FigureTile
          label="Non honorés"
          value={percent(figures.noShowRate)}
          trend={pointsTrend(figures.noShowRate, previous?.noShowRate, false)}
        >
          {figures.noShows} rendez-vous sur {figures.completed + figures.noShows} pointés
        </FigureTile>
      </dl>

      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr]">
        <Card className="lg:max-xl:col-span-2">
          <CardTitle>Remplissage par jour</CardTitle>
          <p className="mt-0.5 mb-4 text-sm text-muted">Part du temps de travail réservée.</p>
          {report.occupancy.weekdays.length > 0 ? (
            <OccupancyTable occupancy={report.occupancy} />
          ) : (
            <Nothing>Aucun jour travaillé sur la période.</Nothing>
          )}
        </Card>
        <Card>
          <CardTitle>Par catégorie</CardTitle>
          <p className="mt-0.5 mb-4 text-sm text-muted">Part du chiffre d’affaires.</p>
          {sold > 0 ? (
            <>
              <RankedBars
                name="Chiffre d’affaires par catégorie"
                bars={report.categories.map((category) => ({
                  key: category.id,
                  name: category.name,
                  value: category.revenueCents,
                  label: percent(category.revenueCents / sold),
                }))}
              />
              <ChartTable
                caption="Chiffre d’affaires par catégorie"
                columns={["Catégorie", "Vendues", "Montant"]}
                rows={report.categories.map((category) => ({
                  key: category.id,
                  cells: [category.name, category.count, wholeEuros(category.revenueCents)],
                }))}
              />
            </>
          ) : (
            <Nothing>Aucun rendez-vous honoré sur la période.</Nothing>
          )}
        </Card>
        <Card>
          <CardTitle>Les plus demandées</CardTitle>
          <p className="mt-0.5 mb-4 text-sm text-muted">Nombre de fois réalisées.</p>
          {report.services.length > 0 ? (
            <>
              <RankedBars
                name="Prestations les plus demandées"
                bars={report.services.slice(0, TOP).map((service) => ({
                  key: service.name,
                  name: service.name,
                  value: service.count,
                  label: service.count,
                }))}
              />
              <ChartTable
                caption="Toutes les prestations réalisées"
                columns={["Prestation", "Réalisées", "Montant"]}
                rows={report.services.map((service) => ({
                  key: service.name,
                  cells: [service.name, service.count, wholeEuros(service.revenueCents)],
                }))}
              />
            </>
          ) : (
            <Nothing>Aucun rendez-vous honoré sur la période.</Nothing>
          )}
        </Card>
      </div>
    </section>
  );
}

function Nothing({ children }: { children: string }) {
  return <p className="rounded-md bg-canvas p-5 text-sm text-muted">{children}</p>;
}
