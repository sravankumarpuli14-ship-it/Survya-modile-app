import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, TouchableOpacity, View, PermissionsAndroid } from 'react-native';
import { Button, ProgressBar, Text, TextInput } from 'react-native-paper';
import DeviceInfo from 'react-native-device-info';

import { DynamicFormRenderer } from '../../components/DynamicFormRenderer';
import { LoadingState } from '../../components/LoadingState';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { AudioRecorderDialog } from '../../components/survey/AudioRecorderDialog';
import { GeoTagComposer } from '../../components/survey/GeoTagComposer';
import { SurveyStartCaptureComposer } from '../../components/survey/SurveyStartCaptureComposer';
import { locationService } from '../../services/locationService';
import { mediaCaptureService } from '../../services/mediaCapture';
import { campaignService } from '../../services/campaignService';
import { surveyService } from '../../services/surveyService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { useSurveyStore } from '../../store/useSurveyStore';
import { pushLocalCaptureNotification } from '../../store/slices/notificationsSlice';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';
import { AppIcon } from '../../components/AppIcon';

const defaultRespondent = {
  name: '',
  respondentId: '',
  phone: '',
  email: '',
  age: '',
  gender: ''
};

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeLocationSnapshot(location, fallbackCapturedAt = null) {
  if (!isRecord(location)) return null;
  return {
    latitude:
      location.latitude != null && Number.isFinite(Number(location.latitude))
        ? Number(location.latitude)
        : null,
    longitude:
      location.longitude != null && Number.isFinite(Number(location.longitude))
        ? Number(location.longitude)
        : null,
    accuracy: Number.isFinite(Number(location.accuracy)) ? Number(location.accuracy) : null,
    provider: typeof location.provider === 'string' ? location.provider : null,
    capturedAt: location.capturedAt || fallbackCapturedAt || new Date().toISOString(),
    status: typeof location.status === 'string' ? location.status : null
  };
}

function normalizeSurveyStartCapture(value) {
  if (!isRecord(value)) return null;

  const fallbackTime = new Date().toISOString();
  const sourcePhoto = isRecord(value.sourcePhoto)
    ? value.sourcePhoto
    : isRecord(value.photo)
      ? value.photo
      : null;
  const composedPhoto = isRecord(value.composedPhoto)
    ? value.composedPhoto
    : value.uri
      ? {
          uri: value.uri,
          fileName: value.fileName || 'survey-start.jpg',
          type: value.type || 'image/jpeg',
          mediaKind: value.mediaKind || 'photo',
          capturedAt: value.composedAt || value.capturedAt || fallbackTime
        }
      : null;
  const location = normalizeLocationSnapshot(value.location, value.capturedAt);
  const locationStatus =
    typeof value.locationStatus === 'string'
      ? value.locationStatus
      : location?.latitude !== null && location?.longitude !== null
        ? 'available'
        : 'unavailable';

  return {
    ...value,
    captureId: value.captureId || value.id || 'survey-start-capture',
    startedAt: value.startedAt || value.capturedAt || sourcePhoto?.capturedAt || fallbackTime,
    capturedAt: value.startedAt || value.capturedAt || sourcePhoto?.capturedAt || fallbackTime,
    composedAt: value.composedAt || composedPhoto?.capturedAt || null,
    sourcePhoto,
    composedPhoto,
    locationStatus,
    locationReason: value.locationReason || value.reason || null,
    location,
    mapUrl: value.mapUrl || null,
    googleMapsUrl:
      value.googleMapsUrl ||
      locationService.buildGoogleMapsUrl(location),
    uri: composedPhoto?.uri || value.uri || null,
    fileName: composedPhoto?.fileName || value.fileName || null,
    type: composedPhoto?.type || value.type || 'image/jpeg',
    mediaKind: composedPhoto?.mediaKind || value.mediaKind || 'photo'
  };
}

function getSourcePhoto(capture) {
  return capture?.sourcePhoto ?? null;
}

function getComposedPhoto(capture) {
  return capture?.composedPhoto ?? null;
}

function formatCaptureDateTime(value) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function getLocationStatusPresentation(capture, flags = {}) {
  if (flags.starting) {
    return { tone: 'info', title: 'Attaching survey start details', message: 'Requesting the best GPS fix available.' };
  }
  if (flags.retrying) {
    return { tone: 'info', title: 'Retrying GPS', message: 'Trying another location fix.' };
  }
  if (!capture) return null;
  if (capture.locationStatus === 'available') {
    return { tone: 'success', title: 'GPS attached', message: 'Survey start saved with coordinates and timestamp.' };
  }
  if (capture.locationReason === locationService.getLocationDisabledReason()) {
    return { tone: 'warning', title: 'Turn on location when ready', message: 'The survey started without GPS because device location is off.' };
  }
  if (capture.locationReason === 'location_timeout') {
    return { tone: 'warning', title: 'Waiting for a location fix', message: 'The survey can continue now. Retry GPS when the phone has a clearer signal.' };
  }
  return { tone: 'warning', title: 'Location unavailable', message: 'Survey start saved with date and time. Retry later to attach GPS details.' };
}

