import NetInfo from '@react-native-community/netinfo';
import { Platform } from 'react-native';

import { apiConfig } from '../config/api';
import { getApiErrorMessage } from './apiClient';
import { getItem, getJson, setJson, storageKeys } from './storage';

/**
 * Returns a stable device identifier that works without any third-party library.
 * Priority:
 *   1. packet.deviceId   — set by the app if react-native-device-info is available
 *   2. Platform.OS + Version + a fingerprint derived from the userAgentString
 *   3. Fallback label   — still better than the hardcoded 'react-native-cli'
 */
function resolveDeviceId(packet) {
  if (packet.deviceId && typeof packet.deviceId === 'string' && packet.deviceId.trim()) {
    return packet.deviceId.trim();
  }

  const os      = Platform.OS || 'unknown';
  const version = Platform.Version ? String(Platform.Version) : 'unknown';

  // Build a short fingerprint from the userAgent string so different devices
  // on the same OS/version still get distinct identifiers.
  const ua = packet.userAgentString || packet.userAgent || '';
  let fingerprint = '';
  if (ua) {
    let hash = 0;
    for (let i = 0; i < ua.length; i++) {
      hash = ((hash << 5) - hash + ua.charCodeAt(i)) | 0;
    }
    fingerprint = `-${Math.abs(hash).toString(36)}`;
  }

  return `${os}-${version}${fingerprint}`;
}

function encodeQuestionnaireKey(questionnaireId) {
  const value = parseInt(questionnaireId, 10);
  if (!value || value <= 0) return null;

  const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let encoded = '';
  let current = value;

  while (current > 0) {
    const remainder = current % 36;
    current = Math.floor(current / 36);
    encoded = digits[remainder] + encoded;
  }

  return `QNR${encoded || '0'}`;
}

