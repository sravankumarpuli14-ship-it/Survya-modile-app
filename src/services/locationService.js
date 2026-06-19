import Geolocation from '@react-native-community/geolocation';
import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';

const LOCATION_PERMISSION_MESSAGE = 'Location permission is required to capture GPS details for this survey.';
const LOCATION_DISABLED_MESSAGE = 'Turn on device location services to attach GPS details to the survey start photo.';
const LOCATION_UNAVAILABLE_REASON = 'location_unavailable';
const LOCATION_TIMEOUT_REASON = 'location_timeout';
const LOCATION_DISABLED_REASON = 'location_services_disabled';
const LOCATION_PROVIDER_UNKNOWN = 'provider_status_unknown';


const DeviceStatus = NativeModules.DeviceStatus;
const geolocationBaseConfig = {
  skipPermissionRequests: false,
  authorizationLevel: 'whenInUse'
};
Geolocation.setRNConfiguration({
  ...geolocationBaseConfig,
  locationProvider: 'android'
});
async function ensureLocationPermission() {
  if (Platform.OS === 'ios') {
    return true;
  }

  const finePermission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const coarsePermission = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
  const hasFine = await PermissionsAndroid.check(finePermission);
  const hasCoarse = await PermissionsAndroid.check(coarsePermission);

  if (hasFine || hasCoarse) {
    return true;
  }

  const result = await PermissionsAndroid.requestMultiple([finePermission, coarsePermission]);
  return (
    result[finePermission] === PermissionsAndroid.RESULTS.GRANTED ||
    result[coarsePermission] === PermissionsAndroid.RESULTS.GRANTED
  );
}

// ✅ FIX Bug 2: Removed the `numericValue === 0` guard.
// 0.0 is a perfectly valid coordinate (equator / prime meridian).
// Rejecting it caused valid coordinates to be silently dropped.
function normalizeCoordinate(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return null;
  }
  return Number(numericValue.toFixed(6));
}

function buildStaticMapUrl(latitude, longitude, options = {}) {
  const lat = normalizeCoordinate(latitude);
  const lon = normalizeCoordinate(longitude);

  if (lat === null || lon === null) {
    return null;
  }

  const width = Number(options.width) || 420;
  const height = Number(options.height) || 240;
  const zoom = Number(options.zoom) || 15;

  return `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lon}&zoom=${zoom}&size=${width}x${height}&markers=${lat},${lon},red-pushpin`;
}

function buildGoogleMapsUrl(latitude, longitude) {
  const lat = normalizeCoordinate(latitude);
  const lon = normalizeCoordinate(longitude);

  if (lat === null || lon === null) {
    return null;
  }

  return `https://www.google.com/maps?q=${lat},${lon}`;
}

function setLocationProvider(provider) {
  Geolocation.setRNConfiguration({
    ...geolocationBaseConfig,
    locationProvider: provider
  });
}

function buildLocationResult({
  status,
  reason = null,
  latitude = null,
  longitude = null,
  accuracy = null,
  provider = null,
}) {
  return {
    status,
    reason,
    latitude: normalizeCoordinate(latitude),
    longitude: normalizeCoordinate(longitude),
    accuracy:
      accuracy !== null && accuracy !== undefined && Number.isFinite(Number(accuracy))
        ? Number(accuracy)
        : null,
    provider,
    capturedAt: new Date().toISOString()
  };
}

function buildLocationError(error, provider) {
  const code = Number.isFinite(Number(error?.code)) ? Number(error.code) : null;
  const message = String(error?.message ?? '').trim();

  return {
    code,
    message,
    provider
  };
}

function isPermissionDeniedError(error) {
  return (
    Number(error?.code) === 1 ||
    String(error?.message ?? '').toLowerCase().includes('permission')
  );
}

function isLocationServicesDisabledError(error) {
  const message = String(error?.message ?? '').toLowerCase();
  return (
    message.includes('no location provider available') ||
    message.includes('google play services') ||
    message.includes('api_not_connected') ||
    message.includes('location disabled') ||
    message.includes('location settings')
  );
}

