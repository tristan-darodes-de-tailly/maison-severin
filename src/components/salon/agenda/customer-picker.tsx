"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { LoaderCircle, Search, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatPhone } from "@/lib/format";
import type { CustomerSuggestion } from "@/server/salon/customers";
import { Button } from "../../ui/button";
import { FieldError, TextField } from "../../ui/field";

export interface NewCustomer {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
}

export type CustomerChoice =
  | { kind: "none" }
  | { kind: "existing"; customer: CustomerSuggestion }
  | { kind: "new"; details: NewCustomer };

const SEARCH_DELAY = 180;

/** Prépare la fiche avec ce qui vient d'être tapé : un nom, ou un numéro. */
function detailsFrom(query: string): NewCustomer {
  const text = query.trim();
  if (/^[+\d][\d\s.]*$/.test(text)) return { firstName: "", lastName: "", phone: text, email: "" };
  const [firstName = "", ...rest] = text.split(/\s+/);
  const name = (word: string) => word.charAt(0).toLocaleUpperCase("fr-FR") + word.slice(1);
  return { firstName: name(firstName), lastName: rest.map(name).join(" "), phone: "", email: "" };
}

/** Recherche d'un client connu, ou création rapide au fil de l'appel. */
export function CustomerPicker({
  choice,
  onChange,
  errors,
}: {
  choice: CustomerChoice;
  onChange: (choice: CustomerChoice) => void;
  errors: Record<string, string>;
}) {
  if (choice.kind === "existing") {
    const { customer } = choice;
    return (
      <div className="flex items-center gap-3 rounded-md bg-canvas py-2 pr-2 pl-3.5">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {customer.firstName} {customer.lastName}
          </p>
          <p className="truncate text-sm text-muted tabular-nums">
            {customer.phone ? formatPhone(customer.phone) : (customer.email ?? "Sans coordonnées")}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => onChange({ kind: "none" })}>
          Changer
        </Button>
      </div>
    );
  }
  if (choice.kind === "new") {
    const { details } = choice;
    const field = (name: keyof NewCustomer) => ({
      value: details[name],
      error: errors[`customer.details.${name}`],
      onChange: (event: { currentTarget: { value: string } }) =>
        onChange({ kind: "new", details: { ...details, [name]: event.currentTarget.value } }),
    });
    return (
      <div className="grid grid-cols-2 gap-4 rounded-md bg-canvas p-4">
        <div className="col-span-2 -mt-1 -mr-2 flex items-center justify-between">
          <p className="text-sm font-semibold">Nouvelle fiche</p>
          <Button size="sm" variant="ghost" onClick={() => onChange({ kind: "none" })}>
            <X aria-hidden />
            Chercher plutôt
          </Button>
        </div>
        <TextField label="Prénom" autoComplete="off" {...field("firstName")} />
        <TextField label="Nom" autoComplete="off" {...field("lastName")} />
        <TextField
          label="Téléphone"
          type="tel"
          autoComplete="off"
          className="col-span-2"
          {...field("phone")}
        />
        <TextField
          label="Courriel"
          type="email"
          optional
          autoComplete="off"
          className="col-span-2"
          {...field("email")}
        />
      </div>
    );
  }
  return <CustomerSearch onChange={onChange} error={errors.customer} />;
}

function CustomerSearch({
  onChange,
  error,
}: {
  onChange: (choice: CustomerChoice) => void;
  error?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; found: CustomerSuggestion[] | null }>({
    query: "",
    found: [],
  });
  const [active, setActive] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const wanted = query.trim();
  const canSearch = wanted.length >= 2;

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/salon/clients?q=${encodeURIComponent(wanted)}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error(`Réponse ${response.status}`);
          return response.json() as Promise<CustomerSuggestion[]>;
        })
        .then((found) => {
          setResult({ query: wanted, found });
          setActive(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResult({ query: wanted, found: null });
        });
    }, SEARCH_DELAY);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, canSearch]);

  const isLoading = canSearch && result.query !== wanted;
  const found = canSearch ? (result.found ?? []) : [];
  /** La création est toujours la dernière proposition. */
  const count = found.length + 1;
  const choose = (index: number) => {
    const customer = found[index];
    onChange(
      customer ? { kind: "existing", customer } : { kind: "new", details: detailsFrom(query) },
    );
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!canSearch) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      setActive((active + (event.key === "ArrowDown" ? 1 : -1) + count) % count);
    } else if (event.key === "Enter" && isOpen && !isLoading) {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape" && isOpen) {
      setIsOpen(false);
    }
  };
  const isExpanded = isOpen && canSearch;
  const optionStyle = (index: number) =>
    cn(
      "flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left",
      index === active && "bg-canvas",
    );

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        Chercher un client
      </label>
      <div className="relative mt-1.5">
        <Search
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-3.5 my-auto size-4.5 text-muted"
        />
        <input
          id={id}
          role="combobox"
          aria-expanded={isExpanded}
          aria-controls={`${id}-liste`}
          aria-activedescendant={isExpanded ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erreur` : undefined}
          autoComplete="off"
          placeholder="Nom ou téléphone"
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
          onKeyDown={onKeyDown}
          className="h-12 w-full rounded-md bg-paper pr-11 pl-10.5 ring-1 ring-line-strong ring-inset placeholder:text-muted hover:ring-ink focus:ring-2 focus:ring-ink focus:outline-none aria-invalid:bg-danger-wash aria-invalid:ring-2 aria-invalid:ring-danger"
        />
        {isLoading && (
          <LoaderCircle
            aria-hidden
            className="absolute inset-y-0 right-3.5 my-auto size-4.5 animate-spin text-muted"
          />
        )}
        {isExpanded && (
          <div
            id={`${id}-liste`}
            role="listbox"
            aria-label="Clients trouvés"
            // Garde le focus dans le champ : le clic a lieu avant la fermeture.
            onPointerDown={(event) => event.preventDefault()}
            className="absolute inset-x-0 top-full z-10 mt-1.5 max-h-80 divide-y divide-line overflow-y-auto rounded-md bg-paper shadow-overlay ring-1 ring-line-strong"
          >
            {found.map((customer, index) => (
              <div
                key={customer.id}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                onClick={() => choose(index)}
                onPointerMove={() => setActive(index)}
                className={optionStyle(index)}
              >
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {customer.firstName} {customer.lastName}
                </span>
                <span className="shrink-0 text-sm text-muted tabular-nums">
                  {customer.phone ? formatPhone(customer.phone) : ""}
                </span>
              </div>
            ))}
            <div
              id={`${id}-${found.length}`}
              role="option"
              aria-selected={active === found.length}
              onClick={() => choose(found.length)}
              onPointerMove={() => setActive(found.length)}
              className={optionStyle(found.length)}
            >
              <UserPlus aria-hidden className="size-4.5 shrink-0" />
              <span className="font-semibold">Créer une fiche « {wanted} »</span>
            </div>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {isExpanded && !isLoading
          ? `${found.length} client${found.length > 1 ? "s" : ""} trouvé${found.length > 1 ? "s" : ""}`
          : ""}
      </p>
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <FieldError id={`${id}-erreur`}>
          {error ?? (canSearch && result.found === null ? "La recherche ne répond pas." : undefined)}
        </FieldError>
        {!canSearch && (
          <Button
            size="sm"
            variant="ghost"
            className="-mr-2 ml-auto"
            onClick={() => onChange({ kind: "new", details: detailsFrom("") })}
          >
            <UserPlus aria-hidden />
            Nouveau client
          </Button>
        )}
      </div>
    </div>
  );
}
