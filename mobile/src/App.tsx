import React, { useEffect, useState } from 'react';
import { Redirect, Route } from 'react-router-dom';
import {
  IonApp, IonRouterOutlet, IonTabs, IonTabBar, IonTabButton,
  IonIcon, IonLabel, setupIonicReact,
} from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import {
  gridOutline, grid,
  scanOutline, scan,
  wineOutline, wine,
  documentTextOutline, documentText,
  personOutline, person,
} from 'ionicons/icons';

/* Pages */
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Scanner from './pages/Scanner';
import ScanResult from './pages/ScanResult';
import Cave from './pages/Cave';
import BottleDetail from './pages/BottleDetail';
import Reports from './pages/Reports';
import Marketplace from './pages/Marketplace';
import Profile from './pages/Profile';

/* Storage */
import { isOnboardingComplete } from './services/StorageService';
import { initSubscription } from './services/SubscriptionService';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/* Dark mode — class-based for manual toggle */
import '@ionic/react/css/palettes/dark.class.css';

/* Theme */
import './theme/variables.css';

setupIonicReact({
  mode: 'ios',
  swipeBackEnabled: true,
});

/** Apply or remove dark mode on the document */
export function applyTheme(isDark: boolean) {
  document.body.classList.toggle('dark', isDark);
  document.body.classList.toggle('ion-palette-dark', isDark);
}

/** Read stored preference, fall back to system preference */
export function getStoredTheme(): boolean {
  const stored = localStorage.getItem('pb-dark-mode');
  if (stored !== null) return stored === 'true';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

const App: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    applyTheme(getStoredTheme());

    (async () => {
      const done = await isOnboardingComplete();
      setOnboarded(done);
      await initSubscription();
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <IonApp>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: '100vh', background: 'var(--pb-bg)',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🍷</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--pb-wine)' }}>Prestige Bottles</div>
          </div>
        </div>
      </IonApp>
    );
  }

  return (
    <IonApp>
      <IonReactRouter>
        <IonRouterOutlet>
          <Route exact path="/onboarding" component={Onboarding} />
          <Route path="/tabs" render={() => <MainTabs />} />
          <Route exact path="/">
            <Redirect to={onboarded ? '/tabs/dashboard' : '/onboarding'} />
          </Route>
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
};

const MainTabs: React.FC = () => {
  const [selectedTab, setSelectedTab] = useState('dashboard');

  return (
    <IonTabs onIonTabsDidChange={(e) => setSelectedTab(e.detail.tab)}>
      <IonRouterOutlet>
        <Route exact path="/tabs/dashboard" component={Dashboard} />
        <Route exact path="/tabs/scanner" component={Scanner} />
        <Route exact path="/tabs/scanner/result" component={ScanResult} />
        <Route exact path="/tabs/cave" component={Cave} />
        <Route exact path="/tabs/cave/bottle/:id" component={BottleDetail} />
        <Route exact path="/tabs/reports" component={Reports} />
        <Route exact path="/tabs/profile" component={Profile} />
        <Route exact path="/tabs/marketplace" component={Marketplace} />
        <Route exact path="/tabs">
          <Redirect to="/tabs/dashboard" />
        </Route>
      </IonRouterOutlet>

      <IonTabBar slot="bottom">
        <IonTabButton tab="dashboard" href="/tabs/dashboard">
          <IonIcon icon={selectedTab === 'dashboard' ? grid : gridOutline} />
          <IonLabel>Dashboard</IonLabel>
        </IonTabButton>
        <IonTabButton tab="scanner" href="/tabs/scanner">
          <IonIcon icon={selectedTab === 'scanner' ? scan : scanOutline} />
          <IonLabel>Scanner</IonLabel>
        </IonTabButton>
        <IonTabButton tab="cave" href="/tabs/cave">
          <IonIcon icon={selectedTab === 'cave' ? wine : wineOutline} />
          <IonLabel>Cave</IonLabel>
        </IonTabButton>
        <IonTabButton tab="reports" href="/tabs/reports">
          <IonIcon icon={selectedTab === 'reports' ? documentText : documentTextOutline} />
          <IonLabel>Rapports</IonLabel>
        </IonTabButton>
        <IonTabButton tab="profile" href="/tabs/profile">
          <IonIcon icon={selectedTab === 'profile' ? person : personOutline} />
          <IonLabel>Profil</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
};

export default App;
