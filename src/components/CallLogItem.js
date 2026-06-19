/**
 * CallLogItem.js
 * ───────────────
 * Renders a single entry from the RC call log.
 *
 * Props:
 *   record  {object}  - A RingCentral call log record
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { AppIcon } from './AppIcon';

function formatDuration(seconds) {
  if (!seconds) return '0s';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function CallLogItem({ record }) {
  const direction = record?.direction ?? '';   // 'Inbound' | 'Outbound'
  const result    = record?.result    ?? '';   // 'Call connected', 'Missed', etc.
  const duration  = record?.duration  ?? 0;
  const startTime = record?.startTime ?? '';

  const isOutbound = direction === 'Outbound';
  const isMissed   = result === 'Missed';

  const iconName  = isMissed
    ? 'phone-missed'
    : isOutbound
      ? 'phone-outgoing'
      : 'phone-incoming';

  const iconColor = isMissed ? '#b91c1c' : isOutbound ? '#1d3557' : '#1a7a3a';

  return (
    <View style={styles.row}>
      <View style={[styles.iconWrap, { backgroundColor: iconColor + '18' }]}>
        <AppIcon name={iconName} size={15} color={iconColor} />
      </View>
      <View style={styles.info}>
        <Text style={styles.result}>{result || direction}</Text>
        <Text style={styles.meta}>{formatDate(startTime)}</Text>
      </View>
      <Text style={styles.duration}>{formatDuration(duration)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection:  'row',
    alignItems:     'center',
    gap:            10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0e6d3',
  },
  iconWrap: {
    width:         32,
    height:        32,
    borderRadius:  16,
    alignItems:    'center',
    justifyContent:'center',
  },
  info: {
    flex: 1,
    gap:  2,
  },
  result: {
    fontSize:   12,
    fontWeight: '600',
    color:      '#2a2218',
  },
  meta: {
    fontSize: 11,
    color:    '#a89880',
  },
  duration: {
    fontSize:   11,
    fontWeight: '600',
    color:      '#72614d',
  },
});
