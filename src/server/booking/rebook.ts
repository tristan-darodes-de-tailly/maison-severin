import { ANY_STYLIST, bookingHref, canPerform } from "@/lib/booking-draft";
import { getCatalogue, getTeam } from "../salon/public-data";

/**
 * Lien qui reprend un rendez-vous : mêmes prestations, même coiffeur, et
 * directement le choix de l'horaire. Ce qui n'est plus proposé est laissé de côté.
 */
export async function rebookHref(appointment: {
  stylistId: string;
  anyStylist: boolean;
  lines: { serviceId: string | null }[];
}): Promise<string> {
  const [catalogue, team] = await Promise.all([getCatalogue(), getTeam()]);
  const slugs = new Map(
    catalogue.flatMap((category) => category.services).map(({ id, slug }) => [id, slug]),
  );
  const services = appointment.lines.flatMap(({ serviceId }) => slugs.get(serviceId ?? "") ?? []);
  if (services.length === 0) return bookingHref({});

  const member = team.find((stylist) => stylist.id === appointment.stylistId);
  const isStillAble =
    member &&
    canPerform(
      { slug: member.slug, services: member.serviceIds.flatMap((id) => slugs.get(id) ?? []) },
      services,
    );
  const stylist = appointment.anyStylist ? ANY_STYLIST : isStillAble ? member.slug : null;
  return bookingHref({ services, stylist, step: stylist ? "horaire" : "coiffeur" });
}
