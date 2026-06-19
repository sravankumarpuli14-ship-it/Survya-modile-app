import axios from 'axios';
import { apiConfig } from '../config/api';

export const apiClient = axios.create({
  baseURL: apiConfig.apiUrl,
  timeout: 12000,
  headers: {
    Accept: 'application/json'
  }
});

export function setApiToken(token) {
  if (token) {
    apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
    return;
  }

  delete apiClient.defaults.headers.common.Authorization;
}

export function unwrapApiData(payload) {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  return payload.data ?? payload.result ?? payload.payload ?? payload;
}

export function unwrapApiCollection(payload, keys = []) {
  const data = unwrapApiData(payload);
  if (Array.isArray(data)) {
    return data;
  }

  if (!data || typeof data !== 'object') {
    return [];
  }

  for (const key of keys) {
    if (Array.isArray(data[key])) {
      return data[key];
    }
  }

  return [];
}

export function unwrapApiObject(payload, keys = []) {
  const data = unwrapApiData(payload);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }

  for (const key of keys) {
    const candidate = data[key];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      return candidate;
    }
  }

  return data;
}

export function getApiErrorMessage(error, fallbackMessage) {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data;
    const fieldMessage = responseData && typeof responseData === 'object'
      ? Object.values(responseData)
          .flatMap(value => (Array.isArray(value) ? value : [value]))
          .find(value => typeof value === 'string' && value.trim())
      : null;
    const responseMessage =
      responseData?.message ??
      responseData?.error ??
      responseData?.errors?.[0]?.message ??
      responseData?.data?.message ??
      fieldMessage;

    return responseMessage || error.message || fallbackMessage;
  }

  if (error instanceof Error) {
    return error.message || fallbackMessage;
  }

  return fallbackMessage;
}
