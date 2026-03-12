import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Animated,
  Dimensions,
  SafeAreaView,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useAppStore } from '../../store';
import { formatCurrency } from '../../utils/format';
import { Bottle } from '../../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SCAN_AREA_SIZE = SCREEN_WIDTH * 0.7;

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
      'Bouteille ajoutee',
      `${scannedWine?.name} a ete ajoutee a votre cave.`,
      [{ text: 'Voir ma cave', onPress: () => { handleReset(); navigation.navigate('CaveTab'); } },
       { text: 'Scanner une autre', onPress: handleReset }]
    );
  };

  // Permission not granted yet
  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permissionContainer}>
          <View style={styles.permissionIconContainer}>
            <Feather name="camera" size={40} color={colors.wine[700]} />
          </View>
          <Text style={styles.permissionTitle}>Acces a la camera</Text>
          <Text style={styles.permissionText}>
            {"Autorisez l'acces a la camera pour scanner les etiquettes et codes-barres de vos bouteilles."}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permissionContainer}>
          <View style={styles.permissionIconContainer}>
            <Feather name="camera-off" size={40} color={colors.text.tertiary} />
          </View>
          <Text style={styles.permissionTitle}>Camera requise</Text>
          <Text style={styles.permissionText}>
            {"L'acces a la camera est necessaire pour scanner vos bouteilles."}
            {" Vous pouvez aussi saisir les informations manuellement."}
          </Text>
          <View style={styles.permissionActions}>
            <Button
              title="Autoriser la camera"
              variant="wine"
              size="lg"
              fullWidth
              onPress={requestPermission}
              icon={<Feather name="camera" size={18} color={colors.white} />}
            />
            <Button
              title="Saisie manuelle"
              variant="outline"
              size="lg"
              fullWidth
              onPress={handleManualEntry}
              icon={<Feather name="edit-3" size={18} color={colors.text.secondary} />}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const scanLineTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, SCAN_AREA_SIZE - 4],
  });

  return (
    <View style={styles.container}>
      {/* Camera view */}
      <CameraView
        style={StyleSheet.absoluteFillObject}
        facing="back"
        enableTorch={torchOn}
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'qr', 'code128', 'code39'],
        }}
        onBarcodeScanned={scanState === 'scanning' ? handleBarCodeScanned : undefined}
      />

      {/* Overlay */}
      <View style={styles.overlay}>
        {/* Top bar */}
        <SafeAreaView>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.topBarButton}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
            >
              <Feather name="x" size={22} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.topBarTitle}>Scanner</Text>
            <TouchableOpacity
              style={styles.topBarButton}
              onPress={() => setTorchOn(!torchOn)}
              activeOpacity={0.7}
            >
              <Feather name={torchOn ? 'zap' : 'zap-off'} size={20} color={colors.white} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {/* Scan area */}
        <View style={styles.scanAreaContainer}>
          <View style={styles.scanArea}>
            {/* Corner markers */}
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />

            {/* Animated scan line */}
            {scanState === 'scanning' && (
              <Animated.View
                style={[
                  styles.scanLine,
                  { transform: [{ translateY: scanLineTranslateY }] },
                ]}
              />
            )}
          </View>

          <Text style={styles.scanHint}>
            {scanState === 'scanning'
              ? 'Placez le code-barres ou l\'etiquette dans le cadre'
              : scanState === 'manual'
              ? 'Recherche en cours...'
              : ''}
          </Text>
        </View>

        {/* Bottom actions */}
        <View style={styles.bottomBar}>
          {scanState === 'scanning' && (
            <View style={styles.bottomActions}>
              <TouchableOpacity
                style={styles.bottomActionButton}
                onPress={handleManualEntry}
                activeOpacity={0.7}
              >
                <View style={styles.bottomActionIcon}>
                  <Feather name="edit-3" size={20} color={colors.white} />
                </View>
                <Text style={styles.bottomActionText}>Saisie manuelle</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.bottomActionButton}
                onPress={() => {
                  // Demo: simulate a scan
                  handleBarCodeScanned({ data: '3500610033407' });
                }}
                activeOpacity={0.7}
              >
                <View style={[styles.bottomActionIcon, { backgroundColor: colors.wine[700] }]}>
                  <Feather name="search" size={20} color={colors.white} />
                </View>
                <Text style={styles.bottomActionText}>Demo scan</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Result card */}
          {(scanState === 'found' || scanState === 'not_found') && scannedWine && (
            <Animated.View
              style={[
                styles.resultCard,
                { transform: [{ translateY: resultSlideAnim }] },
              ]}
            >
              <View style={styles.resultHandle} />

              <View style={styles.resultHeader}>
                <View style={styles.resultWineIcon}>
                  <Feather name="circle" size={22} color={colors.wine[700]} />
                </View>
                <View style={styles.resultInfo}>
                  <Text style={styles.resultName} numberOfLines={1}>
                    {scannedWine.name}
                  </Text>
                  <Text style={styles.resultMeta}>
                    {scannedWine.appellation} -- {scannedWine.vintage}
                  </Text>
                </View>
                <Badge label={scannedWine.region ?? ''} variant="wine" />
              </View>

              <View style={styles.resultValues}>
                <View style={styles.resultValueCol}>
                  <Text style={styles.resultValueLabel}>Estimation</Text>
                  <Text style={styles.resultValueAmount}>
                    {formatCurrency(scannedWine.unitValue ?? 0)}
                  </Text>
                </View>
                <View style={styles.resultValueCol}>
                  <Text style={styles.resultValueLabel}>Confiance</Text>
                  <Text style={styles.resultValueScore}>
                    {scannedWine.confidenceScore}/100
                  </Text>
                </View>
                <View style={styles.resultValueCol}>
                  <Text style={styles.resultValueLabel}>Liquidite</Text>
                  <Text style={styles.resultValueScore}>
                    {scannedWine.liquidityScore}/100
                  </Text>
                </View>
              </View>

              <View style={styles.resultActions}>
                <Button
                  title="Ajouter a ma cave"
                  variant="wine"
                  size="lg"
                  fullWidth
                  onPress={handleAddToCellar}
                  icon={<Feather name="plus" size={18} color={colors.white} />}
                />
                <Button
                  title="Scanner une autre"
                  variant="ghost"
                  size="md"
                  fullWidth
                  onPress={handleReset}
                />
              </View>
            </Animated.View>
          )}
        </View>
      </View>
    </View>
  );
}

