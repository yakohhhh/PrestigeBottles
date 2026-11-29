import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Checkbox } from '../../components/common/Checkbox';
import { ErrorNotice, InfoNotice } from '../../components/common/StateViews';
import { displayMessage } from '../../api/errors';
import { sessionStore } from '../../services';
import { authStyles as styles } from './LoginScreen';

type Props = { navigation: { goBack: () => void } };

export const MIN_PASSWORD_LENGTH = 8;

/** Erreur de saisie avant l'envoi (mêmes règles que RegisterDto). */
export function registerFormError(input: { name: string; email: string; password: string; adult: boolean }): string | null {
  if (!input.name.trim()) return 'Indiquez votre nom.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return 'Adresse e-mail invalide.';
  if (input.password.length < MIN_PASSWORD_LENGTH) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (!input.adult) return 'La déclaration de majorité est requise.';
  return null;
}

export function RegisterScreen({ navigation }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const invalid = registerFormError({ name, email, password, adult });
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { requiresEmailConfirmation } = await sessionStore.getState().signUp({
        name,
        email,
        password,
        adultDeclaration: true,
        marketingConsent: marketing,
      });
      if (requiresEmailConfirmation) setConfirmationSent(true);
    } catch (err) {
      setError(displayMessage(err, 'Inscription impossible.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {confirmationSent ? (
            <>
              <InfoNotice
                title="Vérifiez votre messagerie"
                message={`Un lien de confirmation a été envoyé à ${email.trim()}. Ouvrez-le, puis revenez vous connecter.`}
              />
              <Button title="Retour à la connexion" variant="wine" fullWidth onPress={() => navigation.goBack()} />
            </>
          ) : (
            <>
              {error ? <ErrorNotice title="Inscription impossible" message={error} /> : null}
              <View style={styles.form}>
                <Input label="Nom" value={name} onChangeText={setName} autoComplete="name" placeholder="Prénom Nom" testID="register-name" />
                <Input
                  label="Adresse e-mail"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholder="vous@exemple.fr"
                  testID="register-email"
                />
                <Input
                  label="Mot de passe (8 caractères minimum)"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete="new-password"
                  testID="register-password"
                />
                <Checkbox checked={adult} onChange={setAdult} label="Je déclare être majeur(e) (18 ans ou plus)." testID="register-adult" />
                <Checkbox checked={marketing} onChange={setMarketing} label="J'accepte de recevoir les actualités de Prestige Bottles (facultatif)." />
                <Button title="Créer mon compte" variant="wine" fullWidth loading={submitting} onPress={submit} testID="register-submit" />
              </View>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.link} accessibilityRole="link">
                <Text style={styles.linkText}>
                  Déjà inscrit ? <Text style={styles.linkStrong}>Se connecter</Text>
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
