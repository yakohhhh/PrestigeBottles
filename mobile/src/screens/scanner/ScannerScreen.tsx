import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Animated,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, tint, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { Screen } from '../../components/ui/Layout';
import { Button } from '../../components/ui/Button';
import { ScoreBar } from '../../components/ui/ScoreBar';
import { useAppStore } from '../../store';
import { formatCurrency } from '../../utils/format';
import { Bottle } from '../../types';
import { regionLabel } from '../../../../backend/src/shared/regions';

// Mock wine database for demo -- simulates barcode lookup
const WINE_DATABASE: Record<string, Partial<Bottle>> = {
  '3500610033407': {
    name: 'Chateau Margaux 2015',
    appellation: 'Margaux',
    region: 'Bordeaux',
    vintage: 2015,
    unitValue: 485,
    confidenceScore: 94,
    liquidityScore: 88,
  },
  '3700252032251': {
    name: 'Dom Perignon 2008',
    appellation: 'Champagne',
    region: 'Champagne',
    vintage: 2008,
    unitValue: 320,
    confidenceScore: 91,
    liquidityScore: 95,
  },
  '3760048651004': {
    name: 'Clos des Papes 2016',
    appellation: 'Chateauneuf-du-Pape',
    region: 'Rhone',
    vintage: 2016,
    unitValue: 95,
    confidenceScore: 85,
    liquidityScore: 72,
  },
};

type ScanState = 'scanning' | 'found' | 'not_found' | 'manual';

type NavProps = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void; goBack: () => void } };

