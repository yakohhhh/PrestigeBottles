import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { Button } from '../../components/ui/Button';
import { ErrorNotice } from '../../components/common/StateViews';
import { ScanReview } from '../../features/scan/ScanReview';
import { prepareScanImage, type SourcePhoto } from '../../features/scan/prepare-image';
import { displayMessage } from '../../api/errors';
import { invalidate } from '../../hooks/useApiQuery';
import { api } from '../../services';
import type { Bottle, ScanResult } from '../../api/types';

type Step = 'camera' | 'processing' | 'review' | 'added' | 'error';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void } };

/** Codes lus en direct : EAN/UPC des bouteilles. La photo prise est ensuite analysée par le serveur. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

function haptic(kind: 'impact' | 'success' | 'error') {
  if (Platform.OS === 'web') return;
  if (kind === 'impact') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  else void Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}

export function ScannerScreen({ navigation }: Props) {
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const busy = useRef(false);
  const [step, setStep] = useState<Step>('camera');
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [barcode, setBarcode] = useState<string | null>(null);
  const [added, setAdded] = useState<Bottle | null>(null);

  const reset = useCallback(() => {
    busy.current = false;
    setStep('camera');
    setPreview(null);
    setResult(null);
    setError(null);
    setBarcode(null);
    setAdded(null);
  }, []);

  const analyse = useCallback(async (photo: SourcePhoto) => {
    setStep('processing');
    setError(null);
    setPreview(photo.uri);
    try {
      const image = await prepareScanImage(photo);
      setPreview(image.uri);
      const scan = await api.scanLabel(image);
      setResult(scan);
      setStep('review');
      haptic(scan.scanData.decision?.outcome === "s'abstenir" ? 'error' : 'success');
    } catch (err) {
      setError(displayMessage(err, 'Le scan a échoué : réessayez.'));
      setStep('error');
      haptic('error');
    } finally {
      busy.current = false;
    }
  }, []);

  const capture = useCallback(async () => {
    if (busy.current || !cameraRef.current || !ready) return;
    busy.current = true;
    haptic('impact');
    try {
      const picture = await cameraRef.current.takePictureAsync({ quality: 0.9, exif: false });
      if (!picture?.uri) throw new Error('Échec de la capture. Réessayez.');
      await analyse({ uri: picture.uri, width: picture.width, height: picture.height });
    } catch (err) {
      busy.current = false;
      setError(displayMessage(err, 'Échec de la capture. Réessayez.'));
      setStep('error');
    }
  }, [analyse, ready]);

  const pickFromLibrary = useCallback(async () => {
    if (busy.current) return;
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    if (picked.canceled || !picked.assets?.[0]) return;
    busy.current = true;
    const asset = picked.assets[0];
    await analyse({ uri: asset.uri, width: asset.width, height: asset.height });
  }, [analyse]);

  // Code-barres vu par la caméra : la photo est prise aussitôt (le serveur relit le code).
  const onBarcode = useCallback(
    (scan: BarcodeScanningResult) => {
      if (busy.current || step !== 'camera') return;
      setBarcode(scan.data);
      void capture();
    },
    [capture, step],
  );

  const onAdded = (bottle: Bottle) => {
    invalidate('cellar');
    haptic('success');
    setAdded(bottle);
    setStep('added');
  };

  // ── Résultat, ajout, erreur ──────────────────────────────────────────────
  if (step !== 'camera') {
    return (
      <SafeAreaView style={styles.page} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle} accessibilityRole="header">
            Scanner une étiquette
          </Text>
          {step !== 'processing' ? (
            <TouchableOpacity onPress={reset} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={10}>
              <Feather name="x" size={22} color={colors.text.secondary} />
            </TouchableOpacity>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
          {step === 'processing' ? (
            <View style={styles.processing} accessibilityLiveRegion="polite" testID="scan-processing">
              {preview ? <Image source={{ uri: preview }} style={styles.processingImage} alt="Étiquette en cours d'analyse" accessibilityLabel="Étiquette en cours d'analyse" /> : null}
              <ActivityIndicator size="large" color={colors.wine[700]} />
              <Text style={styles.processingTitle}>Analyse de l&apos;étiquette…</Text>
              <Text style={styles.processingText}>Lecture de l&apos;étiquette et recherche de ventes comparables</Text>
            </View>
          ) : null}

          {step === 'review' && result ? (
            <ScanReview result={result} previewUri={preview} api={api} onAdded={onAdded} onRescan={reset} />
          ) : null}

          {step === 'added' && added ? (
            <View style={styles.processing} testID="scan-added">
              <View style={styles.successIcon}>
                <Feather name="check" size={32} color={colors.white} />
              </View>
              <Text style={styles.processingTitle}>Bouteille ajoutée</Text>
              <Text style={styles.processingText}>
                {added.nom} {added.millesime} ({added.quantite}) est dans votre cave.
              </Text>
              <View style={styles.addedActions}>
                <Button
                  title="Voir la fiche"
                  variant="wine"
                  fullWidth
                  onPress={() => {
                    const id = added.id;
                    reset();
                    navigation.navigate('CaveTab', { screen: 'BottleDetail', params: { bottleId: id }, initial: false });
                  }}
                />
                <Button title="Scanner une autre bouteille" variant="outline" fullWidth onPress={reset} />
              </View>
            </View>
          ) : null}

          {step === 'error' ? (
            <View style={styles.errorBlock}>
              <ErrorNotice title="Échec du scan" message={error ?? 'Le scan a échoué.'} />
              <Button title="Réessayer" variant="wine" fullWidth onPress={reset} />
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Permission caméra ────────────────────────────────────────────────────
  if (!permission || !permission.granted) {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.permission}>
          <View style={styles.permissionIcon}>
            <Feather name={permission ? 'camera-off' : 'camera'} size={36} color={colors.wine[700]} />
          </View>
          <Text style={styles.processingTitle}>Accès à la caméra</Text>
          <Text style={styles.processingText}>
            Autorisez la caméra pour photographier l&apos;étiquette ou le code-barres de vos bouteilles. Vous pouvez aussi choisir une photo existante.
          </Text>
          {permission && !permission.canAskAgain ? (
            <Text style={styles.processingText}>L&apos;accès a été refusé : autorisez la caméra dans les réglages du téléphone.</Text>
          ) : (
            <Button title="Autoriser la caméra" variant="wine" fullWidth onPress={() => void requestPermission()} testID="camera-permission" />
          )}
          <Button title="Choisir une photo" variant="outline" fullWidth onPress={() => void pickFromLibrary()} />
        </View>
      </SafeAreaView>
    );
  }

  // ── Caméra ───────────────────────────────────────────────────────────────
  return (
    <View style={styles.cameraPage}>
      {isFocused ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch && isFocused}
          onCameraReady={() => setReady(true)}
          barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
          onBarcodeScanned={onBarcode}
        />
      ) : null}
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.roundButton}
            onPress={() => navigation.navigate('DashboardTab')}
            accessibilityRole="button"
            accessibilityLabel="Fermer le scanner"
          >
            <Feather name="x" size={22} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.roundButton}
            onPress={() => setTorch((t) => !t)}
            accessibilityRole="button"
            accessibilityLabel={torch ? 'Éteindre la lampe' : 'Allumer la lampe'}
          >
            <Feather name={torch ? 'zap-off' : 'zap'} size={20} color={colors.white} />
          </TouchableOpacity>
        </View>

        <View style={styles.frameWrap} pointerEvents="none">
          <View style={styles.frame} />
          <Text style={styles.hint}>
            {barcode ? `Code-barres ${barcode} détecté…` : ready ? "Centrez l'étiquette dans le cadre puis capturez" : 'Démarrage de la caméra…'}
          </Text>
        </View>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.roundButton} onPress={() => void pickFromLibrary()} accessibilityRole="button" accessibilityLabel="Choisir une photo">
            <Feather name="image" size={20} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shutter, !ready && styles.shutterDisabled]}
            onPress={() => void capture()}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Photographier l'étiquette"
            testID="shutter"
          >
            <View style={styles.shutterInner} />
          </TouchableOpacity>
          <View style={styles.roundPlaceholder} />
        </View>
      </SafeAreaView>
    </View>
  );
}

export default ScannerScreen;

const FRAME = 260;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface.secondary },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  pageTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.h3, color: colors.text.primary },
  pageContent: { padding: spacing.lg, paddingBottom: spacing.huge },
  processing: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  processingImage: { width: 160, height: 210, borderRadius: radius.lg, backgroundColor: colors.slate[200] },
  processingTitle: { fontFamily: typography.families.heading, fontSize: typography.sizes.h3, color: colors.text.primary, textAlign: 'center' },
  processingText: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.tertiary, textAlign: 'center', lineHeight: 20 },
  successIcon: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: colors.status.buy, alignItems: 'center', justifyContent: 'center' },
  addedActions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md },
  errorBlock: { gap: spacing.base },
  permission: { flex: 1, padding: spacing.xl, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  permissionIcon: { width: 80, height: 80, borderRadius: radius.full, backgroundColor: colors.wine[50], alignItems: 'center', justifyContent: 'center' },
  cameraPage: { flex: 1, backgroundColor: colors.black },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  roundButton: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  roundPlaceholder: { width: 44, height: 44 },
  frameWrap: { alignItems: 'center', gap: spacing.base },
  frame: { width: FRAME, height: FRAME * 1.25, borderRadius: radius.xl, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' },
  hint: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.white,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: spacing.xl },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  shutterDisabled: { opacity: 0.4 },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
});
