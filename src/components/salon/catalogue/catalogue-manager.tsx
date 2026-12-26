"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDuration, formatPrice, plural } from "@/lib/format";
import { shiftCategory, shiftService, toggleService } from "@/server/salon/catalogue-actions";
import type { Direction, ManagedCategory, ManagedService } from "@/server/salon/catalogue";
import { Button } from "../../ui/button";
import { EmptyState } from "../../ui/empty-state";
import { Switch } from "../../ui/switch";
import { PageHeader } from "../page-header";
import { useSalonAction } from "../use-salon-action";
import { CategoryEditor } from "./category-editor";
import { ServiceEditor, type TeamOption } from "./service-editor";

type Editor =
  | { kind: "service"; service?: ManagedService; categoryId: string }
  | { kind: "category"; category?: ManagedCategory };

export function CatalogueManager({
  catalogue,
  team,
}: {
  catalogue: ManagedCategory[];
  team: TeamOption[];
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const { run, isPending } = useSalonAction();
  const close = () => setEditor(null);
  const services = catalogue.flatMap((category) => category.services);
  const inactive = services.filter(({ active }) => !active).length;

  return (
    <>
      <PageHeader
        title="Prestations"
        description={`${plural(services.length, "prestation")}${inactive > 0 ? `, dont ${inactive} hors ligne` : ""}. Tout changement se voit aussitôt sur le site.`}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditor({ kind: "category" })}>
              <Plus aria-hidden />
              Catégorie
            </Button>
            {catalogue.length > 0 && (
              <Button onClick={() => setEditor({ kind: "service", categoryId: catalogue[0].id })}>
                <Plus aria-hidden />
                Prestation
              </Button>
            )}
          </>
        }
      />
      {catalogue.length === 0 && (
        <EmptyState title="Le catalogue est vide">
          Commencez par une catégorie, par exemple « Coupes », puis ajoutez-y des prestations.
        </EmptyState>
      )}
      <div className="grid gap-6">
        {catalogue.map((category, index) => (
          <section
            key={category.id}
            aria-labelledby={`categorie-${category.id}`}
            className="overflow-hidden rounded-lg bg-paper ring-1 ring-line"
          >
            <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-strong py-3 pr-3 pl-5">
              <div className="min-w-0 flex-1 basis-52">
                <h2 id={`categorie-${category.id}`} className="text-lg font-semibold tracking-tight">
                  {category.name}
                </h2>
                {category.description && <p className="text-sm text-muted">{category.description}</p>}
              </div>
              <div className="flex items-center">
                <Order
                  name={category.name}
                  isFirst={index === 0}
                  isLast={index === catalogue.length - 1}
                  isPending={isPending}
                  onShift={(direction) => run(() => shiftCategory({ id: category.id, direction }))}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Modifier la catégorie ${category.name}`}
                  onClick={() => setEditor({ kind: "category", category })}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11"
                  aria-label={`Ajouter une prestation dans ${category.name}`}
                  onClick={() => setEditor({ kind: "service", categoryId: category.id })}
                >
                  <Plus aria-hidden />
                  Ajouter
                </Button>
              </div>
            </header>
            {category.services.length === 0 ? (
              <p className="px-5 py-6 text-muted">
                Aucune prestation. Cette catégorie n’apparaît pas sur le site.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {category.services.map((service, position) => (
                  <ServiceRow
                    key={service.id}
                    service={service}
                    team={team}
                    isFirst={position === 0}
                    isLast={position === category.services.length - 1}
                    isPending={isPending}
                    onEdit={() =>
                      setEditor({ kind: "service", service, categoryId: category.id })
                    }
                    onShift={(direction) => run(() => shiftService({ id: service.id, direction }))}
                    onToggle={(active) =>
                      run(() => toggleService({ id: service.id, active }), {
                        success: active ? "Prestation remise en ligne" : "Prestation retirée du site",
                        description: active
                          ? service.name
                          : `${service.name}. Les rendez-vous déjà pris sont conservés.`,
                      })
                    }
                  />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {editor?.kind === "service" && (
        <ServiceEditor
          service={editor.service}
          categoryId={editor.categoryId}
          categories={catalogue}
          team={team}
          onClose={close}
        />
      )}
      {editor?.kind === "category" && <CategoryEditor category={editor.category} onClose={close} />}
    </>
  );
}

function ServiceRow({
  service,
  team,
  isFirst,
  isLast,
  isPending,
  onEdit,
  onShift,
  onToggle,
}: {
  service: ManagedService;
  team: TeamOption[];
  isFirst: boolean;
  isLast: boolean;
  isPending: boolean;
  onEdit: () => void;
  onShift: (direction: Direction) => void;
  onToggle: (active: boolean) => void;
}) {
  const names = team
    .filter(({ id, active }) => active && service.stylistIds.includes(id))
    .map(({ firstName }) => firstName);
  return (
    <li
      className={cn(
        "grid grid-cols-[1fr_auto] items-center gap-x-4 py-2 pr-3 pl-5 lg:grid-cols-[minmax(0,1fr)_7rem_5.5rem_auto_auto]",
        !service.active && "bg-canvas",
      )}
    >
      <button
        type="button"
        onClick={onEdit}
        className="-ml-2 min-w-0 rounded-sm px-2 py-1.5 text-left hover:underline hover:decoration-line-strong hover:underline-offset-4"
      >
        <span className="sr-only">Modifier </span>
        <span className={cn("block font-semibold", !service.active && "text-muted")}>
          {service.name}
          {!service.active && (
            <span className="ml-2 rounded-sm bg-sunken px-1.5 py-0.5 text-xs font-medium">Hors ligne</span>
          )}
        </span>
        <span className="block text-sm text-muted">
          {names.length > 0 ? (
            names.join(", ")
          ) : (
            <span className="font-medium text-danger">Aucun coiffeur ne la réalise</span>
          )}
        </span>
      </button>
      <span className="text-right text-sm text-muted tabular-nums max-lg:order-2 max-lg:pb-1 max-lg:pl-0 max-lg:text-left">
        {formatDuration(service.durationMinutes)}
        {service.bufferMinutes > 0 && (
          <span className="lg:block">
            <span className="lg:hidden"> </span>+ {formatDuration(service.bufferMinutes)}
          </span>
        )}
      </span>
      <span className="text-right text-lg font-semibold tabular-nums">
        {formatPrice(service.priceCents)}
      </span>
      <span className="flex max-lg:hidden">
        <Order name={service.name} {...{ isFirst, isLast, isPending, onShift }} />
      </span>
      <span className="flex items-center justify-end max-lg:order-3">
        <span className="lg:hidden">
          <Order name={service.name} {...{ isFirst, isLast, isPending, onShift }} />
        </span>
        <Switch
          checked={service.active}
          disabled={isPending}
          label={`${service.name}, en ligne`}
          onChange={onToggle}
        />
      </span>
    </li>
  );
}

function Order({
  name,
  isFirst,
  isLast,
  isPending,
  onShift,
}: {
  name: string;
  isFirst: boolean;
  isLast: boolean;
  isPending: boolean;
  onShift: (direction: Direction) => void;
}) {
  // `aria-disabled` plutôt que `disabled` : le focus survit à l'arrivée en bout de liste.
  const button = (direction: Direction, isBlocked: boolean) => (
    <Button
      variant="ghost"
      size="icon"
      className="size-9 aria-disabled:text-line-strong aria-disabled:hover:bg-paper/0"
      aria-label={`${direction === "up" ? "Monter" : "Descendre"} ${name}`}
      aria-disabled={isBlocked}
      onClick={() => !isBlocked && !isPending && onShift(direction)}
    >
      {direction === "up" ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
    </Button>
  );
  return (
    <span className="inline-flex">
      {button("up", isFirst)}
      {button("down", isLast)}
    </span>
  );
}
