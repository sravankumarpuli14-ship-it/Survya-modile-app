import { apiClient, getApiErrorMessage, unwrapApiCollection, unwrapApiObject } from './apiClient';
import { campaignService } from './campaignService';
import { buildSummaryReport, createResponseLog, normalizeAccessLog, normalizeReviewResponse } from './liveApiMappers';

export const REPORTING_VARIANT_TYPES = [
  'survey-wise',
  'question-wise',
  'raw-response',
  'detailed-response',
  'simple-report',
  'assessment-scores',
  'contact-attempts',
  'participation',
  'agency-productivity',
  'campaign-activity',
  'segment-wise',
  'responder-segment',
  'benchmark-analytics',
  'frequency-distribution',
];

function buildCampaignLookup(campaigns) {
  return new Map(campaigns.map(campaign => [campaign.id, campaign]));
}

function humanizeLabel(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function toQueryParams(query = {}) {
  const params = {};
  const mapping = {
    page: 'page',
    pageSize: 'page_size',
    search: 'search',
    sortBy: 'sort_by',
    sortOrder: 'sort_order',
    responseId: 'response_id',
    questionnaireId: 'questionnaire_id',
    campaignId: 'campaign_id',
    waveId: 'wave_id',
    status: 'status',
    channel: 'channel',
    dateFrom: 'date_from',
    dateTo: 'date_to',
    reportType: 'report_type',
  };

  Object.entries(mapping).forEach(([sourceKey, targetKey]) => {
    const value = query[sourceKey];
    if (value !== null && value !== undefined && value !== '') {
      params[targetKey] = value;
    }
  });

  return params;
}

function normalizeReportPage(response) {
  const dataObject = unwrapApiObject(response?.data, ['data', 'result', 'payload']) || {};
  const items = unwrapApiCollection(response?.data, ['items', 'results', 'data', 'rows']);
  const paginationSource =
    dataObject.pagination ||
    dataObject.meta ||
    response?.data?.pagination ||
    response?.data?.meta ||
    {};

  return {
    items,
    pagination: {
      page: Number(paginationSource.page || 1),
      pageSize: Number(paginationSource.page_size || paginationSource.pageSize || items.length || 0),
      total: Number(paginationSource.total || paginationSource.count || items.length || 0),
      totalPages: Number(
        paginationSource.total_pages ||
        paginationSource.totalPages ||
        (items.length ? 1 : 0)
      ),
    }
  };
}

function extractSummaryMetrics(summary) {
  if (Array.isArray(summary?.metrics)) {
    return summary.metrics
      .filter(metric => metric && typeof metric.value === 'number')
      .map(metric => ({
        key: metric.key || metric.label,
        label: metric.label || humanizeLabel(metric.key || 'metric'),
        value: metric.value,
      }));
  }

  const metricEntries = [];
  const source = summary?.metrics && typeof summary.metrics === 'object'
    ? summary.metrics
    : summary;

  Object.entries(source || {}).forEach(([key, value]) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      metricEntries.push({
        key,
        label: humanizeLabel(key),
        value,
      });
    }
  });

  if (metricEntries.length) {
    return metricEntries.slice(0, 8);
  }

  return [];
}

function normalizeReportRecord(record, fallbackLabel = 'Record') {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return {
      title: fallbackLabel,
      subtitle: '',
      fields: [],
      raw: record,
    };
  }

  const entries = Object.entries(record);
  const titleEntry =
    entries.find(([key]) => /name|title|label|campaign|question|survey/i.test(key)) ||
    entries[0] ||
    ['record', fallbackLabel];
  const subtitleEntry =
    entries.find(([key]) => key !== titleEntry[0] && /status|type|code|date|owner|page/i.test(key)) ||
    null;

  return {
    title: titleEntry[1] != null ? String(titleEntry[1]) : fallbackLabel,
    subtitle: subtitleEntry?.[1] != null ? String(subtitleEntry[1]) : '',
    fields: entries
      .filter(([key]) => key !== titleEntry[0] && key !== subtitleEntry?.[0])
      .slice(0, 6)
      .map(([key, value]) => ({
        key,
        label: humanizeLabel(key),
        value:
          value === null || value === undefined
            ? '-'
            : typeof value === 'object'
              ? JSON.stringify(value)
              : String(value),
      })),
    raw: record,
  };
}

function buildFallbackDashboard(summaryReport) {
  return {
    metrics: summaryReport.metrics || [],
    summary: summaryReport,
    surveyWise: (summaryReport.campaignBreakdown || []).map(item =>
      normalizeReportRecord(item, 'Campaign')
    ),
    questionWise: [],
    variantRows: [],
    enumeratorPerformance: summaryReport.enumeratorPerformance || [],
    source: 'fallback',
  };
}

