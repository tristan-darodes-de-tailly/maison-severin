import Link from "next/link";
import { formatDuration, formatPrice } from "@/lib/format";
import { getCatalogue } from "@/server/salon/public-data";

/** Carte des prestations, lue en base. Chaque ligne ouvre la réservation. */
export async function PriceList() {
  const catalogue = await getCatalogue();
  return (
    <div className="grid gap-14 lg:gap-20">
      {catalogue.map((category) => (
        <section
          key={category.id}
          aria-labelledby={`categorie-${category.slug}`}
          className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"
        >
          <div>
            <h3 id={`categorie-${category.slug}`} className="font-brand text-2xl">
              {category.name}
            </h3>
            <p className="mt-1 max-w-[28ch] text-muted">{category.description}</p>
          </div>
          <ul className="border-t border-ink">
            {category.services.map((service) => (
              <li key={service.id} className="border-b border-line">
                <Link
                  href={`/reserver?prestation=${service.slug}`}
                  className="group relative grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-4 before:absolute before:-inset-x-4 before:inset-y-0 before:-z-10 before:rounded-md hover:before:bg-canvas sm:grid-cols-[1fr_6rem_6rem]"
                >
                  <span>
                    <span className="block text-lg font-medium text-balance decoration-vermilion decoration-2 underline-offset-4 group-hover:underline">
                      {service.name}
                    </span>
                    <span className="block text-muted">
                      {service.description}
                      <span className="sm:hidden"> {formatDuration(service.durationMinutes)}.</span>
                    </span>
                  </span>
                  <span className="text-right text-muted tabular-nums max-sm:hidden">
                    {formatDuration(service.durationMinutes)}
                  </span>
                  <span className="text-right text-lg font-semibold tabular-nums">
                    {formatPrice(service.priceCents)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
