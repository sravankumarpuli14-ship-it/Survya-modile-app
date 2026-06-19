import { toAbsoluteUrl } from '../config/api';

const campaignStatusMap = {
  A: 'IN_PROGRESS',
  R: 'IN_PROGRESS',
  D: 'PENDING',
  W: 'PENDING',
  X: 'COMPLETED'
};

const responseStatusMap = {
  C: 'APPROVED',
  R: 'REJECTED',
  Q: 'PENDING',
  N: 'PENDING',
  P: 'PENDING',
  I: 'PENDING'
};

const managerHints = ['MANAGER', 'ADMIN', 'ADMINISTRATOR', 'MGR', 'CAMP', 'OPS','SU'];
const supervisorHints = ['SUPERVISOR', 'SUP', 'QA', 'REVIEW', 'AUDIT', 'CHECKER'];
const enumeratorHints = ['ENUM', 'ENUMERATOR', 'FIELD', 'SURVEYOR', 'SURVEY', 'CAPI', 'INTERVIEW'];


function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toUpper(value) {
  return cleanString(value).toUpperCase();
}

function includesAny(value, hints) {
  return hints.some(hint => value.includes(hint));
}

function toTitleText(value) {
  if (!value) {
    return 'Unknown';
  }

  return String(value)
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function formatDateWindow(startDate, endDate) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric'
  });

  const formattedStart = cleanString(startDate);
  const formattedEnd = cleanString(endDate);

  if (!formattedStart && !formattedEnd) {
    return '';
  }

  if (formattedStart && formattedEnd) {
    return `${formatter.format(new Date(formattedStart))} to ${formatter.format(new Date(formattedEnd))}`;
  }

  const singleDate = formattedStart || formattedEnd;
  return formatter.format(new Date(singleDate));
}

function collectRoleCandidates(roleItems = []) {
  return roleItems
    .map(item =>
      cleanString(item?.cod_user_role || item?.cod_role || item?.role || item?.role_name || item?.name || item)
    )
    .filter(Boolean);
}

export function normalizeCampaignStatus(value) {
  return campaignStatusMap[toUpper(value)] || 'PENDING';
}

export function normalizeResponseStatus(value) {
  return responseStatusMap[toUpper(value)] || 'PENDING';
}

export function resolveAppRole(...sources) {
  const candidates = sources
    .flatMap(source => (Array.isArray(source) ? source : [source]))
    .map(item => toUpper(item))
    .filter(Boolean);

  if (candidates.some(candidate => includesAny(candidate, supervisorHints))) {
    return 'SUPERVISOR';
  }

  if (candidates.some(candidate => includesAny(candidate, managerHints))) {
    return 'MANAGER';
  }

  if (candidates.some(candidate => includesAny(candidate, enumeratorHints))) {
    return 'ENUMERATOR';
  }

  return 'ENUMERATOR';
}

function buildUserName(rawUser) {
  const firstName = cleanString(rawUser?.txt_user_fname || rawUser?.firstName);
  const middleName = cleanString(rawUser?.txt_user_mname || rawUser?.middleName);
  const lastName = cleanString(rawUser?.txt_user_lname || rawUser?.lastName);

  const fullName = [firstName, middleName, lastName].filter(Boolean).join(' ').trim();
  return (
    fullName ||
    cleanString(rawUser?.name) ||
    cleanString(rawUser?.txt_login_id) ||
    cleanString(rawUser?.email) ||
    'Survey User'
  );
}