function buildSurveyStartComposerRequest(sourcePhoto, locationResult, existingCapture) {
  const normalizedCapture = normalizeSurveyStartCapture(existingCapture);
  const startedAt = normalizedCapture?.startedAt || sourcePhoto?.capturedAt || new Date().toISOString();
  const presentation = getLocationStatusPresentation(
    { locationStatus: locationResult?.status || 'unavailable', locationReason: locationResult?.reason || null },
    {}
  );
  const location =
    locationResult?.status === 'available' ||
    (locationResult?.latitude !== null && locationResult?.latitude !== undefined) ||
    (locationResult?.longitude !== null && locationResult?.longitude !== undefined)
      ? {
          latitude: Number.isFinite(Number(locationResult?.latitude)) ? Number(locationResult.latitude) : null,
          longitude: Number.isFinite(Number(locationResult?.longitude)) ? Number(locationResult.longitude) : null,
          accuracy: Number.isFinite(Number(locationResult?.accuracy)) ? Number(locationResult.accuracy) : null,
          provider: typeof locationResult?.provider === 'string' ? locationResult.provider : null,
          capturedAt: locationResult?.capturedAt || startedAt,
          status: locationResult?.status || null
        }
      : null;

  return {
    captureId: normalizedCapture?.captureId || `survey-start-${Date.now()}`,
    startedAt,
    capturedAt: startedAt,
    sourcePhoto,
    locationStatus: locationResult?.status || 'unavailable',
    locationReason: locationResult?.reason || null,
    locationStatusLabel: presentation?.title || 'Location unavailable',
    locationMessage: presentation?.message || 'Location unavailable',
    location,
    mapUrl: locationResult?.status === 'available' ? locationService.buildStaticMapUrl(locationResult) : null,
    googleMapsUrl: locationResult?.status === 'available' ? locationService.buildGoogleMapsUrl(locationResult) : null
  };
}

function getMaxVisitedPageIndex(visiblePages, currentPageId, visitedPageIds) {
  const currentIndex = Math.max(visiblePages.findIndex(page => page.id === currentPageId), 0);
  const visitedIndex = (visitedPageIds || []).reduce((maxValue, pageId) => {
    const index = visiblePages.findIndex(page => page.id === pageId);
    return index >= 0 ? Math.max(maxValue, index) : maxValue;
  }, currentIndex);
  return visitedIndex;
}

