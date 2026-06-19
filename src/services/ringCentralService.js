/**
 * ringCentralService.js
 * ─────────────────────
 * Handles all RingCentral integration:
 *   • OAuth 2.0 token management (Password Flow for internal apps)
 *   • RingOut (click-to-call via the RC platform — no WebRTC needed)
 *   • Call status polling
 *   • Call log retrieval per contact
 *
 * FIX SUMMARY (4 bugs resolved):
 *   1. Now imports credentials from src/config/ringcentral.js (was ignored before)
 *   2. configure() is auto-called on import using ringCentralConfig
 *   3. btoa() replaced with a React-Native-safe base64 encoder (no Buffer/btoa)
 *   4. Fixed zero-width space (U+200B) in the RingOut URL path
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ringCentralConfig } from '../config/ringcentral';

// ─── Storage keys ────────────────────────────────────────────
const RC_KEYS = {
  accessToken:   'rc.auth.accessToken',
  refreshToken:  'rc.auth.refreshToken',
  expiresAt:     'rc.auth.expiresAt',
  extensionInfo: 'rc.auth.extensionInfo',
};

// ─── RingCentral REST base ───────────────────────────────────
// Environment is driven by ringCentralConfig.environment
const RC_BASE = ringCentralConfig.environment === 'sandbox'
  ? 'https://platform.devtest.ringcentral.com'
  : 'https://platform.ringcentral.com';

const RC_API  = `${RC_BASE}/restapi/v1.0`;
const RC_AUTH = `${RC_BASE}/restapi/oauth/token`;

// ─── Internal config (auto-seeded from ringCentralConfig) ────
//
// FIX #1 & #2: The old code had a separate hardcoded _config object that
// was never connected to src/config/ringcentral.js.  We now initialise
// directly from ringCentralConfig so credentials only need to be set once.
let _config = {
  clientId:     ringCentralConfig.clientId,
  clientSecret: ringCentralConfig.clientSecret,
  username:     ringCentralConfig.username,
  extension:    ringCentralConfig.extension,
  password:     ringCentralConfig.password,
};

/**
 * Override credentials at runtime (e.g. after reading from secure storage).
 * Call this from App.js or authService if you load credentials dynamically.
 */
export function configure(opts) {
  _config = { ..._config, ...opts };
}

// ─── FIX #3: React Native-safe base64 encoder ───────────────
//
// btoa() is not available in all React Native versions / Hermes engine.
// We use a pure-JS base64 encoder that works everywhere without any
// polyfill package dependency.
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(str) {
  // Encode a UTF-8 string to base64 without relying on btoa or Buffer.
  // Step 1: convert string to UTF-8 byte array
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  // Step 2: encode bytes to base64
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    result +=
      BASE64_CHARS[b0 >> 2] +
      BASE64_CHARS[((b0 & 3) << 4) | (b1 >> 4)] +
      (i + 1 < bytes.length ? BASE64_CHARS[((b1 & 0xf) << 2) | (b2 >> 6)] : '=') +
      (i + 2 < bytes.length ? BASE64_CHARS[b2 & 0x3f] : '=');
  }
  return result;
}

// ─── Token helpers ───────────────────────────────────────────

async function saveTokens({ access_token, refresh_token, expires_in }) {
  const expiresAt = Date.now() + (expires_in - 60) * 1000; // 1-min buffer
  await AsyncStorage.multiSet([
    [RC_KEYS.accessToken,  access_token],
    [RC_KEYS.refreshToken, refresh_token ?? ''],
    [RC_KEYS.expiresAt,    String(expiresAt)],
  ]);
}

async function getStoredTokens() {
  const pairs = await AsyncStorage.multiGet([
    RC_KEYS.accessToken,
    RC_KEYS.refreshToken,
    RC_KEYS.expiresAt,
  ]);
  return {
    accessToken:  pairs[0][1],
    refreshToken: pairs[1][1],
    expiresAt:    Number(pairs[2][1] ?? 0),
  };
}

async function clearTokens() {
  await AsyncStorage.multiRemove(Object.values(RC_KEYS));
}

