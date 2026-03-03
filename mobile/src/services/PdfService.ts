import jsPDF from 'jspdf';
import { Bottle } from '../models/Bottle';
import { ReportType } from '../models/Report';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';

const WINE_COLOR = [114, 47, 55];
const GOLD_COLOR = [184, 150, 62];
const DARK_COLOR = [28, 25, 23];
const SLATE_COLOR = [120, 113, 108];

function generateRef(): string {
  const year = new Date().getFullYear();
  const num = String(Math.floor(10000 + Math.random() * 90000));
  return `PB-${year}-${num}`;
}

function getReportTitle(type: ReportType): string {
  const titles: Record<ReportType, string> = {
    succession: 'RAPPORT DE SUCCESSION',
    assurance: 'RAPPORT D\'ASSURANCE',
    patrimoine: 'RAPPORT PATRIMONIAL',
    investissement: 'RAPPORT D\'INVESTISSEMENT',
  };
  return titles[type];
}

function getTrendSymbol(trend: string): string {
  if (trend === 'up') return '+';
  if (trend === 'down') return '-';
  return '=';
}

export async function generateReport(
  bottles: Bottle[],
  reportType: ReportType,
  config?: { recipient?: string; notaryMode?: boolean }
): Promise<Blob> {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = 210;
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  const ref = generateRef();
  const date = new Date().toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });

  const totalValue = bottles.reduce((s, b) => s + b.estimatedMid * b.quantity, 0);
  const avgScore = bottles.length > 0
    ? Math.round(bottles.reduce((s, b) => s + b.trustScore, 0) / bottles.length)
    : 0;

  // Header
  doc.setFillColor(WINE_COLOR[0], WINE_COLOR[1], WINE_COLOR[2]);
  doc.rect(0, 0, pageWidth, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('PRESTIGE BOTTLES', margin, 18);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(getReportTitle(reportType), margin, 28);
  doc.text(`Ref: ${ref}  |  ${date}`, margin, 34);

  // Gold accent line
  doc.setFillColor(GOLD_COLOR[0], GOLD_COLOR[1], GOLD_COLOR[2]);
  doc.rect(0, 40, pageWidth, 2, 'F');

  let y = 52;

  if (config?.recipient) {
    doc.setTextColor(SLATE_COLOR[0], SLATE_COLOR[1], SLATE_COLOR[2]);
    doc.setFontSize(9);
    doc.text(`Destinataire : ${config.recipient}`, margin, y);
    y += 8;
  }

  // Summary section
  doc.setTextColor(DARK_COLOR[0], DARK_COLOR[1], DARK_COLOR[2]);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('SYNTHESE', margin, y);
  y += 8;

  doc.setFillColor(250, 250, 247);
  doc.roundedRect(margin, y, contentWidth, 28, 3, 3, 'F');
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(SLATE_COLOR[0], SLATE_COLOR[1], SLATE_COLOR[2]);
  doc.text('Nombre de bouteilles', margin + 8, y + 10);
  doc.text('Valorisation totale', margin + 65, y + 10);
  doc.text('Score de confiance moyen', margin + 125, y + 10);
  doc.setTextColor(DARK_COLOR[0], DARK_COLOR[1], DARK_COLOR[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${bottles.reduce((s, b) => s + b.quantity, 0)}`, margin + 8, y + 22);
  doc.text(`${totalValue.toLocaleString('fr-FR')} EUR`, margin + 65, y + 22);
  doc.text(`${avgScore}/100`, margin + 125, y + 22);
  y += 38;

  // Bottle table
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(DARK_COLOR[0], DARK_COLOR[1], DARK_COLOR[2]);
  doc.text('DETAIL DES BOUTEILLES', margin, y);
  y += 8;

  // Table header
  doc.setFillColor(WINE_COLOR[0], WINE_COLOR[1], WINE_COLOR[2]);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Domaine', margin + 3, y + 6);
  doc.text('Mill.', margin + 70, y + 6);
  doc.text('Appellation', margin + 85, y + 6);
  doc.text('Valeur', margin + 130, y + 6);
  doc.text('Score', margin + 155, y + 6);
  y += 10;

  bottles.forEach((bottle, i) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    if (i % 2 === 0) {
      doc.setFillColor(250, 250, 247);
      doc.rect(margin, y - 4, contentWidth, 8, 'F');
    }
    doc.setTextColor(DARK_COLOR[0], DARK_COLOR[1], DARK_COLOR[2]);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    const name = bottle.domain.length > 28 ? bottle.domain.substring(0, 28) + '...' : bottle.domain;
    doc.text(name, margin + 3, y);
    doc.text(`${bottle.vintage}`, margin + 70, y);
    const app = bottle.appellation.length > 20 ? bottle.appellation.substring(0, 20) + '...' : bottle.appellation;
    doc.text(app, margin + 85, y);
    doc.text(`${(bottle.estimatedMid * bottle.quantity).toLocaleString('fr-FR')} EUR`, margin + 130, y);
    doc.text(`${bottle.trustScore}/100 ${getTrendSymbol(bottle.marketTrend)}`, margin + 155, y);
    y += 8;
  });

  y += 10;

  // Legal disclaimer
  if (y > 240) {
    doc.addPage();
    y = 20;
  }
  doc.setDrawColor(GOLD_COLOR[0], GOLD_COLOR[1], GOLD_COLOR[2]);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;
  doc.setTextColor(SLATE_COLOR[0], SLATE_COLOR[1], SLATE_COLOR[2]);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  const disclaimer = config?.notaryMode
    ? 'Ce rapport constitue une estimation indicative etablie sur la base de donnees de marche et d\'algorithmes proprietaires. Il ne constitue pas une expertise certifiee au sens juridique. Les valeurs indiquees sont susceptibles de varier selon les conditions du marche. Pour une utilisation dans le cadre d\'une succession, ce document doit etre valide par un expert agree.'
    : 'Ce rapport constitue une estimation indicative etablie sur la base de donnees de marche et d\'algorithmes proprietaires. Il ne constitue pas un conseil en investissement. Les performances passees ne prejugent pas des performances futures.';
  const lines = doc.splitTextToSize(disclaimer, contentWidth);
  doc.text(lines, margin, y);

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(SLATE_COLOR[0], SLATE_COLOR[1], SLATE_COLOR[2]);
    doc.text(`Prestige Bottles - ${ref} - Page ${p}/${pageCount}`, margin, 290);
  }

  return doc.output('blob');
}

export async function shareReport(blob: Blob, filename: string): Promise<void> {
  try {
    const reader = new FileReader();
    const base64 = await new Promise<string>((resolve) => {
      reader.onloadend = () => {
        const result = reader.result as string;
        resolve(result.split(',')[1]);
      };
      reader.readAsDataURL(blob);
    });

    const saved = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    });

    await Share.share({
      title: 'Rapport Prestige Bottles',
      url: saved.uri,
      dialogTitle: 'Partager le rapport',
    });
  } catch {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}
