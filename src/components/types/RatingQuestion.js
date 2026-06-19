import Slider from '@react-native-community/slider';
import React, { useMemo } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from 'react-native-paper';

import { AppIcon } from '../AppIcon';

function normalizeValue(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (typeof value.value === 'number' || typeof value.value === 'string') {
      return String(value.value);
    }

    if (typeof value.selected === 'number' || typeof value.selected === 'string') {
      return String(value.selected);
    }
  }

  if (typeof value === 'number' || typeof value === 'string') {
    return String(value);
  }

  return '';
}

function resolveStops(question) {
  const options = Array.isArray(question.options) ? question.options : [];
  if (options.length) {
    return options.map((option, index) => ({
      id: option.id || `${question.id}-stop-${index + 1}`,
      label: option.label,
      value: String(option.value)
    }));
  }

  const total = question.maxRating || 5;
  return Array.from({ length: total }, (_, index) => ({
    id: `${question.id}-stop-${index + 1}`,
    label: String(index + 1),
    value: String(index + 1)
  }));
}

function getSentimentVisual(index) {
  const visuals = [
    { icon: 'emoticon-angry-outline', color: '#b65839' },
    { icon: 'emoticon-sad-outline', color: '#c98b3a' },
    { icon: 'emoticon-neutral-outline', color: '#8a7964' },
    { icon: 'emoticon-happy-outline', color: '#47695d' },
    { icon: 'emoticon-excited-outline', color: '#2f6054' }
  ];

  return visuals[index] || visuals[visuals.length - 1];
}

