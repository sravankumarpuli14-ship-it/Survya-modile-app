import { apiClient, getApiErrorMessage, unwrapApiData, unwrapApiCollection, unwrapApiObject, setApiToken } from './apiClient';
import { normalizeUserProfile } from './liveApiMappers';
import { getItem, getJson, removeItem, setItem, setJson, storageKeys } from './storage';

function extractToken(payload) {
  const data = unwrapApiData(payload);
  return (
    data?.access ??
    data?.token ??
    data?.access_token ??
    data?.accessToken ??
    data?.jwt ??
    data?.api_token
  );
}


async function fetchUserProfile(loginId) {
  const response = await apiClient.get(`/sec-user-master/${encodeURIComponent(loginId)}/`);
  return unwrapApiObject(response.data, ['user', 'profile', 'account', 'data']);
}

async function fetchUserRoles(loginId) {
  const response = await apiClient.get(`/mst-user-x-roles/fetch-by-login-id/${encodeURIComponent(loginId)}/`);
  return unwrapApiCollection(response.data, ['data', 'roles', 'results']);
}

export const authService = {
  async login(credentials) {
    try {
      const loginId = String(credentials.username ?? credentials.txt_login_id ?? '').trim();
      const password = String(credentials.password ?? '');

      const response = await apiClient.post('/login/', {
        txt_login_id: loginId,
        password
      });

      const token = extractToken(response.data.data.tokens);

      if (!token) {
        throw new Error('Login response did not include an access token.');
      }

      await Promise.all([setItem(storageKeys.authToken, token), setItem(storageKeys.authLoginId, loginId)]);
      setApiToken(token);

      const [profile, roles] = await Promise.all([fetchUserProfile(loginId), fetchUserRoles(loginId)]);
      const responseUser = unwrapApiObject(response.data, ['user', 'profile', 'account']);
      const user = normalizeUserProfile({ ...profile, ...responseUser, txt_login_id: loginId }, roles);

      if (!user) {
        throw new Error('User profile was missing from the API response.');
      }

      await setJson(storageKeys.authUser, user);

      return { token, user };
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to sign in with the live API.'));
    }
  },

  async getCurrentUser(token, loginId) {
    setApiToken(token);

    try {
      const resolvedLoginId = loginId || (await getItem(storageKeys.authLoginId));
      if (!resolvedLoginId) {
        throw new Error('The stored session is missing the login ID.');
      }

      const [profile, roles] = await Promise.all([fetchUserProfile(resolvedLoginId), fetchUserRoles(resolvedLoginId)]);
      const user = normalizeUserProfile(profile, roles);

      if (!user) {
        throw new Error('User profile was missing from the API response.');
      }

      await setJson(storageKeys.authUser, user);
      return user;
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load the current user profile.'));
    }
  },

  async restoreSession() {
    const [token, loginId, cachedUser] = await Promise.all([
      getItem(storageKeys.authToken),
      getItem(storageKeys.authLoginId),
      getJson(storageKeys.authUser, null)
    ]);

    if (!token) {
      return null;
    }

    try {
      const user = await this.getCurrentUser(token, loginId);
      return { token, user };
    } catch (error) {
      if (cachedUser && !(error instanceof Error && /401|403/.test(error.message))) {
        return { token, user: cachedUser };
      }

      await this.logout();
      return null;
    }
  },
async updateProfile(loginId, data) {
  try {
    const response = await apiClient.put(`/sec-user-master/${encodeURIComponent(loginId)}/`, data);
    const freshProfile = await fetchUserProfile(loginId);
    const roles = await fetchUserRoles(loginId);
    const user = normalizeUserProfile({ ...freshProfile, txt_login_id: loginId }, roles);
    await setJson(storageKeys.authUser, user);
    return user;
  } catch (error) {
    throw new Error(getApiErrorMessage(error, 'Unable to update profile.'));
  }
},
  async logout() {
    try {
      await apiClient.post('/logout/').catch(() => null);
    } catch {
      // Ignore logout API failures so local sign-out can still complete.
    }

    await Promise.all([
      removeItem(storageKeys.authToken),
      removeItem(storageKeys.authLoginId),
      removeItem(storageKeys.authUser)
    ]);
    setApiToken(null);
  }
  
};