export function normalizeUserProfile(rawUser, roleItems = []) {
  if (!rawUser || typeof rawUser !== 'object') {
    return null;
  }

  const roleCodes = collectRoleCandidates(roleItems);
  const loginId =
    cleanString(rawUser.txt_login_id) ||
    cleanString(rawUser.loginId) ||
    cleanString(rawUser.username) ||
    cleanString(rawUser.email);

  const role = resolveAppRole(
    roleCodes,
    rawUser.cod_home_module,
    rawUser.cod_home_menu,
    rawUser.cod_user_designation,
    rawUser.role,
    rawUser.userRole
  );

  return {
    id: loginId || String(rawUser.id ?? rawUser.userId ?? rawUser.uuid ?? rawUser._id ?? ''),
    loginId,
    name: buildUserName(rawUser),
    email:       cleanString(rawUser.txt_user_email_id  || rawUser.email),
    phone:       cleanString(rawUser.txt_user_mobile_phone || rawUser.phone || rawUser.mobile),
    fname:       cleanString(rawUser.txt_user_fname     || rawUser.firstName),
    mname:       cleanString(rawUser.txt_user_mname     || rawUser.middleName),
    lname:       cleanString(rawUser.txt_user_lname     || rawUser.lastName),
    role,
    roleCodes,
    designation: cleanString(rawUser.cod_user_designation),
    department:  cleanString(rawUser.cod_department),
    homeModule:  cleanString(rawUser.cod_home_module),
    homeMenu:    cleanString(rawUser.cod_home_menu),
    avatarUrl:   toAbsoluteUrl(rawUser.bin_logo_to_display),
    raw: rawUser
  };
}

export function summarizeResponsesByCampaign(rawResponses = []) {
  const summaryByCampaign = new Map();

  rawResponses.forEach(rawResponse => {
    const campaignId = String(rawResponse?.id_campaign ?? '');
    if (!campaignId) {
      return;
    }

    const currentSummary =
      summaryByCampaign.get(campaignId) ??
      {
        total: 0,
        completed: 0,
        pending: 0,
        rejected: 0,
        approved: 0,
        enumerators: new Set(),
        latestSubmittedAt: null
      };

    currentSummary.total += 1;

    const normalizedStatus = normalizeResponseStatus(rawResponse?.status_bucket);
    if (normalizedStatus === 'APPROVED') {
      currentSummary.completed += 1;
      currentSummary.approved += 1;
    } else if (normalizedStatus === 'REJECTED') {
      currentSummary.rejected += 1;
    } else {
      currentSummary.pending += 1;
    }

    const enumeratorName = cleanString(rawResponse?.txt_survey_conducted_by);
    if (enumeratorName) {
      currentSummary.enumerators.add(enumeratorName);
    }

    const submittedAt = cleanString(
      rawResponse?.dat_time_survey_end || rawResponse?.dat_time_survey_start || rawResponse?.dat_qa_review
    );
    if (submittedAt) {
      currentSummary.latestSubmittedAt = submittedAt;
    }

    summaryByCampaign.set(campaignId, currentSummary);
  });

  return summaryByCampaign;
}

function buildCampaignContext(rawCampaign) {
  return (
    cleanString(rawCampaign?.cod_department) ||
    cleanString(rawCampaign?.cod_campaign_type) ||
    formatDateWindow(rawCampaign?.dat_start, rawCampaign?.dat_end) ||
    'Survey campaign'
  );
}

function extractQuestionnaireId(rawCampaign) {
  // Also check assigned_waves[0].questionnaire_id — the campaign API often
  // does not return questionnaire_id at the top level; it lives on the wave.
  const firstWave = Array.isArray(rawCampaign?.assigned_waves) ? rawCampaign.assigned_waves[0] : null;

  const candidates = [
    rawCampaign?.id_questionnaire,
    rawCampaign?.questionnaire_id,
    rawCampaign?.questionnaireId,
    rawCampaign?.id_survey,
    rawCampaign?.survey_id,
    rawCampaign?.fk_questionnaire,
    rawCampaign?.fk_id_questionnaire,
    firstWave?.questionnaire_id,
    firstWave?.id_questionnaire,
  ];

  const resolvedCandidate = candidates.find(candidate => candidate !== null && candidate !== undefined && candidate !== '');
  if (resolvedCandidate === undefined) {
    return null;
  }

  return String(resolvedCandidate);
}

