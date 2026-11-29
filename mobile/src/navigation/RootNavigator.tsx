import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing } from '../design-system/tokens';
import { TAB_BAR_HEIGHT, TAB_BAR_PADDING_BOTTOM, TAB_BAR_PADDING_TOP } from '../design-system/platform';
import { useSession } from '../services';

import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { CaveScreen } from '../screens/bottles/CaveScreen';
import { BottleDetailScreen } from '../screens/bottles/BottleDetailScreen';
import { ScannerScreen } from '../screens/scanner/ScannerScreen';
import { MarketScreen } from '../screens/market/MarketScreen';
import { MarketWineScreen } from '../screens/market/MarketWineScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { RecommendationsScreen } from '../screens/insights/RecommendationsScreen';
import { ReportsScreen } from '../screens/reports/ReportsScreen';

// ---------------------------------------------------------------------------
// Navigator types
// ---------------------------------------------------------------------------

export type AuthStackParamList = { Login: undefined; Register: undefined };

export type DashboardStackParamList = {
  Dashboard: undefined;
  BottleDetail: { bottleId: string };
  Recommandations: undefined;
  Reports: undefined;
};

export type CaveStackParamList = { Cave: undefined; BottleDetail: { bottleId: string } };
export type MarketStackParamList = { Market: undefined; MarketWine: { wineVintageId: string; title?: string } };
export type ProfileStackParamList = {
  Profile: undefined;
  Recommandations: undefined;
  Reports: undefined;
  BottleDetail: { bottleId: string };
};

export type MainTabParamList = {
  DashboardTab: undefined;
  CaveTab: undefined;
  ScanTab: undefined;
  MarketTab: undefined;
  ProfileTab: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const DashboardStack = createNativeStackNavigator<DashboardStackParamList>();
const CaveStack = createNativeStackNavigator<CaveStackParamList>();
const MarketStack = createNativeStackNavigator<MarketStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const stackOptions = { headerShown: false, animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right' } as const;

// Les écrans reçoivent `navigation` et `route` : leurs types de props sont volontairement souples.
/* eslint-disable @typescript-eslint/no-explicit-any */
const screen = (component: React.ComponentType<any>) => component as React.ComponentType<any>;

function DashboardNavigator() {
  return (
    <DashboardStack.Navigator screenOptions={stackOptions}>
      <DashboardStack.Screen name="Dashboard" component={screen(DashboardScreen)} />
      <DashboardStack.Screen name="BottleDetail" component={screen(BottleDetailScreen)} />
      <DashboardStack.Screen name="Recommandations" component={screen(RecommendationsScreen)} />
      <DashboardStack.Screen name="Reports" component={screen(ReportsScreen)} />
    </DashboardStack.Navigator>
  );
}

function CaveNavigator() {
  return (
    <CaveStack.Navigator screenOptions={stackOptions}>
      <CaveStack.Screen name="Cave" component={screen(CaveScreen)} />
      <CaveStack.Screen name="BottleDetail" component={screen(BottleDetailScreen)} />
    </CaveStack.Navigator>
  );
}

function MarketNavigator() {
  return (
    <MarketStack.Navigator screenOptions={stackOptions}>
      <MarketStack.Screen name="Market" component={screen(MarketScreen)} />
      <MarketStack.Screen name="MarketWine" component={screen(MarketWineScreen)} />
    </MarketStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator screenOptions={stackOptions}>
      <ProfileStack.Screen name="Profile" component={screen(ProfileScreen)} />
      <ProfileStack.Screen name="Recommandations" component={screen(RecommendationsScreen)} />
      <ProfileStack.Screen name="Reports" component={screen(ReportsScreen)} />
      <ProfileStack.Screen name="BottleDetail" component={screen(BottleDetailScreen)} />
    </ProfileStack.Navigator>
  );
}

const TAB_ICONS: Record<keyof MainTabParamList, keyof typeof Feather.glyphMap> = {
  DashboardTab: 'home',
  CaveTab: 'grid',
  ScanTab: 'camera',
  MarketTab: 'bar-chart-2',
  ProfileTab: 'user',
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface.primary,
          borderTopColor: Platform.OS === 'ios' ? colors.border.subtle : 'transparent',
          borderTopWidth: Platform.OS === 'ios' ? 0.5 : 0,
          height: TAB_BAR_HEIGHT,
          paddingTop: TAB_BAR_PADDING_TOP,
          paddingBottom: TAB_BAR_PADDING_BOTTOM,
          ...(Platform.OS === 'android' ? { elevation: 8 } : {}),
        },
        tabBarActiveTintColor: colors.wine[700],
        tabBarInactiveTintColor: colors.text.disabled,
        tabBarLabelStyle: {
          fontFamily: typography.families.bodyMedium,
          fontSize: Platform.OS === 'ios' ? typography.sizes.micro : typography.sizes.label,
          letterSpacing: 0.3,
          marginTop: Platform.OS === 'android' ? spacing.xxs : 0,
        },
        tabBarIcon: ({ color }) => <Feather name={TAB_ICONS[route.name]} size={20} color={color} />,
      })}
    >
      <Tab.Screen name="DashboardTab" component={DashboardNavigator} options={{ tabBarLabel: 'Accueil' }} />
      <Tab.Screen name="CaveTab" component={CaveNavigator} options={{ tabBarLabel: 'Cave' }} />
      <Tab.Screen name="ScanTab" component={screen(ScannerScreen)} options={{ tabBarLabel: 'Scanner', tabBarStyle: { display: 'none' } }} />
      <Tab.Screen name="MarketTab" component={MarketNavigator} options={{ tabBarLabel: 'Marché' }} />
      <Tab.Screen name="ProfileTab" component={ProfileNavigator} options={{ tabBarLabel: 'Profil' }} />
    </Tab.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={stackOptions}>
      <AuthStack.Screen name="Login" component={screen(LoginScreen)} />
      <AuthStack.Screen name="Register" component={screen(RegisterScreen)} />
    </AuthStack.Navigator>
  );
}

/** Connexion requise : sans session, seuls la connexion et l'inscription sont accessibles. */
export function RootNavigator() {
  const status = useSession((state) => state.status);
  if (status === 'restoring') {
    return (
      <View style={styles.splash} testID="session-restoring">
        <ActivityIndicator size="large" color={colors.wine[700]} />
      </View>
    );
  }
  return <NavigationContainer>{status === 'signedIn' ? <MainTabs /> : <AuthNavigator />}</NavigationContainer>;
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.secondary },
});
