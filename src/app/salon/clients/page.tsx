import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { CustomerFilters } from "@/components/salon/clients/customer-filters";
import { PageHeader } from "@/components/salon/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { formatPhone, formatPrice, formatShortDate } from "@/lib/format";
import { requireStaff } from "@/server/auth/session";
import { CUSTOMER_SORTS, listCustomers, type CustomerSort } from "@/server/salon/customers";

export const metadata: Metadata = { title: "Clients" };

const SORT_LABEL: Record<CustomerSort, string> = {
  nom: "Par nom",
  "derniere-visite": "Dernière visite",
  visites: "Les plus fidèles",
  nouveaux: "Les plus récents",
  depense: "Total dépensé",
};

export default function CustomersPage(props: PageProps<"/salon/clients">) {
  return (
    <Suspense fallback={<CustomersFallback />}>
      <Customers {...props} />
    </Suspense>
  );
}

async function Customers({ searchParams }: PageProps<"/salon/clients">) {
  const user = await requireStaff();
  const isOwner = user.role === "owner";
  const { q, tri, page } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  // Le total dépensé est un chiffre du salon : seul le gérant le voit et trie dessus.
  const sorts = CUSTOMER_SORTS.filter((key) => isOwner || key !== "depense");
  const sort = sorts.find((key) => key === tri) ?? "nom";
  const list = await listCustomers(db(), { search, sort, page: Number(page) || 1 });

  const hrefFor = (target: number) => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (sort !== "nom") params.set("tri", sort);
    if (target > 1) params.set("page", String(target));
    return `/salon/clients?${params}`;
  };

  return (
    <>
      <PageHeader
        title="Clients"
        description={
          <span aria-live="polite">
            {search
              ? `${list.total} résultat${list.total > 1 ? "s" : ""} pour « ${search} »`
              : `${list.total} fiches`}
          </span>
        }
      />
      <CustomerFilters
        search={search}
        sort={sort}
        sorts={sorts.map((key) => ({ key, label: SORT_LABEL[key] }))}
      />
      {list.rows.length === 0 ? (
        <EmptyState
          title={search ? "Personne à ce nom" : "Aucun client pour le moment"}
          action={
            search && (
              <Button asChild variant="outline">
                <Link href="/salon/clients">Voir tous les clients</Link>
              </Button>
            )
          }
        >
          {search
            ? "Essayez le nom seul, ou les derniers chiffres du téléphone. Une fiche se crée en prenant un rendez-vous."
            : "Une fiche se crée au premier rendez-vous, en ligne ou au téléphone."}
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-lg bg-paper ring-1 ring-line">
          <table className="w-full text-left">
            <caption className="sr-only">Clients du salon</caption>
            <thead className="max-md:sr-only">
              <tr className="border-b border-line-strong text-sm text-muted *:py-2.5 *:font-medium">
                <th scope="col" className="pl-5">
                  Client
                </th>
                <th scope="col">Téléphone</th>
                <th scope="col">Dernière visite</th>
                <th scope="col">Prochain rendez-vous</th>
                <th scope="col" className="text-right last:pr-5">
                  Visites
                </th>
                {isOwner && (
                  <th scope="col" className="pr-5 text-right">
                    Dépensé
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((customer) => (
                <tr
                  key={customer.id}
                  className="relative border-b border-line last:border-b-0 hover:bg-canvas max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-4 max-md:px-4 max-md:py-3 md:h-14 *:tabular-nums"
                >
                  <th scope="row" className="font-semibold md:pl-5">
                    <Link
                      href={`/salon/clients/${customer.id}`}
                      className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-ink"
                    >
                      {customer.lastName} {customer.firstName}
                    </Link>
                    {customer.hasNotes && (
                      <NotebookPen
                        role="img"
                        aria-label="Avec une note"
                        className="ml-2 inline size-4 align-[-0.15em] text-muted"
                      />
                    )}
                  </th>
                  <td className="text-soft max-md:col-start-1 max-md:row-start-2 max-md:text-sm">
                    {customer.phone ? formatPhone(customer.phone) : <Missing />}
                  </td>
                  <td className="max-md:hidden">
                    {customer.lastVisit ? formatShortDate(customer.lastVisit) : <Missing />}
                  </td>
                  <td className="max-md:hidden">
                    {customer.nextVisit ? formatShortDate(customer.nextVisit) : <Missing />}
                  </td>
                  <td className="text-right max-md:text-sm max-md:text-muted md:last:pr-5">
                    {customer.visits}
                    <span className="md:sr-only"> visite{customer.visits > 1 && "s"}</span>
                  </td>
                  {isOwner && (
                    <td className="text-right max-md:text-sm md:pr-5">{formatPrice(customer.spentCents)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={list.page} pageCount={list.pageCount} hrefFor={hrefFor} />
    </>
  );
}

function Missing() {
  return (
    <span className="text-line-strong">
      <span aria-hidden>–</span>
      <span className="sr-only">Aucun</span>
    </span>
  );
}

function CustomersFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement des clients…</span>
      <PageHeader title="Clients" description="Lecture du fichier…" />
      <div className="mb-4 flex gap-3">
        <Skeleton className="h-12 flex-1" />
        <Skeleton className="h-12 w-48 max-sm:hidden" />
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-lg bg-paper ring-1 ring-line">
        {Array.from({ length: 10 }, (_, row) => (
          <div key={row} className="flex h-14 items-center gap-8 px-5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-5 w-32 max-md:hidden" />
            <Skeleton className="ml-auto h-5 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
