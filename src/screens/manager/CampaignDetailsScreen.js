import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { LoadingState } from '../../components/LoadingState';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { campaignService } from '../../services/campaignService';
import { reportService } from '../../services/reportService';

export function CampaignDetailsScreen({ route, navigation }) {
  const [campaign, setCampaign] = useState();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [campaignItem, logItems] = await Promise.all([
          campaignService.getCampaignById(route.params.campaignId),
          reportService.getLogs()
        ]);
        setCampaign(campaignItem);
        setLogs(logItems.filter(item => item.campaignId === route.params.campaignId));
      } catch (error) {
        Alert.alert('Unable to load campaign', error instanceof Error ? error.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [route.params.campaignId]);

  if (loading) {
    return <LoadingState label="Loading campaign details..." />;
  }

  if (!campaign) {
    return (
      <ScreenScaffold title="Campaign Details">
        <SectionCard title="Campaign not found">
          <Button onPress={() => navigation.goBack()}>Back</Button>
        </SectionCard>
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold
      title={campaign.name}
      subtitle={`${campaign.code} - ${campaign.location}`}
      action={
        <Button   compact
  icon="arrow-left"
  onPress={() => navigation.goBack()}
>
        </Button>
      }
    >
      <SectionCard title="Overview" right={<StatusBadge status={campaign.status} />}>
        <Text variant="bodyMedium" style={styles.copy}>
          {campaign.description}
        </Text>
        <View style={styles.metricList}>
          <Text variant="bodyMedium">Completed: {campaign.completedResponses}</Text>
          <Text variant="bodyMedium">Pending: {campaign.pendingResponses}</Text>
          <Text variant="bodyMedium">Enumerators: {campaign.assignedEnumeratorCount}</Text>
        </View>
      </SectionCard>

      <SectionCard title="Recent Logs" subtitle="Activity and submission trail">
        <View style={styles.logList}>
          {logs.map(item => (
            <View key={item.id} style={styles.logItem}>
              <Text variant="titleSmall" style={styles.logActor}>
                {item.actorName}
              </Text>
              <Text variant="bodySmall" style={styles.copy}>
                {item.message}
              </Text>
              <Text variant="labelSmall" style={styles.timestamp}>
                {new Date(item.createdAt).toLocaleString()}
              </Text>
            </View>
          ))}
        </View>
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  copy: {
    color: '#475569'
  },
  metricList: {
    gap: 8
  },
  logList: {
    gap: 12
  },
  logItem: {
    gap: 4,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d6deee'
  },
  logActor: {
    color: '#10213a',
    fontWeight: '700'
  },
  timestamp: {
    color: '#6b7280'
  }
});
