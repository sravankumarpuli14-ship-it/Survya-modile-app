import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

const toneMap = {
  COMPLETED: { backgroundColor: '#eef3e8', color: '#365843', borderColor: '#c6d2be' },
  IN_PROGRESS: { backgroundColor: '#e8edf4', color: '#294462', borderColor: '#c7d2e1' },
  PENDING: { backgroundColor: '#f6ead7', color: '#8c5923', borderColor: '#e5cfac' },
  APPROVED: { backgroundColor: '#eef3e8', color: '#365843', borderColor: '#c6d2be' },
  REJECTED: { backgroundColor: '#f8e7e0', color: '#974936', borderColor: '#e4c0b4' }
};

export const StatusBadge = React.memo(function StatusBadge({ status }) {
  const tone = toneMap[status] || toneMap.PENDING;

  return (
    <View style={[styles.badge, { backgroundColor: tone.backgroundColor, borderColor: tone.borderColor }]}>
      <Text variant="labelSmall" style={[styles.label, { color: tone.color }]}>
        {String(status).replace('_', ' ')}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 8
  },
  label: {
    fontWeight: '800',
    letterSpacing: 0.4
  }
});
