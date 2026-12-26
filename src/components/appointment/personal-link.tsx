import { CopyButton } from "../ui/copy-button";

/** Lien personnel, à copier pour le garder. */
export function PersonalLink({ url }: { url: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-canvas p-1.5 pl-4">
      <p className="min-w-0 flex-1 truncate text-soft select-all">{url.replace(/^https?:\/\//, "")}</p>
      <CopyButton text={url} copied="Lien copié" />
    </div>
  );
}
