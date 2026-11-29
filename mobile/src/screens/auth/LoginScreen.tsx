import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ErrorNotice, InfoNotice } from '../../components/common/StateViews';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { displayMessage } from '../../api/errors';
import { isInsecureRemoteBase } from '../../config/api';
import { API_BASE, sessionStore, useSession } from '../../services';

type Props = { navigation: { navigate: (screen: 'Register') => void } };

export function LoginScreen({ navigation }: Props) {
  const notice = useSession((state) => state.notice);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = email.trim().length > 3 && password.length > 0 && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await sessionStore.getState().signIn(email, password);
    } catch (err) {
      setError(displayMessage(err, 'Connexion impossible.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Feather name="award" size={28} color={colors.white} />
            </View>
            <Text style={styles.title}>Prestige Bottles</Text>
            <Text style={styles.subtitle}>Valorisez votre cave à partir des ventes réellement conclues.</Text>
          </View>

          {notice ? <InfoNotice tone="warning" message={notice} /> : null}
          {error ? <ErrorNotice title="Connexion refusée" message={error} /> : null}

          <View style={styles.form}>
            <Input
              label="Adresse e-mail"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholder="vous@exemple.fr"
              testID="login-email"
            />
            <Input
              label="Mot de passe"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              placeholder="••••••••"
              onSubmitEditing={submit}
              returnKeyType="go"
              testID="login-password"
            />
            <Button title="Se connecter" variant="wine" fullWidth loading={submitting} disabled={!canSubmit} onPress={submit} testID="login-submit" />
          </View>

          <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.link} accessibilityRole="link">
            <Text style={styles.linkText}>
              Pas encore de compte ? <Text style={styles.linkStrong}>Créer un compte</Text>
            </Text>
          </TouchableOpacity>

          {isInsecureRemoteBase(API_BASE) ? (
            <InfoNotice tone="warning" message={`Connexion non chiffrée vers ${API_BASE} : utilisez une adresse HTTPS en production.`} />
          ) : null}
          <Text style={styles.server} selectable>
            Serveur : {API_BASE}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const authStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface.secondary },
  flex: { flex: 1 },
  content: { padding: spacing.xl, gap: spacing.lg, flexGrow: 1, justifyContent: 'center' },
  form: { gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surface.primary, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border.default },
  link: { alignSelf: 'center', padding: spacing.sm },
  linkText: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.secondary },
  linkStrong: { fontFamily: typography.families.heading, color: colors.wine[700] },
});

const styles = StyleSheet.create({
  ...authStyles,
  brand: { alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  logo: { width: 56, height: 56, borderRadius: radius.xl, backgroundColor: colors.wine[700], alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: typography.families.display, fontSize: typography.sizes.d2, color: colors.text.primary },
  subtitle: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.tertiary, textAlign: 'center' },
  server: { fontFamily: typography.families.body, fontSize: typography.sizes.micro, color: colors.text.disabled, textAlign: 'center' },
});
