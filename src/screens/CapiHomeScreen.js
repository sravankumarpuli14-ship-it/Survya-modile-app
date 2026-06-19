import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { locationService } from '../services/locationService';
import { mediaCaptureService } from '../services/mediaCapture';
import { offlineQueueService } from '../services/offlineQueue';

const ASSIGNMENTS = [
  {
    id: 'enterprise-cx-001',
    name: 'Enterprise Customer Experience Tracker',
    respondentGroup: 'Retail customers',
    queuedResponses: 4
  },
  { id: 'partner-audit-001', name: 'Partner Audit', respondentGroup: 'Field partners', queuedResponses: 1 }
];

export function CapiHomeScreen() {
  const [status, setStatus] = useState('Ready for offline sync');
  const [queued, setQueued] = useState(0);

  const refreshQueue = async () => {
    const items = await offlineQueueService.list();
    setQueued(items.length);
  };

  useEffect(() => {
    void refreshQueue();
  }, []);

  const captureInterview = async () => {
    const location = await locationService.getCurrentLocation();
    await mediaCaptureService.capturePhoto();
    await offlineQueueService.enqueue({
      id: `pkt-${Date.now()}`,
      surveyId: ASSIGNMENTS[0].id,
      campaignId: 'offline-campaign',
      respondentId: 'resp-001',
      capturedAt: new Date().toISOString(),
      submittedBy: 'mobile-user',
      answers: {},
      syncStatus: 'queued'
    });
    await refreshQueue();
    setStatus(`Queued with GPS ${location}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.kicker}>Satis Survey</Text>
      <Text style={styles.title}>CAPI Home</Text>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Assignments</Text>
        {ASSIGNMENTS.map(item => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.primary}>{item.name}</Text>
            <Text style={styles.secondary}>{item.respondentGroup}</Text>
          </View>
        ))}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Offline Queue</Text>
        <Text style={styles.primary}>{queued} packet(s)</Text>
        <Text style={styles.secondary}>{status}</Text>
      </View>

      <Pressable style={styles.button} onPress={captureInterview}>
        <Text style={styles.buttonText}>Capture Interview Packet</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 16,
    backgroundColor: '#ffffff'
  },
  kicker: {
    color: '#5b6b7a',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1
  },
  title: {
    color: '#162331',
    fontSize: 28,
    fontWeight: '700'
  },
  panel: {
    borderWidth: 1,
    borderColor: '#d9e1ea',
    padding: 16,
    gap: 10,
    backgroundColor: '#ffffff'
  },
  panelTitle: {
    color: '#162331',
    fontSize: 16,
    fontWeight: '700'
  },
  row: {
    gap: 4
  },
  primary: {
    color: '#162331',
    fontSize: 15,
    fontWeight: '600'
  },
  secondary: {
    color: '#5b6b7a',
    fontSize: 13
  },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#162331',
    backgroundColor: '#162331'
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600'
  }
});
