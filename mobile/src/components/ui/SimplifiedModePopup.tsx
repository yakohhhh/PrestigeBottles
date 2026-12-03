import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { colors, tint, typography, spacing, radius, shadows } from '../../design-system/tokens';
import { text } from '../../design-system/helpers';
import { platformHitSlop } from '../../design-system/platform';
import { Button } from './Button';
import { useAppStore } from '../../store';

/** Propose le mode simplifié (grands caractères, l'essentiel) cinq secondes après l'ouverture. */
export function SimplifiedModePopup() {
  const [visible, setVisible] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const setSimplified = useAppStore((s) => s.setSimplified);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    AsyncStorage.getItem('simplified-mode-dismissed').then((dismissed) => {
      if (dismissed || cancelled) return;
      timer = setTimeout(() => setVisible(true), 5000);
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => handleClose(false)}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={text.label}>Affichage</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              onPress={() => handleClose(false)}
              hitSlop={platformHitSlop()}
            >
              <Feather name="x" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.title}>Mode simplifié ?</Text>
          <Text style={styles.description}>Grands caractères, l’essentiel seulement.</Text>

          <View style={styles.actions}>
            <Button title="Activer le mode simplifié" size="lg" fullWidth onPress={() => handleClose(true)} />
            <Button
              title="Garder le mode complet"
              variant="outline"
              size="lg"
              fullWidth
              onPress={() => handleClose(false)}
            />
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: dontShowAgain }}
            style={styles.checkboxRow}
            onPress={() => setDontShowAgain(!dontShowAgain)}
          >
            <View style={[styles.checkbox, dontShowAgain && styles.checkboxChecked]}>
              {dontShowAgain && <Feather name="check" size={14} color={colors.paper} />}
            </View>
            <Text style={styles.checkboxLabel}>Ne plus afficher</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: tint(colors.night, 0.72),
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    ...shadows.floating,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  title: {
    ...text.title,
    fontSize: 30,
    lineHeight: 36,
  },
  description: {
    fontFamily: typography.families.sans,
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    marginTop: spacing.base,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.ink,
  },
  checkboxLabel: {
    fontFamily: typography.families.sans,
    fontSize: 15,
    color: colors.ink,
  },
});
