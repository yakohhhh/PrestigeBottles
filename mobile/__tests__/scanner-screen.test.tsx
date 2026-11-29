import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator } from 'expo-image-manipulator';
import { mockApi, navigationMock, resetMockApi } from './helpers/mock-services';
import { confirmedScan } from './fixtures/scan';
import { ApiError } from '../src/api/errors';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock est remonté avant les imports
jest.mock('../src/services', () => require('./helpers/mock-services').servicesModule);
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));

// Import après les doubles.
import { ScannerScreen } from '../src/screens/scanner/ScannerScreen';

const cameraMock = jest.requireMock('expo-camera') as { __permission: { granted: boolean; canAskAgain: boolean }; useCameraPermissions: jest.Mock };
const manipulatorMock = jest.requireMock('expo-image-manipulator') as { __context: { resize: jest.Mock } };

beforeEach(() => {
  resetMockApi();
  cameraMock.__permission.granted = true;
  cameraMock.__permission.canAskAgain = true;
  manipulatorMock.__context.resize.mockClear();
});

describe('écran de scan', () => {
  it('photo → réduction à 2 000 px → envoi au serveur → vérification → ajout en cave', async () => {
    mockApi.scanLabel.mockResolvedValue(confirmedScan());
    mockApi.createBottle.mockImplementation(async (input) => ({ ...input, id: 'b-new', addedAt: 'now' }));
    const navigation = navigationMock();
    render(<ScannerScreen navigation={navigation} />);

    expect(screen.getByTestId('camera-view')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter'));
    });

    await waitFor(() => expect(screen.getByTestId('scan-review')).toBeTruthy());
    // Photo de 4032 × 3024 réduite à 2 000 px de large avant l'envoi (#255).
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///camera/photo.jpg');
    expect(manipulatorMock.__context.resize).toHaveBeenCalledWith({ width: 2000 });
    expect(mockApi.scanLabel).toHaveBeenCalledWith({ uri: 'file:///cache/etiquette.jpg', mimeType: 'image/jpeg', name: 'etiquette.jpg' });

    fireEvent.press(screen.getByTestId('scan-confirm'));
    await waitFor(() => expect(screen.getByTestId('scan-added')).toBeTruthy());
    expect(screen.getByText(/Château Margaux 2015 \(1\) est dans votre cave/)).toBeTruthy();

    fireEvent.press(screen.getByText('Voir la fiche'));
    expect(navigation.navigate).toHaveBeenCalledWith('CaveTab', { screen: 'BottleDetail', params: { bottleId: 'b-new' }, initial: false });
    expect(screen.getByTestId('camera-view')).toBeTruthy();
  });

  it("code-barres vu par la caméra : la photo est prise automatiquement, une seule fois", async () => {
    let finish: (value: ReturnType<typeof confirmedScan>) => void = () => undefined;
    mockApi.scanLabel.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    render(<ScannerScreen navigation={navigationMock()} />);
    // Le double de CameraView reçoit onBarcodeScanned : on le déclenche deux fois de suite.
    const onBarcode = screen.UNSAFE_getByProps({ facing: 'back' }).props.onBarcodeScanned;
    await act(async () => {
      onBarcode({ data: '3500610033407', type: 'ean13' });
      onBarcode({ data: '3500610033407', type: 'ean13' });
    });
    await waitFor(() => expect(screen.getByTestId('scan-processing')).toBeTruthy());
    expect(mockApi.scanLabel).toHaveBeenCalledTimes(1);
    await act(async () => finish(confirmedScan()));
    await waitFor(() => expect(screen.getByTestId('scan-review')).toBeTruthy());
  });

  it('photo choisie dans la galerie', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///photos/label.heic', width: 1200, height: 1600 }] });
    mockApi.scanLabel.mockResolvedValue(confirmedScan());
    render(<ScannerScreen navigation={navigationMock()} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Choisir une photo'));
    });
    await waitFor(() => expect(screen.getByTestId('scan-review')).toBeTruthy());
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///photos/label.heic');
    // Déjà sous 2 000 px : pas de redimensionnement, seulement la conversion JPEG.
    expect(manipulatorMock.__context.resize).not.toHaveBeenCalled();
  });

  it("échec du scan : message en français, puis retour à la caméra", async () => {
    mockApi.scanLabel.mockRejectedValue(new ApiError(413, "Photo trop lourde pour l'envoi : reprenez-la en plus basse résolution ou recadrez l'étiquette."));
    render(<ScannerScreen navigation={navigationMock()} />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter'));
    });
    await waitFor(() => expect(screen.getByText('Échec du scan')).toBeTruthy());
    expect(screen.getByText(/Photo trop lourde/)).toBeTruthy();
    fireEvent.press(screen.getByText('Réessayer'));
    expect(screen.getByTestId('camera-view')).toBeTruthy();
  });

  it('caméra non autorisée : demande la permission, propose la galerie', () => {
    cameraMock.__permission.granted = false;
    render(<ScannerScreen navigation={navigationMock()} />);
    expect(screen.getByText('Accès à la caméra')).toBeTruthy();
    expect(screen.getByTestId('camera-permission')).toBeTruthy();
    expect(screen.getByText('Choisir une photo')).toBeTruthy();
  });

  it('caméra refusée définitivement : renvoie aux réglages', () => {
    cameraMock.__permission.granted = false;
    cameraMock.__permission.canAskAgain = false;
    render(<ScannerScreen navigation={navigationMock()} />);
    expect(screen.getByText(/autorisez la caméra dans les réglages/)).toBeTruthy();
    expect(screen.queryByTestId('camera-permission')).toBeNull();
  });
});
