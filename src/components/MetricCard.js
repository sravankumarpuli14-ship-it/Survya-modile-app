import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

export const MetricCard = React.memo(function MetricCard({ label, value, helper }) {
  return (
    <View style={styles.card}>
      <View style={styles.content}>
        <Text variant="labelMedium" style={styles.label}>
          {label}
        </Text>
        <View style={styles.divider} />
        <Text variant="headlineSmall" style={styles.value}>
          {value}
        </Text>
        {helper ? (
          <Text variant="bodySmall" style={styles.helper}>
            {helper}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 140,
    borderWidth: 1,
    borderColor: '#d7c6a8',
    borderRadius: 12,
    backgroundColor: '#fffaf0',
    minHeight: 114,
    shadowColor: '#3b2b16',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 6
    },
    elevation: 3
  },
  content: {
    flex: 1,
    padding: 14,
    justifyContent: 'space-between',
    gap: 4
  },
  label: {
    color: '#7a664f',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    fontWeight: '800'
  },
  divider: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#005DAA',

  },
  value: {
    color: '#2b2118',
    fontWeight: '900'
  },
  helper: {
    color: '#7a6a58'
  }
});
