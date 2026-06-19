import React, { useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppSelector } from '../../store/hooks';

export function ManagerDashboardScreen({ navigation }) {
  const user = useAppSelector(state => state.auth.session?.user);
  const campaigns = useAppSelector(state => state.campaigns.items);

  const metrics = useMemo(() => {
    const completed = campaigns.reduce((sum, item) => sum + item.completedResponses, 0);
    const pending = campaigns.reduce((sum, item) => sum + item.pendingResponses, 0);
    const active = campaigns.filter(item => item.status === 'IN_PROGRESS').length;
    return { completed, pending, active };
  }, [campaigns]);

  return (
    <ScreenScaffold title={`Welcome, ${user?.name ?? 'Manager'}`} subtitle="Campaign progress at a glance">
      <View style={styles.metricRow}>
        <MetricCard label="Completed Responses" value={metrics.completed} />
        <MetricCard label="Pending Responses" value={metrics.pending} />
        <MetricCard label="Active Campaigns" value={metrics.active} />
      </View>

      <SectionCard
        title="Assigned Campaigns"
        subtitle="Quick monitor of live and upcoming campaigns"
        right={
          <Button compact onPress={() => navigation.navigate('CampaignList')}>
            View all
          </Button>
        }
      >
        <FlatList
          data={campaigns.slice(0, 3)}
          keyExtractor={item => item.id}
          scrollEnabled={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowCopy}>
                <Text variant="titleMedium" style={styles.rowTitle}>
                  {item.name}
                </Text>
                <Text variant="bodySmall" style={styles.rowMeta}>
                  {item.location} - {item.completedResponses} completed
                </Text>
              </View>
              <StatusBadge status={item.status} />
            </View>
          )}
        />
      </SectionCard>

      <SectionCard title="Manager Actions" subtitle="Jump into campaign details, reports, or audit logs">
        <View style={styles.actionRow}>
          <Button mode="contained-tonal" onPress={() => navigation.navigate('CampaignList')}>
            Campaigns
          </Button>
          <Button mode="contained-tonal" onPress={() => navigation.navigate('Reports')}>
            Reports
          </Button>
          <Button mode="contained-tonal" onPress={() => navigation.navigate('Logs')}>
            Logs
          </Button>
        </View>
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
  separator: {
    height: 10
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e9f1',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    padding: 12
  },
  rowCopy: {
    flex: 1,
    gap: 4
  },
  rowTitle: {
    color: '#142033',
    fontWeight: '800'
  },
  rowMeta: {
    color: '#637284'
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  }
});