export function SurveyScreen({ route, navigation }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.auth.session?.user);
  const audioCapturePromiseRef = useRef(null);
  const selfiePromiseRef = useRef(null);
  const hasLoadedDraftRef = useRef(false);

  // resumeDraft=true  → came from "Resume Survey" → restore draft state (may skip form)
  // resumeDraft=false → came from "Start Survey"  → always show form first
  const resumeDraft = route.params?.resumeDraft === true;
  const isContactPrefilled = isRecord(route.params?.initialRespondent);

  const [survey, setSurvey] = useState(null);
  const [draft, setDraft] = useState(null);
  const [respondent, setRespondent] = useState(defaultRespondent);
  const [surveyStarted, setSurveyStarted] = useState(false);
  const [surveyStartCapture, setSurveyStartCapture] = useState(null);
  const [selfieComposerRequest, setSelfieComposerRequest] = useState(null);
  const [geoTagRequest, setGeoTagRequest] = useState(null);
  const [geoTagResolverRef] = useState({ current: null });
  const [audioCaptureVisible, setAudioCaptureVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [proofBeforeSubmit, setProofBeforeSubmit] = useState(false);
  const [startingSurvey, setStartingSurvey] = useState(false);
  const [retryingLocation, setRetryingLocation] = useState(false);
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    const load = async () => {
      try {
        const { campaignId, questionnaireId } = route.params;

        const [surveyDefinition, savedDraft, campaignData] = await Promise.all([
          surveyService.getSurvey(campaignId, questionnaireId ?? null),
          surveyService.getDraft(campaignId),
          campaignService.getCampaignById(campaignId),
        ]);

        setSurvey(surveyDefinition);
        setDraft(savedDraft);

        const rawFlag = campaignData?.raw?.flg_proof_before_submit;
        const proof =
          campaignData?.proofBeforeSubmit === true ||
          String(rawFlag ?? '').toUpperCase() === 'Y';

        console.log('[SurveyScreen] proofBeforeSubmit flag:', proof, '(raw:', rawFlag, ')');
        setProofBeforeSubmit(proof);

        if (savedDraft) {
          const normalizedCapture = normalizeSurveyStartCapture(savedDraft.surveyStartCapture);
          setRespondent(
            isRecord(savedDraft.respondent)
              ? { ...defaultRespondent, ...savedDraft.respondent }
              : defaultRespondent
          );
          setStartedAt(savedDraft.startedAt ?? normalizedCapture?.startedAt ?? new Date().toISOString());
          setSurveyStartCapture(normalizedCapture);

          // KEY FIX:
          // Only restore surveyStarted=true (skip form → go to questions) when
          // the user explicitly tapped "Resume Survey" (resumeDraft=true).
          // When they tap "Start Survey" (resumeDraft=false), always show the
          // form even if a stale draft with surveyStarted=true exists.
          if (resumeDraft) {
            setSurveyStarted(Boolean(savedDraft.surveyStarted));
          } else {
            setSurveyStarted(false); // force form to show
          }
        } else if (isRecord(route.params?.initialRespondent)) {
          setRespondent({ ...defaultRespondent, ...route.params.initialRespondent });
        }
      } catch (error) {
        Alert.alert(
          'Unable to load survey',
          error instanceof Error ? error.message : 'Unknown error'
        );
      } finally {
        hasLoadedDraftRef.current = true;
        setLoading(false);
      }
    };

    void load();
  }, [route.params.campaignId]);

  const {
    answers,
    currentPage,
    currentPageId,
    currentPageIndex,
    currentQuestions,
    errors,
    goBack,
    goNext,
    goToPage,
    scoreSummary,
    setAnswer,
    validateCurrentPage,
    visitedPageIds,
    visiblePages
  } = useSurveyStore({ survey, draft });

  const progress = useMemo(() => {
    if (!surveyStarted || !visiblePages.length) return 0;
    return (currentPageIndex + 1) / visiblePages.length;
  }, [currentPageIndex, surveyStarted, visiblePages.length]);

  const normalizedSurveyStartCapture = useMemo(
    () => normalizeSurveyStartCapture(surveyStartCapture),
    [surveyStartCapture]
  );

  const capturePreview = useMemo(
    () => getComposedPhoto(normalizedSurveyStartCapture),
    [normalizedSurveyStartCapture]
  );

  const captureStatus = useMemo(
    () =>
      getLocationStatusPresentation(normalizedSurveyStartCapture, {
        starting: startingSurvey,
        retrying: retryingLocation
      }),
    [normalizedSurveyStartCapture, retryingLocation, startingSurvey]
  );

  const canRetryLocation =
    Boolean(getSourcePhoto(normalizedSurveyStartCapture)?.uri) &&
    !startingSurvey &&
    !retryingLocation &&
    normalizedSurveyStartCapture?.locationStatus !== 'available';

  useEffect(() => {
    if (!survey || loading || !hasLoadedDraftRef.current) return;

    const currentVisiblePageId = currentPage?.id || visiblePages[0]?.id || null;
    const nextVisitedPageIds = visitedPageIds.length
      ? visitedPageIds
      : currentVisiblePageId
        ? [currentVisiblePageId]
        : [];

    const draftPayload = {
      campaignId: route.params.campaignId,
      surveyId: survey.id,
      respondentId: respondent.respondentId || 'respondent-mobile',
      respondent,
      surveyStarted,
      surveyStartCapture: normalizedSurveyStartCapture,
      currentPageId: currentVisiblePageId,
      currentPageIndex,
      visitedPageIds: nextVisitedPageIds,
      maxVisitedPageIndex: getMaxVisitedPageIndex(visiblePages, currentVisiblePageId, nextVisitedPageIds),
      answers,
      startedAt,
      updatedAt: new Date().toISOString(),
      ipAddress: normalizedSurveyStartCapture?.ipAddress ?? null,
      userAgent: normalizedSurveyStartCapture?.userAgent ?? null,
      osUsed: normalizedSurveyStartCapture?.osUsed ?? null,
      browserUsed: normalizedSurveyStartCapture?.browserUsed ?? null,
      userAgentString: normalizedSurveyStartCapture?.userAgentString ?? null,
      deviceId: normalizedSurveyStartCapture?.deviceId ?? null,
      startLatitude: normalizedSurveyStartCapture?.location?.latitude ?? null,
      startLongitude: normalizedSurveyStartCapture?.location?.longitude ?? null
    };

    void surveyService.saveDraft(draftPayload);
  }, [
    answers,
    currentPage?.id,
    currentPageIndex,
    loading,
    normalizedSurveyStartCapture,
    respondent,
    route.params.campaignId,
    startedAt,
    survey,
    surveyStarted,
    visitedPageIds,
    visiblePages
  ]);

  const composeSurveyStartCapture = async (sourcePhoto, existingCapture = null) => {
    let locationResult = null;
    try {
      locationResult = await locationService.getCurrentLocation();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (locationService.isLocationPermissionDeniedMessage(message)) {
        locationResult = locationService.buildUnavailableLocationResult('permission_denied');
      } else if (locationService.isLocationServicesDisabledMessage(message)) {
        locationResult = locationService.buildUnavailableLocationResult(locationService.getLocationDisabledReason());
      } else {
        locationResult = locationService.buildUnavailableLocationResult();
      }
    }
    const request = buildSurveyStartComposerRequest(sourcePhoto, locationResult, existingCapture);
    const composedCapture = await new Promise((resolve, reject) => {
      selfiePromiseRef.current = { resolve, reject };
      setSelfieComposerRequest(request);
    });
    return normalizeSurveyStartCapture(composedCapture);
  };

  const handleRespondentChange = (field, value) => {
    setRespondent(current => ({ ...current, [field]: value }));
  };

  const captureMediaForQuestion = async question => {
    switch (question.mediaKind) {
      case 'audio':
        return new Promise((resolve, reject) => {
          audioCapturePromiseRef.current = { resolve, reject };
          setAudioCaptureVisible(true);
        });
      case 'video':
        return mediaCaptureService.captureVideo();
      default:
        return mediaCaptureService.capturePhoto();
    }
  };

  const handleStartSurvey = async () => {
    setStartingSurvey(true);
    try {
      const now = new Date().toISOString();

      let ipAddress = null;
      try {
        const ipResponse = await fetch('https://api.ipify.org?format=json');
        const ipData = await ipResponse.json();
        ipAddress = ipData?.ip ?? null;
      } catch {}

      const userAgent =
        typeof navigator !== 'undefined' && navigator.userAgent
          ? navigator.userAgent
          : 'react-native';

      const ANDROID_API_TO_VERSION = {
        36: '16', 35: '15', 34: '14', 33: '13', 32: '12L', 31: '12',
        30: '11', 29: '10', 28: '9',  27: '8.1', 26: '8.0'
      };

      const osUsed =
        Platform.OS === 'ios'
          ? `iOS ${Platform.Version}`
          : Platform.OS === 'android'
            ? `Android ${ANDROID_API_TO_VERSION[Platform.Version] ?? Platform.Version}`
            : Platform.OS || 'Unknown OS';

      const browserUsed =
        Platform.OS === 'ios' ? 'iPhone'
          : Platform.OS === 'android' ? 'Android'
          : Platform.isPad ? 'iPad'
          : Platform.OS || 'Mobile';

      const userAgentString = userAgent;
      const deviceId = await DeviceInfo.getUniqueId();

      let locationResult = null;
      try {
        locationResult = await locationService.getCurrentLocation();
        console.log('[handleStartSurvey] GPS result:', locationResult?.status, locationResult?.latitude, locationResult?.longitude);
      } catch (locErr) {
        console.log('[handleStartSurvey] GPS fetch failed (non-fatal):', locErr?.message);
      }

      const locationStatus = locationResult?.status || 'unavailable';
      const location =
        locationResult?.status === 'available'
          ? {
              latitude: locationResult.latitude,
              longitude: locationResult.longitude,
              accuracy: locationResult.accuracy ?? null,
              provider: locationResult.provider ?? null,
              capturedAt: locationResult.capturedAt || now,
              status: 'available'
            }
          : null;

      const minimalCapture = {
        captureId: `survey-start-${Date.now()}`,
        startedAt: now,
        capturedAt: now,
        ipAddress,
        userAgent,
        osUsed,
        browserUsed,
        userAgentString,
        deviceId,
        locationStatus,
        locationReason: locationResult?.reason ?? null,
        location,
        mapUrl: locationStatus === 'available' ? locationService.buildStaticMapUrl(locationResult) : null,
        googleMapsUrl: locationStatus === 'available' ? locationService.buildGoogleMapsUrl(locationResult) : null
      };

      setSurveyStartCapture(minimalCapture);
      setStartedAt(now);
      setSurveyStarted(true); // ← NOW the questions open
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start the survey.';
      if (message === 'Capture canceled.') return;
      Alert.alert('Unable to start survey', message);
    } finally {
      setStartingSurvey(false);
    }
  };

  const handleRetryLocation = async () => {
    const sourcePhoto = getSourcePhoto(normalizedSurveyStartCapture);
    if (!sourcePhoto?.uri) return;
    setRetryingLocation(true);
    try {
      const refreshedCapture = await composeSurveyStartCapture(sourcePhoto, normalizedSurveyStartCapture);
      const nextStartedAt = refreshedCapture?.startedAt || startedAt;
      setSurveyStartCapture(refreshedCapture);
      setStartedAt(nextStartedAt);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to refresh GPS details.';
      if (message !== 'Capture canceled.') {
        if (locationService.isLocationServicesDisabledMessage(message)) {
          Alert.alert('Location services are off', message, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => { void locationService.openLocationSettings(); } }
          ]);
        } else {
          Alert.alert('Unable to refresh GPS', message);
        }
      }
    } finally {
      setRetryingLocation(false);
    }
  };

  const handleNext = () => {
    const result = goNext();
    if (!result.ok) {
      Alert.alert('Please review this page', 'Complete the required questions before moving on.');
    }
  };

  const handlePrevious = () => { goBack(); };

  const handlePagePress = targetPage => {
    if (!targetPage || targetPage.id === currentPageId) return;
    const isVisited = visitedPageIds.includes(targetPage.id) || targetPage.id === currentPageId;
    if (!isVisited) return;
    const targetIndex = visiblePages.findIndex(page => page.id === targetPage.id);
    if (targetIndex > currentPageIndex) {
      const validation = validateCurrentPage();
      if (!validation.isValid) {
        Alert.alert('Please review this page', 'Complete the required questions before moving on.');
        return;
      }
    }
    goToPage(targetPage.id);
  };

  const handleSubmit = async () => {
    if (!survey) return;
    const safeUser = user ?? { id: 'unknown', loginId: 'unknown', name: 'Unknown' };
    const validation = validateCurrentPage();
    if (!validation.isValid) {
      Alert.alert('Please review this page', 'Complete the required questions before submitting.');
      return;
    }
    setSaving(true);
    try {
      let endPhoto = null;
      console.log('[handleSubmit] proofBeforeSubmit:', proofBeforeSubmit);

      if (proofBeforeSubmit) {
        console.log('[handleSubmit] Opening camera for proof photo');
        let startPhoto = null;
        try {
          startPhoto = await mediaCaptureService.capturePhoto({ cameraType: 'front' });
          console.log('[handleSubmit] Photo captured successfully');
        } catch (photoError) {
          const photoMessage = photoError instanceof Error ? photoError.message : '';
          console.error('[handleSubmit] Photo capture error:', photoMessage);
          if (photoMessage === 'Capture canceled.') { setSaving(false); return; }
          Alert.alert('Photo required', 'Please take a photo to complete the submission. ' + photoMessage);
          setSaving(false);
          return;
        }
        if (!startPhoto) { setSaving(false); return; }

        let location = null;
        try {
          const locationResult = await locationService.getCurrentLocation();
          if (locationResult?.status === 'available') {
            location = {
              latitude: locationResult.latitude,
              longitude: locationResult.longitude,
              accuracy: locationResult.accuracy ?? null,
              provider: locationResult.provider ?? null,
              capturedAt: locationResult.capturedAt || new Date().toISOString(),
              status: 'available'
            };
          }
        } catch (locError) {
          console.warn('[handleSubmit] GPS error:', locError.message);
        }

        try {
          endPhoto = await new Promise((resolve, reject) => {
            geoTagResolverRef.current = { resolve, reject };
            setGeoTagRequest({ photo: startPhoto, location, capturedAt: new Date().toISOString() });
          });
        } catch (geoError) {
          Alert.alert('Geo-tag failed', 'Could not stamp location on the photo.');
          setSaving(false);
          return;
        }
      } else {
        endPhoto = null;
      }

      const payloadDraft = {
        campaignId: route.params.campaignId,
        surveyId: survey.id,
        waveId: route.params.waveId ?? null,
        campaignName: route.params.campaignName ?? '',
        contactId: route.params.contactId ?? null,
        respondentId: respondent.respondentId || `resp-${Date.now()}`,
        respondent,
        surveyStarted,
        surveyStartCapture: normalizedSurveyStartCapture,
        surveyEndCapture: endPhoto,
        currentPageId,
        currentPageIndex,
        visitedPageIds,
        maxVisitedPageIndex: getMaxVisitedPageIndex(visiblePages, currentPageId, visitedPageIds),
        answers,
        startedAt,
        updatedAt: new Date().toISOString(),
        ipAddress: normalizedSurveyStartCapture?.ipAddress ?? null,
        userAgent: normalizedSurveyStartCapture?.userAgent ?? null,
        osUsed: normalizedSurveyStartCapture?.osUsed ?? null,
        browserUsed: normalizedSurveyStartCapture?.browserUsed ?? null,
        userAgentString: normalizedSurveyStartCapture?.userAgentString ?? null,
        deviceId: normalizedSurveyStartCapture?.deviceId ?? null,
        startLatitude: normalizedSurveyStartCapture?.location?.latitude ?? null,
        startLongitude: normalizedSurveyStartCapture?.location?.longitude ?? null,
        endLatitude: endPhoto?.location?.latitude ?? null,
        endLongitude: endPhoto?.location?.longitude ?? null
      };

      const packet = await surveyService.buildSubmissionPacket(safeUser, payloadDraft, survey);
      await surveyService.queueSubmission(packet);
      dispatch(pushLocalCaptureNotification(packet));
      await surveyService.clearDraft(route.params.campaignId);
      await surveyService.syncPendingResponses();
      dispatch(refreshPendingSyncCount());
      navigation.replace('SurveyComplete', { campaignId: route.params.campaignId });
    } catch (error) {
      console.error('[handleSubmit] Submission error:', error);
      const message = error instanceof Error ? error.message : 'Saved offline for later sync.';
      Alert.alert('Submission queued', message);
    } finally {
      setSaving(false);
    }
  };

  const handleAudioCancel = () => {
    if (audioCapturePromiseRef.current) {
      audioCapturePromiseRef.current.reject(new Error('Audio capture canceled.'));
      audioCapturePromiseRef.current = null;
    }
    setAudioCaptureVisible(false);
  };

  const handleAudioCaptured = media => {
    if (audioCapturePromiseRef.current) {
      audioCapturePromiseRef.current.resolve(media);
      audioCapturePromiseRef.current = null;
    }
    setAudioCaptureVisible(false);
  };

  const handleSelfieComposerComplete = capture => {
    if (selfiePromiseRef.current) {
      selfiePromiseRef.current.resolve(capture);
      selfiePromiseRef.current = null;
    }
    setSelfieComposerRequest(null);
  };

  const handleSelfieComposerError = error => {
    if (selfiePromiseRef.current) {
      selfiePromiseRef.current.reject(error);
      selfiePromiseRef.current = null;
    }
    setSelfieComposerRequest(null);
  };

  const handleGeoTagComplete = composedPhoto => {
    if (geoTagResolverRef.current) {
      geoTagResolverRef.current.resolve(composedPhoto);
      geoTagResolverRef.current = null;
    }
    setGeoTagRequest(null);
  };

  const handleGeoTagError = error => {
    if (geoTagResolverRef.current) {
      geoTagResolverRef.current.reject(error);
      geoTagResolverRef.current = null;
    }
    setGeoTagRequest(null);
  };

  const renderCaptureStatusBanner = () => {
    if (!captureStatus) return null;
    return (
      <View
        style={[
          styles.statusBanner,
          captureStatus.tone === 'success'
            ? styles.statusBannerSuccess
            : captureStatus.tone === 'warning'
              ? styles.statusBannerWarning
              : styles.statusBannerInfo
        ]}
      >
        <View style={styles.statusBannerCopy}>
          <Text variant="titleSmall" style={styles.statusBannerTitle}>
            {captureStatus.title}
          </Text>
        </View>
        <View style={styles.statusBannerActions}>
          {normalizedSurveyStartCapture?.locationReason === locationService.getLocationDisabledReason() ? (
            <Button mode="contained-tonal" compact onPress={() => void locationService.openLocationSettings()}>
              Turn On Location
            </Button>
          ) : null}
          {canRetryLocation ? (
            <Button mode="contained-tonal" compact onPress={() => void handleRetryLocation()}>
              Retry GPS
            </Button>
          ) : null}
        </View>
      </View>
    );
  };

  if (loading || !survey) {
    return (
      <LoadingState
        label="Loading survey..."
        subtitle="Preparing pages, question types, and logic rules."
      />
    );
  }

  return (
    <ScreenScaffold
      title={survey.title}
      subtitle={
        surveyStarted && currentPage
          ? `Page ${currentPageIndex + 1} of ${visiblePages.length}`
          : 'Survey Intro'
      }
      action={
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <AppIcon name="arrow-left" size={26} color="#1d3557" />
        </TouchableOpacity>
      }
      scrollable={!surveyStarted}
      contentContainerStyle={surveyStarted ? styles.scaffoldContent : undefined}
    >
      {/* ── PHASE 1: Respondent form ─────────────────────────────────────
          Always shown first. surveyStarted=false until user taps
          "Start Survey" in this form (handleStartSurvey sets it true).
      ──────────────────────────────────────────────────────────────── */}
      {!surveyStarted ? (
        <SectionCard title="Before You Start">
          {renderCaptureStatusBanner()}

          {isContactPrefilled ? (
            /* Read-only summary when contact was pre-filled from ContactListScreen */
            <View style={styles.readOnlyCard}>
              <Text variant="labelSmall" style={styles.readOnlyBanner}>
                ✦ Contact details are pre-filled and cannot be edited
              </Text>
              {[
                { icon: 'account-outline',   label: 'Name',   value: respondent.name },
                { icon: 'identifier',        label: 'ID',     value: respondent.respondentId },
                { icon: 'phone-outline',     label: 'Phone',  value: respondent.phone },
                { icon: 'email-outline',     label: 'Email',  value: respondent.email },
                {
                  icon: 'gender-male-female',
                  label: 'Gender',
                  value:
                    respondent.gender === 'M' ? 'Male' :
                    respondent.gender === 'F' ? 'Female' :
                    respondent.gender === 'O' ? 'Other' :
                    respondent.gender || '—',
                },
              ]
                .filter(row => row.value && row.value.trim())
                .map(row => (
                  <View key={row.label} style={styles.readOnlyRow}>
                    <AppIcon name={row.icon} size={16} color="#7a664f" style={styles.readOnlyIcon} />
                    <View style={styles.readOnlyTexts}>
                      <Text variant="labelSmall" style={styles.readOnlyLabel}>{row.label}</Text>
                      <Text variant="bodyMedium" style={styles.readOnlyValue}>{row.value}</Text>
                    </View>
                  </View>
                ))}
            </View>
          ) : (
            /* Editable form — user fills this in before starting questions */
            <View style={styles.formGrid}>
              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>Name</Text>
                <TextInput
                  mode="outlined"
                  value={respondent.name}
                  onChangeText={text => handleRespondentChange('name', text)}
                  placeholder="Responder name"
                />
              </View>

              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>ID</Text>
                <TextInput
                  mode="outlined"
                  value={respondent.respondentId}
                  onChangeText={text => handleRespondentChange('respondentId', text)}
                  placeholder="Unique ID"
                />
              </View>

              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>Phone</Text>
                <TextInput
                  mode="outlined"
                  value={respondent.phone}
                  onChangeText={text => handleRespondentChange('phone', text)}
                  placeholder="Phone number"
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>Email</Text>
                <TextInput
                  mode="outlined"
                  value={respondent.email}
                  onChangeText={text => handleRespondentChange('email', text)}
                  placeholder="Email address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                />
              </View>

              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>Age</Text>
                <TextInput
                  mode="outlined"
                  value={respondent.age}
                  onChangeText={text => handleRespondentChange('age', text)}
                  placeholder="Age in years"
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.formField}>
                <Text variant="labelSmall" style={styles.fieldLabel}>Gender</Text>
                <View style={styles.genderRow}>
                  {[
                    { label: 'N/A',    value: '' },
                    { label: 'Female', value: 'F' },
                    { label: 'Male',   value: 'M' },
                    { label: 'Other',  value: 'O' },
                  ].map(option => {
                    const selected = respondent.gender === option.value;
                    return (
                      <TouchableOpacity
                        key={option.label}
                        activeOpacity={0.86}
                        onPress={() => handleRespondentChange('gender', option.value)}
                        style={[styles.genderButton, selected ? styles.genderButtonActive : null]}
                      >
                        <Text style={[styles.genderButtonText, selected ? styles.genderButtonTextActive : null]}>
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          {/* Tapping this calls handleStartSurvey → sets surveyStarted=true → questions appear */}
          <View style={styles.startRow}>
            <Button
              mode="contained"
              onPress={() => void handleStartSurvey()}
              loading={startingSurvey}
              disabled={startingSurvey}
              contentStyle={styles.startButtonContent}
            >
              Start Survey
            </Button>
          </View>
        </SectionCard>

      /* ── PHASE 2: Survey questions ──────────────────────────────────── */
      ) : currentPage ? (
        <View style={styles.engineShell}>
          {renderCaptureStatusBanner()}
          <View style={styles.surveyMetaRow}>
            <Text variant="bodySmall" style={styles.pageIndicator}>
              Page {currentPageIndex + 1} of {visiblePages.length}
            </Text>
            {normalizedSurveyStartCapture?.startedAt && (
              <Text variant="bodySmall" style={styles.startedAtText}>
                Survey started:{' '}
                {formatCaptureDateTime(normalizedSurveyStartCapture.startedAt)}
              </Text>
            )}
          </View>

          <View style={styles.questionViewport}>
            <DynamicFormRenderer
              style={styles.questionList}
              questions={currentQuestions}
              answers={answers}
              errors={errors}
              onAnswerChange={(question, nextValue) => setAnswer(question.id, nextValue)}
              onCaptureMedia={captureMediaForQuestion}
              contentContainerStyle={styles.questionListContent}
            />
          </View>

          <View style={styles.footerBar}>
            <View style={styles.footer}>
              <Button
                mode="outlined"
                onPress={handlePrevious}
                disabled={currentPageIndex === 0}
                style={styles.footerButton}
              >
                Previous Page
              </Button>
              {currentPageIndex < visiblePages.length - 1 ? (
                <Button
                  mode="contained"
                  icon="arrow-right"
                  style={styles.footerButton}
                  contentStyle={styles.footerButtonContent}
                  onPress={handleNext}
                >
                  Next
                </Button>
              ) : (
                <Button
                  mode="contained"
                  icon="check-circle-outline"
                  style={styles.footerButton}
                  contentStyle={styles.footerButtonContent}
                  onPress={() => void handleSubmit()}
                  loading={saving}
                  disabled={saving}
                >
                  Submit
                </Button>
              )}
            </View>
          </View>
        </View>
      ) : null}

      <AudioRecorderDialog
        visible={audioCaptureVisible}
        onCancel={handleAudioCancel}
        onCaptured={handleAudioCaptured}
      />
      <SurveyStartCaptureComposer
        request={selfieComposerRequest}
        onComplete={handleSelfieComposerComplete}
        onError={handleSelfieComposerError}
      />
      <GeoTagComposer
        request={geoTagRequest}
        onComplete={handleGeoTagComplete}
        onError={handleGeoTagError}
      />
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  scaffoldContent: { flex: 1, minHeight: 0 },
  engineShell: { flex: 1, minHeight: 0, gap: 10 },
  statusBanner: {
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 14, display: 'none'
  },
  statusBannerInfo:    { backgroundColor: '#edf0f5', borderColor: '#c9d1dc' },
  statusBannerSuccess: { backgroundColor: '#edf2e8', borderColor: '#c8d1bf' },
  statusBannerWarning: { backgroundColor: '#f7ebd8', borderColor: '#dfc39d' },
  statusBannerCopy:    { flex: 1, gap: 4 },
  statusBannerActions: { gap: 8, alignItems: 'flex-end' },
  statusBannerTitle:   { color: '#2a2218', fontWeight: '800' },
  statusBannerText:    { color: '#6f604d', lineHeight: 19 },
  statusBannerMeta:    { color: '#6d5d49', fontWeight: '700' },
  surveyMetaRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 4, paddingVertical: 6
  },
  pageIndicator:  { color: '#6b7280', fontWeight: '600' },
  startedAtText:  { fontSize: 12, color: '#6b7280' },
  formGrid:       { gap: 12 },
  formField:      { gap: 6 },
  fieldLabel:     { color: '#725f47', fontWeight: '800', letterSpacing: 0.5 },
  genderRow:      { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  genderButton: {
    borderWidth: 1, borderColor: '#d7c7aa', backgroundColor: '#fffdf8',
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9
  },
  genderButtonActive:     { borderColor: '#1d3557', backgroundColor: '#1d3557' },
  genderButtonText:       { color: '#2a2218', fontWeight: '700' },
  genderButtonTextActive: { color: '#fffaf0' },
  readOnlyCard: {
    backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#d9c8ab',
    borderRadius: 12, padding: 16, gap: 14, marginBottom: 4,
  },
  readOnlyBanner: {
    color: '#7a664f', fontWeight: '700', letterSpacing: 0.3,
    backgroundColor: '#fef9ec', borderRadius: 6, paddingHorizontal: 10,
    paddingVertical: 6, borderWidth: 1, borderColor: '#f0d98a', textAlign: 'center',
  },
  readOnlyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#ede4d0',
  },
  readOnlyIcon:   {},
  readOnlyTexts:  { flex: 1 },
  readOnlyLabel:  { color: '#a08060', letterSpacing: 0.6, fontWeight: '700', textTransform: 'uppercase', fontSize: 10 },
  readOnlyValue:  { color: '#2a2218', fontWeight: '600', marginTop: 1 },
  startRow:       { alignItems: 'stretch', marginTop: 8 },
  startButtonContent: { minHeight: 48 },
  questionViewport:   { flex: 1, minHeight: 0 },
  questionList:       { flex: 1, minHeight: 0 },
  questionListContent: { paddingBottom: 16 },
  footerBar: {
    borderWidth: 1, borderColor: '#d8c7aa', borderRadius: 12,
    backgroundColor: '#fffaf0', padding: 10
  },
  footer:             { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  footerButton:       { flex: 1 },
  footerButtonContent: { minHeight: 46 }
});