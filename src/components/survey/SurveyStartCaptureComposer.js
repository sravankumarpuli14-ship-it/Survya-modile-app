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

function getStatusLabel(request) {
  if (request.locationStatus === 'available') {
    return request.locationStatusLabel || 'GPS Attached';
  }

  return request.locationStatusLabel || 'Location Unavailable';
}

function getStatusCopy(request) {
  if (request.locationStatus === 'available') {
    return request.locationMessage || 'We are stamping the selfie with GPS, map, date, and time details.';
  }

  return request.locationMessage || 'We are stamping the selfie with date and time details so the survey can continue.';
}

export function SurveyStartCaptureComposer({ request, onComplete, onError }) {
  const viewShotRef = useRef(null);
  const [photoReady, setPhotoReady] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState(false);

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
    setMapFailed(!request.mapUrl || request.locationStatus !== 'available');
    setCapturing(false);
    setCaptured(false);

    const timeout = setTimeout(() => {
      setMapFailed(true);
      setMapReady(true);
    }, 7000);

    return () => clearTimeout(timeout);
  }, [request]);

  useEffect(() => {
    if (!request || captured || capturing || !photoReady || (!mapReady && !mapFailed)) {
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        setCapturing(true);
        const uri = await viewShotRef.current?.capture();

        if (!uri) {
          throw new Error('Unable to build the stamped survey image.');
        }

        const composedAt = new Date().toISOString();
        const composedPhoto = {
          uri,
          fileName: `survey-start-${Date.now()}.jpg`,
          type: 'image/jpeg',
          mediaKind: 'photo',
          capturedAt: composedAt
        };

        setCaptured(true);
        onComplete({
          captureId: request.captureId,
          startedAt: request.startedAt || request.capturedAt,
          capturedAt: request.startedAt || request.capturedAt,
          composedAt,
          sourcePhoto: request.sourcePhoto || request.photo || null,
          composedPhoto,
          locationStatus: request.locationStatus || (request.location ? 'available' : 'unavailable'),
          locationReason: request.locationReason || null,
          locationStatusLabel: getStatusLabel(request),
          locationMessage: getStatusCopy(request),
          location: request.location ?? null,
          mapUrl: request.mapUrl ?? null,
          googleMapsUrl: request.googleMapsUrl ?? null,
          uri: composedPhoto.uri,
          fileName: composedPhoto.fileName,
          type: composedPhoto.type,
          mediaKind: composedPhoto.mediaKind
        });
      } catch (error) {
        onError(error instanceof Error ? error : new Error('Unable to create the survey start photo.'));
      } finally {
        setCapturing(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [captured, capturing, mapFailed, mapReady, onComplete, onError, photoReady, request]);

  if (!request) {
    return null;
  }

  return (
    <Portal>
      <Modal visible dismissable={false} contentContainerStyle={styles.modal}>
        <View style={styles.shell}>
          <Text variant="titleMedium" style={styles.title}>
            Preparing Survey Start Record
          </Text>
          <Text variant="bodySmall" style={styles.copy}>
            {getStatusCopy(request)}
          </Text>

          <ViewShot
            ref={viewShotRef}
            options={{
              fileName: `survey-start-${Date.now()}`,
              format: 'jpg',
              quality: 0.92,
              result: 'tmpfile'
            }}
            style={styles.captureRoot}
          >
            <View collapsable={false} style={styles.captureFrame}>
              <Image
                source={{ uri: request.sourcePhoto?.uri || request.photo?.uri }}
                resizeMode="cover"
                style={styles.photo}
                onLoadEnd={() => setPhotoReady(true)}
              />

              <View style={styles.statusChip}>
                <Text variant="labelMedium" style={styles.statusChipText}>
                  {getStatusLabel(request)}
                </Text>
              </View>

              <View style={styles.mapInset}>
                {!mapFailed ? (
                  <Image
                    source={{ uri: request.mapUrl }}
                    resizeMode="cover"
                    style={styles.mapImage}
                    onLoadEnd={() => setMapReady(true)}
                    onError={() => {
                      setMapFailed(true);
                      setMapReady(true);
                    }}
                  />
                ) : (
                  <View style={styles.mapFallback}>
                    <Text variant="labelMedium" style={styles.mapFallbackTitle}>
                      {request.locationStatus === 'available' ? 'GPS Map' : 'Location'}
                    </Text>
                    <Text variant="bodySmall" style={styles.mapFallbackCopy}>
                      {request.locationStatus === 'available' ? 'Preview unavailable' : 'Unavailable for this capture'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.metaStrip}>
                <Text variant="labelMedium" style={styles.metaTitle}>
                  Survey Start
                </Text>
                <Text variant="bodySmall" style={styles.metaText}>
                  {formatDateTime(request.capturedAt)}
                </Text>
                {request.locationStatus === 'available' ? (
                  <>
                    <Text variant="bodySmall" style={styles.metaText}>
                      GPS: {formatCoordinate(request.location?.latitude)}, {formatCoordinate(request.location?.longitude)}
                    </Text>
                    {request.location?.accuracy ? (
                      <Text variant="bodySmall" style={styles.metaText}>
                        Accuracy: {Math.round(request.location.accuracy)} m
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text variant="bodySmall" style={styles.metaText}>
                    {request.locationMessage || 'Location unavailable. Survey continues with date and time only.'}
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
    borderColor: '#d7cab2'
  },
  shell: {
    padding: 18,
    gap: 12
  },
  title: {
    color: '#182033',
    fontWeight: '800'
  },
  copy: {
    color: '#6a604f'
  },
  captureRoot: {
    alignSelf: 'center'
  },
  captureFrame: {
    width: 320,
    height: 420,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#b8aa92',
    backgroundColor: '#111827',
    borderRadius: 20
  },
  photo: {
    width: '100%',
    height: '100%'
  },
  statusChip: {
    position: 'absolute',
    left: 14,
    top: 14,
    backgroundColor: 'rgba(11, 19, 39, 0.82)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999
  },
  statusChipText: {
    color: '#fff8eb',
    fontWeight: '800',
    letterSpacing: 0.4
  },
  mapInset: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 118,
    height: 118,
    borderWidth: 2,
    borderColor: '#fff8eb',
    backgroundColor: '#fff8eb',
    overflow: 'hidden',
    borderRadius: 16
  },
  mapImage: {
    width: '100%',
    height: '100%'
  },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4ead4',
    padding: 10
  },
  mapFallbackTitle: {
    color: '#182033',
    fontWeight: '800'
  },
  mapFallbackCopy: {
    color: '#6a604f',
    textAlign: 'center'
  },
  metaStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 32, 51, 0.82)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4
  },
  metaTitle: {
    color: '#fff8eb',
    fontWeight: '800',
    letterSpacing: 0.6
  },
  metaText: {
    color: '#f7f2e7'
  }
});