function isNoFixError(error) {
  const message = String(error?.message ?? '').toLowerCase();
  return (
    Number(error?.code) === 2 ||
    Number(error?.code) === 3 ||
    message.includes('lastlocation') ||
    message.includes('no location provided') ||
    message.includes('not available') ||
    message.includes('timeout')
  );
}

function toUnavailableReason(error) {
  const message = String(error?.message ?? '').toLowerCase();
  if (Number(error?.code) === 3 || message.includes('timeout')) {
    return LOCATION_TIMEOUT_REASON;
  }

  return LOCATION_UNAVAILABLE_REASON;
}

async function getLocationProviderStatus() {
  if (Platform.OS !== 'android') {
    return {
      enabled: true,
      gpsEnabled: true,
      networkEnabled: true,
      reason: null
    };
  }

  if (!DeviceStatus?.getLocationProviderStatus) {
    console.log('=== PROVIDER STATUS === DeviceStatus module not found — skipping check');
    return {
      enabled: true,
      gpsEnabled: true,
      networkEnabled: true,
      reason: LOCATION_PROVIDER_UNKNOWN
    };
  }

  try {
    const status = await DeviceStatus.getLocationProviderStatus();
    console.log('=== PROVIDER STATUS ===', JSON.stringify(status));
    return {
      enabled: Boolean(status?.enabled),
      gpsEnabled: Boolean(status?.gpsEnabled),
      networkEnabled: Boolean(status?.networkEnabled),
      reason: null
    };
  } catch (e) {
    console.log('=== PROVIDER STATUS ERROR ===', e?.message);
    return {
      enabled: true,
      gpsEnabled: true,
      networkEnabled: true,
      reason: LOCATION_PROVIDER_UNKNOWN
    };
  }
}


function requestCurrentPosition(provider, options = {}) {
  setLocationProvider(provider);

  const timeout = Number(options.timeout) || 30000;

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => {
        const lat = position?.coords?.latitude;
        const lon = position?.coords?.longitude;

        if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
          // Fall back to watchPosition to wait for a real fix
          let watchId = null;
          const watchTimer = setTimeout(() => {
            if (watchId !== null) Geolocation.clearWatch(watchId);
            reject(buildLocationError({ code: 3, message: 'Location timeout (0,0 fallback)' }, provider));
          }, timeout);

          watchId = Geolocation.watchPosition(
            watchPosition => {
              const wLat = watchPosition?.coords?.latitude;
              const wLon = watchPosition?.coords?.longitude;
              if (Number.isFinite(wLat) && Number.isFinite(wLon) && !(wLat === 0 && wLon === 0)) {
                clearTimeout(watchTimer);
                Geolocation.clearWatch(watchId);
                resolve(
                  buildLocationResult({
                    status: 'available',
                    latitude: wLat,
                    longitude: wLon,
                    accuracy: watchPosition?.coords?.accuracy,
                    provider
                  })
                );
              }
            },
            watchError => {
              clearTimeout(watchTimer);
              Geolocation.clearWatch(watchId);
              reject(buildLocationError(watchError, provider));
            },
            { enableHighAccuracy: true, distanceFilter: 0, interval: 1000, fastestInterval: 500 }
          );
          return;
        }

        resolve(
          buildLocationResult({
            status: 'available',
            latitude: lat,
            longitude: lon,
            accuracy: position?.coords?.accuracy,
            provider
          })
        );
      },
      error => {
        console.log('=== RAW GPS ERROR ===', JSON.stringify(error), 'code:', error?.code, 'msg:', error?.message);
        reject(buildLocationError(error, provider));
      },
      {
        enableHighAccuracy: true,
        timeout,
        maximumAge: 10000,
        distanceFilter: 0,
        forceRequestLocation: true,
        showLocationDialog: true
      }
    );
  });
}

