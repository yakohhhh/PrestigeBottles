"use client";

import { useEffect, useState } from "react";

/**
 * Vrai quand le visiteur demande moins de mouvement. Faux au premier rendu, côté serveur comme
 * côté client, pour que l'hydratation corresponde ; la préférence est lue juste après.
 */
export function useStill() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setStill(query.matches);
    const frame = requestAnimationFrame(read);
    query.addEventListener("change", read);
    return () => {
      cancelAnimationFrame(frame);
      query.removeEventListener("change", read);
    };
  }, []);
  return still;
}
