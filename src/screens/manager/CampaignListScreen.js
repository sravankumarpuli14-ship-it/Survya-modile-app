import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppSelector } from '../../store/hooks';

export function CampaignListScreen({ navigation }) {
  const campaigns = useAppSelector(state => state.campaigns.items);

  return (
    <ScreenScaffold title="Campaigns" subtitle="Campaigns assigned to your account">
      <FlatList
        data={campaigns}
        keyExtractor={item => item.id}
        scrollEnabled={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <SectionCard title={item.name} subtitle={`${item.location} - ${item.code}`}>
            <View style={styles.row}>
              <StatusBadge status={item.status} />
              <Text variant="bodySmall" style={styles.copy}>
                Completion: {item.completionRate}% - Pending: {item.pendingResponses}
              </Text>
            </View>
            <Text variant="bodyMedium" style={styles.description}>
              {item.description}
            </Text>
            <Button mode="contained" onPress={() => navigation.getParent()?.navigate('CampaignDetails', { campaignId: item.id })}>
              Open campaign
            </Button>
          </SectionCard>
        )}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10
  },
  copy: {
    color: '#475569'
  },
  description: {
    color: '#475569'
  }
});
