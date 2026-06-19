import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { campaignService } from '../../services/campaignService';
import { reportService } from '../../services/reportService';
import { getJson, storageKeys } from '../../services/storage';
import { signOut } from './authSlice';

const MAX_NOTIFICATIONS = 80;

const initialState = {
  items: [],
  unreadCount: 0,
  campaignSnapshot: [],
  responseSnapshot: [],
  hydrated: false,
  status: 'idle'
};

function normalizeSnapshot(snapshot) {
  if (!Array.isArray(snapshot)) {
    return [];
  }

  return snapshot.map(item => String(item)).filter(Boolean);
}

function normalizeItem(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  return {
    id: String(item.id),
    kind: String(item.kind || 'general'),
    entityId: item.entityId ? String(item.entityId) : null,
    title: String(item.title || 'Notification'),
    message: String(item.message || ''),
    createdAt: item.createdAt || new Date().toISOString(),
    read: Boolean(item.read),
    route: item.route && typeof item.route === 'object' ? item.route : null
  };
}

function buildNotification(payload) {
  return normalizeItem({
    read: false,
    createdAt: new Date().toISOString(),
    ...payload
  });
}

function sortNotifications(items) {
  return [...items].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );
}

function mergeNotificationItems(existingItems, nextItems) {
  const normalizedExisting = existingItems.map(normalizeItem).filter(Boolean);
  const normalizedIncoming = nextItems.map(normalizeItem).filter(Boolean);
  const knownIds = new Set(normalizedExisting.map(item => item.id));
  const merged = [
    ...normalizedIncoming.filter(item => !knownIds.has(item.id)),
    ...normalizedExisting
  ];

  return sortNotifications(merged).slice(0, MAX_NOTIFICATIONS);
}

function getUnreadCount(items) {
  return items.filter(item => !item.read).length;
}

function buildCampaignRoute(role) {
  switch (role) {
    case 'MANAGER':
      return { root: 'ManagerTabs', screen: 'CampaignList' };
    case 'SUPERVISOR':
      return { root: 'SupervisorTabs', screen: 'SupervisorDashboard' };
    default:
      return { root: 'EnumeratorTabs', screen: 'EnumeratorDashboard' };
  }
}

function buildResponseRoute(role) {
  if (role === 'SUPERVISOR') {
    return { root: 'SupervisorTabs', screen: 'ReviewResponses' };
  }

  return { root: 'ManagerTabs', screen: 'Reports' };
}

function buildCampaignNotification(role, campaign) {
  return buildNotification({
    id: `campaign:${campaign.id}`,
    kind: 'campaign_assigned',
    entityId: campaign.id,
    title: 'New campaign assigned',
    message: `${campaign.name} is now available in your app.`,
    route: buildCampaignRoute(role)
  });
}

function buildResponseNotification(role, response) {
  return buildNotification({
    id: `response:${response.id}`,
    kind: 'response_available',
    entityId: response.id,
    title: 'New campaign result captured',
    message: `${response.respondentName || 'A respondent'} submitted a result for ${response.campaignName || 'a campaign'}.`,
    route: buildResponseRoute(role)
  });
}

export const hydrateNotifications = createAsyncThunk('notifications/hydrate', async () => {
  const [items, campaignSnapshot, responseSnapshot] = await Promise.all([
    getJson(storageKeys.notifications, []),
    getJson(storageKeys.notificationCampaignSnapshot, []),
    getJson(storageKeys.notificationResponseSnapshot, [])
  ]);

  return {
    items: Array.isArray(items) ? items.map(normalizeItem).filter(Boolean) : [],
    campaignSnapshot: normalizeSnapshot(campaignSnapshot),
    responseSnapshot: normalizeSnapshot(responseSnapshot)
  };
});

export const syncCampaignNotifications = createAsyncThunk(
  'notifications/syncCampaigns',
  async (campaignsArg, { getState }) => {
    const campaigns = Array.isArray(campaignsArg) ? campaignsArg : await campaignService.getCampaigns();
    const role = getState().auth.session?.user?.role || 'ENUMERATOR';
    const previousSnapshot = normalizeSnapshot(getState().notifications.campaignSnapshot);
    const nextSnapshot = normalizeSnapshot(campaigns.map(item => item.id));
    const knownCampaignIds = new Set(previousSnapshot);
    const items =
      previousSnapshot.length > 0
        ? campaigns
            .filter(item => !knownCampaignIds.has(String(item.id)))
            .map(item => buildCampaignNotification(role, item))
        : [];

    return {
      items,
      snapshot: nextSnapshot
    };
  }
);

