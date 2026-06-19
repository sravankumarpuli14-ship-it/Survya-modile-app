import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { LoadingState } from '../../components/LoadingState';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { reportService } from '../../services/reportService';
import { useAppDispatch } from '../../store/hooks';
import { syncResponseNotifications } from '../../store/slices/notificationsSlice';

export function ReviewResponsesScreen() {
  const dispatch = useAppDispatch();
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadResponses = async () => {
    setLoading(true);
    try {
      const data = await reportService.getReviewResponses();
      setResponses(data);
      dispatch(syncResponseNotifications(data));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadResponses();
  }, []);

  const updateStatus = async (responseId, status) => {
    try {
      await reportService.updateReviewResponse(responseId, status);
      await loadResponses();
    } catch (error) {
      Alert.alert('Unable to update review', error instanceof Error ? error.message : 'Unknown error');
    }
  };

  if (loading) {
    return <LoadingState label="Loading review queue..." />;
  }

  return (
    <ScreenScaffold title="Review Responses" subtitle="Approve or reject live field responses">
      {responses.map(item => (
        <SectionCard key={item.id} title={item.respondentName} subtitle={`${item.campaignName} - ${item.enumeratorName}`}>
          <View style={styles.metaRow}>
            <StatusBadge status={item.status} />
            <Text variant="bodySmall" style={styles.copy}>
              Submitted {new Date(item.submittedAt).toLocaleString()} - Score {item.score}
            </Text>
          </View>
          <View style={styles.actions}>
            <Button mode="contained-tonal" onPress={() => void updateStatus(item.id, 'APPROVED')}>
              Approve
            </Button>
            <Button mode="outlined" onPress={() => void updateStatus(item.id, 'REJECTED')}>
              Reject
            </Button>
          </View>
        </SectionCard>
      ))}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  metaRow: {
    gap: 8
  },
  copy: {
    color: '#6b7280'
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  }
});
