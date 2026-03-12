import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

function getWebAppUrl() {
  try {
    const url = new URL(Linking.createURL('/'));
    return `http://${url.hostname}:3000`;
  } catch {
    return 'http://localhost:3000';
  }
}

export default function App() {
  const webAppUrl = useMemo(() => getWebAppUrl(), []);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>PrestigeBottles</Text>
          <Text style={styles.title}>Mobile Preview</Text>
          <Text style={styles.subtitle}>{webAppUrl}</Text>
        </View>
        <Pressable onPress={() => setReloadKey((value) => value + 1)} style={styles.button}>
          <Text style={styles.buttonLabel}>Reload</Text>
        </Pressable>
      </View>

      <View style={styles.webviewShell}>
        <WebView
          key={reloadKey}
          source={{ uri: webAppUrl }}
          onLoadStart={() => {
            setLoading(true);
            setHasError(false);
          }}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setHasError(true);
          }}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.centeredState}>
              <ActivityIndicator size="large" color="#7a1f2b" />
              <Text style={styles.stateText}>{"Connexion a l'application web..."}</Text>
            </View>
          )}
        />

        {hasError ? (
          <View style={styles.overlayState}>
            <Text style={styles.errorTitle}>Connexion impossible</Text>
            <Text style={styles.stateText}>
              Verifiez que ce telephone est sur le meme reseau Wi-Fi que votre Mac et que `npm run dev` tourne bien sur le port 3000.
            </Text>
            <Pressable onPress={() => setReloadKey((value) => value + 1)} style={styles.button}>
              <Text style={styles.buttonLabel}>Reessayer</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f6f1ea',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fffaf4',
    borderBottomWidth: 1,
    borderBottomColor: '#e7dccf',
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7a1f2b',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: '700',
    color: '#1f1a17',
  },
  subtitle: {
    marginTop: 4,
    fontSize: 12,
    color: '#6a625b',
  },
  webviewShell: {
    flex: 1,
    position: 'relative',
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#fffaf4',
  },
  overlayState: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 28,
    backgroundColor: 'rgba(246, 241, 234, 0.96)',
  },
  errorTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1f1a17',
  },
  stateText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#574f48',
    textAlign: 'center',
  },
  button: {
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#7a1f2b',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonLabel: {
    color: '#fffaf4',
    fontSize: 14,
    fontWeight: '700',
  },
});