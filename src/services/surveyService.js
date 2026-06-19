import { calculateSurveyScore } from '../engines/scoreEngine';
import { apiClient, getApiErrorMessage, unwrapApiObject } from './apiClient';
import { campaignService } from './campaignService';
import { offlineQueueService } from './offlineQueue';
import { getJson, setJson, storageKeys } from './storage';

const CHOICE_TYPES = new Set([
  'LIST',
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'MATRIX_PAIR',
  'GROUPED_LIST',
  'GROUPED_SINGLE',
  'GROUPED_MULTI'
]);

const GROUPED_TYPES = new Set([
  'MATRIX_PAIR',
  'GROUPED_LIST',
  'GROUPED_SINGLE',
  'GROUPED_MULTI'
]);

const LEGACY_DISPLAY_TYPE_FALLBACKS = Object.freeze({
  D: { type: 'DATE' },
  E: { type: 'EMAIL' },
  GX: { type: 'MATRIX_PAIR' },
  GL: { type: 'GROUPED_LIST' },
  GM: { type: 'GROUPED_MULTI' },
  GS: { type: 'GROUPED_SINGLE' },
  L: { type: 'LIST' },
  M: { type: 'MULTIPLE_CHOICE' },
  N: { type: 'NUMBER' },
  O: { type: 'SINGLE_CHOICE' },
  P: { type: 'PHONE' },
  R: { type: 'RATING', uiVariant: 'stars' },
  RL: { type: 'RATING', uiVariant: 'stars' },
  S: { type: 'SINGLE_CHOICE' },
  y: { type: 'YSNO', defaultOptions: 'yes_no' }
});

const LEGACY_BASE_TYPE_FALLBACKS = Object.freeze({
  A: { type: 'MEDIA' },
  D: { type: 'DATE' },
  E: { type: 'EMAIL' },
  H: { type: 'HEADER' },
  L: { type: 'LIST' },
  N: { type: 'NUMBER' },
  O: { type: 'SINGLE_CHOICE' },
  P: { type: 'PHONE' },
  R: { type: 'RATING', uiVariant: 'stars' },
  T: { type: 'TEXT' },
  Y: { type: 'YSNO', defaultOptions: 'yes_no' }
});