export function ScannerScreen({ navigation }: NavProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const frameSize = Math.min(Math.round(width * 0.72), 300);
  const [permission, requestPermission] = useCameraPermissions();
  const [scanState, setScanState] = useState<ScanState>('scanning');
  const [scannedWine, setScannedWine] = useState<Partial<Bottle> | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [scanLineAnim] = useState(() => new Animated.Value(0));
  const [resultSlideAnim] = useState(() => new Animated.Value(300));
  const bottles = useAppStore((s) => s.bottles);

  // Scan line animation
  useEffect(() => {
    if (scanState === 'scanning') {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scanLineAnim, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scanLineAnim, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    }
  }, [scanState, scanLineAnim]);

  // Slide in result card
  useEffect(() => {
    if (scanState === 'found' || scanState === 'not_found') {
      Animated.spring(resultSlideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 50,
        friction: 9,
      }).start();
    } else {
      resultSlideAnim.setValue(300);
    }
  }, [scanState, resultSlideAnim]);

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (scanState !== 'scanning') return;

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    const wine = WINE_DATABASE[data];
    if (wine) {
      setScannedWine(wine);
      setScanState('found');
    } else {
      // Demo: pick a random bottle from the store
      const demoBottle = bottles[Math.floor(Math.random() * bottles.length)];
      setScannedWine({
        name: demoBottle.name,
        appellation: demoBottle.appellation,
        region: demoBottle.region,
        vintage: demoBottle.vintage,
        unitValue: demoBottle.unitValue,
        confidenceScore: demoBottle.confidenceScore,
        liquidityScore: demoBottle.liquidityScore,
      });
      setScanState('found');
    }
  };

  const handleReset = () => {
    setScanState('scanning');
    setScannedWine(null);
  };

  const handleManualEntry = () => {
    setScanState('manual');
    // Demo: simulate finding a wine after manual entry
    setTimeout(() => {
      const demoBottle = bottles[0];
      setScannedWine({
        name: demoBottle.name,
        appellation: demoBottle.appellation,
        region: demoBottle.region,
        vintage: demoBottle.vintage,
        unitValue: demoBottle.unitValue,
        confidenceScore: demoBottle.confidenceScore,
        liquidityScore: demoBottle.liquidityScore,
      });
      setScanState('found');
    }, 1500);
  };

  const handleAddToCellar = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    Alert.alert(
      'Bouteille ajoutée',
      `${scannedWine?.name} a été ajoutée à votre cave.`,
      [{ text: 'Voir ma cave', onPress: () => { handleReset(); navigation.navigate('CaveTab'); } },
       { text: 'Scanner une autre', onPress: handleReset }]
    );
  };

  const hasCamera = Boolean(permission?.granted);
  const showResult = (scanState === 'found' || scanState === 'not_found') && scannedWine !== null;

  const scanLineTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, frameSize - 2],
  });

  const hint =
    scanState === 'manual'
      ? 'Recherche…'
      : scanState !== 'scanning'
      ? ''
      : hasCamera
      ? 'Cadrez l’étiquette ou le code-barres'
      : 'Autorisez la caméra, ou saisissez la bouteille';

  return (
    <Screen tone="night" bleed>
      {hasCamera && (
        <CameraView
          style={StyleSheet.absoluteFillObject}
          facing="back"
          enableTorch={torchOn}
          barcodeScannerSettings={{
            barcodeTypes: ['ean13', 'ean8', 'qr', 'code128', 'code39'],
          }}
          onBarcodeScanned={scanState === 'scanning' ? handleBarCodeScanned : undefined}
        />
      )}

      <View style={styles.overlay}>
        {/* ---- Barre haute ---- */}
        <View style={[styles.topBar, hasCamera && styles.mask, { paddingTop: insets.top + spacing.md }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer le scanner"
            style={styles.chromeButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="x" size={20} color={colors.onDark} />
          </Pressable>
          <Text style={[text.label, styles.topBarTitle]}>Scanner</Text>
          {hasCamera ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={torchOn ? 'Éteindre la lampe' : 'Allumer la lampe'}
              style={[styles.chromeButton, torchOn && styles.chromeButtonActive]}
              onPress={() => setTorchOn(!torchOn)}
            >
              <Feather name={torchOn ? 'zap' : 'zap-off'} size={18} color={torchOn ? colors.night : colors.onDark} />
            </Pressable>
          ) : (
            <View style={styles.chromeSpacer} />
          )}
        </View>

        {/* ---- Cadre ---- */}
        <View style={[styles.maskFill, hasCamera && styles.mask]} />
        <View style={styles.frameRow}>
          <View style={[styles.maskFill, hasCamera && styles.mask]} />
          <View style={{ width: frameSize, height: frameSize }}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />

            {!hasCamera && (
              <View style={styles.frameIdle}>
                <Feather name="camera-off" size={26} color={colors.gold} />
                <Text style={[text.label, styles.frameIdleText]}>Caméra inactive</Text>
              </View>
            )}

            {hasCamera && scanState === 'scanning' && (
              <Animated.View style={[styles.scanLine, { transform: [{ translateY: scanLineTranslateY }] }]} />
            )}
          </View>
          <View style={[styles.maskFill, hasCamera && styles.mask]} />
        </View>
        <View style={[styles.hintArea, hasCamera && styles.mask]}>
          {scanState === 'manual' && <ActivityIndicator size="small" color={colors.gold} />}
          <Text style={styles.hint}>{hint}</Text>
        </View>

        {/* ---- Commandes ---- */}
        {!showResult && (
          <View
            style={[
              styles.controls,
              hasCamera && styles.mask,
              { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm },
            ]}
          >
            {scanState === 'scanning' && (
              <>
                <View style={styles.controlRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Saisie manuelle"
                    style={styles.sideControl}
                    onPress={handleManualEntry}
                  >
                    <View style={styles.chromeButton}>
                      <Feather name="edit-3" size={18} color={colors.onDark} />
                    </View>
                    <Text style={[text.label, styles.controlLabel]}>Saisie</Text>
                  </Pressable>

                  <View style={styles.captureColumn}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Lancer un scan de démonstration"
                      style={({ pressed }) => [styles.capture, pressed && styles.capturePressed]}
                      onPress={() => {
                        // Démo : simule la lecture d'un code-barres connu.
                        handleBarCodeScanned({ data: '3500610033407' });
                      }}
                    >
                      <View style={styles.captureInner} />
                    </Pressable>
                    <Text style={[text.label, styles.controlLabel]}>Scan démo</Text>
                  </View>

                  <View style={styles.sideSpacer} />
                </View>

                {permission && !permission.granted && (
                  <Button
                    title="Autoriser la caméra"
                    variant="wine"
                    fullWidth
                    onPress={requestPermission}
                    icon={<Feather name="camera" size={16} color={colors.paper} />}
                    style={styles.permissionButton}
                  />
                )}
              </>
            )}
          </View>
        )}

        {/* ---- Feuille de résultat ---- */}
        {showResult && scannedWine && (
          <Animated.View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY: resultSlideAnim }] },
            ]}
          >
            <View style={styles.sheetHandle} />

            <Text style={text.label}>
              {scannedWine.appellation} · {regionLabel(scannedWine.region ?? '')}
            </Text>
            <Text style={styles.sheetName} numberOfLines={2}>
              {scannedWine.name}
            </Text>

            <View style={styles.sheetEstimate}>
              <View>
                <Text style={text.label}>Estimation</Text>
                <Text style={styles.sheetFigure}>{formatCurrency(scannedWine.unitValue ?? 0)}</Text>
              </View>
              <Text style={text.label}>Exemple illustratif</Text>
            </View>

            <View style={styles.sheetScores}>
              <ScoreBar score={scannedWine.confidenceScore ?? 0} label="Confiance" style={styles.sheetScore} />
              <ScoreBar
                score={scannedWine.liquidityScore ?? 0}
                label="Liquidité"
                color={colors.ink}
                style={styles.sheetScore}
              />
            </View>

            <View style={styles.sheetActions}>
              <Button
                title="Ajouter à ma cave"
                variant="wine"
                fullWidth
                onPress={handleAddToCellar}
                icon={<Feather name="plus" size={16} color={colors.paper} />}
              />
              <Button title="Scanner une autre" variant="ghost" fullWidth onPress={handleReset} />
            </View>
          </Animated.View>
        )}
      </View>
    </Screen>
  );
}

