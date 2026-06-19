import { MD3LightTheme } from 'react-native-paper';

export const appTheme = {
  ...MD3LightTheme,
  roundness: 3,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#1d3557',
    onPrimary: '#fffaf1',
    primaryContainer: '#d9e0ec',
    onPrimaryContainer: '#15253b',
    secondary: '#b6782e',
    onSecondary: '#fff8ef',
    secondaryContainer: '#f3dfbf',
    onSecondaryContainer: '#5f3a0f',
    tertiary: '#2f6054',
    onTertiary: '#f4fbf8',
    tertiaryContainer: '#d8e6e0',
    onTertiaryContainer: '#16362f',
    background: '#f5efe3',
    onBackground: '#231b13',
    surface: '#fffaf0',
    onSurface: '#231b13',
    surfaceVariant: '#f1e6d4',
    onSurfaceVariant: '#6a5c4a',
    outline: '#ccb895',
    outlineVariant: '#e1d3bb',
    error: '#b64932',
    onError: '#fff7f4',
    elevation: {
      level0: 'transparent',
      level1: '#fffdf7',
      level2: '#fcf7ee',
      level3: '#f7f0e3',
      level4: '#f4eadb',
      level5: '#efe3d1'
    }
  }
};
