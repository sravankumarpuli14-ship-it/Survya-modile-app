import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export function AppIcon({ name, size = 20, color = '#163c74', style }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} style={style} />;
}

export function renderPaperIcon(props) {
  return <MaterialCommunityIcons {...props} />;
}
