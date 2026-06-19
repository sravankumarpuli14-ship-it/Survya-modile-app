import 'react-native-url-polyfill/auto';
import 'react-native-gesture-handler';
import React from 'react';
import { StatusBar } from 'react-native';

import { AppProviders } from './src/components/AppProviders';
import { AppNavigator } from './src/navigation/AppNavigator';

export default function App() {
  return (
    <AppProviders>
      <StatusBar barStyle="dark-content" backgroundColor="#f5f7fb" />
      <AppNavigator />
    </AppProviders>
  );
}