export const syncResponseNotifications = createAsyncThunk(
  'notifications/syncResponses',
  async (responsesArg, { getState }) => {
    const role = getState().auth.session?.user?.role;
    if (!['MANAGER', 'SUPERVISOR'].includes(role)) {
      return {
        items: [],
        snapshot: normalizeSnapshot(getState().notifications.responseSnapshot)
      };
    }

    const responses = Array.isArray(responsesArg) ? responsesArg : await reportService.getReviewResponses();
    const previousSnapshot = normalizeSnapshot(getState().notifications.responseSnapshot);
    const nextSnapshot = normalizeSnapshot(responses.map(item => item.id));
    const knownResponseIds = new Set(previousSnapshot);
    const items =
      previousSnapshot.length > 0
        ? responses
            .filter(item => !knownResponseIds.has(String(item.id)))
            .map(item => buildResponseNotification(role, item))
        : [];

    return {
      items,
      snapshot: nextSnapshot
    };
  }
);

export const pushLocalCaptureNotification = createAsyncThunk(
  'notifications/pushLocalCapture',
  async packet =>
    buildNotification({
      id: `local-capture:${packet.id}`,
      kind: 'local_capture',
      entityId: packet.id,
      title: 'Survey saved for sync',
      message: `${packet.respondentName || 'A survey response'} is queued locally and ready to sync when connectivity is available.`,
      route: { root: 'EnumeratorTabs', screen: 'SyncCenter' }
    })
);


export const pushSyncReadyNotification = createAsyncThunk(
  'notifications/pushSyncReady',
  async ({ pendingCount }) =>
    buildNotification({
      id: `sync-ready:${Date.now()}`,
      kind: 'sync_ready',
      entityId: null,
      title: 'Internet connected – data ready to push',
      message: `${pendingCount} offline response${pendingCount === 1 ? '' : 's'} can now be uploaded. Tap "Push" to send now.`,
      route: { root: 'EnumeratorTabs', screen: 'SyncCenter' },
      pendingCount,
      canPush: true,
    })
);

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    markNotificationRead(state, action) {
      state.items = state.items.map(item =>
        item.id === action.payload
          ? {
              ...item,
              read: true
            }
          : item
      );
      state.unreadCount = getUnreadCount(state.items);
    },
    markAllNotificationsRead(state) {
      state.items = state.items.map(item => ({
        ...item,
        read: true
      }));
      state.unreadCount = 0;
    },
    dismissNotification(state, action) {
      state.items = state.items.filter(item => item.id !== action.payload);
      state.unreadCount = getUnreadCount(state.items);
    }
  },
  extraReducers: builder => {
    builder
      .addCase(hydrateNotifications.pending, state => {
        state.status = 'loading';
      })
      .addCase(hydrateNotifications.fulfilled, (state, action) => {
        state.items = sortNotifications(action.payload.items);
        state.campaignSnapshot = action.payload.campaignSnapshot;
        state.responseSnapshot = action.payload.responseSnapshot;
        state.unreadCount = getUnreadCount(state.items);
        state.hydrated = true;
        state.status = 'idle';
      })
      .addCase(syncCampaignNotifications.fulfilled, (state, action) => {
        state.items = mergeNotificationItems(state.items, action.payload.items);
        state.campaignSnapshot = action.payload.snapshot;
        state.unreadCount = getUnreadCount(state.items);
      })
      .addCase(syncResponseNotifications.fulfilled, (state, action) => {
        state.items = mergeNotificationItems(state.items, action.payload.items);
        state.responseSnapshot = action.payload.snapshot;
        state.unreadCount = getUnreadCount(state.items);
      })
      .addCase(pushLocalCaptureNotification.fulfilled, (state, action) => {
        state.items = mergeNotificationItems(state.items, [action.payload]);
        state.unreadCount = getUnreadCount(state.items);
      })
      .addCase(pushSyncReadyNotification.fulfilled, (state, action) => {
        state.items = mergeNotificationItems(state.items, [action.payload]);
        state.unreadCount = getUnreadCount(state.items);
      })
      .addCase(signOut.fulfilled, () => ({
        ...initialState,
        hydrated: true
      }));
  }
});

export const { markNotificationRead, markAllNotificationsRead, dismissNotification } = notificationsSlice.actions;
export default notificationsSlice.reducer;
