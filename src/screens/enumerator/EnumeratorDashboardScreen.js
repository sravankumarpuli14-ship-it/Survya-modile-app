import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from 'react-native-paper';

import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { surveyService } from '../../services/surveyService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';

function resolveWaveInfo(rawCampaign, campaignIsPublic = false) {
  const waves = rawCampaign?.assigned_waves;

  const isPublic = campaignIsPublic;

  if (!Array.isArray(waves) || waves.length === 0) {
    return { hasWaves: false, wave: null, hasContactList: false, isPublic };
  }

  const waveWithContacts = waves.find(
    w => typeof w.contact_list_id === 'number' && w.contact_list_id > 0
  );

  return {
    hasWaves: true,
    wave: waveWithContacts ?? waves[0],
    hasContactList: !isPublic && !!waveWithContacts,
    isPublic,
  };
}

export function EnumeratorDashboardScreen({ navigation }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.auth.session?.user);
  const campaigns = useAppSelector(state => state.campaigns.items);
  const pendingSyncCount = useAppSelector(state => state.survey.pendingSyncCount);
  const [draftCampaignIds, setDraftCampaignIds] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // ✅ Derived from campaigns directly — no useState needed
  const completedCount = useMemo(
    () => campaigns.filter(
      (c) => c.status === 'COMPLETED' || c.raw?.status === 'C'
    ).length,
    [campaigns]
  );

  const loadData = useCallback(async () => {
    const drafts = await surveyService.getAllDrafts();
    setDraftCampaignIds(drafts.map(item => item.campaignId));
    dispatch(refreshPendingSyncCount());
  }, [dispatch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const metrics = useMemo(
    () => ({
      assigned: campaigns.length,
      drafts: draftCampaignIds.length,
      total_pending_campaigns: pendingSyncCount,
      total_completed_campaigns: completedCount,
    }),
    [campaigns.length, draftCampaignIds.length, pendingSyncCount, completedCount]
  );

  const handleCampaignPress = useCallback(
    (item) => {
      const raw = item.raw ?? {};
      const { hasWaves, wave, hasContactList } = resolveWaveInfo(raw, item.isPublicSurvey ?? false);

      navigation.getParent()?.navigate('CampaignDetailsScreens', {
        campaignId:     item.id,
        hasContactList: hasWaves && hasContactList,
        waveId:         wave?.id_campaign_wave ?? null,
        waveCampaignId: wave?.id_campaign      ?? item.id,
        waveName:       wave?.wave_name        ?? item.name,
      });
    },
    [navigation]
  );

  return (
    <ScreenScaffold
      title={`Hello, ${user?.name ?? 'Enumerator'}`}
      subtitle="Assigned campaigns and sync status"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      <View style={styles.metricRow}>
        <MetricCard label="Assigned Campaigns" value={metrics.assigned} />
        <MetricCard label="Completed Campaigns" value={metrics.completed} />
        <MetricCard label="Draft Surveys" value={metrics.drafts} />
        <MetricCard label="Pending Sync" value={metrics.pendingSync} />
      </View>

      <SectionCard
        title="Assigned Campaigns"
        subtitle="Tap a campaign to view details and start survey"
      >
        <FlatList
          data={campaigns}
          keyExtractor={item => item.id}
          scrollEnabled={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => {
            const hasDraft = draftCampaignIds.includes(item.id);
            const { hasWaves, hasContactList } = resolveWaveInfo(item.raw ?? {}, item.isPublicSurvey ?? false);
            const showContactBadge = hasWaves && hasContactList;

            return (
              <TouchableOpacity
                style={styles.assignmentRow}
                activeOpacity={0.75}
                onPress={() => handleCampaignPress(item)}
              >
                <View style={styles.assignmentTitleRow}>
                  <Text variant="titleMedium" style={styles.assignmentTitle}>
                    {item.name}
                  </Text>
                  <StatusBadge status={item.status} />
                </View>

                {(item.startDate || item.endDate) && (
                  <Text style={styles.campaignDateText}>
                    {[item.startDate, item.endDate].filter(Boolean).join(' - ')}
                  </Text>
                )}

                <View style={styles.assignmentFooter}>
                  <Text variant="bodySmall" style={styles.assignmentMeta}>
                    {item.location} · {item.pendingResponses} pending
                  </Text>

                  <View style={styles.badgeRow}>
                    {hasDraft && (
                      <Text variant="labelSmall" style={styles.draftBadge}>
                        Draft saved
                      </Text>
                    )}
                    {showContactBadge && (
                      <Text variant="labelSmall" style={styles.contactBadge}>
                        Contact List
                      </Text>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  separator: {
    height: 12,
  },
  assignmentRow: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 10,
    backgroundColor: '#fffdf8',
    padding: 14,
  },
  assignmentTitle: {
    flex: 1,
    color: '#2a2218',
    fontWeight: '800',
  },
  assignmentMeta: {
    color: '#72614d',
  },
  assignmentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    justifyContent: 'space-between',
  },
  assignmentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  draftBadge: {
    color: '#c2822f',
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  contactBadge: {
    color: '#1d5c3a',
    fontWeight: '700',
    letterSpacing: 0.4,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  campaignDateText: {
    fontSize: 11,
    color: '#72614d',
    marginTop: 2,
    marginBottom: 2,
  },
});