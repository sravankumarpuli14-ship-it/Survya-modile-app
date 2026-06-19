/**
 * ActiveCallBar.js
 * ─────────────────
 * A persistent banner shown at the top of the screen when a RingCentral
 * call is in progress (dialing, connecting, or active).
 *
 * Props:
 *   status       {string}   - CallStatus value
 *   contactName  {string}   - Name being called
 *   phoneNumber  {string}   - Number being called
 *   onHangUp     {function} - Cancel / end the call
 *   onDismiss    {function} - Dismiss after ended/failed (goes to idle)
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';
import { AppIcon } from './AppIcon';
import { CallStatus } from '../services/useRingCentral';

const STATUS_LABELS = {
  [CallStatus.DIALING]:    'Dialing…',
  [CallStatus.CONNECTING]: 'Connecting…',
  [CallStatus.ACTIVE]:     'Call in progress',
  [CallStatus.ENDED]:      'Call ended',
  [CallStatus.FAILED]:     'Call failed',
  [CallStatus.CANCELLED]:  'Call cancelled',
};

const STATUS_COLORS = {
  [CallStatus.DIALING]:    '#c2822f',
  [CallStatus.CONNECTING]: '#1d6fb5',
  [CallStatus.ACTIVE]:     '#1a7a3a',
  [CallStatus.ENDED]:      '#555',
  [CallStatus.FAILED]:     '#b91c1c',
  [CallStatus.CANCELLED]:  '#888',
};

const isTerminal = status =>
  [CallStatus.ENDED, CallStatus.FAILED, CallStatus.CANCELLED].includes(status);

export function ActiveCallBar({ status, contactName, phoneNumber, onHangUp, onDismiss }) {
  const slideAnim = useRef(new Animated.Value(-80)).current;
  const visible   = status !== CallStatus.IDLE;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue:         visible ? 0 : -80,
      useNativeDriver: true,
      tension:         80,
      friction:        10,
    }).start();
  }, [visible, slideAnim]);

  if (!visible) return null;

  const label  = STATUS_LABELS[status] ?? status;
  const color  = STATUS_COLORS[status] ?? '#555';
  const ended  = isTerminal(status);

  return (
    <Animated.View
      style={[
        styles.bar,
        { borderLeftColor: color, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {/* Status dot */}
      <View style={[styles.dot, { backgroundColor: color }]} />

      {/* Info */}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {contactName || phoneNumber || 'Unknown'}
        </Text>
        <Text style={[styles.statusLabel, { color }]}>{label}</Text>
      </View>

      {/* Action button */}
      {ended ? (
        <TouchableOpacity onPress={onDismiss} style={styles.actionBtn} activeOpacity={0.75}>
          <AppIcon name="close" size={18} color="#555" />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={onHangUp}
          style={[styles.actionBtn, styles.hangUpBtn]}
          activeOpacity={0.75}
        >
          <AppIcon name="phone-hangup" size={18} color="#fff" />
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection:  'row',
    alignItems:     'center',
    backgroundColor: '#fffdf8',
    borderWidth:    1,
    borderColor:    '#e8d9bc',
    borderLeftWidth: 4,
    borderRadius:   12,
    paddingHorizontal: 14,
    paddingVertical:   10,
    marginBottom:   10,
    gap:            12,
    shadowColor:    '#000',
    shadowOffset:   { width: 0, height: 2 },
    shadowOpacity:  0.1,
    shadowRadius:   6,
    elevation:      4,
  },
  dot: {
    width:        10,
    height:       10,
    borderRadius: 5,
  },
  info: {
    flex: 1,
    gap:  2,
  },
  name: {
    fontSize:   13,
    fontWeight: '700',
    color:      '#2a2218',
  },
  statusLabel: {
    fontSize:   11,
    fontWeight: '600',
  },
  actionBtn: {
    width:         36,
    height:        36,
    borderRadius:  18,
    alignItems:    'center',
    justifyContent:'center',
    backgroundColor: '#f0e6d3',
  },
  hangUpBtn: {
    backgroundColor: '#b91c1c',
  },
});