export const reportService = {
  async getReportingSummary() {
    try {
      const response = await apiClient.get('/reporting/summary');
      return unwrapApiObject(response.data, ['data', 'summary']) || {};
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load the reporting summary.'));
    }
  },

  async getSurveyWiseReport(query = {}) {
    try {
      const response = await apiClient.get('/reporting/survey-wise', {
        params: toQueryParams(query)
      });
      return normalizeReportPage(response);
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load the survey-wise report.'));
    }
  },

  async getQuestionWiseReport(query = {}) {
    try {
      const response = await apiClient.get('/reporting/question-wise', {
        params: toQueryParams(query)
      });
      return normalizeReportPage(response);
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load the question-wise report.'));
    }
  },

  async getVariantReport(reportType = 'detailed-response', query = {}) {
    try {
      const response = await apiClient.get('/reporting/variant/', {
        params: toQueryParams({
          ...query,
          reportType,
        })
      });
      return normalizeReportPage(response);
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load the selected report variant.'));
    }
  },

  async exportReport(reportType = 'summary', query = {}, format = 'json') {
    try {
      const response = await apiClient.get('/reporting/export/', {
        params: {
          ...toQueryParams(query),
          report_type: reportType,
          format,
        }
      });
      return unwrapApiObject(response.data, ['data', 'result']) || {};
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to export the report.'));
    }
  },

  async getSummaryReport(user) {
    try {
      const [summary, surveyWise, questionWise, detailedResponse] = await Promise.all([
        this.getReportingSummary(),
        this.getSurveyWiseReport({ pageSize: 12 }),
        this.getQuestionWiseReport({ pageSize: 12 }),
        this.getVariantReport('detailed-response', { pageSize: 12 }),
      ]);

      return {
        metrics: extractSummaryMetrics(summary),
        summary,
        surveyWise: surveyWise.items.map(item => normalizeReportRecord(item, 'Survey report')),
        questionWise: questionWise.items.map(item => normalizeReportRecord(item, 'Question report')),
        variantRows: detailedResponse.items.map(item => normalizeReportRecord(item, 'Response detail')),
        enumeratorPerformance:
          Array.isArray(summary.enumeratorPerformance)
            ? summary.enumeratorPerformance
            : Array.isArray(summary.enumerator_performance)
              ? summary.enumerator_performance
              : [],
        source: 'reporting',
      };
    } catch (error) {
      try {
        const [campaigns, responses] = await Promise.all([
          campaignService.getCampaigns(user),
          this.getReviewResponses()
        ]);
        return buildFallbackDashboard(buildSummaryReport(campaigns, responses));
      } catch {
        throw new Error(getApiErrorMessage(error, 'Unable to load the summary report from the API.'));
      }
    }
  },

  async getLogs() {
    try {
      const [accessResponse, responseResponse, campaigns] = await Promise.all([
        apiClient.get('/mst-user-log-access/'),
        apiClient.get('/cmp-response/').catch(() => ({ data: [] })),
        campaignService.getCampaigns().catch(() => [])
      ]);

      const campaignLookup = buildCampaignLookup(campaigns);
      const accessLogs = unwrapApiCollection(accessResponse.data, ['data', 'logs', 'items', 'results']).map(normalizeAccessLog);
      const responseLogs = unwrapApiCollection(responseResponse.data, ['data', 'responses', 'items', 'results']).map(rawResponse =>
        createResponseLog(rawResponse, campaignLookup)
      );

      return [...responseLogs, ...accessLogs].sort(
        (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      );
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load logs from the API.'));
    }
  },

  async getReviewResponses() {
    try {
      const [response, campaigns] = await Promise.all([
        apiClient.get('/cmp-response/'),
        campaignService.getCampaigns().catch(() => [])
      ]);

      const campaignLookup = buildCampaignLookup(campaigns);
      return unwrapApiCollection(response.data, ['data', 'responses', 'items', 'results']).map(rawResponse =>
        normalizeReviewResponse(rawResponse, campaignLookup)
      );
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to load review responses from the API.'));
    }
  },

  async updateReviewResponse(responseId, status) {
    try {
      const mappedStatus = status === 'APPROVED' ? 'C' : 'R';
      const response = await apiClient.patch(`/cmp-response/${responseId}/`, {
        enu_response_status: mappedStatus
      });

      const campaigns = await campaignService.getCampaigns().catch(() => []);
      const campaignLookup = buildCampaignLookup(campaigns);
      return normalizeReviewResponse(unwrapApiObject(response.data, ['response', 'data']), campaignLookup);
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to update the review response.'));
    }
  }
};
