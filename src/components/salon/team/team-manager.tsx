"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDuration, weekdayName } from "@/lib/format";
import type { LocalDate } from "@/lib/time";
import type { ManagedCategory } from "@/server/salon/catalogue";
import type { StaffMember } from "@/server/salon/team";
import { submitWorkingHours, toggleStylist } from "@/server/salon/team-actions";
import { StylistPortrait } from "../../brand/stylist-portrait";
import { Button } from "../../ui/button";
import { Card, CardTitle } from "../../ui/card";
import { Switch } from "../../ui/switch";
import { HoursForm } from "../hours-form";
import { ImpactDialog } from "../impact-dialog";
import { PageHeader } from "../page-header";
import { TimeOffPanel } from "../time-off-panel";
import { useSalonAction } from "../use-salon-action";
import { SkillsForm } from "./skills-form";
import { CredentialsDialog, StaffAccess } from "./staff-access";
import { StylistEditor, type CreatedStylist } from "./stylist-editor";

/** « mar., mer., ven., sam. » et la durée de la semaine. */
function weekOf(member: Pick<StaffMember, "workingHours">): string {
  const days = [...new Set(member.workingHours.map(({ weekday }) => weekday))];
  if (days.length === 0) return "Aucun horaire";
  const minutes = member.workingHours.reduce(
    (sum, { startMinute, endMinute }) => sum + endMinute - startMinute,
    0,
  );
  return `${days.map((day) => weekdayName(day).slice(0, 3)).join(", ")}, ${formatDuration(minutes)}`;
}

function statusOf(member: StaffMember): string {
  if (!member.active) {
    const access = member.user?.role === "owner" ? "" : " Son accès au logiciel est coupé.";
    return `Retiré de la réservation et de l’agenda. L’historique reste.${access}`;
  }
  const isBookable = member.workingHours.length > 0 && member.services.length > 0;
  return isBookable
    ? `${member.title}. Proposé à la réservation.`
    : `${member.title}. Pas encore réservable : réglez ses horaires et ses prestations.`;
}

export function TeamManager({
  staff,
  catalogue,
  today,
}: {
  staff: StaffMember[];
  catalogue: ManagedCategory[];
  today: LocalDate;
}) {
  const [selectedId, setSelectedId] = useState(staff[0]?.id);
  const [isAdding, setIsAdding] = useState(false);
  const [created, setCreated] = useState<CreatedStylist | null>(null);
  const member = staff.find(({ id }) => id === selectedId) ?? staff[0];
  if (!member) return null;
  return (
    <>
      <PageHeader
        title="Équipe"
        description="Horaires, congés, prestations et accès de chacun."
        actions={
          <Button onClick={() => setIsAdding(true)}>
            <Plus aria-hidden />
            Coiffeur
          </Button>
        }
      />
      <div role="group" aria-label="Coiffeur" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {staff.map((one) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={one.id === member.id}
            onClick={() => setSelectedId(one.id)}
            className={cn(
              "flex items-center gap-3 rounded-lg bg-paper p-3 text-left ring-1 ring-line transition-shadow ring-inset hover:ring-line-strong",
              one.id === member.id && "ring-2 ring-ink hover:ring-ink",
            )}
          >
            <StylistPortrait
              slug={`equipe-${one.slug}`}
              firstName={one.firstName}
              pattern={one.pattern}
              className={cn("w-12 shrink-0 rounded-md max-sm:w-10", !one.active && "opacity-40 grayscale")}
            />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{one.firstName}</span>
              <span className="block text-sm leading-snug text-muted">
                {one.active ? weekOf(one) : "Inactif"}
              </span>
            </span>
          </button>
        ))}
      </div>
      <MemberDetail key={member.id} member={member} catalogue={catalogue} today={today} />
      {isAdding && (
        <StylistEditor
          onClose={() => setIsAdding(false)}
          onCreated={(stylist) => {
            setIsAdding(false);
            setSelectedId(stylist.stylistId);
            setCreated(stylist);
          }}
        />
      )}
      {created && (
        <CredentialsDialog
          title={`${created.firstName} rejoint l’équipe`}
          credentials={created.credentials}
          onClose={() => setCreated(null)}
        />
      )}
    </>
  );
}

function MemberDetail({
  member,
  catalogue,
  today,
}: {
  member: StaffMember;
  catalogue: ManagedCategory[];
  today: LocalDate;
}) {
  const action = useSalonAction();
  return (
    <>
      <div className="mb-5 flex items-center gap-4 rounded-lg bg-paper px-5 py-3 ring-1 ring-line sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight">
            {member.firstName} {member.lastName}
          </h2>
          <p className="text-sm text-muted">
            {statusOf(member)}
          </p>
        </div>
        <span className="text-sm font-medium max-sm:hidden">{member.active ? "Actif" : "Inactif"}</span>
        <Switch
          label={`${member.firstName}, actif`}
          checked={member.active}
          disabled={action.isPending}
          onChange={(active) =>
            action.run((acceptedIds) => toggleStylist({ stylistId: member.id, active, acceptedIds }), {
              success: active ? `${member.firstName} est de nouveau actif` : `${member.firstName} est inactif`,
            })
          }
        />
      </div>
      <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardTitle>Horaires de travail</CardTitle>
          <p className="mt-0.5 mb-4 text-sm text-muted">
            Semaine type. Une pause est l’écart entre deux plages. Hors des heures d’ouverture du
            salon, rien ne se réserve.
          </p>
          <HoursForm
            key={member.workingHours.map(({ id }) => id).join()}
            ranges={member.workingHours}
            offLabel="Repos"
            success={`Horaires de ${member.firstName} enregistrés`}
            onSubmit={(ranges, acceptedIds) =>
              submitWorkingHours({ stylistId: member.id, ranges, acceptedIds })
            }
          />
        </Card>
        <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
          <Card>
            <CardTitle className="mb-3">Congés et absences</CardTitle>
            <TimeOffPanel
              stylist={{ id: member.id, firstName: member.firstName }}
              entries={member.timeOff}
              today={today}
            />
          </Card>
          <Card>
            <CardTitle className="mb-3">Prestations réalisées</CardTitle>
            <SkillsForm
              key={member.services.map(({ serviceId }) => serviceId).toSorted().join()}
              stylistId={member.id}
              serviceIds={member.services.map(({ serviceId }) => serviceId)}
              catalogue={catalogue}
            />
          </Card>
          <Card>
            <CardTitle className="mb-3">Accès au logiciel</CardTitle>
            <StaffAccess member={member} />
          </Card>
        </div>
      </div>
      <ImpactDialog action={action} />
    </>
  );
}
