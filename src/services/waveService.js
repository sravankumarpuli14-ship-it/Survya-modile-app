

import { apiClient, getApiErrorMessage } from './apiClient';
import { normalizeWave } from './liveApiMappers';

export const waveService = {
  /**
   * Fetch wave stats for a campaign.
   *
   * @param {string|number} campaignId  
   * @param {string|number|null} waveId - The wave ID (used as legacy fallback).
   */
  async getWaveSurveys(campaignId, waveId = null) {
    
    try {
      const response = await apiClient.get(`/mst-campaign/${campaignId}/wave/`);
      const rawWave  = response?.data?.data ?? response?.data;
      return normalizeWave(rawWave);
    } catch (primaryError) {
      console.warn(
        '[waveService] Primary endpoint failed, trying legacy:',
        primaryError?.message
      );
    }

    if (waveId) {
      try {
        const response = await apiClient.get(`/waves/${waveId}/surveys/`);
        const rawWave  = response?.data;
        return normalizeWave(rawWave);
      } catch (fallbackError) {
        throw new Error(
          getApiErrorMessage(fallbackError, 'Unable to load wave details.')
        );
      }
    }

    throw new Error('Unable to load wave details: no valid endpoint responded.');
  },
};