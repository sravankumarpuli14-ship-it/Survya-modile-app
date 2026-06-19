import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

export function ScreenScaffold({ title, subtitle, action, children }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <Appbar.Header mode="small" style={styles.appbar}>
        <View style={styles.appbarCopy}>
          <Text variant="titleLarge" style={styles.title}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodySmall" style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {action}
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f5f7fb'
  },
  appbar: {
    backgroundColor: '#f5f7fb'
  },
  appbarCopy: {
    flex: 1,
    gap: 2
  },
  title: {
    color: '#10213a',
    fontWeight: '700'
  },
  subtitle: {
    color: '#6b7280'
  },
  content: {
    padding: 16,
    gap: 16
  }
});
