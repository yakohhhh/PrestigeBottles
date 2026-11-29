import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../design-system/tokens';
import { Screen } from '../../components/common/Screen';
import { ErrorNotice, InfoNotice } from '../../components/common/StateViews';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { API_BASE, api, sessionStore, useSession } from '../../services';
import { displayMessage } from '../../api/errors';
import { initials } from '../../utils/format';

type Props = { navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void } };

function MenuRow({ icon, label, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.menuRow} onPress={onPress} accessibilityRole="button">
      <Feather name={icon} size={18} color={colors.wine[700]} />
      <Text style={styles.menuLabel}>{label}</Text>
      <Feather name="chevron-right" size={18} color={colors.text.disabled} />
    </TouchableOpacity>
  );
}

export function ProfileScreen({ navigation }: Props) {
  const user = useSession((state) => state.user);
  const [name, setName] = useState(user?.name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const saveName = async () => {
    if (!name.trim() || name.trim() === user.name) return;
    setSavingName(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.updateProfile(name);
      if (result.user) await sessionStore.getState().setUser(result.user, result.accessToken);
      setMessage('Nom mis à jour.');
    } catch (err) {
      setError(displayMessage(err));
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async () => {
    if (newPassword.length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setSavingPassword(true);
    setError(null);
    setMessage(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Mot de passe modifié.');
    } catch (err) {
      setError(displayMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const logout = () => {
    Alert.alert('Se déconnecter ?', 'Vous devrez saisir à nouveau vos identifiants.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: () => void sessionStore.getState().signOut() },
    ]);
  };

  return (
    <Screen title="Profil" testID="profile">
      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(user.name, user.email)}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name}>{user.name || 'Sans nom'}</Text>
          <Text style={styles.caption}>{user.email}</Text>
          {user.role === 'admin' ? <Text style={styles.role}>Administrateur</Text> : null}
        </View>
      </View>

      {message ? <InfoNotice message={message} /> : null}
      {error ? <ErrorNotice title="Modification impossible" message={error} /> : null}

      <Card>
        <MenuRow icon="check-square" label="Actions recommandées" onPress={() => navigation.navigate('Recommandations')} />
        <MenuRow icon="file-text" label="Rapports de valorisation" onPress={() => navigation.navigate('Reports')} />
        <MenuRow icon="bar-chart-2" label="Marché" onPress={() => navigation.navigate('MarketTab')} />
      </Card>

      <Card header="Informations personnelles">
        <View style={styles.form}>
          <Input label="Nom" value={name} onChangeText={setName} testID="profile-name" />
          <Button title="Enregistrer le nom" variant="outline" size="sm" loading={savingName} disabled={!name.trim() || name.trim() === user.name} onPress={saveName} />
        </View>
      </Card>

      <Card header="Mot de passe">
        <View style={styles.form}>
          <Input label="Mot de passe actuel" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="password" />
          <Input label="Nouveau mot de passe (8 caractères minimum)" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" />
          <Button title="Modifier le mot de passe" variant="outline" size="sm" loading={savingPassword} disabled={!currentPassword || !newPassword} onPress={savePassword} />
        </View>
      </Card>

      <Button title="Se déconnecter" variant="danger" fullWidth onPress={logout} testID="logout" />
      <Text style={styles.footer}>
        Taille du texte : suit les réglages d&apos;accessibilité du téléphone.{'\n'}Serveur : {API_BASE}
      </Text>
    </Screen>
  );
}

export default ProfileScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: radius.full, backgroundColor: colors.wine[700], alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: typography.families.heading, fontSize: typography.sizes.h3, color: colors.white },
  name: { fontFamily: typography.families.heading, fontSize: typography.sizes.h3, color: colors.text.primary },
  caption: { fontFamily: typography.families.body, fontSize: typography.sizes.bodySm, color: colors.text.tertiary },
  role: { fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.caption, color: colors.gold[700], marginTop: spacing.xxs },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  menuLabel: { flex: 1, fontFamily: typography.families.bodyMedium, fontSize: typography.sizes.body, color: colors.text.primary },
  form: { gap: spacing.sm },
  footer: { fontFamily: typography.families.body, fontSize: typography.sizes.micro, color: colors.text.disabled, textAlign: 'center', lineHeight: 15 },
});
