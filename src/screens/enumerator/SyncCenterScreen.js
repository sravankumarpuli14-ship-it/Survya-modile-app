import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { offlineQueueService } from '../../services/offlineQueue';
import { surveyService } from '../../services/surveyService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';
import { campaignService } from '../../services/campaignService';

export function SyncCenterScreen() {
  const dispatch = useAppDispatch();
  const pendingSyncCount = useAppSelector(state => state.survey.pendingSyncCount);
  const [drafts, setDrafts] = useState([]);
  const [queueItems, setQueueItems] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const [campaigns, setCampaigns] = useState([]);

  const loadSnapshot = useCallback(async () => {
    const [draftItems, queue, campaignList] = await Promise.all([
      surveyService.getAllDrafts(),
      offlineQueueService.list(),
      campaignService.getCampaigns(),
    ]);
    setDrafts(draftItems);
    setQueueItems(queue);
    setCampaigns(campaignList);
    await dispatch(refreshPendingSyncCount());
  }, [dispatch]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const result = await surveyService.syncPendingResponses();
      setMessage(
        result.failed
          ? `${result.synced} synced, ${result.failed} still pending.`
          : result.synced
            ? `${result.synced} response(s) synced successfully.`
            : 'No pending responses to sync right now.'
      );
      await loadSnapshot();
    } catch (error) {
      Alert.alert('Sync failed', error instanceof Error ? error.message : 'Unable to sync queued responses.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <ScreenScaffold title="Sync Center" subtitle="Drafts and queued response uploads">
      <View style={styles.metricRow}>
        <MetricCard label="Queued Responses" value={pendingSyncCount} />
        <MetricCard label="Draft Surveys" value={drafts.length} />
        <MetricCard label="Ready to Send" value={queueItems.filter(item => item.syncStatus !== 'synced').length} />
      </View>

      {queueItems.length > 0 && (
        <SectionCard title="Sync Actions" subtitle="Send stored responses when connectivity is available">
          <View style={styles.actions}>
            <Button mode="contained" onPress={() => void handleSync()} loading={syncing} disabled={syncing}>
              Sync Now
            </Button>
            <Button mode="outlined" onPress={() => void loadSnapshot()} disabled={syncing}>
              Refresh
            </Button>
          </View>
          {message ? (
            <Text variant="bodySmall" style={styles.message}>
              {message}
            </Text>
          ) : null}
        </SectionCard>
      )}

      <SectionCard title="Queued Items" subtitle="Responses waiting to be uploaded to the API">
        {queueItems.length ? (
          <View style={styles.queueList}>
            {queueItems.map(item => (
              <View key={item.id} style={styles.queueItem}>
                <Text variant="titleSmall" style={styles.queueTitle}>
                  {campaigns.find(c => String(c.id) === String(item.campaignId))?.name
                    || item.campaignName
                    || `Campaign ${item.campaignId}`}
                </Text>
                <Text variant="bodySmall" style={styles.queueMeta}>
                  Captured {new Date(item.capturedAt).toLocaleString()}
                </Text>
                <Text variant="bodySmall" style={styles.queueMeta}>
                  Status: {item.syncStatus}
                </Text>
                {item.lastError ? (
                  <Text variant="bodySmall" style={styles.queueError}>
                    {item.lastError}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodyMedium" style={styles.queueMeta}>
            No queued responses right now.
          </Text>
        )}
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  message: {
    color: '#5f6c7b'
  },
  queueList: {
    gap: 10
  },
  queueItem: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e9f1',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    padding: 12
  },
  queueTitle: {
    color: '#142033',
    fontWeight: '800'
  },
  queueMeta: {
    color: '#637284'
  },
  queueError: {
    color: '#c04c35'
  }
});