import { cn } from "@/lib/utils";

// PROVISOIRE : textes non validés par le juriste (#207). Le droit espagnol est
// régional (Catalogne : Ley 20/1985 art. 17.1 ; Madrid : Ley 5/2002 art. 30.1).
export const ALCOHOL_HEALTH_WARNING =
  "El consumo abusivo de alcohol es perjudicial para la salud. Consúmelo con moderación.";
// Ressource publique vérifiée le 2026-11-17 (Ministerio de Sanidad, Plan Nacional sobre Drogas).
export const ALCOHOL_HELP_URL = "https://pnsd.sanidad.gob.es/ciudadanos/informacion/alcohol/home.htm";

export function AlcoholLegalNotice({ className }: { className?: string }) {
  return (
    <p lang="es" className={cn("border-t border-line pt-4 text-xs leading-relaxed text-muted-foreground", className)}>
      {ALCOHOL_HEALTH_WARNING}
    </p>
  );
}
