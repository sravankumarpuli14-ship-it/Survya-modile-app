import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { offlineQueueService } from '../../services/offlineQueue';
import { surveyService } from '../../services/surveyService';
import { signOut } from './authSlice';

const initialState = {
  activeSurvey: null,
  activeDraft: null,
  pendingSyncCount: 0,
  status: 'idle',
  error: null
};

export const loadSurveyDefinition = createAsyncThunk('survey/loadDefinition', async campaignId =>
  surveyService.getSurvey(campaignId)
);

export const hydrateSurveyDraft = createAsyncThunk('survey/hydrateDraft', async campaignId =>
  surveyService.getDraft(campaignId)
);

export const refreshPendingSyncCount = createAsyncThunk('survey/refreshPendingCount', async () =>
  offlineQueueService.getPendingCount()
);

const surveySlice = createSlice({
  name: 'survey',
  initialState,
  reducers: {
    clearActiveSurvey(state) {
      state.activeSurvey = null;
      state.activeDraft = null;
      state.error = null;
    }
  },
  extraReducers: builder => {
    builder
      .addCase(loadSurveyDefinition.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loadSurveyDefinition.fulfilled, (state, action) => {
        state.activeSurvey = action.payload;
        state.status = 'succeeded';
      })
      .addCase(loadSurveyDefinition.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.error.message || 'Unable to load survey.';
      })
      .addCase(hydrateSurveyDraft.fulfilled, (state, action) => {
        state.activeDraft = action.payload;
      })
      .addCase(refreshPendingSyncCount.fulfilled, (state, action) => {
        state.pendingSyncCount = action.payload;
      })
      .addCase(signOut.fulfilled, state => {
        state.activeSurvey = null;
        state.activeDraft = null;
        state.pendingSyncCount = 0;
        state.status = 'idle';
        state.error = null;
      });
  }
});

export const { clearActiveSurvey } = surveySlice.actions;
export default surveySlice.reducer;
