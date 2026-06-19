/**
 * CallButton.js
 * ──────────────
 * A compact call button for contact cards.
 * Shows a phone icon; glows green when active; shows a spinner when dialing.
 *
 * Props:
 *   phoneNumber  {string}   - number to dial
 *   onPress      {function} - callback(phoneNumber) — parent handles actual call
 *   isActive     {boolean}  - true when this contact's call is in progress
 *   disabled     {boolean}  - disable when another call is active
 *   size         {'sm'|'md'} - default 'md'
 */

import React from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { AppIcon } from './AppIcon';

export function CallButton({
  phoneNumber,
  onPress,
  isActive   = false,
  isDialing  = false,
  disabled   = false,
  size       = 'md',
}) {
  const dim = size === 'sm' ? 34 : 40;

  const handlePress = () => {
    if (!disabled && phoneNumber) onPress?.(phoneNumber);
  };

  const bgColor = isActive
    ? '#1a7a3a'       // green — in call
    : disabled
      ? '#d0ccc4'     // grey — another call active
      : '#1d3557';    // default brand navy

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.75}
      disabled={disabled || isDialing}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={[
        styles.btn,
        { width: dim, height: dim, borderRadius: dim / 2, backgroundColor: bgColor },
        isActive && styles.activeShadow,
      ]}
    >
      {isDialing ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <AppIcon name="phone" size={size === 'sm' ? 16 : 19} color="#fff" />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeShadow: {
    shadowColor: '#1a7a3a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
});