export const LEGACY_QUESTION_TYPES = Object.freeze({
  ASP:  { type: 'TEXT' },
  AUDO: { type: 'MEDIA', mediaKind: 'audio' },
  AVGL: { type: 'RATING', uiVariant: 'average' },
  DATE: { type: 'DATE' },
  EMAIL: { type: 'EMAIL' },
  FOTO: { type: 'MEDIA', mediaKind: 'photo' },
  GRPL: { type: 'GROUPED_LIST', defaultOptions: 'yes_no' },
  GRPM: { type: 'GROUPED_MULTI', defaultOptions: 'yes_no' },
  GRPS: { type: 'GROUPED_SINGLE', defaultOptions: 'yes_no' },
  HEAD: { type: 'HEADER' },
  LIST: { type: 'LIST', defaultOptions: 'yes_no' },
  MAIL: { type: 'EMAIL' },
  MULT: { type: 'MULTIPLE_CHOICE', defaultOptions: 'yes_no' },
  NUM:  { type: 'NUMBER' },
  NUMB: { type: 'NUMBER' },
  PAIR: { type: 'MATRIX_PAIR', defaultOptions: 'yes_no' },
  PHON: { type: 'PHONE' },
  RATE: { type: 'RATING', uiVariant: 'stars' },
  SLID: { type: 'RATING', uiVariant: 'slider' },
  SMIL: { type: 'RATING', uiVariant: 'sentiment' },
  TEXT: { type: 'TEXT' },
  VIDO: { type: 'MEDIA', mediaKind: 'video' },
  SNGL: { type: 'SINGLE_CHOICE', defaultOptions: 'yes_no' },
  YSNO: { type: 'YSNO', defaultOptions: 'yes_no' },
  LABL: { type: 'TEXT' },
});

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function cleanCode(value) {
  return cleanString(value).toUpperCase();
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toFiniteNumber(value) {
  if (isRecord(value) && 'parsedValue' in value) {
    return toFiniteNumber(value.parsedValue);
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isSentinelValue(value) {
  return value === 32767 || value === -32768 || value === '32767' || value === '-32768';
}

function sanitizeFiniteNumber(value, fallback = null) {
  const parsed = toFiniteNumber(value);
  if (parsed === null || isSentinelValue(parsed)) {
    return fallback;
  }
  return parsed;
}

function sanitizePositiveInteger(value, fallback = null) {
  const parsed = sanitizeFiniteNumber(value, fallback);
  if (parsed === null) {
    return fallback;
  }
  const rounded = Math.round(parsed);
  return rounded > 0 ? rounded : fallback;
}

function sanitizeText(value, fallback = '') {
  const resolved = cleanString(value);
  return resolved || fallback;
}

function sanitizeId(value) {
  if (isRecord(value)) {
    const candidates = [value.id, value.id_question, value.id_option, value.cod_option, value.value];
    for (const candidate of candidates) {
      const resolved = sanitizeId(candidate);
      if (resolved) {
        return resolved;
      }
    }
    return null;
  }

  if (value === null || value === undefined) {
    return null;
  }

  const textValue = String(value).trim();
  return textValue && !isSentinelValue(textValue) ? textValue : null;
}

function firstDefinedValue(source, keys) {
  if (!isRecord(source)) {
    return null;
  }

  for (const key of keys) {
    const value = source[key];
    if (value !== null && value !== undefined && value !== '') {
      return value;
    }
  }

  return null;
}

function sanitizeReferenceToken(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value).trim().toLowerCase();
}

function uniqueStrings(values) {
  return [...new Set(toArray(values).map(sanitizeReferenceToken).filter(Boolean))];
}

function toStringArray(value) {
  if (Array.isArray(value)) {
    return value.flatMap(item => toStringArray(item));
  }

  if (typeof value === 'string' || typeof value === 'number') {
    const textValue = String(value).trim();
    return textValue ? [textValue] : [];
  }

  return [];
}

function toCodeArray(value) {
  return uniqueStrings(
    toStringArray(value).map(item => item.toUpperCase())
  );
}

function buildQuestionReferenceTokens({
  id,
  sourceQuestionId,
  questionnaireQuestionId,
  code,
  rawCode
}) {
  return uniqueStrings([
    id,
    sourceQuestionId,
    questionnaireQuestionId,
    code,
    rawCode,
    sourceQuestionId ? `q-${sourceQuestionId}` : null,
    questionnaireQuestionId ? `qq-${questionnaireQuestionId}` : null,
  ]);
}

function buildGoogleMapsUrl(latitude, longitude) {
  const lat = sanitizeFiniteNumber(latitude, null);
  const lon = sanitizeFiniteNumber(longitude, null);

  if (lat === null || lon === null) {
    return null;
  }

  return `https://www.google.com/maps?q=${lat},${lon}`;
}

function uniqueBy(items, keyGetter) {
  const seen = new Set();
  const result = [];

  (Array.isArray(items) ? items : []).forEach((item, index) => {
    const key = keyGetter(item, index);
    if (!key || seen.has(key)) {
      return;
    }
    seen.add(key);
    result.push(item);
  });

  return result;
}

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

// ---------------------------------------------------------------------------
// Questionnaire ID extraction — covers every known field name your API uses
// ---------------------------------------------------------------------------

function extractQuestionnaireId(rawCampaign) {
  const candidates = [
    rawCampaign?.id_questionnaire,
    rawCampaign?.questionnaire_id,
    rawCampaign?.questionnaireId,
    rawCampaign?.id_survey,
    rawCampaign?.survey_id,
    rawCampaign?.fk_questionnaire,
    rawCampaign?.fk_id_questionnaire,
    rawCampaign?.questionnaire,
  ];

  return sanitizeId(
    candidates.find(candidate => candidate !== null && candidate !== undefined && candidate !== '')
  );
}

// ---------------------------------------------------------------------------
// Questionnaire fuzzy-match scoring
// ---------------------------------------------------------------------------

function scoreQuestionnaireMatch(questionnaire, campaign) {
  const campaignKeywords = [
    cleanString(campaign?.name),
    cleanString(campaign?.code),
    cleanString(campaign?.subtitle),
    cleanString(campaign?.campaignType),
    cleanString(campaign?.raw?.txt_campaign_name),
  ]
    .filter(Boolean)
    .map(value => value.toLowerCase());

  const questionnaireText = [
    cleanString(questionnaire?.txt_questionnaire_name),
    cleanString(questionnaire?.txt_questionnaire_category),
    cleanString(questionnaire?.txt_target_audience),
    cleanString(questionnaire?.txt_research_objective),
  ]
    .join(' ')
    .toLowerCase();

  return campaignKeywords.reduce((score, keyword) => {
    if (!keyword) {
      return score;
    }
    if (questionnaireText.includes(keyword)) {
      return score + keyword.length + 10;
    }
    if (keyword.length > 4 && questionnaireText.includes(keyword.slice(0, 4))) {
      return score + 4;
    }
    return score;
  }, 0);
}

// ---------------------------------------------------------------------------
// Questionnaire normalisation
// ---------------------------------------------------------------------------

function normalizeQuestionnaire(questionnaire) {
  return {
    id:            sanitizeId(questionnaire?.id_questionnaire),
    name:          sanitizeText(questionnaire?.txt_questionnaire_name, 'Questionnaire'),
    category:      cleanString(questionnaire?.txt_questionnaire_category),
    objective:     cleanString(questionnaire?.txt_research_objective),
    questionCount: sanitizePositiveInteger(questionnaire?.question_count ?? questionnaire?.num_questions, 0) || 0,
    isAssessment:      questionnaire?.flg_assessment === 'Y',
    passScore:         sanitizeFiniteNumber(questionnaire?.num_pass_score, null),
    maxMinutes:        sanitizeFiniteNumber(questionnaire?.num_max_minutes_to_respond, null),
    showScoreOnSubmit: questionnaire?.flg_show_score_on_submit === 'Y',
    isPublicSurvey:    questionnaire?.flg_public === 'Y',
    raw: questionnaire,
  };
}

// ---------------------------------------------------------------------------
// Question record extraction helpers
// ---------------------------------------------------------------------------

function extractQuestionWrapper(record) {
  if (!isRecord(record)) {
    return {};
  }
  if (isRecord(record.question) && (isRecord(record.question.id_question) || 'txt_question_num' in record.question)) {
    return record.question;
  }
  if ('id_question' in record || 'txt_question_num' in record || 'num_question_page' in record) {
    return record;
  }
  return {};
}

function extractQuestionDefinition(source) {
  if (!isRecord(source)) {
    return null;
  }
  if (isRecord(source.id_question)) {
    return source.id_question;
  }
  if (isRecord(source.question) && 'txt_question_text' in source.question) {
    return source.question;
  }
  if ('txt_question_text' in source || 'cod_question_type' in source) {
    return source;
  }
  return null;
}

function extractTypeMeta(questionDefinition) {
  return isRecord(questionDefinition?.cod_question_type) ? questionDefinition.cod_question_type : {};
}

function resolveLegacyQuestionType(typeCode, displayType, baseType) {
  return (
    LEGACY_QUESTION_TYPES[typeCode] ||
    LEGACY_DISPLAY_TYPE_FALLBACKS[displayType] ||
    LEGACY_BASE_TYPE_FALLBACKS[baseType] ||
    { type: 'TEXT' }
  );
}

// ---------------------------------------------------------------------------
// Option normalisation
// ---------------------------------------------------------------------------

function normalizeOptionRecord(rawOption, index, questionId) {
  const option = isRecord(rawOption?.option) ? rawOption.option : rawOption;
  const optionDetails = isRecord(rawOption?.option_details) ? rawOption.option_details : option;
  const optionValue = sanitizeId(rawOption?.cod_option) || sanitizeId(option?.cod_option) || `${index + 1}`;
  const label =
    sanitizeText(rawOption?.txt_option_text) ||
    sanitizeText(optionDetails?.txt_option_text) ||
    sanitizeText(option?.txt_option_text) ||
    `Option ${index + 1}`;

  return {
    id: `${questionId}-option-${optionValue}`,
    value: optionValue,
    label,
    sequence:
      sanitizePositiveInteger(rawOption?.num_display_sequence) ||
      sanitizePositiveInteger(optionDetails?.num_display_sequence) ||
      index + 1,
    capturesAdditionalText:
      cleanCode(
        rawOption?.flg_capture_addl_text ||
        optionDetails?.flg_capture_addl_text ||
        option?.flg_capture_addl_text
      ) === 'Y',
    additionalTextPrompt:
      sanitizeText(rawOption?.txt_additional_text_prompt) ||
      sanitizeText(optionDetails?.txt_additional_text_prompt) ||
      sanitizeText(option?.txt_additional_text_prompt) ||
      'Please specify',
    scoreValue:
      sanitizeFiniteNumber(rawOption?.num_answer_weight) ??
      sanitizeFiniteNumber(optionDetails?.num_answer_weight) ??
      sanitizeFiniteNumber(option?.num_answer_weight),
    linkQuestionId:
      sanitizeId(
        firstDefinedValue(rawOption, [
          'linkQuestionId',
          'id_link_question',
          'id_linked_question',
          'id_target_question',
          'id_link_questionnaire_question'
        ])
      ) ||
      sanitizeId(
        firstDefinedValue(optionDetails, [
          'linkQuestionId',
          'id_link_question',
          'id_linked_question',
          'id_target_question',
          'id_link_questionnaire_question'
        ])
      ) ||
      sanitizeId(
        firstDefinedValue(option, [
          'linkQuestionId',
          'id_link_question',
          'id_linked_question',
          'id_target_question',
          'id_link_questionnaire_question'
        ])
      ),
    linkQuestionRef:
      sanitizeText(
        firstDefinedValue(rawOption, [
          'linkQuestionRef',
          'txt_link_question_ref',
          'txt_link_question',
          'txt_target_question_ref',
          'targetQuestionRef'
        ])
      ) ||
      sanitizeText(
        firstDefinedValue(optionDetails, [
          'linkQuestionRef',
          'txt_link_question_ref',
          'txt_link_question',
          'txt_target_question_ref',
          'targetQuestionRef'
        ])
      ) ||
      sanitizeText(
        firstDefinedValue(option, [
          'linkQuestionRef',
          'txt_link_question_ref',
          'txt_link_question',
          'txt_target_question_ref',
          'targetQuestionRef'
        ])
      ),
    qualifyingResponse:
      cleanCode(
        rawOption?.flg_qualifying_response ||
        optionDetails?.flg_qualifying_response ||
        option?.flg_qualifying_response
      ) === 'Y',
    escalation:
      cleanCode(
        rawOption?.flg_escalation_reqd ||
        optionDetails?.flg_escalation_reqd ||
        option?.flg_escalation_reqd
      ) === 'Y',
    code: sanitizeText(rawOption?.cod_option || optionDetails?.cod_option || option?.cod_option || optionValue),
    isDummy: false,
    raw: rawOption,
  };
}

function buildChoiceDefaults(questionId) {
  return [
    {
      id: `${questionId}-option-yes`,
      value: 'YES',
      label: 'Yes',
      sequence: 1,
      capturesAdditionalText: false,
      additionalTextPrompt: 'Please specify',
      scoreValue: 1,
      isDummy: true,
    },
    {
      id: `${questionId}-option-no`,
      value: 'NO',
      label: 'No',
      sequence: 2,
      capturesAdditionalText: false,
      additionalTextPrompt: 'Please specify',
      scoreValue: 0,
      isDummy: true,
    },
  ];
}

function buildRatingDefaults(questionId, legacyTypeCode, ratingLevels) {
  const total = ratingLevels || 5;

  if (legacyTypeCode === 'SMIL') {
    const labelsByScale = {
      3: ['Unhappy', 'Neutral', 'Happy'],
      4: ['Very Unhappy', 'Unhappy', 'Happy', 'Very Happy'],
      5: ['Very Unhappy', 'Unhappy', 'Neutral', 'Happy', 'Very Happy'],
    };
    const labels = labelsByScale[total] || labelsByScale[5];
    return labels.map((label, index) => ({
      id: `${questionId}-rating-${index + 1}`,
      value: String(index + 1),
      label,
      sequence: index + 1,
      capturesAdditionalText: false,
      additionalTextPrompt: 'Please specify',
      scoreValue: index + 1,
      isDummy: true,
    }));
  }

  return Array.from({ length: total }, (_, index) => ({
    id: `${questionId}-rating-${index + 1}`,
    value: String(index + 1),
    label: String(index + 1),
    sequence: index + 1,
    capturesAdditionalText: false,
    additionalTextPrompt: 'Please specify',
    scoreValue: index + 1,
    isDummy: true,
  }));
}

function buildDefaultOptions(questionId, typeConfig, legacyTypeCode, ratingLevels) {
  if (typeConfig.type === 'RATING') {
    return buildRatingDefaults(questionId, legacyTypeCode, ratingLevels);
  }
  if (CHOICE_TYPES.has(typeConfig.type)) {
    return buildChoiceDefaults(questionId);
  }
  return [];
}

function resolveSharedSubQuestionOptions(subQuestions) {
  if (!Array.isArray(subQuestions) || !subQuestions.length) {
    return [];
  }

  const optionSets = subQuestions
    .map(subQuestion => (Array.isArray(subQuestion.options) ? subQuestion.options : []))
    .filter(optionSet => optionSet.length > 0);

  if (!optionSets.length) {
    return [];
  }

  const firstSignature = optionSets[0].map(option => `${option.value}:${option.label}`).join('|');
  const allShared = optionSets.every(
    optionSet => optionSet.map(option => `${option.value}:${option.label}`).join('|') === firstSignature
  );

  return allShared ? optionSets[0] : [];
}

// ---------------------------------------------------------------------------
// Condition / navigation rule normalisation
// ---------------------------------------------------------------------------

function normalizeConditionNode(node) {
  if (!node || !isRecord(node)) {
    return null;
  }

  if (Array.isArray(node.all)) {
    return { all: node.all.map(normalizeConditionNode).filter(Boolean) };
  }

  if (Array.isArray(node.any)) {
    return { any: node.any.map(normalizeConditionNode).filter(Boolean) };
  }

  if (node.showIf) {
    return normalizeConditionNode(node.showIf);
  }

  const questionId =
    sanitizeId(node.questionId) ||
    sanitizeId(node.field) ||
    sanitizeId(node.question) ||
    sanitizeId(node.sourceQuestionId);
  const operator = cleanString(node.operator || node.comparator || 'equals').toLowerCase();

  if (!questionId) {
    return null;
  }

  return {
    questionId,
    operator,
    value: node.value ?? node.compareTo ?? node.expectedValue ?? null,
  };
}

function normalizeNavigationRule(rule) {
  if (!rule || !isRecord(rule)) {
    return null;
  }

  return {
    when: normalizeConditionNode(rule.when || rule.condition || rule.showIf || rule),
    targetPageId: sanitizeId(rule.targetPageId || rule.nextPageId || rule.gotoPageId),
    targetQuestionId: sanitizeId(rule.targetQuestionId || rule.gotoQuestionId),
  };
}

function normalizeRuntimeLinkRule(rule) {
  if (!rule || !isRecord(rule)) {
    return null;
  }

  return {
    sourceQuestionId: sanitizeId(
      firstDefinedValue(rule, ['sourceQuestionId', 'source_question_id', 'id_source_question'])
    ),
    sourceSubQuestionId: sanitizeId(
      firstDefinedValue(rule, ['sourceSubQuestionId', 'source_sub_question_id', 'id_source_sub_question'])
    ),
    targetQuestionId: sanitizeId(
      firstDefinedValue(rule, ['targetQuestionId', 'target_question_id', 'id_target_question'])
    ),
    targetSubQuestionId: sanitizeId(
      firstDefinedValue(rule, ['targetSubQuestionId', 'target_sub_question_id', 'id_target_sub_question'])
    ),
    prerequisiteQuestionId: sanitizeId(
      firstDefinedValue(rule, ['prerequisiteQuestionId', 'prerequisite_question_id', 'id_prerequisite_question'])
    ),
    sourceQuestionRefs: uniqueStrings(
      toStringArray(
        firstDefinedValue(rule, ['sourceQuestionRefs', 'source_question_refs', 'sourceQuestionRef'])
      )
    ),
    sourceSubQuestionRefs: uniqueStrings(
      toStringArray(
        firstDefinedValue(rule, ['sourceSubQuestionRefs', 'source_sub_question_refs', 'sourceSubQuestionRef'])
      )
    ),
    targetQuestionRefs: uniqueStrings(
      toStringArray(
        firstDefinedValue(rule, ['targetQuestionRefs', 'target_question_refs', 'targetQuestionRef'])
      )
    ),
    targetSubQuestionRefs: uniqueStrings(
      toStringArray(
        firstDefinedValue(rule, ['targetSubQuestionRefs', 'target_sub_question_refs', 'targetSubQuestionRef'])
      )
    ),
    prerequisiteQuestionRefs: uniqueStrings(
      toStringArray(
        firstDefinedValue(rule, ['prerequisiteQuestionRefs', 'prerequisite_question_refs', 'prerequisiteQuestionRef'])
      )
    ),
    prerequisiteOptionCodes: toCodeArray(
      firstDefinedValue(rule, ['prerequisiteOptionCodes', 'prerequisite_option_codes'])
    ),
    optionCode:
      sanitizeText(firstDefinedValue(rule, ['optionCode', 'option_code', 'cod_option'])).toUpperCase() ||
      '',
    operator: sanitizeText(firstDefinedValue(rule, ['operator', 'comparison_operator']), 'equals').toLowerCase(),
    comparisonValue:
      firstDefinedValue(rule, ['comparisonValue', 'comparison_value', 'value']) ?? null,
    qualifyingResponse: cleanCode(firstDefinedValue(rule, ['qualifyingResponse', 'flg_qualifying_response'])) === 'Y',
    ruleGroupKey: sanitizeText(firstDefinedValue(rule, ['ruleGroupKey', 'rule_group_key'])),
    joinType: sanitizeText(firstDefinedValue(rule, ['joinType', 'join_type']), 'OR').toUpperCase(),
    sequence: sanitizePositiveInteger(firstDefinedValue(rule, ['sequence', 'num_sequence']), null),
    ruleScope: sanitizeText(firstDefinedValue(rule, ['ruleScope', 'rule_scope'])),
    ruleExpression: sanitizeText(firstDefinedValue(rule, ['ruleExpression', 'rule_expression'])),
    raw: rule,
  };
}

function extractRuntimeMetadataContainer(runtimeMetadata) {
  return unwrapApiObject(runtimeMetadata, ['data', 'metadata', 'runtime']) || runtimeMetadata || {};
}

function extractRuntimeLinkRules(runtimeMetadata) {
  const container = extractRuntimeMetadataContainer(runtimeMetadata);

  return uniqueBy(
    [
      ...toArray(container?.linkRules),
      ...toArray(container?.link_rules),
      ...toArray(container?.runtimeLinkRules),
      ...toArray(container?.runtime_link_rules),
      ...toArray(container?.questionLinks),
      ...toArray(container?.question_links),
      ...toArray(container?.navigationRules),
      ...toArray(container?.navigation_rules),
      ...toArray(container?.rules),
    ]
      .map(normalizeRuntimeLinkRule)
      .filter(Boolean),
    item => JSON.stringify(item)
  );
}

function normalizeRuntimeFlags(runtimeMetadata, questionnaire) {
  const container = extractRuntimeMetadataContainer(runtimeMetadata);
  const asFlag = value => value === true || cleanCode(value) === 'Y';

  return {
    randomize: asFlag(container?.randomize || container?.flg_randomize || container?.flg_randomize_questions),
    assessment: questionnaire?.isAssessment === true || asFlag(container?.assessment || container?.flg_assessment),
    showScore:
      questionnaire?.showScoreOnSubmit === true ||
      asFlag(container?.showScore || container?.show_score || container?.flg_show_score_on_submit),
    sectionCaptureRequired: asFlag(
      container?.sectionCaptureRequired ||
      container?.section_capture_required ||
      container?.flg_section_capture_required
    ),
  };
}

// ---------------------------------------------------------------------------
// Sub-question normalisation
// ---------------------------------------------------------------------------

function normalizeSubQuestionRecord(rawSubQuestion, index, parentQuestionId, parentOptions) {
  const wrapper = extractQuestionWrapper(rawSubQuestion);
  const questionDefinition =
    extractQuestionDefinition(wrapper) || extractQuestionDefinition(rawSubQuestion) || {};
  const typeMeta = extractTypeMeta(questionDefinition);
  const sourceQuestionId =
    sanitizeId(questionDefinition?.id_question) ||
    sanitizeId(questionDefinition?.id) ||
    sanitizeId(wrapper?.id_question) ||
    sanitizeId(wrapper?.id);
  const questionnaireQuestionId = sanitizeId(wrapper?.id);
  const questionId = questionnaireQuestionId
    ? `qq-${questionnaireQuestionId}`
    : `${parentQuestionId}-row-${index + 1}`;
  const code = sanitizeText(wrapper?.txt_question_num, String(index + 1));
  const referenceTokens = buildQuestionReferenceTokens({
    id: questionId,
    sourceQuestionId,
    questionnaireQuestionId,
    code,
    rawCode: wrapper?.txt_question_num
  });

  const normalizedOptions = uniqueBy(
    toArray(rawSubQuestion?.options).map((option, optionIndex) =>
      normalizeOptionRecord(option, optionIndex, questionId)
    ),
    option => option.value
  ).sort((left, right) => left.sequence - right.sequence);

  return {
    id: questionId,
    sourceQuestionId,
    questionnaireQuestionId,
    code,
    text:
      sanitizeText(questionDefinition?.txt_question_text) ||
      sanitizeText(wrapper?.txt_question_text) ||
      `Row ${index + 1}`,
    helpText:
      sanitizeText(questionDefinition?.txt_question_helptext) ||
      sanitizeText(wrapper?.txt_question_helptext),
    legacyTypeCode: cleanCode(typeMeta?.cod_question_type),
    options: normalizedOptions.length ? normalizedOptions : parentOptions,
    referenceTokens,
    runtimeInboundRules: [],
    runtimeOutboundRules: [],
    raw: rawSubQuestion,
  };
}

// ---------------------------------------------------------------------------
// Question normalisation
// ---------------------------------------------------------------------------

function normalizeQuestionRecord(rawRecord, index) {
  const wrapper = extractQuestionWrapper(rawRecord);
  const questionDefinition =
    extractQuestionDefinition(wrapper) || extractQuestionDefinition(rawRecord) || {};
  const typeMeta = extractTypeMeta(questionDefinition);
  const typeCode = cleanCode(typeMeta?.cod_question_type);
  const displayType = cleanCode(
    questionDefinition?.enu_display_type || typeMeta?.enu_display_type || wrapper?.enu_display_type
  );
  const baseType = cleanCode(typeMeta?.enu_base_question_type);
  const typeConfig = resolveLegacyQuestionType(typeCode, displayType, baseType);
  const sourceQuestionId =
    sanitizeId(questionDefinition?.id_question) ||
    sanitizeId(questionDefinition?.id) ||
    sanitizeId(wrapper?.id_question) ||
    sanitizeId(wrapper?.id);
  const questionnaireQuestionId = sanitizeId(wrapper?.id);
  const questionId = questionnaireQuestionId
    ? `qq-${questionnaireQuestionId}`
    : sourceQuestionId
      ? `q-${sourceQuestionId}`
      : `q-page-${index + 1}`;
  const pageNumber = sanitizePositiveInteger(wrapper?.num_question_page, 1) || 1;
  const sequence = sanitizePositiveInteger(wrapper?.num_question_sequence, index + 1) || index + 1;
  const ratingLevels =
    sanitizePositiveInteger(
      questionDefinition?.num_rating_levels || typeMeta?.num_rating_levels,
      5
    ) || 5;

  const rawOptions = uniqueBy(
    toArray(rawRecord?.options).map((option, optionIndex) =>
      normalizeOptionRecord(option, optionIndex, questionId)
    ),
    option => option.value
  ).sort((left, right) => left.sequence - right.sequence);

  const nestedSubQuestions = uniqueBy(
    [...toArray(rawRecord?.sub_questions), ...toArray(rawRecord?.subQuestions)],
    item =>
      sanitizeId(extractQuestionWrapper(item)?.id) ||
      sanitizeId(extractQuestionDefinition(item)?.id_question) ||
      sanitizeId(extractQuestionDefinition(item)?.id) ||
      JSON.stringify(item)
  ).map((subQuestion, subIndex) =>
    normalizeSubQuestionRecord(subQuestion, subIndex, questionId, rawOptions)
  );

  const sharedSubQuestionOptions = resolveSharedSubQuestionOptions(nestedSubQuestions);
  const options = rawOptions.length
    ? rawOptions
    : sharedSubQuestionOptions.length
      ? sharedSubQuestionOptions
      : buildDefaultOptions(questionId, typeConfig, typeCode, ratingLevels);

  const showIf = normalizeConditionNode(
    rawRecord?.showIf ||
    rawRecord?.visibilityRules ||
    wrapper?.showIf ||
    wrapper?.visibilityRules ||
    questionDefinition?.showIf
  );

  const navigationRules = uniqueBy(
    toArray(
      rawRecord?.navigationRules ||
      wrapper?.navigationRules ||
      questionDefinition?.navigationRules
    )
      .map(normalizeNavigationRule)
      .filter(Boolean),
    rule => JSON.stringify(rule)
  );

  const hiddenFlag = cleanCode(wrapper?.flg_hide_question) === 'Y';
  const parentGroupId = sanitizeId(wrapper?.num_question_group);
  const hidden = GROUPED_TYPES.has(typeConfig.type) && !parentGroupId ? false : hiddenFlag;
  const code = sanitizeText(wrapper?.txt_question_num, `Q${sequence}`);
  const referenceTokens = buildQuestionReferenceTokens({
    id: questionId,
    sourceQuestionId,
    questionnaireQuestionId,
    code,
    rawCode: wrapper?.txt_question_num
  });

  return {
    id: questionId,
    sourceQuestionId,
    questionnaireQuestionId,
    parentGroupId,
    pageNumber,
    sequence,
    code,
    text:
      sanitizeText(questionDefinition?.txt_question_text) ||
      sanitizeText(wrapper?.txt_question_text) ||
      `Question ${index + 1}`,
    helpText:
      sanitizeText(questionDefinition?.txt_question_helptext) ||
      sanitizeText(wrapper?.txt_question_helptext),
    required: cleanCode(wrapper?.flg_mandatory) === 'Y',
    hidden,
    type: typeConfig.type,
    legacyTypeCode: typeCode,
    displayType,
    baseType,
    uiVariant: typeConfig.uiVariant || 'default',
    mediaKind: typeConfig.mediaKind || null,
    minSelections: sanitizePositiveInteger(wrapper?.num_min_options_reqd, 0) || 0,
    maxSelections: sanitizePositiveInteger(wrapper?.num_max_options_allowed, 0) || 0,
    maxLength: sanitizePositiveInteger(questionDefinition?.num_max_chars_response, null),
    minValue: sanitizeFiniteNumber(questionDefinition?.num_value_min, null),
    maxValue: sanitizeFiniteNumber(questionDefinition?.num_value_max, null),
    maxRating: ratingLevels,
    ratingLevels,
    lowLabel:
      sanitizeText(questionDefinition?.txt_low_rating_label) ||
      sanitizeText(typeMeta?.txt_low_rating_label),
    highLabel:
      sanitizeText(questionDefinition?.txt_high_rating_label) ||
      sanitizeText(typeMeta?.txt_high_rating_label),
    responseFormat:
      sanitizeText(questionDefinition?.txt_response_format) ||
      sanitizeText(typeMeta?.txt_response_format),
    options,
    subQuestions: nestedSubQuestions,
    showIf,
    visibilityRules: showIf,
    navigationRules,
    referenceTokens,
    prerequisiteQuestionId: sanitizeId(wrapper?.id_prerequisite_question),
    qualifyingQuestion: cleanCode(wrapper?.flg_qualifying_question) === 'Y',
    qualifyIfYes: cleanCode(wrapper?.flg_qualify_if_yes || 'Y') !== 'N',
    runtimeInboundRules: [],
    runtimeOutboundRules: [],
    raw: {
      record: rawRecord,
      wrapper,
      questionDefinition,
      typeMeta,
      idRedirectIfYes: sanitizeId(wrapper?.id_redirect_if_yes),
      idRedirectIfNo: sanitizeId(wrapper?.id_redirect_if_no),
    },
  };
}

// ---------------------------------------------------------------------------
// Grouped child question attachment
// ---------------------------------------------------------------------------

function attachGroupedChildQuestions(questionRecords) {
  const parentsBySourceQuestionId = new Map();
  const parentsByQuestionnaireQuestionId = new Map();
  const childQuestionIds = new Set();

  const clonedQuestions = questionRecords.map(question => ({
    ...question,
    options: [...question.options],
    subQuestions: [...question.subQuestions],
  }));

  clonedQuestions.forEach(question => {
    if (!question.parentGroupId) {
      if (question.sourceQuestionId) {
        parentsBySourceQuestionId.set(question.sourceQuestionId, question);
      }
      if (question.questionnaireQuestionId) {
        parentsByQuestionnaireQuestionId.set(question.questionnaireQuestionId, question);
      }
    }
  });

  clonedQuestions.forEach(question => {
    if (!question.parentGroupId) {
      return;
    }

    const parent =
      parentsBySourceQuestionId.get(question.parentGroupId) ||
      parentsByQuestionnaireQuestionId.get(question.parentGroupId);

    if (!parent) {
      return;
    }

    parent.subQuestions = uniqueBy(
      [...parent.subQuestions, question].map((subQuestion, index) => ({
        ...subQuestion,
        code: sanitizeText(subQuestion.code, String(index + 1)),
        options:
          Array.isArray(subQuestion.options) && subQuestion.options.length
            ? subQuestion.options
            : parent.options,
      })),
      subQuestion =>
        subQuestion.questionnaireQuestionId || subQuestion.sourceQuestionId || subQuestion.id
    );
    parent.hidden = false;
    childQuestionIds.add(question.id);
  });

  return clonedQuestions
    .filter(question => !childQuestionIds.has(question.id))
    .map(question => ({
      ...question,
      options:
        question.options.some(option => option.isDummy !== true)
          ? question.options
          : resolveSharedSubQuestionOptions(question.subQuestions).length
            ? resolveSharedSubQuestionOptions(question.subQuestions)
            : question.options,
      subQuestions: uniqueBy(
        question.subQuestions.map((subQuestion, index) => ({
          ...subQuestion,
          code: sanitizeText(subQuestion.code, String(index + 1)),
          options:
            Array.isArray(subQuestion.options) && subQuestion.options.length
              ? subQuestion.options
              : question.options,
        })),
        subQuestion =>
          subQuestion.questionnaireQuestionId || subQuestion.sourceQuestionId || subQuestion.id
      ),
    }));
}

// ---------------------------------------------------------------------------
// Page building
// ---------------------------------------------------------------------------

function buildPages(questionRecords) {
  const pageMap = new Map();

  [...questionRecords]
    .sort((left, right) => left.pageNumber - right.pageNumber || left.sequence - right.sequence)
    .forEach(question => {
      const pageNumber = question.pageNumber || 1;
      const existingPage = pageMap.get(pageNumber) || {
        id: `page-${pageNumber}`,
        pageNumber,
        title: `Section ${String(pageNumber).padStart(2, '0')}`,
        description: '',
        questions: [],
      };

      existingPage.questions.push(question);
      pageMap.set(pageNumber, existingPage);
    });

  return [...pageMap.values()].sort((left, right) => left.pageNumber - right.pageNumber);
}

// ---------------------------------------------------------------------------
// Navigation rule finalisation
// ---------------------------------------------------------------------------

function finalizeNavigationRules(pages) {
  const pageIdByQuestionnaireQuestionId = new Map();
  const pageIdBySourceQuestionId = new Map();
  const pageIdByNumber = new Map();

  pages.forEach(page => {
    pageIdByNumber.set(page.pageNumber, page.id);
    page.questions.forEach(question => {
      if (question.questionnaireQuestionId) {
        pageIdByQuestionnaireQuestionId.set(question.questionnaireQuestionId, page.id);
      }
      if (question.sourceQuestionId) {
        pageIdBySourceQuestionId.set(question.sourceQuestionId, page.id);
      }
    });
  });

  return pages.map(page => ({
    ...page,
    questions: page.questions.map(question => {
      const rules = [...question.navigationRules];
      const redirectIfYes = question.raw?.idRedirectIfYes || null;
      const redirectIfNo = question.raw?.idRedirectIfNo || null;

      const resolveTargetPageId = targetId => {
        if (!targetId) {
          return null;
        }
        return (
          pageIdByQuestionnaireQuestionId.get(targetId) ||
          pageIdBySourceQuestionId.get(targetId) ||
          pageIdByNumber.get(Number(targetId)) ||
          null
        );
      };

      const yesPageId = resolveTargetPageId(redirectIfYes);
      const noPageId = resolveTargetPageId(redirectIfNo);

      if (yesPageId && question.options[0]) {
        rules.push({
          when: {
            questionId: question.id,
            operator: 'equals',
            value: String(question.options[0].value),
          },
          targetPageId: yesPageId,
          targetQuestionId: null,
        });
      }

      if (noPageId && question.options[1]) {
        rules.push({
          when: {
            questionId: question.id,
            operator: 'equals',
            value: String(question.options[1].value),
          },
          targetPageId: noPageId,
          targetQuestionId: null,
        });
      }

      return {
        ...question,
        navigationRules: uniqueBy(
          rules
            .map(rule => ({
              ...rule,
              targetPageId:
                rule.targetPageId ||
                pageIdByQuestionnaireQuestionId.get(rule.targetQuestionId || '') ||
                pageIdBySourceQuestionId.get(rule.targetQuestionId || '') ||
                null,
            }))
            .filter(rule => rule.targetPageId),
          rule => JSON.stringify(rule)
        ),
      };
    }),
  }));
}

// ---------------------------------------------------------------------------
// Deduplication key for raw question collections
// ---------------------------------------------------------------------------

function getCollectionKey(record, index) {
  const wrapper = extractQuestionWrapper(record);
  const questionDefinition = extractQuestionDefinition(wrapper) || extractQuestionDefinition(record);
  const sourceQuestionId =
    sanitizeId(questionDefinition?.id_question) ||
    sanitizeId(questionDefinition?.id) ||
    sanitizeId(wrapper?.id_question) ||
    sanitizeId(wrapper?.id) ||
    `unknown-${index + 1}`;
  const questionnaireQuestionId = sanitizeId(wrapper?.id) || '';

  return `${sourceQuestionId}|${questionnaireQuestionId}|${sanitizeText(
    wrapper?.txt_question_num
  )}|${sanitizePositiveInteger(wrapper?.num_question_sequence, index + 1)}`;
}

function mergeQuestionCollections(...collections) {
  return uniqueBy(
    collections.flatMap(collection => toArray(collection)),
    getCollectionKey
  );
}

function ruleTargetsQuestion(rule, question) {
  if (!rule || !question) {
    return false;
  }

  const questionTokens = new Set([
    ...toArray(question.referenceTokens),
    ...toArray(question.subQuestions).flatMap(item => item.referenceTokens || []),
  ]);
  const targetTokens = new Set([
    sanitizeReferenceToken(rule.targetQuestionId),
    sanitizeReferenceToken(rule.targetSubQuestionId),
    ...toArray(rule.targetQuestionRefs).map(sanitizeReferenceToken),
    ...toArray(rule.targetSubQuestionRefs).map(sanitizeReferenceToken),
  ]);

  return [...targetTokens].some(token => token && questionTokens.has(token));
}

function ruleSourcesQuestion(rule, question) {
  if (!rule || !question) {
    return false;
  }

  const questionTokens = new Set([
    ...toArray(question.referenceTokens),
    ...toArray(question.subQuestions).flatMap(item => item.referenceTokens || []),
  ]);
  const sourceTokens = new Set([
    sanitizeReferenceToken(rule.sourceQuestionId),
    sanitizeReferenceToken(rule.sourceSubQuestionId),
    ...toArray(rule.sourceQuestionRefs).map(sanitizeReferenceToken),
    ...toArray(rule.sourceSubQuestionRefs).map(sanitizeReferenceToken),
  ]);

  return [...sourceTokens].some(token => token && questionTokens.has(token));
}

function attachRuntimeLinkRules(questionRecords, runtimeMetadata) {
  const runtimeLinkRules = extractRuntimeLinkRules(runtimeMetadata);

  if (!runtimeLinkRules.length) {
    return questionRecords;
  }

  return questionRecords.map(question => ({
    ...question,
    runtimeInboundRules: runtimeLinkRules.filter(rule => ruleTargetsQuestion(rule, question)),
    runtimeOutboundRules: runtimeLinkRules.filter(rule => ruleSourcesQuestion(rule, question)),
    subQuestions: toArray(question.subQuestions).map(subQuestion => ({
      ...subQuestion,
      runtimeInboundRules: runtimeLinkRules.filter(rule => ruleTargetsQuestion(rule, subQuestion)),
      runtimeOutboundRules: runtimeLinkRules.filter(rule => ruleSourcesQuestion(rule, subQuestion)),
    })),
  }));
}

async function fetchQuestionnaireRuntimeMetadata(questionnaireId) {
  try {
    const response = await apiClient.get(`/questionnaires/${questionnaireId}/runtime-metadata/`);
    return response?.data ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Answer extraction helpers (for submission packet)
// ---------------------------------------------------------------------------

function extractSubmissionAnswer(answer) {
  if (answer === null || answer === undefined) {
    return null;
  }
  if (typeof answer === 'string' || typeof answer === 'number') {
    return answer;
  }
  if (Array.isArray(answer)) {
    return answer.join(', ');
  }
  if (isRecord(answer)) {
    if (typeof answer.value === 'string' || typeof answer.value === 'number') {
      return answer.value;
    }
    if (typeof answer.selected === 'string' || typeof answer.selected === 'number') {
      return answer.selected;
    }
    if (typeof answer.response === 'string' || typeof answer.response === 'number') {
      return answer.response;
    }
    if (Array.isArray(answer.values)) {
      return answer.values.join(', ');
    }
    if (Array.isArray(answer.selectedValues)) {
      return answer.selectedValues.join(', ');
    }
  }
  return null;
}

function inferRespondentMetadata(survey, answers) {
  const questions = Array.isArray(survey?.pages)
    ? survey.pages.flatMap(page => page.questions || [])
    : [];

  return questions.reduce(
    (metadata, question) => {
      const prompt = `${question.code} ${question.text}`.toLowerCase();
      const answer = extractSubmissionAnswer(answers?.[question.id]);

      if (metadata.respondentName === '' && typeof answer === 'string' && prompt.includes('name')) {
        metadata.respondentName = answer.trim();
      }
      if (
        metadata.email === '' &&
        typeof answer === 'string' &&
        (prompt.includes('email') || prompt.includes('mail'))
      ) {
        metadata.email = answer.trim();
      }
      if (
        metadata.phone === '' &&
        typeof answer === 'string' &&
        (prompt.includes('phone') || prompt.includes('mobile') || prompt.includes('contact'))
      ) {
        metadata.phone = answer.trim();
      }
      if (metadata.age === null && prompt.includes('age')) {
        metadata.age = sanitizeFiniteNumber(answer, null);
      }
      if (
        metadata.gender === '' &&
        typeof answer === 'string' &&
        (prompt.includes('gender') || prompt.includes('sex'))
      ) {
        metadata.gender = answer.trim();
      }

      return metadata;
    },
    { respondentName: '', email: '', phone: '', age: null, gender: '' }
  );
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
          mediaKind: capture.mediaKind || 'photo',
          capturedAt: capture.capturedAt || new Date().toISOString(),
        }
      : null);
  const location = isRecord(capture.location)
    ? {
        latitude: sanitizeFiniteNumber(capture.location.latitude, null),
        longitude: sanitizeFiniteNumber(capture.location.longitude, null),
        accuracy: sanitizeFiniteNumber(capture.location.accuracy, null),
      }
    : null;

  return {
    ...capture,
    photo,
    location,
    locationStatus:
      typeof capture.locationStatus === 'string'
        ? capture.locationStatus
        : location?.latitude !== null && location?.longitude !== null
          ? 'available'
          : 'unavailable',
    googleMapsUrl:
      capture.googleMapsUrl ||
      buildGoogleMapsUrl(location?.latitude, location?.longitude),
  };
}

function buildCapturePhotoSummary(startCapture, endCapture) {
  return [
    ['START', startCapture],
    ['END', endCapture],
  ]
    .map(([label, capture]) => {
      const normalizedCapture = normalizeCaptureArtifact(capture);
      if (!normalizedCapture?.photo?.fileName && !normalizedCapture?.photo?.uri) {
        return null;
      }

      const fileLabel =
        normalizedCapture.photo.fileName ||
        String(normalizedCapture.photo.uri || '').split('/').filter(Boolean).pop() ||
        `${String(label).toLowerCase()}.jpg`;

      return `${label}:${fileLabel}`;
    })
    .filter(Boolean)
    .join(' | ')
    .slice(0, 96);
}

async function fetchQuestionRecords(questionnaireId) {
  let bundledQuestions = [];
  let bundledSubQuestions = [];

  try {
    const [bundledResponse, bundledSubResponse] = await Promise.all([
      apiClient.get(`/fetchall-questions-by-questionnaire/${questionnaireId}/`),
      apiClient.get(`/fetchall-questions-by-questionnaire-sub/${questionnaireId}/`).catch(() => null),
    ]);

    bundledQuestions = toArray(bundledResponse?.data?.data).length
      ? bundledResponse.data.data
      : toArray(bundledResponse?.data);

    bundledSubQuestions = toArray(bundledSubResponse?.data?.data).length
      ? bundledSubResponse.data.data
      : toArray(bundledSubResponse?.data);
  } catch {
    bundledQuestions = [];
    bundledSubQuestions = [];
  }

  if (bundledQuestions.length || bundledSubQuestions.length) {
    return mergeQuestionCollections(bundledQuestions, bundledSubQuestions);
  }

  // Fall back to the mapping endpoint
  const mappingResponse = await apiClient.get(
    `/cmp-questionnarie-question/by-questionnaire/${questionnaireId}/`
  );
  const mappings = toArray(mappingResponse?.data?.data).length
    ? mappingResponse.data.data
    : toArray(mappingResponse?.data);

  return Promise.all(
    mappings.map(async mapping => {
      const wrapper = extractQuestionWrapper(mapping);
      const questionId = sanitizeId(wrapper?.id_question);
      const embeddedQuestion = extractQuestionDefinition(wrapper);
      const embeddedOptions = toArray(mapping?.options);
      const hasEmbeddedQuestion =
        isRecord(embeddedQuestion) && Object.keys(embeddedQuestion).length > 0;

      const questionResult =
        questionId && !hasEmbeddedQuestion
          ? await apiClient.get(`/cmp-questions/${questionId}/`).catch(() => null)
          : null;

      const resolvedQuestion = questionResult
        ? unwrapApiObject(questionResult.data, ['question', 'data']) || embeddedQuestion
        : embeddedQuestion || {};

      return {
        ...mapping,
        question: {
          ...wrapper,
          id_question: resolvedQuestion,
        },
        options: embeddedOptions,
      };
    })
  );
}



export const surveyService = {

  // Returns true if the questionnaire linked to this campaign has flg_public = 'Y'.
  // Uses the same questionnaire resolution logic as getSurvey so it always gets
  // the correct questionnaire (wave ID alone is not reliable).
  async isPublicQuestionnaire(campaignId) {
    try {
      const [campaign, questionnaireListResponse] = await Promise.all([
        campaignId ? campaignService.getCampaignById(campaignId).catch(() => null) : Promise.resolve(null),
        apiClient.get('/list-of-questionnaire-with-questions/'),
      ]);

      // Prefer the already-resolved questionnaireId from normalizeCampaign (set by
      // liveApiMappers which also checks assigned_waves[0].questionnaire_id).
      // Only fall back to raw extraction as a secondary option.
      const directQuestionnaireId =
        campaign?.questionnaireId ||
        extractQuestionnaireId(campaign?.raw);

      // If we cannot pin down a questionnaire ID we must NOT guess via fuzzy
      // name-score matching — a wrong match would show/hide the contact list
      // for the wrong reason.  Treat "unknown" as non-public (safe default).
      if (!directQuestionnaireId) {
        console.warn(`[isPublicQuestionnaire] campaign ${campaignId} → no questionnaire ID found, defaulting to non-public`);
        return false;
      }

      const questionnaireRecords = toArray(questionnaireListResponse?.data?.data).length
        ? questionnaireListResponse.data.data
        : toArray(questionnaireListResponse?.data);

      const questionnaires = questionnaireRecords
        .map(normalizeQuestionnaire)
        .filter(item => item.id);

      // Strict ID match only — no fuzzy fallback.
      const resolved = questionnaires.find(
        item => String(item.id) === String(directQuestionnaireId)
      );

      const isPublic = resolved?.isPublicSurvey ?? false;
      console.log(`[isPublicQuestionnaire] campaign ${campaignId} → questionnaire ${resolved?.id ?? directQuestionnaireId} → flg_public isPublic:`, isPublic);
      return isPublic;
    } catch (e) {
      console.warn('[isPublicQuestionnaire] error:', e.message);
      return false;
    }
  },

  async getSurvey(campaignId, explicitQuestionnaireId = null) {
    try {
      // Step 1 — load campaign and the full questionnaire list in parallel
      const [campaign, questionnaireListResponse] = await Promise.all([
        campaignId ? campaignService.getCampaignById(campaignId).catch(() => null) : Promise.resolve(null),
        apiClient.get('/list-of-questionnaire-with-questions/'),
      ]);

      // Step 2 — extract questionnaire ID from campaign data
      const directQuestionnaireId =
        explicitQuestionnaireId ||
        campaign?.questionnaireId ||
        extractQuestionnaireId(campaign?.raw);

      // ✅ Debug logs placed OUTSIDE the chain — will not cause syntax errors
      console.log('[getSurvey] CAMPAIGN OBJ keys:', Object.keys(campaign ?? {}));
      console.log('[getSurvey] CAMPAIGN RAW:', JSON.stringify(campaign?.raw));
      console.log('[getSurvey] DIRECT QUESTIONNAIRE ID:', directQuestionnaireId);

      // Step 3 — build normalised questionnaire list
      const questionnaireRecords = toArray(questionnaireListResponse?.data?.data).length
        ? questionnaireListResponse.data.data
        : toArray(questionnaireListResponse?.data);

      const questionnaires = questionnaireRecords
        .map(normalizeQuestionnaire)
        .filter(item => item.id);

      console.log(
        '[getSurvey] Available questionnaire IDs:',
        questionnaires.map(q => q.id)
      );

      // Step 4 — resolve the correct questionnaire
      //   Priority 1: direct ID match (most reliable)
      //   Priority 2: fuzzy keyword + questionCount score
      let resolvedQuestionnaire = questionnaires.find(
        item => String(item.id) === String(directQuestionnaireId)
      );

      if (!resolvedQuestionnaire) {
        console.warn(
          '[getSurvey] Direct ID match failed for id:',
          directQuestionnaireId,
          '— falling back to fuzzy match'
        );

        resolvedQuestionnaire = questionnaires
          .map(questionnaire => ({
            questionnaire,
            score: scoreQuestionnaireMatch(questionnaire.raw, campaign),
          }))
          .sort(
            (left, right) =>
              right.score - left.score ||
              right.questionnaire.questionCount - left.questionnaire.questionCount
          )[0]?.questionnaire;
      }

      if (!resolvedQuestionnaire?.id) {
        throw new Error('No questionnaire could be matched to this campaign.');
      }

      console.log('[getSurvey] RESOLVED QUESTIONNAIRE ID:', resolvedQuestionnaire.id);

      // Warn if fuzzy match landed on a questionnaire with 0 questions
      if (!directQuestionnaireId && resolvedQuestionnaire.questionCount === 0) {
        console.warn(
          '[getSurvey] Fuzzy-matched questionnaire has 0 questionCount — possible mismatch.',
          resolvedQuestionnaire
        );
      }

      // Step 5 — fetch questions plus runtime metadata for linked-question behavior
      const [questionRecords, runtimeMetadata] = await Promise.all([
        fetchQuestionRecords(resolvedQuestionnaire.id),
        fetchQuestionnaireRuntimeMetadata(resolvedQuestionnaire.id),
      ]);

      console.log('[getSurvey] Raw question records fetched:', questionRecords.length);

      // Step 6 — normalise and build pages
      const normalizedQuestions = attachRuntimeLinkRules(
        attachGroupedChildQuestions(
        questionRecords.map(normalizeQuestionRecord).filter(question => question.text)
        ),
        runtimeMetadata
      );
      const pages = finalizeNavigationRules(buildPages(normalizedQuestions));
      const runtimeFlags = normalizeRuntimeFlags(runtimeMetadata, resolvedQuestionnaire);

      console.log('[getSurvey] Pages built:', pages.length);

      if (!pages.length) {
        // Provide a more actionable error message with the IDs so backend can be checked
        throw new Error(
          `The selected questionnaire (id: ${resolvedQuestionnaire.id}) does not contain ` +
          `any survey questions yet. Check /fetchall-questions-by-questionnaire/${resolvedQuestionnaire.id}/ on the backend.`
        );
      }

      return {
        id:             resolvedQuestionnaire.id,
        questionnaireId: resolvedQuestionnaire.id,
        title:          campaign?.name || resolvedQuestionnaire.name,
        description:    resolvedQuestionnaire.objective,
        isPublicSurvey: resolvedQuestionnaire.isPublicSurvey ?? false,
        isAssessment:   resolvedQuestionnaire.isAssessment ?? false,
        passScore:      resolvedQuestionnaire.passScore ?? null,
        maxMinutes:     resolvedQuestionnaire.maxMinutes ?? null,
        runtimeFlags,
        runtimeMetadata: extractRuntimeMetadataContainer(runtimeMetadata),
        pages,
      };
    } catch (error) {
      throw new Error(
        getApiErrorMessage(error, 'Unable to load the survey definition from the API.')
      );
    }
  },

  async getDraft(campaignId) {
    const drafts = await getJson(storageKeys.surveyDrafts, {});
    return drafts[campaignId] ?? null;
  },

  async getAllDrafts() {
    const drafts = await getJson(storageKeys.surveyDrafts, {});
    return Object.values(drafts);
  },

  async saveDraft(draft) {
    const drafts = await getJson(storageKeys.surveyDrafts, {});
    drafts[draft.campaignId] = draft;
    await setJson(storageKeys.surveyDrafts, drafts);
  },

  async clearDraft(campaignId) {
    const drafts = await getJson(storageKeys.surveyDrafts, {});
    delete drafts[campaignId];
    await setJson(storageKeys.surveyDrafts, drafts);
  },

  async queueSubmission(packet) {
    await offlineQueueService.enqueue(packet);
  },

  async syncPendingResponses() {
    return offlineQueueService.sync();
  },

  async buildSubmissionPacket(user, draft, survey) {
    const metadata = inferRespondentMetadata(survey, draft.answers);
    const respondent = isRecord(draft.respondent) ? draft.respondent : {};
    const scoreSummary = calculateSurveyScore(survey, draft.answers);
    const surveyStartCapture = normalizeCaptureArtifact(draft.surveyStartCapture);
    const surveyEndCapture = normalizeCaptureArtifact(
      draft.surveyEndCapture ?? draft.surveyEndPhoto
    );
    const capturePhotoSummary = buildCapturePhotoSummary(
      surveyStartCapture,
      surveyEndCapture
    );

    return {
      id:               `packet-${draft.campaignId}-${Date.now()}`,
      surveyId:          draft.surveyId,
      questionnaireId:   survey.questionnaireId,
      campaignId:        draft.campaignId,
      waveId:            draft.waveId ?? null,
      isPublicSurvey:    survey.isPublicSurvey ?? false,
      survey,
      respondentId:      respondent.respondentId || draft.respondentId,
      respondentName:    sanitizeText(respondent.name) || metadata.respondentName,
      email:             sanitizeText(respondent.email) || metadata.email,
      phone:             sanitizeText(respondent.phone) || metadata.phone,
      age:               sanitizeFiniteNumber(respondent.age, null) ?? metadata.age,
      gender:            sanitizeText(respondent.gender) || metadata.gender,
      // ── Contact list fields (populated when navigated from ContactListScreen) ──
      contactId:         draft.contactId ?? null,
      contactName:       sanitizeText(respondent.name) || null,
      contactPhone:      sanitizeText(respondent.phone) || null,
      contactEmail:      sanitizeText(respondent.email) || null,
      contactGender:     sanitizeText(respondent.gender) || null,
      contactIdNumber:   sanitizeText(respondent.respondentId) || null,
      score:             scoreSummary.average,
      startedAt:         draft.startedAt ?? draft.updatedAt,
      capturedAt:        new Date().toISOString(),
      submittedBy:       user.id,
      submittedByLoginId: user.loginId || user.id,
      submittedByName:   user.name,
      answers:           draft.answers,
      surveyStartCapture,
      surveyEndCapture,
      ipAddress:         draft.ipAddress ?? null,
      userAgent:         draft.userAgent ?? null,
      osUsed:            draft.osUsed ?? null,
      browserUsed:       draft.browserUsed ?? null,
      userAgentString:   draft.userAgentString ?? null,
      deviceId:          draft.deviceId ?? null,
      // ── Latitude / Longitude fix ──────────────────────────────────────────
      // Always read directly from the location object first.
      // Do NOT gate behind locationStatus === 'available' alone — the status
      // string may be missing/wrong even when coordinates are present.
      startLatitude:
        sanitizeFiniteNumber(surveyStartCapture?.location?.latitude, null) ??
        sanitizeFiniteNumber(draft.startLatitude, null) ??
        null,
      startLongitude:
        sanitizeFiniteNumber(surveyStartCapture?.location?.longitude, null) ??
        sanitizeFiniteNumber(draft.startLongitude, null) ??
        null,
      // ✅ Same fix applied to end coordinates — no locationStatus gate
      endLatitude:
        sanitizeFiniteNumber(surveyEndCapture?.location?.latitude, null) ??
        sanitizeFiniteNumber(draft.endLatitude, null) ??
        null,
      endLongitude:
        sanitizeFiniteNumber(surveyEndCapture?.location?.longitude, null) ??
        sanitizeFiniteNumber(draft.endLongitude, null) ??
        null,
      capturePhotoSummary: capturePhotoSummary || null,
      recordingPath: capturePhotoSummary || null,
      startMapUrl:
        surveyStartCapture?.googleMapsUrl ||
        buildGoogleMapsUrl(
          surveyStartCapture?.location?.latitude ?? draft.startLatitude ?? null,
          surveyStartCapture?.location?.longitude ?? draft.startLongitude ?? null
        ),
      endMapUrl:
        surveyEndCapture?.googleMapsUrl ||
        buildGoogleMapsUrl(
          surveyEndCapture?.location?.latitude ?? draft.endLatitude ?? null,
          surveyEndCapture?.location?.longitude ?? draft.endLongitude ?? null
        ),
      syncStatus: 'queued',
    };
  },
};
