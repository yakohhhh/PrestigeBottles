/* eslint-disable @typescript-eslint/no-require-imports */
// Modules natifs absents de Jest : remplacés par des doubles.

jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    getItemAsync: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    setItemAsync: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      store.delete(key);
    }),
    __store: store,
  };
});

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));

jest.mock('expo-image-manipulator', () => {
  const context = {
    resize: jest.fn(() => context),
    renderAsync: jest.fn(async () => ({
      saveAsync: jest.fn(async () => ({ uri: 'file:///cache/etiquette.jpg', width: 2000, height: 1500 })),
    })),
  };
  return { ImageManipulator: { manipulate: jest.fn(() => context) }, SaveFormat: { JPEG: 'jpeg' }, __context: context };
});

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  const permission = { granted: true, canAskAgain: true, status: 'granted' };
  const CameraView = React.forwardRef(function CameraView(props, ref) {
    React.useImperativeHandle(ref, () => ({
      takePictureAsync: jest.fn(async () => ({ uri: 'file:///camera/photo.jpg', width: 4032, height: 3024 })),
    }));
    React.useEffect(() => {
      props.onCameraReady?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- une fois au montage, comme la vraie caméra
    }, []);
    return React.createElement(View, { testID: 'camera-view' });
  });
  return {
    CameraView,
    useCameraPermissions: jest.fn(() => [permission, jest.fn(async () => permission)]),
    __permission: permission,
  };
});

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { hostUri: '192.168.1.20:8081' } } }));

// Le FormData de React Native (celui du téléphone) accepte un fichier { uri, name, type }
// et expose getParts() ; celui de Node le convertirait en « [object Object] ».
global.FormData = require('react-native/Libraries/Network/FormData').default;

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
