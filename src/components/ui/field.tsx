import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, CircleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

interface FieldProps {
  label: string;
  /** Aide permanente, sous l'étiquette. */
  hint?: ReactNode;
  /** Message d'erreur : relié au champ et annoncé. */
  error?: string;
  /** Ajoute « facultatif » à l'étiquette ; les champs sont requis par défaut. */
  optional?: boolean;
  className?: string;
}

const CONTROL = cn(
  "w-full rounded-md bg-paper text-ink ring-1 ring-inset ring-line-strong transition-shadow duration-150",
  "placeholder:text-muted hover:ring-ink focus:outline-none focus:ring-2 focus:ring-ink",
  "disabled:bg-canvas disabled:text-muted disabled:ring-line",
  "aria-invalid:bg-danger-wash aria-invalid:ring-2 aria-invalid:ring-danger",
);

function useField({ hint, error, optional }: Pick<FieldProps, "hint" | "error" | "optional">) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return {
    id,
    control: {
      id,
      required: !optional,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": describedBy || undefined,
    },
  };
}

function FieldFrame({
  id,
  label,
  hint,
  error,
  optional,
  className,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {optional && <span className="font-normal text-muted"> (facultatif)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {children}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm font-medium text-danger">
      <CircleAlert aria-hidden className="mt-[0.15em] size-4 shrink-0" />
      {children}
    </p>
  );
}

type Native<Tag extends "input" | "select" | "textarea"> = Omit<
  ComponentProps<Tag>,
  "id" | "required" | "className"
>;

export function TextField({
  label,
  hint,
  error,
  optional,
  className,
  ...props
}: FieldProps & Native<"input">) {
  const { id, control } = useField({ hint, error, optional });
  return (
    <FieldFrame {...{ id, label, hint, error, optional, className }}>
      {/* Sans apparence native, un champ de date tient dans sa colonne sur iPhone. */}
      <input {...props} {...control} className={cn(CONTROL, "h-12 min-w-0 appearance-none px-3.5")} />
    </FieldFrame>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  optional,
  className,
  rows = 4,
  ...props
}: FieldProps & Native<"textarea">) {
  const { id, control } = useField({ hint, error, optional });
  return (
    <FieldFrame {...{ id, label, hint, error, optional, className }}>
      <textarea
        rows={rows}
        {...props}
        {...control}
        className={cn(CONTROL, "resize-y px-3.5 py-2.5")}
      />
    </FieldFrame>
  );
}

/** Liste déroulante native : le meilleur choix au doigt comme au clavier. */
export function SelectField({
  label,
  hint,
  error,
  optional,
  className,
  children,
  ...props
}: FieldProps & Native<"select">) {
  const { id, control } = useField({ hint, error, optional });
  return (
    <FieldFrame {...{ id, label, hint, error, optional, className }}>
      <span className="relative block">
        <select {...props} {...control} className={cn(CONTROL, "h-12 appearance-none pr-11 pl-3.5")}>
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-3.5 my-auto size-5 text-muted"
        />
      </span>
    </FieldFrame>
  );
}
