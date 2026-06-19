import { configureStore } from '@reduxjs/toolkit';

import { setJson, storageKeys } from '../services/storage';
import authReducer from './slices/authSlice';
import campaignsReducer from './slices/campaignSlice';
import notificationsReducer from './slices/notificationsSlice';
import surveyReducer from './slices/surveySlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    campaigns: campaignsReducer,
    notifications: notificationsReducer,
    survey: surveyReducer
  },
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware({
      serializableCheck: false
    })
});

let lastPersistedNotifications = '';

store.subscribe(() => {
  const notificationState = store.getState().notifications;

  if (!notificationState?.hydrated) {
    return;
  }

  const serializedState = JSON.stringify({
    items: notificationState.items,
    campaignSnapshot: notificationState.campaignSnapshot,
    responseSnapshot: notificationState.responseSnapshot
  });

  if (serializedState === lastPersistedNotifications) {
    return;
  }

  lastPersistedNotifications = serializedState;

  void Promise.all([
    setJson(storageKeys.notifications, notificationState.items),
    setJson(storageKeys.notificationCampaignSnapshot, notificationState.campaignSnapshot),
    setJson(storageKeys.notificationResponseSnapshot, notificationState.responseSnapshot)
  ]);
});
