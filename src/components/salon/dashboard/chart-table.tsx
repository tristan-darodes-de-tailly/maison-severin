import type { ReactNode } from "react";
import { Table2 } from "lucide-react";
import { cn } from "@/lib/cn";

/** Les chiffres d'un graphique, en tableau : même contenu, sans survol. */
export function ChartTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: { key: string; cells: ReactNode[] }[];
}) {
  return (
    <details className="group mt-5 border-t border-line pt-2">
      <summary className="-ml-2 inline-flex min-h-9 list-none items-center gap-2 rounded-sm px-2 text-sm font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <Table2 aria-hidden className="size-4" />
        <span className="group-open:hidden">Voir en tableau</span>
        <span className="hidden group-open:inline">Masquer le tableau</span>
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line-strong text-muted">
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={cn("py-1.5 font-medium", index === 0 ? "text-left" : "pl-4 text-right")}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, cells }) => (
              <tr key={key} className="border-b border-line last:border-b-0">
                {cells.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row" className="py-1.5 text-left font-normal">
                      {cell}
                    </th>
                  ) : (
                    <td key={index} className="py-1.5 pl-4 text-right">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