export function normalizeCampaign(rawCampaign, responseSummary = null) {
  if (!rawCampaign || typeof rawCampaign !== 'object') {
    return null;
  }

  const firstWave =
    Array.isArray(rawCampaign.assigned_waves) && rawCampaign.assigned_waves.length > 0
      ? rawCampaign.assigned_waves[0]
      : null;

  const completedResponses = rawCampaign.total_completed_surveys ?? responseSummary?.completed ?? 0;
  const pendingResponses   = rawCampaign.total_pending_surveys   ?? responseSummary?.pending   ?? 0;
  const targetResponses    = rawCampaign.total_assigned_surveys  ?? toNumber(rawCampaign.num_tot_response_reqd) ?? 0;

  const displayName =
    cleanString(rawCampaign.txt_campaign_title)     ||
    cleanString(rawCampaign.txt_campaign_name)      ||
    cleanString(rawCampaign.campaign_name)          ||
    cleanString(rawCampaign.txt_campaign_wave_name) ||
    `Campaign ${rawCampaign.id_campaign ?? ''}`.trim();

  // Campaign-level dates (shown under the campaign title)
  const startDate =
    cleanString(rawCampaign.start_date) ||
    cleanString(rawCampaign.dat_start)  || '';

  const endDate =
    cleanString(rawCampaign.end_date) ||
    cleanString(rawCampaign.dat_end)  || '';

  // ✅ FIX: Wave-level dates — read from assigned_waves[0] first,
  // then fall back to top-level fields for backwards compatibility.
  const waveStartDate =
    cleanString(firstWave?.dat_wave_start) ||
    cleanString(rawCampaign.dat_wave_start) || '';

  const waveEndDate =
    cleanString(firstWave?.dat_wave_end) ||
    cleanString(rawCampaign.dat_wave_end) || '';

  // ✅ FIX: Wave name — also comes from assigned_waves[0].wave_name
  const resolvedWaveName =
    cleanString(firstWave?.wave_name)              ||
    cleanString(rawCampaign.wave_name)             ||
    cleanString(rawCampaign.txt_campaign_wave_name) || '';

  const completionBase = targetResponses > 0 ? targetResponses : completedResponses + pendingResponses;

  return {
    id:          String(rawCampaign.id_campaign ?? rawCampaign.campaign_id ?? ''),
    code:        resolvedWaveName || `CMP-${rawCampaign.id_campaign ?? 'LIVE'}`,
    name:        displayName,
    subtitle:    cleanString(rawCampaign.txt_campaign_subtitle),
    description: cleanString(rawCampaign.txt_campaign_desc) || cleanString(rawCampaign.txt_campaign_subtitle) || 'Live campaign data loaded from the production API.',
    location:    buildCampaignContext(rawCampaign),
    status:      normalizeCampaignStatus(rawCampaign.status_bucket ?? rawCampaign.status),
    completionRate:         completionBase > 0 ? Math.min(100, Math.round((completedResponses / completionBase) * 100)) : 0,
    completedResponses,
    pendingResponses,
    targetResponses,
    assignedEnumeratorCount: responseSummary?.enumerators?.size ?? 0,
    startDate,
    endDate,
    waveStartDate,  // ✅ Now correctly populated from assigned_waves[0].dat_wave_start
    waveEndDate,    // ✅ Now correctly populated from assigned_waves[0].dat_wave_end
    questionnaireId:  extractQuestionnaireId(rawCampaign),
    campaignType:     cleanString(rawCampaign.cod_campaign_type ?? rawCampaign.campaign_type),
    logoUrl:          toAbsoluteUrl(rawCampaign.bin_logo_to_display),
    proofBeforeSubmit:
      rawCampaign.runtime_flags?.proof_before_submit === true ||
      toUpper(rawCampaign.flg_proof_before_submit) === 'Y',
    isPublicSurvey:
      toUpper(rawCampaign.assigned_questionnaire?.flg_public) === 'Y' ||
      toUpper(rawCampaign.questionnaire_detail?.flg_public)   === 'Y' ||
      toUpper(rawCampaign.questionnaire?.flg_public)          === 'Y',
    raw: rawCampaign,
  };
}

