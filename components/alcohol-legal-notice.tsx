import { cn } from "@/lib/utils";

export function AlcoholLegalNotice({ className }: { className?: string }) {
  return (
    <p className={cn("border-t border-surface-border pt-4 text-xs leading-relaxed text-slate", className)}>
      L&apos;abus d&apos;alcool est dangereux pour la santé. À consommer avec modération.
    </p>
  );
}
