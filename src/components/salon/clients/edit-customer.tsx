"use client";

import { useState } from "react";
import { LoaderCircle, Pencil } from "lucide-react";
import { formatPhone } from "@/lib/format";
import { submitCustomer } from "@/server/salon/customer-actions";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "../../ui/dialog";
import { TextField } from "../../ui/field";
import { useSalonAction } from "../use-salon-action";

interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  hasAccount: boolean;
}

export function EditCustomer({ customer }: { customer: Customer }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="-my-1 -mr-3">
          <Pencil aria-hidden />
          Modifier
        </Button>
      </DialogTrigger>
      {isOpen && <EditForm customer={customer} onDone={() => setIsOpen(false)} />}
    </Dialog>
  );
}

function EditForm({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const { run, isPending, errors } = useSalonAction();
  return (
    <DialogContent
      title="Coordonnées"
      footer={
        <>
          <DialogClose asChild>
            <Button variant="outline">Annuler</Button>
          </DialogClose>
          <Button type="submit" form="fiche-client" disabled={isPending}>
            {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
            Enregistrer
          </Button>
        </>
      }
    >
      <form
        id="fiche-client"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const read = (name: string) => String(form.get(name) ?? "");
          run(
            () =>
              submitCustomer({
                id: customer.id,
                firstName: read("firstName"),
                lastName: read("lastName"),
                phone: read("phone"),
                email: customer.hasAccount ? (customer.email ?? "") : read("email"),
              }),
            { success: "Coordonnées enregistrées", onSuccess: onDone },
          );
        }}
      >
        <TextField label="Prénom" name="firstName" defaultValue={customer.firstName} error={errors.firstName} />
        <TextField label="Nom" name="lastName" defaultValue={customer.lastName} error={errors.lastName} />
        <TextField
          label="Téléphone"
          name="phone"
          type="tel"
          optional
          className="sm:col-span-2"
          defaultValue={customer.phone ? formatPhone(customer.phone) : ""}
          error={errors.phone}
        />
        <TextField
          label="Courriel"
          name="email"
          type="email"
          optional
          className="sm:col-span-2"
          disabled={customer.hasAccount}
          hint={customer.hasAccount ? "Ce client a un compte : lui seul change son adresse." : undefined}
          defaultValue={customer.email ?? ""}
          error={errors.email}
        />
      </form>
    </DialogContent>
  );
}