// ─── Auth ────────────────────────────────────────────────────

/**
 * Authenticate with RingCentral using the Password flow.
 * Stores tokens in AsyncStorage.
 */
export async function authenticate() {
  // Validate that credentials have been filled in
  if (
    !_config.clientId     || _config.clientId     === 'YOUR_RC_CLIENT_ID' ||
    !_config.clientSecret || _config.clientSecret === 'YOUR_RC_CLIENT_SECRET' ||
    !_config.username     || _config.username     === 'YOUR_RC_USERNAME_OR_PHONE' ||
    !_config.password     || _config.password     === 'YOUR_RC_PASSWORD'
  ) {
    throw new Error(
      'RingCentral credentials are not configured. ' +
      'Please fill in your credentials in src/config/ringcentral.js'
    );
  }

  const body = new URLSearchParams({
    grant_type: 'password',
    username:   _config.username,
    extension:  _config.extension,
    password:   _config.password,
  });

  // FIX #3: use our safe toBase64() instead of btoa()
  const credentials = toBase64(`${_config.clientId}:${_config.clientSecret}`);

  const res = await fetch(RC_AUTH, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/x-www-form-urlencoded',
      'Authorization': `Basic ${credentials}`,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error_description ?? `RC auth failed: ${res.status}`);
  }

  const data = await res.json();
  await saveTokens(data);
  return data;
}

/**
 * Refresh the access token using the stored refresh token.
 */
async function refreshAccessToken(refreshToken) {
  const body = new URLSearchParams({
    grant_type:    'refresh_token',
    refresh_token: refreshToken,
  });

  // FIX #3: use our safe toBase64()
  const credentials = toBase64(`${_config.clientId}:${_config.clientSecret}`);

  const res = await fetch(RC_AUTH, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/x-www-form-urlencoded',
      'Authorization': `Basic ${credentials}`,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    await clearTokens();
    throw new Error('RC token refresh failed. Please re-authenticate.');
  }

  const data = await res.json();
  await saveTokens(data);
  return data.access_token;
}

/**
 * Returns a valid access token, refreshing if needed.
 */
export async function getAccessToken() {
  const { accessToken, refreshToken, expiresAt } = await getStoredTokens();

  if (!accessToken) {
    const data = await authenticate();
    return data.access_token;
  }

  if (Date.now() < expiresAt) {
    return accessToken; // still valid
  }

  if (refreshToken) {
    return refreshAccessToken(refreshToken);
  }

  // Fallback: re-authenticate
  const data = await authenticate();
  return data.access_token;
}

/**
 * Logout — clears stored tokens.
 */
export async function logout() {
  await clearTokens();
}

// ─── API helper ──────────────────────────────────────────────

async function rcFetch(path, options = {}) {
  const token = await getAccessToken();
  const res = await fetch(`${RC_API}${path}`, {
    ...options,
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message ?? `RC API error ${res.status}: ${path}`);
  }

  if (res.status === 204) return null;

  return res.json();
}

// ─── RingOut (click-to-call) ─────────────────────────────────

/**
 * Initiate a RingOut call.
 *
 * RingOut works like this:
 *   1. RC calls YOUR device (from number) first.
 *   2. Once you pick up, RC connects the call to the destination number.
 *
 * @param {string} toNumber   - The contact's phone number to dial
 * @param {string} fromNumber - Your RingCentral number (caller ID)
 * @param {string} [callerId] - Caller ID shown to destination (defaults to fromNumber)
 */
export async function initiateRingOut({ toNumber, fromNumber, callerId }) {
  const body = {
    from:       { phoneNumber: fromNumber },
    to:         { phoneNumber: toNumber },
    playPrompt: true,
    ...(callerId ? { callerId: { phoneNumber: callerId } } : {}),
  };

  // FIX #4: removed the invisible U+200B zero-width space that was in
  //         '/account/~​/extension/~/ring-out'  ← bug was right after first ~
  const data = await rcFetch('/account/~/extension/~/ring-out', {
    method: 'POST',
    body:   JSON.stringify(body),
  });

  return data;
}

