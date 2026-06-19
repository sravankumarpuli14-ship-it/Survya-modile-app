import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { LoadingState } from '../../components/LoadingState';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { reportService } from '../../services/reportService';

export function LogsScreen() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadLogs = async () => {
      try {
        const data = await reportService.getLogs();
        setLogs(data);
      } finally {
        setLoading(false);
      }
    };

    void loadLogs();
  }, []);

  if (loading) {
    return <LoadingState label="Loading logs..." />;
  }

  return (
    <ScreenScaffold title="Logs" subtitle="Latest sign-ins and response activity">
      <SectionCard title="Recent Activity">
        {logs.length ? (
          <View style={styles.list}>
            {logs.map(item => (
              <View key={item.id} style={styles.item}>
                <Text variant="titleSmall" style={styles.title}>
                  {item.actorName} - {item.type}
                </Text>
                <Text variant="bodyMedium" style={styles.copy}>
                  {item.message}
                </Text>
                <Text variant="labelSmall" style={styles.timestamp}>
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodyMedium" style={styles.copy}>
            No logs available right now.
          </Text>
        )}
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10
  },
  item: {
    gap: 4,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d6deee'
  },
  title: {
    color: '#10213a',
    fontWeight: '700'
  },
  copy: {
    color: '#475569'
  },
  timestamp: {
    color: '#6b7280'
  }
});
