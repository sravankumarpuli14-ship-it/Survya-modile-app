import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { reportService } from '../../services/reportService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { syncResponseNotifications } from '../../store/slices/notificationsSlice';

export function SupervisorDashboardScreen({ navigation }) {
  const dispatch = useAppDispatch();
  const campaigns = useAppSelector(state => state.campaigns.items);
  const [responses, setResponses] = useState([]);

  useEffect(() => {
    void reportService.getReviewResponses().then(items => {
      setResponses(items);
      dispatch(syncResponseNotifications(items));
    });
  }, [dispatch]);

  const metrics = useMemo(
    () => ({
      campaigns: campaigns.length,
      pendingReviews: responses.filter(item => item.status === 'PENDING').length,
      approved: responses.filter(item => item.status === 'APPROVED').length
    }),
    [campaigns.length, responses]
  );

  return (
    <ScreenScaffold title="Supervisor Dashboard" subtitle="Review queue and field activity">
      <View style={styles.metricRow}>
        <MetricCard label="Campaigns" value={metrics.campaigns} />
        <MetricCard label="Pending Reviews" value={metrics.pendingReviews} />
        <MetricCard label="Approved" value={metrics.approved} />
      </View>

      <SectionCard
        title="Enumerator Oversight"
        subtitle="Track field submissions and quality checks"
        right={
          <Button compact onPress={() => navigation.navigate('ReviewResponses')}>
            Review queue
          </Button>
        }
      >
        {campaigns.map(item => (
          <View key={item.id} style={styles.campaignRow}>
            <Text variant="titleSmall" style={styles.campaignTitle}>
              {item.name}
            </Text>
            <Text variant="bodySmall" style={styles.copy}>
              {item.assignedEnumeratorCount} enumerators - {item.completedResponses} completed
            </Text>
          </View>
        ))}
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
  campaignRow: {
    gap: 4,
    borderWidth: 1,
    borderColor: '#e2e9f1',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    padding: 12
  },
  campaignTitle: {
    color: '#142033',
    fontWeight: '800'
  },
  copy: {
    color: '#637284'
  }
});