function toPositiveInt(value) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildQuestionMap(survey) {
  const map = {};
  const pages = Array.isArray(survey?.pages) ? survey.pages : [];
  pages.forEach(page => {
    (page.questions || []).forEach(q => {
      map[q.id] = q;
      (q.subQuestions || []).forEach(sq => { map[sq.id] = sq; });
    });
  });
  return map;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extractQuestionNumericId(question, fallbackQuestionId) {
  const rawId = question?.sourceQuestionId || String(fallbackQuestionId || '').replace(/^qq?-/, '');
  return toPositiveInt(rawId);
}

function buildAnswerRecord({
  idQuestion,
  optionCode = '',
  responseText = '',
  additionalText = '',
  answerWeight = null
}) {
  return {
    id_question: idQuestion,
    cod_option_selected: optionCode ? String(optionCode) : '',
    txt_question_response: responseText != null ? String(responseText) : '',
    txt_additional_text_response: additionalText != null ? String(additionalText) : '',
    num_answer_weight: toNumber(answerWeight),
    num_answer_score: null,
  };
}

function getChoiceState(value) {
  if (Array.isArray(value)) {
    return {
      values: value.map(item => String(item)),
      additionalTextByOption: {}
    };
  }

  if (!isRecord(value)) {
    return {
      values:
        value === null || value === undefined || value === ''
          ? []
          : [String(value)],
      additionalTextByOption: {}
    };
  }

  const selectedValue =
    value.value ?? value.selected ?? value.response ?? null;
  const selectedValues = Array.isArray(value.values)
    ? value.values
    : Array.isArray(value.selectedValues)
      ? value.selectedValues
      : selectedValue !== null && selectedValue !== undefined && selectedValue !== ''
        ? [selectedValue]
        : [];

  return {
    values: selectedValues.map(item => String(item)).filter(Boolean),
    additionalTextByOption: isRecord(value.additionalTextByOption)
      ? value.additionalTextByOption
      : {}
  };
}

function resolveOption(options, selectedValue) {
  return (Array.isArray(options) ? options : []).find(option =>
    String(option?.value) === String(selectedValue) ||
    String(option?.code || '') === String(selectedValue)
  ) || null;
}

function buildChoiceAnswerRecords(question, idQuestion, value) {
  const state = getChoiceState(value);
  if (!state.values.length) {
    return [];
  }

  return state.values.map(selectedValue => {
    const option = resolveOption(question.options, selectedValue);
    return buildAnswerRecord({
      idQuestion,
      optionCode: option?.code || option?.value || selectedValue,
      responseText: option?.label || selectedValue,
      additionalText: state.additionalTextByOption?.[selectedValue] || '',
      answerWeight: option?.scoreValue ?? null
    });
  });
}

function buildGroupedAnswerRecords(question, value) {
  if (!isRecord(value) || !Array.isArray(question?.subQuestions)) {
    return [];
  }

  return question.subQuestions.flatMap(subQuestion => {
    const rowQuestionId = extractQuestionNumericId(subQuestion, subQuestion?.id);
    if (!rowQuestionId) {
      return [];
    }

    const rowAnswer = value[subQuestion.id];
    const rowState = getChoiceState(rowAnswer);
    const rowOptions =
      Array.isArray(subQuestion.options) && subQuestion.options.length
        ? subQuestion.options
        : question.options || [];

    return rowState.values.map(selectedValue => {
      const option = resolveOption(rowOptions, selectedValue);
      return buildAnswerRecord({
        idQuestion: rowQuestionId,
        optionCode: option?.code || option?.value || selectedValue,
        responseText: option?.label || selectedValue,
        additionalText: rowState.additionalTextByOption?.[selectedValue] || '',
        answerWeight: option?.scoreValue ?? null
      });
    });
  });
}

function buildTextualAnswerRecord(question, idQuestion, value) {
  if (isRecord(value)) {
    if (value.uri || value.fileName) {
      return [
        buildAnswerRecord({
          idQuestion,
          responseText: value.fileName || value.uri,
          additionalText: value.uri || ''
        })
      ];
    }

    const response =
      value.value ?? value.selected ?? value.response ?? value.uri ?? value.fileName ?? '';
    if (response === '') {
      return [];
    }

    return [
      buildAnswerRecord({
        idQuestion,
        responseText: response,
        additionalText: value.additionalText || ''
      })
    ];
  }

  if (value === null || value === undefined || value === '') {
    return [];
  }

  return [
    buildAnswerRecord({
      idQuestion,
      responseText: value
    })
  ];
}

function buildAnswerPayloads(answers, survey) {
  if (!answers || typeof answers !== 'object') return [];
  const questionMap = buildQuestionMap(survey);

  return Object.entries(answers).flatMap(([questionId, value]) => {
    const question = questionMap[questionId] || {};
    const idQuestion = extractQuestionNumericId(question, questionId);

    if (!idQuestion) return [];
    if (value === null || value === undefined || value === '') return [];

    if (question.type === 'MATRIX_PAIR' || question.type === 'GROUPED_LIST' || question.type === 'GROUPED_SINGLE' || question.type === 'GROUPED_MULTI') {
      return buildGroupedAnswerRecords(question, value);
    }

    if (question.type === 'LIST' || question.type === 'SINGLE_CHOICE' || question.type === 'MULTIPLE_CHOICE' || question.type === 'YSNO' || question.type === 'RATING') {
      return buildChoiceAnswerRecords(question, idQuestion, value);
    }

    return buildTextualAnswerRecord(question, idQuestion, value);
  });
}

function normalizeCaptureArtifact(capture) {
  if (!isRecord(capture)) {
    return null;
  }

  const photo =
    (isRecord(capture.composedPhoto) && capture.composedPhoto) ||
    (isRecord(capture.sourcePhoto) && capture.sourcePhoto) ||
    (capture.uri
      ? {
          uri: capture.uri,
          fileName: capture.fileName || null,
          type: capture.type || 'image/jpeg',
        }
      : null);

  return {
    ...capture,
    photo,
    location: isRecord(capture.location) ? capture.location : null,
  };
}

function buildCapturePhotoSummary(packet) {
  return packet.capturePhotoSummary || [
    ['START', normalizeCaptureArtifact(packet.surveyStartCapture)],
    ['END', normalizeCaptureArtifact(packet.surveyEndCapture)],
  ]
    .map(([label, capture]) => {
      const fileName =
        capture?.photo?.fileName ||
        String(capture?.photo?.uri || '').split('/').filter(Boolean).pop() ||
        '';
      return fileName ? `${label}:${fileName}` : null;
    })
    .filter(Boolean)
    .join(' | ')
    .slice(0, 96);
}

function buildBaseSurveyPayload(packet) {
  const captureSummary = buildCapturePhotoSummary(packet);

  return {
    id_campaign: toPositiveInt(packet.campaignId),
    id_campaign_wave: toPositiveInt(packet.waveId) || null,
    id_questionnaire: toPositiveInt(packet.questionnaireId),
    txt_responder_name: packet.respondentName || `Mobile Respondent ${packet.respondentId ?? ''}`.trim(),
    txt_email_id: packet.email || null,
    txt_phone_number_contacted: packet.phone || null,
    txt_survey_conducted_by:
      packet.submittedByLoginId || packet.submittedByName || packet.submittedBy || 'mobile-user',
    num_response_score: packet.score != null ? Math.round(toNumber(packet.score) ?? 0) : 0,
    dat_time_survey_start: packet.startedAt || packet.capturedAt || null,
    dat_time_survey_end: packet.capturedAt || new Date().toISOString(),
    cod_channel: 'MOB',
    cod_language: 'EN',
    txt_device_id: resolveDeviceId(packet),
    enu_response_status: 'P',
    flg_inbound_origin: packet.isPublicSurvey ? 'Y' : 'N',
    flg_anonymous_response: packet.anonymousResponse ? 'Y' : 'N',
    flg_allow_clarif_contact: packet.allowClarifyContact ? 'Y' : 'N',
    answers: buildAnswerPayloads(packet.answers, packet.survey),
    txt_ip_address: packet.ipAddress || null,
    txt_user_agent: packet.userAgent || null,
    txt_os_used: packet.osUsed || null,
    txt_browser_used: packet.browserUsed || null,
    txt_user_agent_string: packet.userAgentString || null,
    // ✅ Read directly from nested location first, then fall back to flat fields
    // Avoids null when locationStatus gate blocked the flat fields from being set
    num_latitude_start:
      toNumber(normalizeCaptureArtifact(packet.surveyStartCapture)?.location?.latitude) ??
      toNumber(packet.startLatitude) ??
      null,
    num_longitude_start:
      toNumber(normalizeCaptureArtifact(packet.surveyStartCapture)?.location?.longitude) ??
      toNumber(packet.startLongitude) ??
      null,
    num_latitude_end:
      toNumber(normalizeCaptureArtifact(packet.surveyEndCapture)?.location?.latitude) ??
      toNumber(packet.endLatitude) ??
      null,
    num_longitude_end:
      toNumber(normalizeCaptureArtifact(packet.surveyEndCapture)?.location?.longitude) ??
      toNumber(packet.endLongitude) ??
      null,
    txt_suppl_info1: captureSummary || null,
    bin_recording_path: packet.recordingPath || captureSummary || null,
  };
}

function buildPublicSurveyPayload(packet, publicKey) {
  return {
    public_key:             publicKey,
    ...buildBaseSurveyPayload(packet),
  };
}

function buildAuthenticatedSurveyPayload(packet) {
  return {
    ...buildBaseSurveyPayload(packet),
  };
}

function buildAuthenticatedSubmissionUrls(packet) {
  const urls = [`${apiConfig.apiUrl}/questionnaires/responses/submit/`];

  if (packet?.campaignId || packet?.waveId) {
    urls.push(`${apiConfig.apiUrl}/field-ops/surveys/submit/`);
  }

  urls.push(`${apiConfig.apiUrl}/cmp-response/`);
  return [...new Set(urls)];
}

export class OfflineQueueService {
  constructor() {

    this._connectivityUnsubscribe = null;
  
    this._dispatch = null;
  }

  setDispatch(dispatch) {
    this._dispatch = dispatch;
  }

  async list() {
    return getJson(storageKeys.pendingResponses, []);
  }

  async enqueue(packet) {
    const queue = await this.list();
    queue.unshift(packet);
    await setJson(storageKeys.pendingResponses, queue);
  }

  async clear() {
    await setJson(storageKeys.pendingResponses, []);
  }

  async getPendingCount() {
    const queue = await this.list();
    return queue.filter(item => item.syncStatus !== 'synced').length;
  }
  startConnectivityWatch() {
    if (this._connectivityUnsubscribe) return;

    this._connectivityUnsubscribe = NetInfo.addEventListener(async state => {
      if (!state.isConnected) return;

      const pendingCount = await this.getPendingCount();
      if (pendingCount === 0) return;

      if (this._dispatch) {
        // Dynamic import avoids a circular-dependency at module load time
        const { pushSyncReadyNotification } = await import(
          '../store/slices/notificationsSlice'
        );
        this._dispatch(pushSyncReadyNotification({ pendingCount }));
      }
    });
  }

  /** Stop the connectivity watcher (call on sign-out). */
  stopConnectivityWatch() {
    if (this._connectivityUnsubscribe) {
      this._connectivityUnsubscribe();
      this._connectivityUnsubscribe = null;
    }
  }

  async sync() {
    const network = await NetInfo.fetch();
    if (!network.isConnected) {
      return { synced: 0, failed: 0 };
    }

    const token = await getItem(storageKeys.authToken);

    console.log('=== OFFLINE QUEUE SYNC START ===');
    console.log('Token found:', token ? 'YES (' + token.slice(0, 15) + '...)' : 'NO TOKEN');
    console.log('API URL:', apiConfig.apiUrl);

    const queue     = await this.list();
    console.log('Queue length:', queue.length);

    let synced      = 0;
    let failed      = 0;
    const nextQueue = [];

    for (const packet of queue) {
      if (packet.syncStatus === 'synced') { synced++; continue; }

      const questionnaireId = packet.questionnaireId || packet.surveyId;
      const publicKey       = encodeQuestionnaireKey(questionnaireId);

      console.log('--- Packet ---');
      console.log('  campaignId:', packet.campaignId);
      console.log('  questionnaireId:', questionnaireId);
      console.log('  publicKey:', publicKey);
      console.log('  answers count:', packet.answers ? Object.keys(packet.answers).length : 0);

      if (!publicKey) {
        failed++;
        nextQueue.push({ ...packet, syncStatus: 'failed', lastError: `Invalid questionnaireId: "${questionnaireId}"` });
        continue;
      }

      
      const isPublic = packet.isPublicSurvey === true;

      const urls = isPublic
        ? [`${apiConfig.apiUrl}/public-surveys/${publicKey}/responses/`]
        : buildAuthenticatedSubmissionUrls(packet);

      const payload = isPublic
        ? buildPublicSurveyPayload(packet, publicKey)
        : buildAuthenticatedSurveyPayload(packet);

      console.log('  isPublic:', isPublic);
      console.log('  POST URLs:', urls.join(' | '));
      console.log('  Payload:', JSON.stringify(payload));

      try {
        let lastError = null;
        let response = null;
        let responseText = '';
        let responseData = {};

        for (const url of urls) {
          const currentResponse = await fetch(url, {
            method:  'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept:         'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(payload),
          });

          const currentText = await currentResponse.text();
          console.log('  Response status:', currentResponse.status, 'for', url);
          console.log('  Response body:', currentText);

          let currentData = {};
          try { currentData = JSON.parse(currentText); } catch { /* raw */ }

          if (currentResponse.ok) {
            response = currentResponse;
            responseText = currentText;
            responseData = currentData;
            break;
          }

          const errMsg =
            currentData?.message ||
            currentData?.errors ||
            currentData?.detail ||
            currentText ||
            `HTTP ${currentResponse.status}`;
          lastError = new Error(`[${currentResponse.status}] ${errMsg}`);

          if (![404, 405].includes(currentResponse.status)) {
            break;
          }
        }

        if (!response?.ok) {
          throw lastError || new Error(responseText || 'Unable to sync the survey response.');
        }

        console.log('  ✅ SUCCESS');
        synced++;

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.log('  ❌ ERROR:', errorMessage);

        failed++;
        nextQueue.push({
          ...packet,
          syncStatus:  'failed',
          lastError:   errorMessage,
          lastAttempt: new Date().toISOString(),
        });
      }
    }

    console.log(`=== SYNC DONE: synced=${synced} failed=${failed} ===`);
    await setJson(storageKeys.pendingResponses, nextQueue);
    return { synced, failed };
  }
}

export const offlineQueueService = new OfflineQueueService();
