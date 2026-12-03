"use client";

// Jetons de DIRECTION.md recopiés en dur : à ce stade ni la feuille de style globale
// ni les polices ne sont garanties, la page doit tenir seule.
const NIGHT = "#100c0b";
const PAPER = "#f4efe6";
const GOLD = "#c2a056";
const INK = "#17120f";

/**
 * Error boundary de dernier recours (#68) : erreurs dans le layout racine.
 * Doit rendre son propre <html>/<body> et rester autonome (pas de styles
 * globaux garantis à ce stade).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          background: NIGHT,
          color: PAPER,
          margin: 0,
        }}
      >
        <main style={{ padding: "2rem 1.5rem", maxWidth: "44rem", margin: "0 auto", width: "100%" }}>
          <p
            style={{
              fontFamily: "ui-monospace, Menlo, monospace",
              fontSize: "0.6875rem",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: GOLD,
              margin: "0 0 1.5rem",
            }}
          >
            Erreur critique
          </p>
          <h1
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontWeight: 400,
              fontSize: "clamp(2.25rem, 7vw, 4.5rem)",
              lineHeight: 1,
              letterSpacing: "-0.03em",
              margin: "0 0 1.5rem",
            }}
          >
            Le site est momentanément <em>indisponible</em>
          </h1>
          <p style={{ color: PAPER, opacity: 0.6, fontSize: "0.875rem", margin: "0 0 2.5rem" }}>
            Une erreur critique s&apos;est produite.
            {error.digest ? ` Référence : ${error.digest}` : ""}
          </p>
          <button
            onClick={reset}
            style={{
              background: PAPER,
              color: INK,
              border: "none",
              borderRadius: "6px",
              height: "40px",
              padding: "0 1.25rem",
              cursor: "pointer",
              fontSize: "0.875rem",
              fontWeight: 500,
            }}
          >
            Recharger
          </button>
        </main>
      </body>
    </html>
  );
}
