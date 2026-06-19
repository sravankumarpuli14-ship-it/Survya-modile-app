import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { campaignService } from '../../services/campaignService';
import { signOut } from './authSlice';

const initialState = {
  items: [],
  status: 'idle',
  error: null
};

export const loadCampaigns = createAsyncThunk('campaigns/loadCampaigns', async (_, { getState }) => {
  const user = getState().auth.session?.user;
  if (!user) {
    return [];
  }

  return campaignService.getCampaigns(user);
});

const campaignSlice = createSlice({
  name: 'campaigns',
  initialState,
  reducers: {},
  extraReducers: builder => {
    builder
      .addCase(loadCampaigns.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loadCampaigns.fulfilled, (state, action) => {
        state.items = action.payload;
        state.status = 'succeeded';
      })
      .addCase(loadCampaigns.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.error.message || 'Unable to load campaigns.';
      })
      .addCase(signOut.fulfilled, state => {
        state.items = [];
        state.status = 'idle';
        state.error = null;
      });
  }
});

export default campaignSlice.reducer;
