import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Modal, Portal, Text } from 'react-native-paper';
import ViewShot from 'react-native-view-shot';

function formatDateTime(value) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
}

function formatCoordinate(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue.toFixed(6) : '--';
}

/**
 * GeoTagComposer
 *
 * Props:
 *   request  — { photo, location, capturedAt } | null
 *   onComplete(composedPhoto) — called with geo-stamped photo object
 *   onError(error)
 */
export function GeoTagComposer({ request, onComplete, onError }) {
  const viewShotRef = useRef(null);
  const [photoReady, setPhotoReady] = useState(false);
  const [mapReady, setMapReady]     = useState(false);
  const [mapFailed, setMapFailed]   = useState(false);
  const [capturing, setCapturing]   = useState(false);
  const [captured, setCaptured]     = useState(false);

  const hasLocation =
    request?.location?.latitude != null &&
    request?.location?.longitude != null;

  const mapUrl = hasLocation
    ? `https://staticmap.openstreetmap.de/staticmap.php?center=${request.location.latitude},${request.location.longitude}&zoom=15&size=300x300&markers=${request.location.latitude},${request.location.longitude},red-pushpin`
    : null;

  // Reset state whenever a new request arrives
  useEffect(() => {
    if (!request) {
      setPhotoReady(false);
      setMapReady(false);
      setMapFailed(false);
      setCapturing(false);
      setCaptured(false);
      return undefined;
    }

    setPhotoReady(false);
    setMapReady(false);
    setMapFailed(!mapUrl);
    setCapturing(false);
    setCaptured(false);

    // Fallback — give map 7 s to load, then proceed without it
    const timeout = setTimeout(() => {
      setMapFailed(true);
      setMapReady(true);
    }, 7000);

    return () => clearTimeout(timeout);
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  // Capture ViewShot once photo (and map) are ready
  useEffect(() => {
    if (!request || captured || capturing || !photoReady || (!mapReady && !mapFailed)) {
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        setCapturing(true);
        const uri = await viewShotRef.current?.capture();

        if (!uri) {
          throw new Error('Unable to create the geo-tagged proof photo.');
        }

        const composedAt = new Date().toISOString();
        setCaptured(true);
        onComplete({
          uri,
          fileName: `proof-${Date.now()}.jpg`,
          type: 'image/jpeg',
          mediaKind: 'photo',
          capturedAt: composedAt,
          geoTagged: true,
          locationStatus: hasLocation ? 'available' : 'unavailable',
          location: request.location ?? null,
          mapUrl,
          googleMapsUrl:
            hasLocation
              ? `https://www.google.com/maps?q=${request.location.latitude},${request.location.longitude}`
              : null,
        });
      } catch (error) {
        onError(error instanceof Error ? error : new Error('GeoTagComposer failed.'));
      } finally {
        setCapturing(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [captured, capturing, mapFailed, mapReady, onComplete, onError, photoReady, request]);

  if (!request) return null;

  return (
    <Portal>
      <Modal visible dismissable={false} contentContainerStyle={styles.modal}>
        <View style={styles.shell}>
          <Text variant="titleMedium" style={styles.title}>
            Stamping Proof Photo
          </Text>
          <Text variant="bodySmall" style={styles.copy}>
            {hasLocation
              ? 'Attaching GPS coordinates, map, date and time to the photo.'
              : 'Attaching date and time to the photo (GPS unavailable).'}
          </Text>

          <ViewShot
            ref={viewShotRef}
            options={{
              fileName: `proof-${Date.now()}`,
              format: 'jpg',
              quality: 0.92,
              result: 'tmpfile',
            }}
            style={styles.captureRoot}
          >
            <View collapsable={false} style={styles.captureFrame}>
              {/* Main photo */}
              <Image
                source={{ uri: request.photo?.uri }}
                resizeMode="cover"
                style={styles.photo}
                onLoadEnd={() => setPhotoReady(true)}
              />

              {/* GPS chip top-left */}
              <View style={styles.gpsChip}>
                <Text variant="labelSmall" style={styles.gpsChipText}>
                  {hasLocation ? '📍 GPS' : '📍 No GPS'}
                </Text>
              </View>

              {/* Map inset top-right */}
              <View style={styles.mapInset}>
                {!mapFailed && mapUrl ? (
                  <Image
                    source={{ uri: mapUrl }}
                    resizeMode="cover"
                    style={styles.mapImage}
                    onLoadEnd={() => setMapReady(true)}
                    onError={() => { setMapFailed(true); setMapReady(true); }}
                  />
                ) : (
                  <View style={styles.mapFallback}>
                    <Text variant="labelSmall" style={styles.mapFallbackText}>
                      {hasLocation ? 'Map unavailable' : 'No Location'}
                    </Text>
                  </View>
                )}
              </View>

              {/* Geo metadata strip at bottom */}
              <View style={styles.metaStrip}>
                <Text variant="labelMedium" style={styles.metaTitle}>
                  PROOF OF SUBMISSION
                </Text>
                <Text variant="bodySmall" style={styles.metaText}>
                  {formatDateTime(request.capturedAt)}
                </Text>
                {hasLocation ? (
                  <>
                    <Text variant="bodySmall" style={styles.metaText}>
                      LAT: {formatCoordinate(request.location.latitude)}
                    </Text>
                    <Text variant="bodySmall" style={styles.metaText}>
                      LNG: {formatCoordinate(request.location.longitude)}
                    </Text>
                    {request.location.accuracy != null ? (
                      <Text variant="bodySmall" style={styles.metaText}>
                        Accuracy: ±{Math.round(request.location.accuracy)} m
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text variant="bodySmall" style={styles.metaText}>
                    Location unavailable
                  </Text>
                )}
              </View>
            </View>
          </ViewShot>

          <ActivityIndicator animating={capturing || !photoReady || (!mapReady && !mapFailed)} />
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modal: {
    margin: 18,
    backgroundColor: '#fcfaf5',
    borderWidth: 1,
    borderColor: '#d7cab2',
    borderRadius: 16,
  },
  shell: {
    padding: 18,
    gap: 12,
  },
  title: {
    color: '#182033',
    fontWeight: '800',
  },
  copy: {
    color: '#6a604f',
  },
  captureRoot: {
    alignSelf: 'center',
  },
  captureFrame: {
    width: 320,
    height: 420,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#b8aa92',
    backgroundColor: '#111827',
    borderRadius: 20,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  gpsChip: {
    position: 'absolute',
    left: 14,
    top: 14,
    backgroundColor: 'rgba(11, 19, 39, 0.82)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  gpsChipText: {
    color: '#fff8eb',
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  mapInset: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 110,
    height: 110,
    borderWidth: 2,
    borderColor: '#fff8eb',
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#f4ead4',
  },
  mapImage: {
    width: '100%',
    height: '100%',
  },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  mapFallbackText: {
    color: '#6a604f',
    textAlign: 'center',
    fontWeight: '700',
  },
  metaStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 32, 51, 0.88)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 3,
  },
  metaTitle: {
    color: '#ffd580',
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  metaText: {
    color: '#f7f2e7',
    fontSize: 11,
  },
});