export default ScannerScreen;

const CORNER_SIZE = 24;
const CORNER_WIDTH = 3;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.charcoal,
  },

  // Permission
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    gap: spacing.base,
  },
  permissionIconContainer: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  permissionTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h1,
    color: colors.text.primary,
    textAlign: 'center',
  },
  permissionText: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.tertiary,
    textAlign: 'center',
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
  },
  permissionActions: {
    width: '100%',
    gap: spacing.md,
    marginTop: spacing.lg,
  },

  // Overlay
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  topBarButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h3,
    color: colors.white,
  },

  // Scan area
  scanAreaContainer: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  scanArea: {
    width: SCAN_AREA_SIZE,
    height: SCAN_AREA_SIZE,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderTopColor: colors.wine[400],
    borderLeftColor: colors.wine[400],
    borderTopLeftRadius: radius.sm,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderTopColor: colors.wine[400],
    borderRightColor: colors.wine[400],
    borderTopRightRadius: radius.sm,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderBottomColor: colors.wine[400],
    borderLeftColor: colors.wine[400],
    borderBottomLeftRadius: radius.sm,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderBottomColor: colors.wine[400],
    borderRightColor: colors.wine[400],
    borderBottomRightRadius: radius.sm,
  },
  scanLine: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    height: 2,
    backgroundColor: colors.wine[400],
    borderRadius: radius.full,
  },
  scanHint: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    paddingHorizontal: spacing.xxl,
  },

  // Bottom
  bottomBar: {
    paddingBottom: Platform.OS === 'ios' ? spacing.xxxl : spacing.xl,
  },
  bottomActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
  bottomActionButton: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  bottomActionIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomActionText: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.caption,
    color: 'rgba(255,255,255,0.8)',
  },

  // Result card
  resultCard: {
    backgroundColor: colors.surface.primary,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: Platform.OS === 'ios' ? spacing.xxxl : spacing.xl,
    gap: spacing.base,
    ...shadows.xl,
  },
  resultHandle: {
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.slate[300],
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  resultWineIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.wine[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultInfo: {
    flex: 1,
    gap: spacing.xxs,
  },
  resultName: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h4,
    color: colors.text.primary,
  },
  resultMeta: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  resultValues: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface.tertiary,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  resultValueCol: {
    alignItems: 'center',
    gap: spacing.xxs,
  },
  resultValueLabel: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.micro,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wider,
  },
  resultValueAmount: {
    fontFamily: typography.families.display,
    fontSize: typography.sizes.h3,
    color: colors.wine[700],
  },
  resultValueScore: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h3,
    color: colors.text.primary,
  },
  resultActions: {
    gap: spacing.sm,
  },
});
