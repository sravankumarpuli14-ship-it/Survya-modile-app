import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';

export function LoadingState({
  label = 'Loading data...',
  subtitle = '',
  variant = 'fullscreen'
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true
        })
      ])
    );

    animation.start();
    return () => {
      animation.stop();
    };
  }, [pulse]);

  const haloScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.08]
  });
  const haloOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.16, 0.3]
  });
  const inline = variant === 'inline';

  return (
    <View style={[styles.container, inline ? styles.inlineContainer : styles.fullscreenContainer]}>
      <View style={[styles.panel, inline ? styles.inlinePanel : styles.fullscreenPanel]}>
        <View style={styles.loaderRow}>
          <Animated.View
            style={[
              styles.halo,
              inline ? styles.haloInline : styles.haloFullscreen,
              {
                opacity: haloOpacity,
                transform: [{ scale: haloScale }]
              }
            ]}
          />
          <View style={[styles.orb, inline ? styles.orbInline : styles.orbFullscreen]}>
            <View style={styles.accent} />
            <ActivityIndicator size={inline ? 'small' : 'large'} color="#163c74" />
          </View>
        </View>
        <Text variant={inline ? 'titleSmall' : 'headlineSmall'} style={styles.label}>
          {label}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" style={styles.subtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  fullscreenContainer: {
    flex: 1,
    padding: 24,
    backgroundColor: '#f5efe3'
  },
  inlineContainer: {
    paddingVertical: 18,
    paddingHorizontal: 12
  },
  panel: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  fullscreenPanel: {
    minWidth: 220,
    paddingHorizontal: 20,
    paddingVertical: 24
  },
  inlinePanel: {
    width: '100%',
    paddingVertical: 4
  },
  loaderRow: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  halo: {
    position: 'absolute',
    borderRadius: 14,
    backgroundColor: '#ead9bc'
  },
  haloFullscreen: {
    width: 92,
    height: 92
  },
  haloInline: {
    width: 64,
    height: 64
  },
  orb: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#dac9ab',
    backgroundColor: '#fffaf0',
    shadowOffset: {
      width: 0,
      height: 8
    },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowColor: '#16314f',
    elevation: 4
  },
  orbFullscreen: {
    width: 72,
    height: 72,
    borderRadius: 16
  },
  orbInline: {
    width: 52,
    height: 52,
    borderRadius: 12
  },
  accent: {
    position: 'absolute',
    top: 10,
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#c2822f'
  },
  label: {
    color: '#2a2218',
    textAlign: 'center',
    fontWeight: '800'
  },
  subtitle: {
    color: '#6f604d',
    textAlign: 'center'
  }
});