export default ScannerScreen;

const CORNER_SIZE = 28;
const CORNER_WIDTH = 2;
const CAPTURE_SIZE = 72;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  /** Voile sur l'image de la caméra, autour du cadre. */
  mask: {
    backgroundColor: tint(colors.night, 0.62),
  },
  maskFill: {
    flex: 1,
  },

  // Barre haute
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  topBarTitle: {
    color: colors.gold,
  },
  chromeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: tint(colors.paper, 0.28),
    alignItems: 'center',
    justifyContent: 'center',
  },
  chromeButtonActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
  },
  chromeSpacer: {
    width: 44,
    height: 44,
  },

  // Cadre
  frameRow: {
    flexDirection: 'row',
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: colors.gold,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
  },
  frameIdle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  frameIdleText: {
    color: colors.onDarkMuted,
  },
  scanLine: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    top: 0,
    height: 1,
    backgroundColor: colors.gold,
  },
  hintArea: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  hint: {
    fontFamily: typography.families.sans,
    fontSize: 15,
    lineHeight: 21,
    color: colors.onDark,
    textAlign: 'center',
  },

  // Commandes
  controls: {
    paddingHorizontal: spacing.lg,
    minHeight: 120,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  sideControl: {
    width: 88,
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: (CAPTURE_SIZE - 44) / 2,
  },
  sideSpacer: {
    width: 88,
  },
  captureColumn: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  controlLabel: {
    color: colors.onDarkMuted,
    textAlign: 'center',
  },
  capture: {
    width: CAPTURE_SIZE,
    height: CAPTURE_SIZE,
    borderRadius: CAPTURE_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capturePressed: {
    opacity: 0.7,
  },
  captureInner: {
    width: CAPTURE_SIZE - 14,
    height: CAPTURE_SIZE - 14,
    borderRadius: (CAPTURE_SIZE - 14) / 2,
    backgroundColor: colors.paper,
  },
  permissionButton: {
    marginTop: spacing.lg,
  },

  // Feuille de résultat
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    ...shadows.floating,
  },
  sheetHandle: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  sheetName: {
    ...text.title,
    fontSize: 26,
    lineHeight: 32,
    marginTop: spacing.xs + 2,
  },
  sheetEstimate: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingTop: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  sheetFigure: {
    ...text.hero,
    fontSize: 44,
    lineHeight: 50,
    marginTop: 2,
  },
  sheetScores: {
    flexDirection: 'row',
    gap: spacing.xl,
    marginTop: spacing.base,
  },
  sheetScore: {
    flex: 1,
  },
  sheetActions: {
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
});
