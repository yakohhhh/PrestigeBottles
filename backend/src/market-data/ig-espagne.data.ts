/**
 * Indications géographiques espagnoles de vins enregistrées dans l'Union
 * européenne (AOP « PDO », IGP « PGI ») : source versionnée du référentiel
 * espagnol (#196).
 *
 * - liste, type et numéro de dossier : registre eAmbrosia de la Commission
 *   (CC BY 4.0, source citée : décisions 2011/833/UE et C(2019) 1655, fiche
 *   de légalité `eambrosia`) ;
 * - terme traditionnel (DOCa, DO, VP, VC, VT) et communauté autonome : liste
 *   publique du MAPA (aviso legal, source citée : fiche `mapa`), rapprochée
 *   par numéro de dossier (à défaut par nom).
 *
 * Faits publics seulement : aucune coordonnée des groupements de producteurs.
 * Procédure de mise à jour : docs/referentiel-espagne.md.
 */

export type IgType = 'PDO' | 'PGI';
/**
 * Terme traditionnel pouvant remplacer « DOP » / « IGP » sur l'étiquette :
 * DOCa (Denominación de Origen Calificada), DO, VP (Vino de Pago), VC (Vino de
 * Calidad con indicación geográfica), VT (Vino de la Tierra, pour les IGP).
 */
export type MapaTerm = 'DOCa' | 'DO' | 'VP' | 'VC' | 'VT';

export interface IgEspagne {
  /** Nom protégé enregistré (variantes linguistiques séparées par « / »). */
  name: string;
  type: IgType;
  mapaTerm: MapaTerm;
  /** Numéro de dossier UE (PDO-ES-…, PGI-ES-…). */
  fileNumber: string;
  /** Identifiant eAmbrosia (EUGI…). */
  eambrosiaId: string;
  /** Communauté autonome (liste MAPA) ; « Supraautonómico » si plusieurs. */
  community: string;
}

export const IG_ESPAGNE_SOURCE = {
  url: 'https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/',
  api: 'https://ec.europa.eu/geographical-indications-register/eambrosia-public-api/api/gi-applications/filter',
  filter: 'produit « Wine », pays « es », statut « Registered »',
  retrievedAt: '2026-11-22',
  mapaUrl: 'https://www.mapa.gob.es/es/dam/jcr%3Af9643333-ef75-4a2f-8864-afd1ade63fd1/02_vinos.pdf',
  mapaUpdatedAt: '2026-07-02',
} as const;