/**
 * Get the status of a RingOut call.
 */
export async function getRingOutStatus(ringOutId) {
  return rcFetch(`/account/~/extension/~/ring-out/${ringOutId}`);
}

/**
 * Cancel an in-progress RingOut call.
 */
export async function cancelRingOut(ringOutId) {
  return rcFetch(`/account/~/extension/~/ring-out/${ringOutId}`, {
    method: 'DELETE',
  });
}

// ─── Call Logs ───────────────────────────────────────────────

/**
 * Fetch recent call logs for the current extension.
 */
export async function getCallLogs(params = {}) {
  const query = new URLSearchParams({
    perPage: '20',
    type:    'Voice',
    view:    'Simple',
    ...params,
  }).toString();

  return rcFetch(`/account/~/extension/~/call-log?${query}`);
}

/**
 * Fetch call logs filtered by a specific phone number.
 */
export async function getCallLogsByNumber(phoneNumber) {
  const normalized = phoneNumber.replace(/[^\d+]/g, '');
  const data = await getCallLogs({ phoneNumber: normalized, perPage: '10' });
  return data?.records ?? [];
}

// ─── Extension info ──────────────────────────────────────────

/**
 * Get current extension details (phone numbers, name, etc.)
 */
export async function getExtensionInfo() {
  const cached = await AsyncStorage.getItem(RC_KEYS.extensionInfo);
  if (cached) {
    try { return JSON.parse(cached); } catch { /* fall through */ }
  }

  const data = await rcFetch('/account/~/extension/~');
  await AsyncStorage.setItem(RC_KEYS.extensionInfo, JSON.stringify(data));
  return data;
}

/**
 * Returns the best available phone number for this extension.
 *
 * The RC /extension/~ response can put numbers in different places
 * depending on account type and API version:
 *   - info.phoneNumbers[]              (most common)
 *   - info.contact.phoneNumbers[]      (some account types)
 *   - info.extensionNumber             (internal extension, rarely usable for RingOut)
 *
 * Priority order:
 *   1. DirectNumber or BusinessNumber from phoneNumbers array
 *   2. Any other number in the phoneNumbers array
 *   3. The username from config if it looks like a phone number (+1XXXXXXXXXX)
 *
 * This ensures calling always works even when the API returns an
 * unexpected shape.
 */
export async function getMyPhoneNumber() {
  try {
    const info = await getExtensionInfo();

    // Collect all possible number arrays from different response shapes
    const topLevel  = Array.isArray(info?.phoneNumbers)         ? info.phoneNumbers         : [];
    const contact   = Array.isArray(info?.contact?.phoneNumbers) ? info.contact.phoneNumbers : [];
    const allNumbers = [...topLevel, ...contact];

    if (allNumbers.length > 0) {
      // Prefer direct/business line
      const preferred = allNumbers.find(n =>
        n.usageType === 'DirectNumber'    ||
        n.usageType === 'BusinessNumber'  ||
        n.usageType === 'CompanyNumber'   ||
        n.usageType === 'ForwardedNumber'
      );
      if (preferred?.phoneNumber) return preferred.phoneNumber;

      // Fall back to first available number
      const first = allNumbers.find(n => n.phoneNumber);
      if (first?.phoneNumber) return first.phoneNumber;
    }
  } catch {
    // Extension info fetch failed — fall through to username fallback
  }

  // Last resort: if the configured username looks like a phone number, use it.
  // RC usernames can be phone numbers in E.164 format (+1XXXXXXXXXX)
  const u = _config.username ?? '';
  if (/^\+?\d{7,15}$/.test(u.replace(/[\s\-().]/g, ''))) {
    return u;
  }

  return null;
}

export const ringCentralService = {
  configure,
  authenticate,
  getAccessToken,
  logout,
  initiateRingOut,
  getRingOutStatus,
  cancelRingOut,
  getCallLogs,
  getCallLogsByNumber,
  getExtensionInfo,
  getMyPhoneNumber,
};