export function normalizeReviewResponse(rawResponse, campaignLookup = new Map()) {
  const campaignId = String(rawResponse?.id_campaign ?? '');
  const campaign = campaignLookup.get(campaignId);

  return {
    id: String(rawResponse?.id_response ?? ''),
    campaignId,
    campaignName: campaign?.name || `Campaign ${campaignId || 'Unknown'}`,
    campaignCode: campaign?.code || '',
    respondentName:
      cleanString(rawResponse?.txt_responder_name) ||
      cleanString(rawResponse?.txt_email_id) ||
      `Response ${rawResponse?.id_response ?? ''}`.trim(),
    enumeratorName: cleanString(rawResponse?.txt_survey_conducted_by) || 'Field Agent',
    submittedAt:
      cleanString(rawResponse?.dat_time_survey_end) ||
      cleanString(rawResponse?.dat_time_survey_start) ||
      cleanString(rawResponse?.dat_qa_review) ||
      new Date().toISOString(),
    score: toNumber(rawResponse?.num_response_score) ?? 0,
    status: normalizeResponseStatus(rawResponse?.status_bucket),
    raw: rawResponse
  };
}

export function normalizeAccessLog(rawLog) {
  const loginId = cleanString(rawLog?.txt_login_id) || 'Unknown user';
  const sourceIp = cleanString(rawLog?.txt_ip_address_source);
  const platform = [cleanString(rawLog?.txt_os_used), cleanString(rawLog?.txt_browser_used)].filter(Boolean).join(' / ');
  const isSuccess = toUpper(rawLog?.flg_success) === 'Y';

  return {
    id: `access-${rawLog?.id ?? Date.now()}`,
    campaignId: null,
    actorName: loginId,
    type: isSuccess ? 'ACCESS' : 'AUTH',
    message: isSuccess
      ? `Signed in${sourceIp ? ` from ${sourceIp}` : ''}${platform ? ` using ${platform}` : ''}.`
      : cleanString(rawLog?.txt_login_fail_reason) || 'Authentication attempt failed.',
    createdAt: cleanString(rawLog?.dat_time_login) || new Date().toISOString(),
    raw: rawLog
  };
}

export function normalizeWave(raw) {
  return {
    waveId:         raw.wave_id           ?? null,
    waveName:       raw.wave_name         ?? '',
    total:          raw.total_surveys     ?? 0,
    completed:      raw.completed_surveys ?? 0,
    pending:        raw.pending_surveys   ?? 0,
    todayCompleted: raw.today_completed   ?? 0,
  };
}

export function createResponseLog(rawResponse, campaignLookup = new Map()) {
  const normalizedResponse = normalizeReviewResponse(rawResponse, campaignLookup);
  const statusText = toTitleText(normalizedResponse.status);

  return {
    id: `response-${normalizedResponse.id}`,
    campaignId: normalizedResponse.campaignId,
    actorName: normalizedResponse.enumeratorName,
    type: 'RESPONSE',
    message: `${statusText} response for ${normalizedResponse.respondentName} in ${normalizedResponse.campaignName}.`,
    createdAt: normalizedResponse.submittedAt,
    raw: rawResponse
  };
}

export function buildSummaryReport(campaigns = [], responses = []) {
  const completed = responses.filter(item => item.status === 'APPROVED').length;
  const pending = responses.filter(item => item.status === 'PENDING').length;
  const rejected = responses.filter(item => item.status === 'REJECTED').length;

  const campaignBreakdown = campaigns.map(item => ({
    campaignId: item.id,
    campaignName: item.name,
    completed: item.completedResponses,
    pending: item.pendingResponses
  }));

  const enumeratorPerformance = Array.from(
    responses.reduce((collection, response) => {
      const existing =
        collection.get(response.enumeratorName) ??
        {
          enumeratorName: response.enumeratorName,
          completed: 0,
          pending: 0,
          target: 0
        };

      if (response.status === 'APPROVED') {
        existing.completed += 1;
      } else if (response.status === 'PENDING') {
        existing.pending += 1;
      }

      existing.target = existing.completed + existing.pending;
      collection.set(response.enumeratorName, existing);
      return collection;
    }, new Map()).values()
  ).sort((left, right) => right.completed - left.completed || left.enumeratorName.localeCompare(right.enumeratorName));

  return {
    metrics: [
      { label: 'Completed', value: completed },
      { label: 'Pending', value: pending },
      { label: 'Rejected', value: rejected }
    ],
    campaignBreakdown,
    enumeratorPerformance
  };
}