/** Triées par nom protégé. */
export const IG_ESPAGNE: readonly IgEspagne[] = [
  { name: '3 Riberas', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0128', eambrosiaId: 'EUGI00000004885', community: 'Navarra' },
  { name: 'Abadía Retuerta', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02481', eambrosiaId: 'EUGI00000016271', community: 'Castilla y León' },
  { name: 'Abona', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0975', eambrosiaId: 'EUGI00000006829', community: 'Canarias' },
  { name: 'Alella', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1423', eambrosiaId: 'EUGI00000007117', community: 'Cataluña' },
  { name: 'Alicante', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1526', eambrosiaId: 'EUGI00000006682', community: 'Valencia' },
  { name: 'Almansa', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0044', eambrosiaId: 'EUGI00000007643', community: 'Castilla-La Mancha' },
  { name: 'Altiplano de Sierra Nevada', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1402', eambrosiaId: 'EUGI00000006222', community: 'Andalucía' },
  { name: 'Arabako Txakolina / Txakoli de Álava / Chacolí de Álava', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0732', eambrosiaId: 'EUGI00000006424', community: 'País Vasco' },
  { name: 'Arlanza', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0613', eambrosiaId: 'EUGI00000005353', community: 'Castilla y León' },
  { name: 'Arribes', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0614', eambrosiaId: 'EUGI00000005681', community: 'Castilla y León' },
  { name: 'Aylés', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A1522', eambrosiaId: 'EUGI00000007264', community: 'Aragón' },
  { name: 'Bailén', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1404', eambrosiaId: 'EUGI00000006243', community: 'Andalucía' },
  { name: 'Bajo Aragón', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1362', eambrosiaId: 'EUGI00000007143', community: 'Aragón' },
  { name: 'Barbanza e Iria', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1255', eambrosiaId: 'EUGI00000007008', community: 'Galicia' },
  { name: 'Betanzos', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1257', eambrosiaId: 'EUGI00000007114', community: 'Galicia' },
  { name: 'Bierzo', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0615', eambrosiaId: 'EUGI00000005922', community: 'Castilla y León' },
  { name: 'Binissalem', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1056', eambrosiaId: 'EUGI00000006968', community: 'Baleares' },
  { name: 'Bizkaiko Txakolina / Chacolí de Bizkaia / Txakoli de Bizkaia', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0746', eambrosiaId: 'EUGI00000006542', community: 'País Vasco' },
  { name: 'Bolandin', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-N1876', eambrosiaId: 'EUGI00000012282', community: 'Navarra' },
  { name: 'Bullas', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0536', eambrosiaId: 'EUGI00000006158', community: 'Murcia' },
  { name: 'Calatayud', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0247', eambrosiaId: 'EUGI00000005102', community: 'Aragón' },
  { name: 'Calzadilla', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0056', eambrosiaId: 'EUGI00000007655', community: 'Castilla-La Mancha' },
  { name: 'Campo de Borja', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0180', eambrosiaId: 'EUGI00000005005', community: 'Aragón' },
  { name: 'Campo de Calatrava', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-02870', eambrosiaId: 'EUGI00000018857', community: 'Castilla-La Mancha' },
  { name: 'Campo de Cartagena', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0607', eambrosiaId: 'EUGI00000006221', community: 'Murcia' },
  { name: 'Campo de La Guardia', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0055', eambrosiaId: 'EUGI00000007654', community: 'Castilla-La Mancha' },
  { name: 'Cangas', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A0119', eambrosiaId: 'EUGI00000004383', community: 'Principado de Asturias' },
  { name: 'Cariñena', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0043', eambrosiaId: 'EUGI00000007642', community: 'Aragón' },
  { name: 'Casa del Blanco', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0060', eambrosiaId: 'EUGI00000007658', community: 'Castilla-La Mancha' },
  { name: 'Castelló', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1173', eambrosiaId: 'EUGI00000006693', community: 'Valencia' },
  { name: 'Castilla', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0059', eambrosiaId: 'EUGI00000007661', community: 'Castilla-La Mancha' },
  { name: 'Castilla y León', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0948', eambrosiaId: 'EUGI00000006824', community: 'Castilla y León' },
  { name: 'Cataluña / Catalunya', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1549', eambrosiaId: 'EUGI00000007115', community: 'Cataluña' },
  { name: 'Cava', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0735', eambrosiaId: 'EUGI00000006393', community: 'Supraautonómico' },
  { name: 'Cebreros', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-02348', eambrosiaId: 'EUGI00000015257', community: 'Castilla y León' },
  { name: 'Chozas Carrascal', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-N1637', eambrosiaId: 'EUGI00000007821', community: 'Valencia' },
  { name: 'Cigales', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0622', eambrosiaId: 'EUGI00000005929', community: 'Castilla y León' },
  { name: 'Conca de Barberà', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1422', eambrosiaId: 'EUGI00000007120', community: 'Cataluña' },
  { name: 'Condado de Huelva', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1485', eambrosiaId: 'EUGI00000006984', community: 'Andalucía' },
  { name: 'Costa de Cantabria', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0129', eambrosiaId: 'EUGI00000005022', community: 'Cantabria' },
  { name: 'Costers del Segre', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1523', eambrosiaId: 'EUGI00000007121', community: 'Cataluña' },
  { name: 'Cumbres del Guadalfeo', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1407', eambrosiaId: 'EUGI00000006869', community: 'Andalucía' },
  { name: 'Cádiz', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1405', eambrosiaId: 'EUGI00000006582', community: 'Andalucía' },
  { name: 'Córdoba', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1406', eambrosiaId: 'EUGI00000006865', community: 'Andalucía' },
  { name: 'Dehesa Peñalba', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02592', eambrosiaId: 'EUGI00000016881', community: 'Castilla y León' },
  { name: 'Dehesa del Carrizal', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0054', eambrosiaId: 'EUGI00000007653', community: 'Castilla-La Mancha' },
  { name: 'Desierto de Almería', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1408', eambrosiaId: 'EUGI00000006983', community: 'Andalucía' },
  { name: 'Dominio de Valdepusa', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0052', eambrosiaId: 'EUGI00000007651', community: 'Castilla-La Mancha' },
  { name: 'El Hierro', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1250', eambrosiaId: 'EUGI00000006861', community: 'Canarias' },
  { name: 'El Terrerazo', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0940', eambrosiaId: 'EUGI00000006249', community: 'Valencia' },
  { name: 'El Vicario', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-N1634', eambrosiaId: 'EUGI00000007781', community: 'Castilla-La Mancha' },
  { name: 'Empordà', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1548', eambrosiaId: 'EUGI00000007268', community: 'Cataluña' },
  { name: 'Extremadura', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1300', eambrosiaId: 'EUGI00000006245', community: 'Extremadura' },
  { name: 'Finca Élez', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0053', eambrosiaId: 'EUGI00000007652', community: 'Castilla-La Mancha' },
  { name: 'Formentera', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0875', eambrosiaId: 'EUGI00000006707', community: 'Baleares' },
  { name: 'Getariako Txakolina / Chacolí de Getaria / Txakoli de Getaria', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0741', eambrosiaId: 'EUGI00000006487', community: 'País Vasco' },
  { name: 'Gran Canaria', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0112', eambrosiaId: 'EUGI00000002981', community: 'Canarias' },
  { name: 'Granada', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1475', eambrosiaId: 'EUGI00000007206', community: 'Andalucía' },
  { name: 'Guijoso', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0058', eambrosiaId: 'EUGI00000007657', community: 'Castilla-La Mancha' },
  { name: 'Ibiza / Eivissa', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0110', eambrosiaId: 'EUGI00000002931', community: 'Baleares' },
  { name: 'Illes Balears', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0947', eambrosiaId: 'EUGI00000006823', community: 'Baleares' },
  { name: 'Isla de Menorca / Illa de Menorca', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0870', eambrosiaId: 'EUGI00000006692', community: 'Baleares' },
  { name: 'Islas Canarias', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A1511', eambrosiaId: 'EUGI00000006964', community: 'Canarias' },
  { name: 'Jerez-Xérès-Sherry / Jerez / Xérès / Sherry', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1483', eambrosiaId: 'EUGI00000007002', community: 'Andalucía' },
  { name: 'Jumilla', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0109', eambrosiaId: 'EUGI00000002762', community: 'Supraautonómico' },
  { name: 'La Gomera', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0111', eambrosiaId: 'EUGI00000003122', community: 'Canarias' },
  { name: 'La Jaraba', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-01895', eambrosiaId: 'EUGI00000012845', community: 'Castilla-La Mancha' },
  { name: 'La Mancha', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0045', eambrosiaId: 'EUGI00000007644', community: 'Castilla-La Mancha' },
  { name: 'La Palma', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0510', eambrosiaId: 'EUGI00000003901', community: 'Canarias' },
  { name: 'Laderas del Genil', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1409', eambrosiaId: 'EUGI00000007005', community: 'Andalucía' },
  { name: 'Lanzarote', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0113', eambrosiaId: 'EUGI00000003225', community: 'Canarias' },
  { name: 'Laujar-Alpujarra', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1410', eambrosiaId: 'EUGI00000007061', community: 'Andalucía' },
  { name: 'Lebrija', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A1478', eambrosiaId: 'EUGI00000007202', community: 'Andalucía' },
  { name: 'León', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0882', eambrosiaId: 'EUGI00000005961', community: 'Castilla y León' },
  { name: 'Liébana', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0130', eambrosiaId: 'EUGI00000005105', community: 'Cantabria' },
  { name: 'Los Balagueses', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0941', eambrosiaId: 'EUGI00000006285', community: 'Valencia' },
  { name: 'Los Cerrillos', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02228', eambrosiaId: 'EUGI00000015085', community: 'Castilla-La Mancha' },
  { name: 'Los Palacios', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1411', eambrosiaId: 'EUGI00000007102', community: 'Andalucía' },
  { name: 'Mallorca', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0960', eambrosiaId: 'EUGI00000006828', community: 'Baleares' },
  { name: 'Manchuela', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0046', eambrosiaId: 'EUGI00000007645', community: 'Castilla-La Mancha' },
  { name: 'Manzanilla de Sanlúcar / Manzanilla de Sanlúcar de Barrameda / Manzanilla-Sanlúcar de Barrameda / Manzanilla', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1482', eambrosiaId: 'EUGI00000007122', community: 'Andalucía' },
  { name: 'Mondéjar', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0048', eambrosiaId: 'EUGI00000007647', community: 'Castilla-La Mancha' },
  { name: 'Monterrei', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1114', eambrosiaId: 'EUGI00000006622', community: 'Galicia' },
  { name: 'Montilla-Moriles', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1479', eambrosiaId: 'EUGI00000007201', community: 'Andalucía' },
  { name: 'Montsant', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1550', eambrosiaId: 'EUGI00000007301', community: 'Cataluña' },
  { name: 'Murcia', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0608', eambrosiaId: 'EUGI00000006242', community: 'Murcia' },
  { name: 'Málaga', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1481', eambrosiaId: 'EUGI00000007135', community: 'Andalucía' },
  { name: 'Méntrida', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0047', eambrosiaId: 'EUGI00000007646', community: 'Castilla-La Mancha' },
  { name: 'Navarra', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0127', eambrosiaId: 'EUGI00000004841', community: 'Navarra' },
  { name: 'Norte de Almería', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1412', eambrosiaId: 'EUGI00000007105', community: 'Andalucía' },
  { name: 'Pago Florentino', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0057', eambrosiaId: 'EUGI00000007656', community: 'Castilla-La Mancha' },
  { name: 'Pago de Arínzano', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0183', eambrosiaId: 'EUGI00000005181', community: 'Navarra' },
  { name: 'Pago de Otazu', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0184', eambrosiaId: 'EUGI00000005185', community: 'Navarra' },
  { name: 'Penedès', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1551', eambrosiaId: 'EUGI00000007127', community: 'Cataluña' },
  { name: 'Pla de Bages', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1557', eambrosiaId: 'EUGI00000007322', community: 'Cataluña' },
  { name: 'Pla i Llevant', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1038', eambrosiaId: 'EUGI00000006910', community: 'Baleares' },
  { name: 'Prado de Irache', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-A0182', eambrosiaId: 'EUGI00000005012', community: 'Navarra' },
  { name: 'Priorat / Priorato', type: 'PDO', mapaTerm: 'DOCa', fileNumber: 'PDO-ES-A1560', eambrosiaId: 'EUGI00000007131', community: 'Cataluña' },
  { name: 'Ribeira Sacra', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1128', eambrosiaId: 'EUGI00000006870', community: 'Galicia' },
  { name: 'Ribeiras do Morrazo', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-02238', eambrosiaId: 'EUGI00000015164', community: 'Galicia' },
  { name: 'Ribeiro', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1123', eambrosiaId: 'EUGI00000006843', community: 'Galicia' },
  { name: 'Ribera del Andarax', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1414', eambrosiaId: 'EUGI00000007112', community: 'Andalucía' },
  { name: 'Ribera del Duero', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0626', eambrosiaId: 'EUGI00000005934', community: 'Castilla y León' },
  { name: 'Ribera del Guadiana', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1295', eambrosiaId: 'EUGI00000005462', community: 'Extremadura' },
  { name: 'Ribera del Gállego - Cinco Villas', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0245', eambrosiaId: 'EUGI00000005342', community: 'Aragón' },
  { name: 'Ribera del Jiloca', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0244', eambrosiaId: 'EUGI00000005348', community: 'Aragón' },
  { name: 'Ribera del Júcar', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0049', eambrosiaId: 'EUGI00000007648', community: 'Castilla-La Mancha' },
  { name: 'Ribera del Queiles', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0083', eambrosiaId: 'EUGI00000001361', community: 'Supraautonómico' },
  { name: 'Rioja', type: 'PDO', mapaTerm: 'DOCa', fileNumber: 'PDO-ES-A0117', eambrosiaId: 'EUGI00000003061', community: 'Supraautonómico' },
  { name: 'Rosalejo', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02880', eambrosiaId: 'EUGI00000019059', community: 'Castilla-La Mancha' },
  { name: 'Rueda', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0889', eambrosiaId: 'EUGI00000006442', community: 'Castilla y León' },
  { name: 'Rías Baixas', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1119', eambrosiaId: 'EUGI00000006702', community: 'Galicia' },
  { name: 'Río Negro', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-03003', eambrosiaId: 'EUGI00000019772', community: 'Castilla-La Mancha' },
  { name: 'Serra de Tramuntana-Costa Nord', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0103', eambrosiaId: 'EUGI00000001964', community: 'Baleares' },
  { name: 'Sierra Norte de Sevilla', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1415', eambrosiaId: 'EUGI00000007113', community: 'Andalucía' },
  { name: 'Sierra Sur de Jaén', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1416', eambrosiaId: 'EUGI00000007119', community: 'Andalucía' },
  { name: 'Sierra de Salamanca', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A0631', eambrosiaId: 'EUGI00000005943', community: 'Castilla y León' },
  { name: 'Sierras de Las Estancias y Los Filabres', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1417', eambrosiaId: 'EUGI00000007128', community: 'Andalucía' },
  { name: 'Sierras de Málaga', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1480', eambrosiaId: 'EUGI00000007139', community: 'Andalucía' },
  { name: 'Somontano', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0534', eambrosiaId: 'EUGI00000005662', community: 'Aragón' },
  { name: 'Tacoronte-Acentejo', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0115', eambrosiaId: 'EUGI00000003384', community: 'Canarias' },
  { name: 'Tarragona', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1555', eambrosiaId: 'EUGI00000007302', community: 'Cataluña' },
  { name: 'Terra Alta', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1556', eambrosiaId: 'EUGI00000007321', community: 'Cataluña' },
  { name: 'Terras do Navia', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-02787', eambrosiaId: 'EUGI00000018111', community: 'Galicia' },
  { name: 'Tharsys', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02980', eambrosiaId: 'EUGI00000019602', community: 'Valencia' },
  { name: 'Tierra del Vino de Zamora', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0634', eambrosiaId: 'EUGI00000005963', community: 'Castilla y León' },
  { name: 'Toro', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0886', eambrosiaId: 'EUGI00000006149', community: 'Castilla y León' },
  { name: 'Torreperogil', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1418', eambrosiaId: 'EUGI00000007132', community: 'Andalucía' },
  { name: 'Uclés', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0050', eambrosiaId: 'EUGI00000007649', community: 'Castilla-La Mancha' },
  { name: 'Urbezo', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-02585', eambrosiaId: 'EUGI00000016755', community: 'Aragón' },
  { name: 'Urueña', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02485', eambrosiaId: 'EUGI00000016336', community: 'Castilla y León' },
  { name: 'Utiel-Requena', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0874', eambrosiaId: 'EUGI00000006601', community: 'Valencia' },
  { name: 'Valdejalón', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0246', eambrosiaId: 'EUGI00000005350', community: 'Aragón' },
  { name: 'Valdeorras', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1132', eambrosiaId: 'EUGI00000006903', community: 'Galicia' },
  { name: 'Valdepeñas', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0051', eambrosiaId: 'EUGI00000007650', community: 'Castilla-La Mancha' },
  { name: 'Valencia', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0872', eambrosiaId: 'EUGI00000006603', community: 'Valencia' },
  { name: 'Valle de Güímar', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0980', eambrosiaId: 'EUGI00000006868', community: 'Canarias' },
  { name: 'Valle de la Orotava', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1040', eambrosiaId: 'EUGI00000006873', community: 'Canarias' },
  { name: 'Valle del Cinca', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0181', eambrosiaId: 'EUGI00000004893', community: 'Aragón' },
  { name: 'Valle del Miño-Ourense / Val do Miño-Ourense', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1259', eambrosiaId: 'EUGI00000007130', community: 'Galicia' },
  { name: 'Vallegarcía', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-02085', eambrosiaId: 'EUGI00000014380', community: 'Castilla-La Mancha' },
  { name: 'Valles de Benavente', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A0646', eambrosiaId: 'EUGI00000006153', community: 'Castilla y León' },
  { name: 'Valles de Sadacia', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A0511', eambrosiaId: 'EUGI00000005142', community: 'La Rioja' },
  { name: 'Valtiendas', type: 'PDO', mapaTerm: 'VC', fileNumber: 'PDO-ES-A0747', eambrosiaId: 'EUGI00000006155', community: 'Castilla y León' },
  { name: 'Vera de Estenas', type: 'PDO', mapaTerm: 'VP', fileNumber: 'PDO-ES-N1665', eambrosiaId: 'EUGI00000008543', community: 'Valencia' },
  { name: 'Villaviciosa de Córdoba', type: 'PGI', mapaTerm: 'VT', fileNumber: 'PGI-ES-A1419', eambrosiaId: 'EUGI00000007138', community: 'Andalucía' },
  { name: 'Vinos de Madrid', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A1525', eambrosiaId: 'EUGI00000006981', community: 'Madrid' },
  { name: 'Ycoden-Daute-Isora', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0114', eambrosiaId: 'EUGI00000003481', community: 'Canarias' },
  { name: 'Yecla', type: 'PDO', mapaTerm: 'DO', fileNumber: 'PDO-ES-A0606', eambrosiaId: 'EUGI00000006159', community: 'Murcia' },
];
