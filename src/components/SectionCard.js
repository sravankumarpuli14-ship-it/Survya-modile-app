import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

export function SectionCard({ title, subtitle, right, action, children, style, contentStyle }) {
  return (
    <View style={[styles.card, style]}>
      <View style={[styles.content, contentStyle]}>
        <View style={styles.topAccent} />
        <View style={styles.header}>
          <View style={styles.copy}>
            <View style={styles.titleRow}>
              <Text variant="titleMedium" style={styles.title}>
                {title}
              </Text>
              {action}
            </View>
            {subtitle ? (
              <Text variant="bodySmall" style={styles.subtitle}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right}
        </View>
        <View style={styles.rule} />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 12,
    backgroundColor: '#fffaf0',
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
    padding: 15,
    gap: 12
  },
  topAccent: {
    width: 54,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#005DAA',

  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12
  },
  copy: {
    flex: 1,
    gap: 4
  },
  title: {
    color: '#2b2118',
    fontWeight: '800'
  },
  subtitle: {
    color: '#705f4b',
    lineHeight: 18
  },
  rule: {
    height: 1,
    backgroundColor: '#e9dcc7'
  },
   titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
