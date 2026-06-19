import { apiClient, getApiErrorMessage, unwrapApiCollection } from './apiClient';
import { normalizeCampaign, summarizeResponsesByCampaign } from './liveApiMappers';
import { getItem, storageKeys } from './storage';
async function fetchCampaignList(loginId) {
  const [campaignResponse, responseResponse] = await Promise.all([
    apiClient.get(`/field-ops/dashboard/?login_id=${loginId}`),

    apiClient.get('/cmp-response/').catch(err => {
      console.warn('[fetchCampaignList] /cmp-response/ failed:', err.message);
      return { data: [] };
    }),
  ]);
  const apiPayload = campaignResponse.data?.data ?? campaignResponse.data ?? {};
  const rawCampaigns = Array.isArray(apiPayload)
    ? apiPayload
    : apiPayload.assigned_campaigns ??
    apiPayload.campaigns ??
    apiPayload.campaign_list ??
    [];
  const rawResponses = unwrapApiCollection(responseResponse.data, [
    'data',
    'responses',
    'items',
    'results',
    'records',
  ]);
  console.log(
    `[fetchCampaignList] rawCampaigns: ${rawCampaigns.length}, rawResponses: ${rawResponses.length}`
  );
  const responseSummaryByCampaign =
    summarizeResponsesByCampaign(rawResponses);

  return {
    rawCampaigns,
    responseSummaryByCampaign,
  };
}
async function getQuestionnairePublicFlag(questionnaireId) {
  try {

    const qMeta = await apiClient.get(
      `/cmp-questionnaires/${questionnaireId}/`
    );

    const qData =
      qMeta?.data?.data ??
      qMeta?.data ??
      null;

    console.log(
      '[getQuestionnairePublicFlag] flg_public:',
      qData?.flg_public
    );

    const flgPublic = String(
      qData?.flg_public ?? 'N'
    )
      .trim()
      .toUpperCase();

    return flgPublic === 'Y';

  } catch (e) {

    console.warn(
      `[getQuestionnairePublicFlag] Could not fetch metadata for ${questionnaireId}:`,
      e.message
    );

    return false;
  }
}
export const campaignService = {

  async getCampaigns() {
    try {

      const loginId = await getItem(storageKeys.authLoginId);

      if (!loginId) {
        throw new Error(
          'No login ID found in session. Please log in again.'
        );
      }
      const {
        rawCampaigns,
        responseSummaryByCampaign,
      } = await fetchCampaignList(loginId);

      if (rawCampaigns.length === 0) {
        console.warn(
          '[getCampaigns] No campaigns returned for loginId:',
          loginId
        );

        return [];
      }
      const normalized = await Promise.all(
        rawCampaigns.map(async (rawCampaign, index) => {

          const campaignId = String(
            rawCampaign.id_campaign ?? ''
          );

          const result = normalizeCampaign(
            rawCampaign,
            responseSummaryByCampaign.get(campaignId),
          );

          if (!result) {
            console.warn(
              `[getCampaigns] normalizeCampaign returned null at index ${index}:`,
              rawCampaign
            );

            return null;
          }
          const questionnaireId =
            result.questionnaireId ??
            rawCampaign.id_questionnaire;
          let isPublicSurvey = false;

          if (questionnaireId) {
            isPublicSurvey =
              await getQuestionnairePublicFlag(questionnaireId);
          }

          result.isPublicSurvey = isPublicSurvey;

          console.log(
            `[getCampaigns] Campaign: ${result.name}`,
            {
              questionnaireId,
              isPublicSurvey,
            }
          );

          return result;
        })
      );
      const filtered = normalized.filter(Boolean);

      console.log(
        `[getCampaigns] returning ${filtered.length} campaigns`
      );

      return filtered;

    } catch (error) {

      console.error('[getCampaigns] error:', error);

      throw new Error(
        getApiErrorMessage(
          error,
          'Unable to load campaigns from the API.'
        )
      );
    }
  },
  async getCampaignById(campaignId) {
    try {

      const loginId = await getItem(storageKeys.authLoginId);

      if (!loginId) {
        throw new Error(
          'No login ID found in session. Please log in again.'
        );
      }
      const {
        rawCampaigns,
        responseSummaryByCampaign,
      } = await fetchCampaignList(loginId);

      console.log(
        `[getCampaignById] total: ${rawCampaigns.length}, looking for: ${campaignId}`
      );

      const rawCampaign = rawCampaigns.find(
        c => String(c.id_campaign) === String(campaignId),
      );

      if (!rawCampaign) {
        throw new Error(
          `Campaign ${campaignId} not found for this user.`
        );
      }

      const result = normalizeCampaign(
        rawCampaign,
        responseSummaryByCampaign.get(String(campaignId)),
      );

      if (!result) {
        throw new Error(
          `Campaign ${campaignId} could not be normalized.`
        );
      }
      const questionnaireId =
        result.questionnaireId ??
        rawCampaign.id_questionnaire;
      let isPublicSurvey = false;

      if (questionnaireId) {
        isPublicSurvey =
          await getQuestionnairePublicFlag(questionnaireId);
      }

      result.isPublicSurvey = isPublicSurvey;

      console.log(
        `[getCampaignById] Campaign ${campaignId}:`,
        {
          name: result.name,
          questionnaireId,
          isPublicSurvey,
        }
      );

      return result;

    } catch (error) {

      console.error('[getCampaignById] error:', error);

      throw new Error(
        getApiErrorMessage(
          error,
          'Unable to load campaign details from the API.'
        )
      );
    }
  },
};