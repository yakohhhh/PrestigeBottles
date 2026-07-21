import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { useAppStore } from '../../store';

export function SimplifiedModePopup() {
  const [visible, setVisible] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const setSimplified = useAppStore((s) => s.setSimplified);

  useEffect(() => {
    const checkAndShow = async () => {
      const dismissed = await AsyncStorage.getItem('simplified-mode-dismissed');
      if (dismissed) return;

      const timer = setTimeout(() => {
        setVisible(true);
      }, 5000);

      return () => clearTimeout(timer);
    };

    checkAndShow();
  }, []);

  const handleClose = async (simplified: boolean) => {
    if (dontShowAgain) {
      await AsyncStorage.setItem('simplified-mode-dismissed', 'true');
    }
    if (simplified) {
      await AsyncStorage.setItem('simplified-mode-enabled', 'true');
      setSimplified(true);
    }
    setVisible(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => handleClose(false)}
    >
      <View style={styles.overlay}>
        <View style={styles.popup}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconContainer}>
              <Feather name="smartphone" size={20} color={colors.white} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>Mode simplifié disponible</Text>
              <Text style={styles.subtitle}>Personnalisez votre expérience</Text>
            </View>
            <TouchableOpacity onPress={() => handleClose(false)} style={styles.closeButton}>
              <Feather name="x" size={16} color={colors.text.tertiary} />
            </TouchableOpacity>
          </View>

          {/* Description */}
          <Text style={styles.description}>
            Souhaitez-vous activer le{' '}
            <Text style={styles.bold}>mode simplifié</Text> ?
            {' '}Il affiche uniquement les informations essentielles pour une navigation plus claire.
          </Text>

          {/* Options */}
          <View style={styles.optionsRow}>
            <TouchableOpacity
              style={styles.optionCard}
              activeOpacity={0.7}
              onPress={() => handleClose(true)}
            >
              <Feather name="smartphone" size={20} color={colors.wine[700]} />
              <Text style={styles.optionTitle}>Mode simplifié</Text>
              <Text style={styles.optionSub}>Vue essentielle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionCard}
              activeOpacity={0.7}
              onPress={() => handleClose(false)}
            >
              <Feather name="monitor" size={20} color={colors.gold[600]} />
              <Text style={styles.optionTitle}>Mode complet</Text>
              <Text style={styles.optionSub}>Toutes les fonctions</Text>
            </TouchableOpacity>
          </View>

          {/* Checkbox ne plus afficher */}
          <TouchableOpacity
            style={styles.checkboxRow}
            activeOpacity={0.7}
            onPress={() => setDontShowAgain(!dontShowAgain)}
          >
            <View style={[styles.checkbox, dontShowAgain && styles.checkboxChecked]}>
              {dontShowAgain && (
                <Feather name="check" size={12} color={colors.white} />
              )}
            </View>
            <Text style={styles.checkboxLabel}>Ne plus afficher ce message</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  popup: {
    backgroundColor: colors.surface.primary,
    borderRadius: radius.xl,
    padding: spacing.xl,
    width: '100%',
    ...shadows.md,
    gap: spacing.base,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.wine[700],
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontFamily: typography.families.heading,
    fontSize: typography.sizes.h4,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.surface.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  description: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
    lineHeight: typography.sizes.bodySm * typography.lineHeights.relaxed,
  },
  bold: {
    fontFamily: typography.families.bodyMedium,
    color: colors.text.primary,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  optionCard: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.base,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.secondary,
  },
  optionTitle: {
    fontFamily: typography.families.bodyMedium,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
    textAlign: 'center',
  },
  optionSub: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.caption,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: radius.xs,
    borderWidth: 1.5,
    borderColor: colors.border.default,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface.secondary,
  },
  checkboxChecked: {
    backgroundColor: colors.wine[700],
    borderColor: colors.wine[700],
  },
  checkboxLabel: {
    fontFamily: typography.families.body,
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
});
