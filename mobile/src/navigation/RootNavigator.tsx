import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { colors, typography } from '../design-system/tokens';
import {
  TAB_BAR_HEIGHT,
  TAB_BAR_PADDING_BOTTOM,
  TAB_BAR_SCAN_SIZE,
} from '../design-system/platform';
import { useAppStore } from '../store';

// Screens
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { CaveScreen } from '../screens/bottles/CaveScreen';
import { BottleDetailScreen } from '../screens/bottles/BottleDetailScreen';
import { ScannerScreen } from '../screens/scanner/ScannerScreen';
import { MarketplaceScreen } from '../screens/marketplace/MarketplaceScreen';
import { SuccessionScreen } from '../screens/succession/SuccessionScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { NotaireScreen } from '../screens/notaire/NotaireScreen';

// ---------------------------------------------------------------------------
// Navigator types
// ---------------------------------------------------------------------------

export type DashboardStackParamList = {
  Dashboard: undefined;
  BottleDetail: { bottleId: string };
  Succession: undefined;
  Notaire: undefined;
};

export type CaveStackParamList = {
  Cave: undefined;
  BottleDetail: { bottleId: string };
};

export type MainTabParamList = {
  DashboardTab: undefined;
  CaveTab: undefined;
  ScanTab: undefined;
  MarketplaceTab: undefined;
  ProfileTab: undefined;
};

// ---------------------------------------------------------------------------
// Navigator instances
// ---------------------------------------------------------------------------

const DashboardStack = createNativeStackNavigator<DashboardStackParamList>();
const CaveStack = createNativeStackNavigator<CaveStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

// ---------------------------------------------------------------------------
// Dashboard stack
// ---------------------------------------------------------------------------

function DashboardNavigator() {
  return (
    <DashboardStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
        animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right',
      }}
    >
      <DashboardStack.Screen name="Dashboard" component={DashboardScreen} />
      <DashboardStack.Screen name="BottleDetail" component={BottleDetailScreen} />
      <DashboardStack.Screen name="Succession" component={SuccessionScreen} />
      <DashboardStack.Screen name="Notaire" component={NotaireScreen} />
    </DashboardStack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Cave stack
// ---------------------------------------------------------------------------

function CaveNavigator() {
  return (
    <CaveStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
        animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right',
      }}
    >
      <CaveStack.Screen name="Cave" component={CaveScreen} />
      <CaveStack.Screen name="BottleDetail" component={BottleDetailScreen} />
    </CaveStack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Tab bar : nuit, filet or au-dessus de l'onglet actif, étiquettes mono,
// le scan en bouton central relevé.
// ---------------------------------------------------------------------------

const TAB_META: Record<keyof MainTabParamList, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  DashboardTab: { label: 'Accueil', icon: 'home' },
  CaveTab: { label: 'Cave', icon: 'grid' },
  ScanTab: { label: 'Scanner', icon: 'camera' },
  MarketplaceTab: { label: 'Marché', icon: 'shopping-bag' },
  ProfileTab: { label: 'Profil', icon: 'user' },
};

function PrestigeTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const isSimplified = useAppStore((s) => s.isSimplified);
  const focusedName = state.routes[state.index].name as keyof MainTabParamList;

  // Le scanner est plein écran : il porte sa propre barre.
  if (focusedName === 'ScanTab') return null;

  const paddingBottom = Math.max(insets.bottom, TAB_BAR_PADDING_BOTTOM);

  return (
    <View style={[styles.bar, { height: TAB_BAR_HEIGHT + paddingBottom, paddingBottom }]}>
      {state.routes.map((route, index) => {
        const name = route.name as keyof MainTabParamList;
        const meta = TAB_META[name];
        const focused = state.index === index;
        const isScan = name === 'ScanTab';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={meta.label}
            onPress={onPress}
            style={styles.tab}
          >
            {isScan ? (
              <View style={styles.scanButton}>
                <Feather name="camera" size={22} color={colors.paper} />
              </View>
            ) : (
              <>
                <View style={[styles.indicator, focused && styles.indicatorActive]} />
                <Feather name={meta.icon} size={20} color={focused ? colors.onDark : colors.onDarkMuted} />
              </>
            )}
            <Text
              style={[
                styles.tabLabel,
                isSimplified && styles.tabLabelLarge,
                (focused || isSimplified) && styles.tabLabelStrong,
                focused && styles.tabLabelActive,
              ]}
              numberOfLines={1}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main tabs
// ---------------------------------------------------------------------------

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <PrestigeTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tab.Screen name="DashboardTab" component={DashboardNavigator} />
      <Tab.Screen name="CaveTab" component={CaveNavigator} />
      <Tab.Screen name="ScanTab" component={ScannerScreen} />
      <Tab.Screen name="MarketplaceTab" component={MarketplaceScreen} />
      <Tab.Screen name="ProfileTab" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Root navigator -- direct to dashboard, no auth
// ---------------------------------------------------------------------------

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.wine,
    background: colors.paper,
    card: colors.night,
    text: colors.ink,
    border: colors.line,
  },
};

export function RootNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <MainTabs />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.night,
    borderTopWidth: 1,
    borderTopColor: colors.lineDark,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 9,
    gap: 6,
  },
  indicator: {
    position: 'absolute',
    top: -1,
    width: 28,
    height: 2,
    backgroundColor: colors.transparent,
  },
  indicatorActive: {
    backgroundColor: colors.gold,
  },
  tabLabel: {
    fontFamily: typography.families.mono,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.onDarkMuted,
  },
  tabLabelLarge: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
  },
  tabLabelStrong: {
    color: colors.onDark,
  },
  tabLabelActive: {
    color: colors.gold,
  },
  scanButton: {
    width: TAB_BAR_SCAN_SIZE,
    height: TAB_BAR_SCAN_SIZE,
    borderRadius: TAB_BAR_SCAN_SIZE / 2,
    backgroundColor: colors.wine,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    // Relevé au-dessus de la barre : le libellé reste à sa place, dessous.
    position: 'absolute',
    top: -(TAB_BAR_SCAN_SIZE / 2 - 4),
  },
});
