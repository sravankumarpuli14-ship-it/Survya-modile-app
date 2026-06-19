import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { authService } from '../../services/authService';

const initialState = {
  session: null,
  status: 'idle',
  error: null
};

export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => authService.restoreSession());
export const signIn = createAsyncThunk('auth/signIn', async credentials => authService.login(credentials));
export const signOut = createAsyncThunk('auth/signOut', async () => {
  await authService.logout();
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser(state, action) {
      if (state.session) {
        state.session.user = action.payload;
      }
    },
  },
  extraReducers: builder => {
    builder
      .addCase(bootstrapAuth.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.session = action.payload;
        state.status = action.payload ? 'authenticated' : 'unauthenticated';
      })
      .addCase(bootstrapAuth.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.error.message || 'Unable to restore session.';
      })
      .addCase(signIn.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(signIn.fulfilled, (state, action) => {
        state.session = action.payload;
        state.status = 'authenticated';
      })
      .addCase(signIn.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.error.message || 'Unable to sign in.';
      })
      .addCase(signOut.fulfilled, state => {
        state.session = null;
        state.status = 'unauthenticated';
        state.error = null;
      });
  }
});

export const { setUser } = authSlice.actions;
export default authSlice.reducer;