function AverageScale({ stops, selectedValue, onChange }) {
  return (
    <View style={styles.scaleRow}>
      {stops.map(stop => {
        const active = selectedValue === stop.value;
        return (
          <TouchableOpacity
            key={stop.id}
            activeOpacity={0.9}
            onPress={() => onChange(Number(stop.value))}
            style={[styles.scaleBox, active ? styles.scaleBoxActive : null]}
          >
            <Text style={[styles.scaleBoxText, active ? styles.scaleBoxTextActive : null]}>{stop.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function RatingQuestion({ question, value, onChange }) {
  const selectedValue = normalizeValue(value);
  const stops = useMemo(() => resolveStops(question), [question]);

  if (question.uiVariant === 'slider') {
    const selectedIndex = Math.max(
      stops.findIndex(stop => stop.value === selectedValue),
      selectedValue ? Number(selectedValue) - 1 : 0,
      0
    );
    const boundedIndex = Math.min(selectedIndex, Math.max(stops.length - 1, 0));
    const currentStop = stops[boundedIndex] || stops[0];

    return (
      <View style={styles.sliderCard}>
        <View style={styles.sliderHeader}>
          <Text variant="titleSmall" style={styles.sliderTitle}>
            {currentStop?.label || 'Select'}
          </Text>
          <View style={styles.sliderBadge}>
            <Text variant="labelSmall" style={styles.sliderBadgeText}>
              {boundedIndex + 1}
            </Text>
          </View>
        </View>

        <Slider
          minimumValue={0}
          maximumValue={Math.max(stops.length - 1, 0)}
          step={1}
          value={boundedIndex}
          minimumTrackTintColor="#1d3557"
          maximumTrackTintColor="#d7c7aa"
          thumbTintColor="#b6782e"
          onSlidingComplete={index => {
            const nextStop = stops[Math.round(index)] || stops[0];
            onChange(Number(nextStop?.value) || 0);
          }}
        />

        <View style={styles.sliderLegend}>
          <Text variant="bodySmall" style={styles.sliderLegendText}>
            {question.lowLabel || stops[0]?.label || 'Low'}
          </Text>
          <Text variant="bodySmall" style={styles.sliderLegendText}>
            {question.highLabel || stops[stops.length - 1]?.label || 'High'}
          </Text>
        </View>
      </View>
    );
  }

  if (question.uiVariant === 'sentiment') {
    return (
      <View style={styles.sentimentList}>
        {stops.map((stop, index) => {
          const selected = selectedValue === stop.value;
          const visual = getSentimentVisual(index);

          return (
            <TouchableOpacity
              key={stop.id}
              activeOpacity={0.9}
              onPress={() => onChange(stop.value)}
              style={[styles.sentimentRow, selected ? styles.sentimentRowSelected : null]}
            >
              <View style={styles.sentimentLead}>
                <AppIcon name={visual.icon} size={28} color={selected ? '#1d3557' : visual.color} />
                <Text variant="bodyMedium" style={[styles.sentimentLabel, selected ? styles.sentimentLabelSelected : null]}>
                  {stop.label}
                </Text>
              </View>
              <View style={[styles.sentimentMarker, selected ? styles.sentimentMarkerSelected : null]}>
                {selected ? <AppIcon name="check" size={14} color="#fffaf0" /> : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  }

  if (question.uiVariant === 'average') {
    return <AverageScale stops={stops} selectedValue={selectedValue} onChange={onChange} />;
  }

  const selectedIndex = Math.max(Number(selectedValue || 0), 0);

  return (
    <View style={styles.starPanel}>
      <View style={styles.starRow}>
        {stops.map((stop, index) => {
          const starNumber = index + 1;
          const active = selectedIndex >= starNumber;

          return (
            <TouchableOpacity
              key={stop.id}
              activeOpacity={0.9}
              onPress={() => onChange(Number(stop.value) || starNumber)}
              style={[styles.starBox, active ? styles.starBoxActive : null]}
            >
              <AppIcon
                name={active ? 'star' : 'star-outline'}
                size={24}
                color={active ? '#b6782e' : '#ab9a85'}
              />
              <Text variant="labelSmall" style={styles.starLabel}>
                {stop.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {question.lowLabel || question.highLabel ? (
        <View style={styles.sliderLegend}>
          <Text variant="bodySmall" style={styles.sliderLegendText}>
            {question.lowLabel || 'Low'}
          </Text>
          <Text variant="bodySmall" style={styles.sliderLegendText}>
            {question.highLabel || 'High'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sliderCard: {
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 10,
    backgroundColor: '#fffdf8',
    padding: 14,
    gap: 12
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sliderTitle: {
    color: '#2a2218',
    fontWeight: '800'
  },
  sliderBadge: {
    minWidth: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1d3557'
  },
  sliderBadgeText: {
    color: '#fffaf0',
    textAlign: 'center',
    fontWeight: '800'
  },
  sliderLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  sliderLegendText: {
    color: '#766650'
  },
  sentimentList: {
    gap: 8
  },
  sentimentRow: {
    borderWidth: 1,
    borderColor: '#d7c7aa',
    backgroundColor: '#fffdf8',
    borderRadius: 8,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  sentimentRowSelected: {
    borderColor: '#b6782e',
    backgroundColor: '#f7edda'
  },
  sentimentLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  sentimentLabel: {
    color: '#2a2218',
    fontWeight: '700'
  },
  sentimentLabelSelected: {
    color: '#1d3557'
  },
  sentimentMarker: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8b7861',
    backgroundColor: '#fffaf0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  sentimentMarkerSelected: {
    borderColor: '#1d3557',
    backgroundColor: '#1d3557'
  },
  scaleRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap'
  },
  scaleBox: {
    minWidth: 48,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 8,
    backgroundColor: '#fffdf8',
    alignItems: 'center',
    justifyContent: 'center'
  },
  scaleBoxActive: {
    borderColor: '#1d3557',
    backgroundColor: '#1d3557'
  },
  scaleBoxText: {
    color: '#2a2218',
    fontWeight: '800'
  },
  scaleBoxTextActive: {
    color: '#fffaf0'
  },
  starPanel: {
    gap: 10
  },
  starRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'stretch'
  },
  starBox: {
    flex: 1,
    minHeight: 76,
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 8,
    backgroundColor: '#fffdf8',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  starBoxActive: {
    borderColor: '#b6782e',
    backgroundColor: '#f7edda'
  },
  starLabel: {
    color: '#766650',
    fontWeight: '700'
  }
});
