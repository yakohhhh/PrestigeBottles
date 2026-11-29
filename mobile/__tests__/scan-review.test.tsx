import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ScanReview } from '../src/features/scan/ScanReview';
import { abstainScan, ambiguousScan, confirmedScan, quotedValuation } from './fixtures/scan';
import type { Bottle } from '../src/api/types';

function setup(result = confirmedScan()) {
  const api = {
    scanQuote: jest.fn(),
    createBottle: jest.fn(async (input) => ({ ...input, id: 'new-1', addedAt: '2026-11-29T10:00:00Z' }) as Bottle),
  };
  const onAdded = jest.fn();
  const onRescan = jest.fn();
  render(<ScanReview result={result} previewUri="file:///p.jpg" api={api} onAdded={onAdded} onRescan={onRescan} />);
  return { api, onAdded, onRescan };
}

describe('vérification du scan', () => {
  it('cuvée confirmée : affiche la cote issue des ventes comparables et ajoute la bouteille', async () => {
    const { api, onAdded } = setup();
    expect(screen.getByText('Vin identifié')).toBeTruthy();
    expect(screen.getByDisplayValue('Château Margaux')).toBeTruthy();
    expect(screen.getByDisplayValue('2015')).toBeTruthy();
    expect(screen.getByTestId('scan-quote')).toBeTruthy();
    expect(screen.getByText(/^485\s€$/)).toBeTruthy();
    expect(screen.getByText(/^420\s€ – 540\s€$/)).toBeTruthy();
    expect(screen.getByText(/Médiane de 7 ventes comparables conclues/)).toBeTruthy();
    expect(api.scanQuote).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('draft-declared'), '380');
    fireEvent.changeText(screen.getByTestId('draft-quantity'), '6');
    fireEvent.press(screen.getByTestId('scan-confirm'));

    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(api.createBottle).toHaveBeenCalledWith(
      expect.objectContaining({
        nom: 'Château Margaux',
        millesime: '2015',
        quantite: 6,
        valeurUnitaire: 380,
        region: 'Bordeaux',
        barcode: '3500610033407',
        scanDecision: 'confirmer',
        scanWineId: 'chateau-margaux',
        scanCorrected: false,
      }),
    );
  });

  it('plusieurs cuvées : aucune cote avant le choix, puis cote demandée par identifiant et millésime', async () => {
    const { api } = setup(ambiguousScan());
    api.scanQuote.mockResolvedValue({ ...quotedValuation, estimatedLow: 300, estimatedMid: 350, estimatedHigh: 400, comparablesCount: 4 });
    expect(screen.getByText('À vérifier')).toBeTruthy();
    expect(screen.getByText('Choisissez la cuvée')).toBeTruthy();
    expect(screen.getByText('Choisissez la cuvée pour obtenir la cote.')).toBeTruthy();
    // Reserva sans millésime lu : consigne affichée, bouton désactivé.
    expect(screen.getByText(/ce vin est millésimé/)).toBeTruthy();
    expect(screen.getByTestId('scan-confirm').props.accessibilityState?.disabled).toBe(true);

    fireEvent.press(screen.getByTestId('candidate-vega-sicilia-unico'));
    expect(screen.getByDisplayValue('Vega Sicilia Único')).toBeTruthy();
    expect(screen.getByText('Saisissez le millésime pour obtenir la cote.')).toBeTruthy();
    expect(api.scanQuote).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('draft-millesime'), 'NV');
    expect(screen.getByText(/« NV » impossible pour cette mention/)).toBeTruthy();
    expect(api.scanQuote).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('draft-millesime'), '2012');
    expect(api.scanQuote).toHaveBeenCalledWith('vega-sicilia-unico', '2012', null);
    await waitFor(() => expect(screen.getByText(/^350\s€$/)).toBeTruthy());

    fireEvent.press(screen.getByTestId('scan-confirm'));
    await waitFor(() => expect(api.createBottle).toHaveBeenCalled());
    expect(api.createBottle.mock.calls[0][0]).toMatchObject({ region: 'RiberaDelDuero', scanWineId: 'vega-sicilia-unico', scanCorrected: true, valeurUnitaire: 0 });
  });

  it("modifier le nom oublie la cuvée retenue et sa cote", async () => {
    const { api } = setup();
    fireEvent.changeText(screen.getByTestId('draft-nom'), 'Pavillon Rouge');
    expect(screen.queryByTestId('scan-quote')).toBeNull();
    fireEvent.press(screen.getByTestId('scan-confirm'));
    await waitFor(() => expect(api.createBottle).toHaveBeenCalled());
    const input = api.createBottle.mock.calls[0][0];
    expect(input.nom).toBe('Pavillon Rouge');
    expect(input).not.toHaveProperty('scanWineId');
    expect(input.scanCorrected).toBe(true);
  });

  it("scan non identifié : rien n'est pré-rempli, la fiche est à saisir", async () => {
    const { api } = setup(abstainScan());
    expect(screen.getByText('Non identifié')).toBeTruthy();
    expect(screen.getByText('Bouteille non identifiée')).toBeTruthy();
    expect(screen.getByTestId('scan-confirm').props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByTestId('draft-nom'), 'Clos Rougeard');
    fireEvent.changeText(screen.getByTestId('draft-millesime'), '2014');
    fireEvent.press(screen.getByTestId('scan-confirm'));
    await waitFor(() => expect(api.createBottle).toHaveBeenCalled());
    expect(api.createBottle.mock.calls[0][0]).toMatchObject({ nom: 'Clos Rougeard', appellation: 'Clos Rougeard', millesime: '2014', scanDecision: "s'abstenir" });
  });

  it('spiritueux : refusé, impossible à ajouter', () => {
    setup(confirmedScan({ outOfScope: true, identifiedBy: 'code-barres' }));
    expect(screen.getByText(/Ce code-barres correspond à un spiritueux/)).toBeTruthy();
    expect(screen.getByTestId('scan-confirm').props.accessibilityState?.disabled).toBe(true);
  });

  it('valeur déclarée invalide : message et bouton désactivé', () => {
    setup();
    fireEvent.changeText(screen.getByTestId('draft-declared'), '-12');
    expect(screen.getByText('Saisissez un montant positif (ex. 25 ou 25,50).')).toBeTruthy();
    expect(screen.getByTestId('scan-confirm').props.accessibilityState?.disabled).toBe(true);
  });

  it("affiche l'erreur du serveur si l'ajout échoue", async () => {
    const { api, onAdded } = setup();
    api.createBottle.mockRejectedValueOnce(new Error('barcode doit contenir 8, 12, 13 ou 14 chiffres'));
    fireEvent.press(screen.getByTestId('scan-confirm'));
    await waitFor(() => expect(screen.getByText('barcode doit contenir 8, 12, 13 ou 14 chiffres')).toBeTruthy());
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('cote demandée en échec : la raison est affichée', async () => {
    const { api } = setup(ambiguousScan());
    api.scanQuote.mockRejectedValue(new Error('Vin inconnu du référentiel'));
    fireEvent.press(screen.getByTestId('candidate-vega-sicilia-valbuena-5'));
    fireEvent.changeText(screen.getByTestId('draft-millesime'), '2016');
    await waitFor(() => expect(screen.getByText('Vin inconnu du référentiel')).toBeTruthy());
  });

  it('Rescanner rappelle la caméra', () => {
    const { onRescan } = setup();
    fireEvent.press(screen.getByText('Rescanner'));
    expect(onRescan).toHaveBeenCalled();
  });
});
