import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppStore } from '../store';

export function useSimplifiedMode() {
  const isSimplified = useAppStore((s) => s.isSimplified);
  const setSimplified = useAppStore((s) => s.setSimplified);

  // Charge la préférence depuis AsyncStorage au premier montage
  useEffect(() => {
    AsyncStorage.getItem('simplified-mode-enabled').then((val) => {
      setSimplified(val === 'true');
    });
  }, [setSimplified]);

  const enable = async () => {
    await AsyncStorage.setItem('simplified-mode-enabled', 'true');
    setSimplified(true);
  };

  const disable = async () => {
    await AsyncStorage.removeItem('simplified-mode-enabled');
    setSimplified(false);
  };

  return { isSimplified, enable, disable };
}

