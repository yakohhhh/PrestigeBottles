import React from 'react';
import { Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { colors, typography, spacing } from '../design-system/tokens';
import {
  TAB_BAR_HEIGHT,
  TAB_BAR_PADDING_BOTTOM,
  TAB_BAR_PADDING_TOP,
} from '../design-system/platform';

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
        animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right',
      }}
    >
      <CaveStack.Screen name="Cave" component={CaveScreen} />
      <CaveStack.Screen name="BottleDetail" component={BottleDetailScreen} />
    </CaveStack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Main tabs
// ---------------------------------------------------------------------------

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
        tabBarIconStyle: {
          marginBottom: Platform.OS === 'android' ? -spacing.xxs : 0,
        },
        tabBarIcon: ({ color }) => {
          let iconName: keyof typeof Feather.glyphMap = 'home';

          switch (route.name) {
            case 'DashboardTab':
              iconName = 'home';
              break;
            case 'CaveTab':
              iconName = 'grid';
              break;
            case 'ScanTab':
              iconName = 'camera';
              break;
            case 'MarketplaceTab':
              iconName = 'shopping-bag';
              break;
            case 'ProfileTab':
              iconName = 'user';
              break;
          }

          return <Feather name={iconName} size={20} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="DashboardTab"
        component={DashboardNavigator}
        options={{ tabBarLabel: 'Accueil' }}
      />
      <Tab.Screen
        name="CaveTab"
        component={CaveNavigator}
        options={{ tabBarLabel: 'Cave' }}
      />
      <Tab.Screen
        name="ScanTab"
        component={ScannerScreen}
        options={{
          tabBarLabel: 'Scanner',
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tab.Screen
        name="MarketplaceTab"
        component={MarketplaceScreen}
        options={{ tabBarLabel: 'Marche' }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{ tabBarLabel: 'Profil' }}
      />
    </Tab.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Root navigator -- direct to dashboard, no auth
// ---------------------------------------------------------------------------

export function RootNavigator() {
  return (
    <NavigationContainer>
      <MainTabs />
    </NavigationContainer>
  );
}
