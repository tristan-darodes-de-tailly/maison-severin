/** Champ texte d'un formulaire envoyé ; vide s'il manque ou si c'est un fichier. */
export function readText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