export class LocationService {
  async getCurrentLocation(options = {}) {
    // ✅ FIX Bug 1: iOS branch was incorrectly using the 'android' location provider.
    // On iOS, only 'auto' is valid. Using 'android' caused GPS to silently fail
    // on all iOS devices, returning no coordinates.
    if (Platform.OS === 'ios') {
      try {
        return await requestCurrentPosition('auto', {
          timeout: Number(options.timeout) || 30000,
          maximumAge: 10000
        });
      } catch (iosError) {
        if (isPermissionDeniedError(iosError)) {
          throw new Error(LOCATION_PERMISSION_MESSAGE);
        }
        if (isLocationServicesDisabledError(iosError)) {
          console.log('=== MATCHED AS DISABLED ===', iosError.message, iosError.code);
          throw new Error(LOCATION_DISABLED_MESSAGE);
        }
        if (isNoFixError(iosError)) {
          return buildLocationResult({
            status: 'unavailable',
            reason: toUnavailableReason(iosError),
            provider: 'auto'
          });
        }
        throw new Error(iosError.message || 'Unable to get the current GPS location.');
      }
    }

    // ── Android path ──────────────────────────────────────────────────────────

    const granted = await ensureLocationPermission();

    if (!granted) {
      throw new Error(LOCATION_PERMISSION_MESSAGE);
    }

    const providerStatus = await getLocationProviderStatus();

    if (!providerStatus.enabled) {
      throw new Error(LOCATION_DISABLED_MESSAGE);
    }

    try {
      return await requestCurrentPosition('playServices', {
        timeout: Number(options.timeout) || 30000,
        maximumAge: 10000
      });
    } catch (playServicesError) {
      if (isPermissionDeniedError(playServicesError)) {
        throw new Error(LOCATION_PERMISSION_MESSAGE);
      }

      if (isLocationServicesDisabledError(playServicesError)) {
        throw new Error(LOCATION_DISABLED_MESSAGE);
      }

      if (!isNoFixError(playServicesError)) {
        throw new Error(playServicesError.message || 'Unable to get the current GPS location.');
      }

      try {
        return await requestCurrentPosition('android', {
          timeout: Number(options.androidTimeout) || 20000,
          maximumAge: 10000
        });
      } catch (androidError) {
        if (isPermissionDeniedError(androidError)) {
          throw new Error(LOCATION_PERMISSION_MESSAGE);
        }

        if (isLocationServicesDisabledError(androidError)) {
          throw new Error(LOCATION_DISABLED_MESSAGE);
        }

        if (isNoFixError(androidError)) {
          return buildLocationResult({
            status: 'unavailable',
            reason: toUnavailableReason(androidError),
            provider: androidError.provider || playServicesError.provider
          });
        }

        throw new Error(androidError.message || 'Unable to get the current GPS location.');
      }
    }
  }

  buildStaticMapUrl(location, options = {}) {
    return buildStaticMapUrl(location?.latitude, location?.longitude, options);
  }

  buildGoogleMapsUrl(location) {
    return buildGoogleMapsUrl(location?.latitude, location?.longitude);
  }

  buildUnavailableLocationResult(reason = LOCATION_UNAVAILABLE_REASON, coords = {}) {
    return buildLocationResult({
      status: 'unavailable',
      reason,
      latitude: coords.latitude ?? null,
      longitude: coords.longitude ?? null,
      accuracy: coords.accuracy ?? null,
      provider: coords.provider ?? null
    });
  }

  isLocationServicesDisabledMessage(message) {
    return String(message ?? '').trim() === LOCATION_DISABLED_MESSAGE;
  }

  isLocationPermissionDeniedMessage(message) {
    return String(message ?? '').trim() === LOCATION_PERMISSION_MESSAGE;
  }

  getLocationDisabledReason() {
    return LOCATION_DISABLED_REASON;
  }

  async openLocationSettings() {
    if (Platform.OS === 'android') {
      try {
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
        return true;
      } catch {
        await Linking.openSettings();
        return true;
      }
    }

    await Linking.openSettings();
    return true;
  }
}

export const locationService = new LocationService();