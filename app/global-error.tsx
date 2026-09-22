"use client";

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
          fontFamily: "system-ui, sans-serif",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf9f7",
          color: "#2b2b2b",
          margin: 0,
        }}
      >
        <main style={{ textAlign: "center", padding: "2rem" }}>
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.75rem" }}>
            Le site est momentanément indisponible
          </h1>
          <p style={{ color: "#6b6b6b", marginBottom: "1.5rem" }}>
            Une erreur critique s&apos;est produite.
            {error.digest ? ` Référence : ${error.digest}` : ""}
          </p>
          <button
            onClick={reset}
            style={{
              background: "#722F37",
              color: "#fff",
              border: "none",
              borderRadius: "0.5rem",
              padding: "0.6rem 1.4rem",
              cursor: "pointer",
              fontSize: "0.95rem",
            }}
          >
            Recharger
          </button>
        </main>
      </body>
    </html>
  );
}
