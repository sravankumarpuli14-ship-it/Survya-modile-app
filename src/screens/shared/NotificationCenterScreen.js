import React, { useState } from 'react';
import { Alert, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { AppIcon } from '../../components/AppIcon';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { offlineQueueService } from '../../services/offlineQueue';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  dismissNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../store/slices/notificationsSlice';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';

function getNotificationIcon(kind) {
  switch (kind) {
    case 'campaign_assigned':
      return 'bullhorn-outline';
    case 'response_available':
      return 'clipboard-text-clock-outline';
    case 'local_capture':
      return 'cloud-upload-outline';
    case 'sync_ready':
      return 'wifi-arrow-up-down';
    default:
      return 'bell-outline';
  }
}

function formatTimestamp(value) {
  const date = new Date(value);
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function navigateToNotificationRoute(navigation, route) {
  if (!route) return;
  if (route.root) {
    navigation.navigate(
      route.root,
      route.screen ? { screen: route.screen, params: route.params } : route.params
    );
    return;
  }
  if (route.screen) {
    navigation.navigate(route.screen, route.params);
  }
}

/** "Push" button shown on sync_ready notifications */
function PushButton({ item, onDone }) {
  const [pushing, setPushing] = useState(false);

  const handlePush = async () => {
    setPushing(true);
    try {
      const result = await offlineQueueService.sync();
      if (result.failed) {
        Alert.alert(
          'Partial sync',
          `${result.synced} uploaded, ${result.failed} still pending.`
        );
      } else if (result.synced) {
        Alert.alert('Success', `${result.synced} response(s) pushed to the server.`);
      } else {
        Alert.alert('Nothing to sync', 'All responses are already uploaded.');
      }
      onDone(item.id);
    } catch (err) {
      Alert.alert('Push failed', err instanceof Error ? err.message : 'Unable to push data.');
    } finally {
      setPushing(false);
    }
  };

  return (
    <Button
      mode="contained"
      compact
      icon="cloud-upload-outline"
      loading={pushing}
      disabled={pushing}
      onPress={handlePush}
      style={styles.pushButton}
      labelStyle={styles.pushButtonLabel}
    >
      {pushing ? 'Pushing…' : 'Push'}
    </Button>
  );
}

export function NotificationCenterScreen({ navigation }) {
  const dispatch = useAppDispatch();
  const items = useAppSelector(state => state.notifications.items);
  const unreadCount = useAppSelector(state => state.notifications.unreadCount);
  const handlePushDone = async notificationId => {
    dispatch(dismissNotification(notificationId));
    await dispatch(refreshPendingSyncCount());
  };

  return (
    <ScreenScaffold
      title="Notifications"
      subtitle={unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
      action={
        unreadCount ? (
          <Button compact mode="text" icon="check-all" onPress={() => dispatch(markAllNotificationsRead())}>
            Mark all read
          </Button>
        ) : null
      }
      bottomInsetMode="screen"
    >
      <SectionCard title="Inbox" subtitle="Campaign, result, and capture updates inside the app">
        {items.length ? (
          <FlatList
            data={items}
            keyExtractor={item => item.id}
            scrollEnabled={false}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => {
                  dispatch(markNotificationRead(item.id));
                  navigateToNotificationRoute(navigation, item.route);
                }}
                style={[styles.itemCard, !item.read ? styles.itemCardUnread : null]}
              >
                <View style={styles.iconWrap}>
                  <AppIcon
                    name={getNotificationIcon(item.kind)}
                    size={20}
                    color={!item.read ? '#163c74' : '#66778a'}
                  />
                </View>
                <View style={styles.itemCopy}>
                  <View style={styles.itemHeader}>
                    <Text variant="titleSmall" style={styles.itemTitle}>
                      {item.title}
                    </Text>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text variant="bodySmall" style={styles.itemMessage}>
                    {item.message}
                  </Text>
                  <Text variant="labelSmall" style={styles.itemTime}>
                    {formatTimestamp(item.createdAt)}
                  </Text>

                  {/* "Push" action — only on sync_ready notifications */}
                  {item.kind === 'sync_ready' && item.canPush ? (
                    <View style={styles.pushRow}>
                      <PushButton item={item} onDone={handlePushDone} />
                    </View>
                  ) : null}
                </View>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => dispatch(dismissNotification(item.id))}
                  style={styles.dismissButton}
                >
                  <AppIcon name="close" size={18} color="#7a8797" />
                </TouchableOpacity>
              </TouchableOpacity>
            )}
          />
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <AppIcon name="bell-check-outline" size={26} color="#163c74" />
            </View>
            <Text variant="titleSmall" style={styles.emptyTitle}>
              No notifications yet
            </Text>
            <Text variant="bodySmall" style={styles.emptyCopy}>
              New campaigns, review items, and local survey saves will show up here.
            </Text>
          </View>
        )}
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  itemCard: {
    borderWidth: 1,
    borderColor: '#dbe4ee',
    borderRadius: 16,
    backgroundColor: '#f9fbfe',
    padding: 12,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  itemCardUnread: {
    borderColor: '#bed3ea',
    backgroundColor: '#eef5fb',
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dbe4ee',
  },
  itemCopy: {
    flex: 1,
    gap: 4,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemTitle: {
    color: '#142033',
    fontWeight: '800',
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#d9793b',
  },
  itemMessage: {
    color: '#526172',
    lineHeight: 18,
  },
  itemTime: {
    color: '#7a8797',
    fontWeight: '700',
  },
  pushRow: {
    marginTop: 6,
    flexDirection: 'row',
  },
  pushButton: {
    borderRadius: 8,
    backgroundColor: '#163c74',
  },
  pushButtonLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  dismissButton: {
    padding: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 18,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef5fb',
  },
  emptyTitle: {
    color: '#142033',
    fontWeight: '800',
  },
  emptyCopy: {
    color: '#6a7889',
    textAlign: 'center',
  },
});
