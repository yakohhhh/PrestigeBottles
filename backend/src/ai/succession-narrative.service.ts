import { Injectable } from '@nestjs/common';
import { ValuationReport } from '../reports/report.types';
import { regionLabel } from '../shared/regions';

export interface NarrativeSection {
  heading: string;
  text: string;
}

export interface SuccessionNarrative {
  reportId: string;
  title: string;
  generatedAt: string;
  sections: NarrativeSection[];
}

const euro = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} €`;

/**
 * Génération du récit de succession (#88) à partir d'un rapport de
 * valorisation (#78). Rédaction par gabarits déterministes : le texte est
 * reproductible et chaque chiffre provient du rapport (auditables ensemble).
 * Un générateur LLM pourra remplacer cette implémentation derrière la même
 * interface sans changer l'API.
 */
@Injectable()
export class SuccessionNarrativeService {
  generate(report: ValuationReport): SuccessionNarrative {
    const totalBottles = report.lines.reduce((sum, l) => sum + l.quantite, 0);
    const byRegion = new Map<string, number>();
    for (const line of report.lines) {
      if (line.valeurUnitaireMarche === null) continue;
      const value = line.valeurUnitaireMarche * line.quantite;
      // Libellé de la taxonomie (« Ribera del Duero »), jamais le code brut (#266).
      const region = regionLabel(line.region);
      byRegion.set(region, (byRegion.get(region) ?? 0) + value);
    }
    const regions = [...byRegion.entries()].sort((a, b) => b[1] - a[1]);

    const topLines = [...report.lines]
      .filter((l) => l.valeurUnitaireMarche !== null)
      .sort((a, b) => b.valeurUnitaireMarche! * b.quantite - a.valeurUnitaireMarche! * a.quantite)
      .slice(0, 3);

    const lowConfidence = report.lines.filter((l) => l.confidenceLevel === 'faible').length;
    const suspects = report.lines.filter((l) => l.authenticityVerdict !== 'ok');
    const unquoted = report.lines.filter(
      (l) => l.valeurUnitaireMarche === null && l.authenticityVerdict !== 'suspect',
    );
    const unquotedBottles = unquoted.reduce((sum, l) => sum + l.quantite, 0);

    // Aucune ligne cotée : pas de « 0 € » qui passerait pour une estimation (#266).
    const valued = report.lines.some((l) => l.valeurUnitaireMarche !== null);
    const date = new Date(report.createdAt).toLocaleDateString('fr-FR');
    const totalText = valued
      ? `pour une valeur de marché totale estimée à ${euro(report.totalMarketValue)} à la date du ${date}. ` +
        `Cette estimation s'appuie exclusivement sur des ventes comparables conclues (médiane pondérée par récence).`
      : `sans valeur de marché estimable à la date du ${date} : aucune référence n'a de cote. ` +
        `Une cote ne s'établit qu'à partir de ventes comparables conclues (médiane pondérée par récence).`;

    const sections: NarrativeSection[] = [];

    sections.push({
      heading: 'Patrimoine viticole',
      text:
        `La cave inventoriée comprend ${totalBottles} bouteilles réparties sur ` +
        `${report.lines.length} références, ${totalText}` +
        (valued && unquoted.length > 0
          ? ` ${unquoted.length} référence${unquoted.length > 1 ? 's' : ''} (${unquotedBottles} bouteille${unquotedBottles > 1 ? 's' : ''}) ` +
            `n'${unquoted.length > 1 ? 'ont' : 'a'} pas de cote faute de ventes comparables suffisantes (données insuffisantes) ` +
            `et ne ${unquoted.length > 1 ? 'sont' : 'est'} pas comptée${unquoted.length > 1 ? 's' : ''} dans ce total.`
          : ''),
    });

    if (regions.length > 0) {
      const composition = regions
        .map(([region, value]) => `${region} (${euro(value)})`)
        .join(', ');
      sections.push({
        heading: 'Composition',
        text:
          `Le patrimoine est principalement constitué de vins de ${regions[0][0]}. ` +
          `Répartition par région : ${composition}.`,
      });
    }

    if (topLines.length > 0) {
      const pieces = topLines
        .map(
          (l) =>
            `${l.nom}${l.millesime !== 'NV' ? ` ${l.millesime}` : ''} ` +
            `(${l.quantite} bouteille${l.quantite > 1 ? 's' : ''}, ${euro(l.valeurUnitaireMarche! * l.quantite)})`,
        )
        .join(' ; ');
      sections.push({
        heading: 'Pièces maîtresses',
        text: `Les références les plus significatives de la succession sont : ${pieces}.`,
      });
    }

    let reliability =
      `Chaque ligne du rapport est assortie d'un niveau de confiance fondé sur la donnée ` +
      `(nombre de ventes comparables, concordance des sources, fraîcheur des prix).`;
    if (lowConfidence > 0) {
      reliability += ` ${lowConfidence} référence${lowConfidence > 1 ? 's' : ''} présente${lowConfidence > 1 ? 'nt' : ''} une confiance faible et mériterai${lowConfidence > 1 ? 'ent' : 't'} une expertise complémentaire.`;
    }
    if (suspects.length > 0) {
      reliability += ` ${suspects.length} référence${suspects.length > 1 ? 's' : ''} fait l'objet de signaux d'incohérence et a été exclue de la valorisation dans l'attente d'une authentification.`;
    }
    sections.push({ heading: 'Fiabilité de l\'estimation', text: reliability });

    const statusText =
      report.status === 'certifie-expert' && report.review
        ? `Le rapport a été contre-signé le ${new Date(report.review.signedAt).toLocaleDateString('fr-FR')} ` +
          `par ${report.review.expertName} (${report.review.accreditation}). ` +
          `L'empreinte cryptographique ${report.review.signatureHash.slice(0, 16)}… garantit l'intégrité du document.`
        : report.status === 'en-attente-expert'
          ? `Compte tenu de la valeur du patrimoine (supérieure à ${euro(report.expertThreshold)}), ` +
            `le rapport est en attente de contre-signature par un expert accrédité.`
          : `Le rapport a été établi automatiquement ; une contre-signature d'expert peut être demandée pour les besoins de la succession.`;
    sections.push({ heading: 'Statut du rapport', text: statusText });

    return {
      reportId: report.id,
      title: `Récit de succession — cave de ${report.requestedByEmail}`,
      generatedAt: new Date().toISOString(),
      sections,
    };
  }
}
