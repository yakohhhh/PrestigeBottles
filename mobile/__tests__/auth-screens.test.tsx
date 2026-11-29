import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { mockApi, navigationMock, resetMockApi, sessionStore } from './helpers/mock-services';
import { ApiError } from '../src/api/errors';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock est remonté avant les imports
jest.mock('../src/services', () => require('./helpers/mock-services').servicesModule);

import { LoginScreen } from '../src/screens/auth/LoginScreen';
import { RegisterScreen, registerFormError } from '../src/screens/auth/RegisterScreen';

const user = { id: 'u1', email: 'membre@exemple.fr', name: 'Membre', role: 'user' as const };

beforeEach(async () => {
  resetMockApi();
  await sessionStore.getState().signOut();
});

describe('connexion', () => {
  it('connecte avec e-mail et mot de passe', async () => {
    mockApi.login.mockResolvedValue({ accessToken: 'jwt', user });
    render(<LoginScreen navigation={navigationMock()} />);
    expect(screen.getByTestId('login-submit').props.accessibilityState?.disabled).toBe(true);
    fireEvent.changeText(screen.getByTestId('login-email'), 'membre@exemple.fr');
    fireEvent.changeText(screen.getByTestId('login-password'), 'Password123!');
    await act(async () => {
      fireEvent.press(screen.getByTestId('login-submit'));
    });
    expect(mockApi.login).toHaveBeenCalledWith('membre@exemple.fr', 'Password123!');
    expect(sessionStore.getState()).toMatchObject({ status: 'signedIn', user });
  });

  it('affiche le refus du serveur', async () => {
    mockApi.login.mockRejectedValue(new ApiError(401, 'Email ou mot de passe incorrect'));
    render(<LoginScreen navigation={navigationMock()} />);
    fireEvent.changeText(screen.getByTestId('login-email'), 'membre@exemple.fr');
    fireEvent.changeText(screen.getByTestId('login-password'), 'faux');
    await act(async () => {
      fireEvent.press(screen.getByTestId('login-submit'));
    });
    expect(screen.getByText('Email ou mot de passe incorrect')).toBeTruthy();
    expect(sessionStore.getState().status).toBe('signedOut');
  });

  it('affiche le message de session expirée et le serveur utilisé', async () => {
    await sessionStore.getState().signOut('Votre session a expiré : reconnectez-vous.');
    render(<LoginScreen navigation={navigationMock()} />);
    expect(screen.getByText('Votre session a expiré : reconnectez-vous.')).toBeTruthy();
    expect(screen.getByText(/192\.168\.1\.20:3000\/backend-api/)).toBeTruthy();
  });

  it("mène à l'inscription", () => {
    const navigation = navigationMock();
    render(<LoginScreen navigation={navigation} />);
    fireEvent.press(screen.getByText(/Créer un compte/));
    expect(navigation.navigate).toHaveBeenCalledWith('Register');
  });
});

describe('inscription', () => {
  it('valide la saisie comme le backend', () => {
    const ok = { name: 'A', email: 'a@b.fr', password: 'Password1', adult: true };
    expect(registerFormError(ok)).toBeNull();
    expect(registerFormError({ ...ok, name: ' ' })).toBe('Indiquez votre nom.');
    expect(registerFormError({ ...ok, email: 'ab.fr' })).toBe('Adresse e-mail invalide.');
    expect(registerFormError({ ...ok, password: 'court' })).toMatch(/8 caractères/);
    expect(registerFormError({ ...ok, adult: false })).toBe('La déclaration de majorité est requise.');
  });

  it('exige la déclaration de majorité (#206)', async () => {
    render(<RegisterScreen navigation={navigationMock()} />);
    fireEvent.changeText(screen.getByTestId('register-name'), 'Nouveau Membre');
    fireEvent.changeText(screen.getByTestId('register-email'), 'nouveau@exemple.fr');
    fireEvent.changeText(screen.getByTestId('register-password'), 'Password123!');
    await act(async () => {
      fireEvent.press(screen.getByTestId('register-submit'));
    });
    expect(screen.getByText('La déclaration de majorité est requise.')).toBeTruthy();
    expect(mockApi.register).not.toHaveBeenCalled();
  });

  it("envoie l'inscription puis demande d'ouvrir le lien de confirmation", async () => {
    mockApi.register.mockResolvedValue({ accessToken: null, user: null, requiresEmailConfirmation: true });
    render(<RegisterScreen navigation={navigationMock()} />);
    fireEvent.changeText(screen.getByTestId('register-name'), 'Nouveau Membre');
    fireEvent.changeText(screen.getByTestId('register-email'), 'nouveau@exemple.fr');
    fireEvent.changeText(screen.getByTestId('register-password'), 'Password123!');
    fireEvent.press(screen.getByTestId('register-adult'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('register-submit'));
    });
    expect(mockApi.register).toHaveBeenCalledWith({
      name: 'Nouveau Membre',
      email: 'nouveau@exemple.fr',
      password: 'Password123!',
      adultDeclaration: true,
      marketingConsent: false,
    });
    await waitFor(() => expect(screen.getByText('Vérifiez votre messagerie')).toBeTruthy());
  });
});
