import AsyncStorage from '@react-native-async-storage/async-storage';

export const storageKeys = {
  authToken: 'survey.auth.token',
  authLoginId: 'survey.auth.loginId',
  authUser: 'survey.auth.user',
  surveyDrafts: 'survey.drafts',
  pendingResponses: 'survey.pending.responses',
  notifications: 'survey.notifications.items',
  notificationCampaignSnapshot: 'survey.notifications.campaignSnapshot',
  notificationResponseSnapshot: 'survey.notifications.responseSnapshot'
};

export async function getItem(key) {
  return AsyncStorage.getItem(key);
}

export async function setItem(key, value) {
  await AsyncStorage.setItem(key, value);
}

export async function removeItem(key) {
  await AsyncStorage.removeItem(key);
}

export async function getJson(key, fallback) {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function setJson(key, value) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}
