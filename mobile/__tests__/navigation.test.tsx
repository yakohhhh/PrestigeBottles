import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { mockApi, resetMockApi, sessionStore } from './helpers/mock-services';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock est remonté avant les imports
jest.mock('../src/services', () => require('./helpers/mock-services').servicesModule);

import { RootNavigator } from '../src/navigation/RootNavigator';

const user = { id: 'u1', email: 'membre@exemple.fr', name: 'Marie', role: 'user' as const };

beforeEach(() => {
  resetMockApi();
  mockApi.listBottles.mockResolvedValue([]);
  mockApi.portfolioAnalytics.mockResolvedValue({} as never);
  mockApi.alerts.mockResolvedValue({ asOf: 'x', summary: {}, items: [] } as never);
});

it("sans session : écran de connexion ; une fois connecté : le tableau de bord ; déconnexion : retour à la connexion", async () => {
  await act(async () => {
    await sessionStore.getState().signOut();
  });
  render(<RootNavigator />);
  expect(screen.getByTestId('login-submit')).toBeTruthy();

  await act(async () => {
    await sessionStore.getState().setUser(user, 'jwt');
  });
  await waitFor(() => expect(screen.getByTestId('dashboard')).toBeTruthy());
  expect(screen.getByText('Bonjour Marie')).toBeTruthy();
  expect(screen.getByText('Cave')).toBeTruthy();
  expect(screen.getByText('Marché')).toBeTruthy();

  await act(async () => {
    sessionStore.getState().expire();
  });
  await waitFor(() => expect(screen.getByText('Votre session a expiré : reconnectez-vous.')).toBeTruthy());
});
