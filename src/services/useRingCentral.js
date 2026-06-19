/**
 * useRingCentral.js
 * ──────────────────
 * React hook that wraps ringCentralService for use in screens/components.
 *
 * FIX: If getMyPhoneNumber() returns null (RC extension has no direct number
 * listed), initiateCall() now re-tries once by fetching fresh extension info,
 * and if still null it falls back to the username in ringCentralConfig
 * (which is often the phone number itself).
 *
 * Usage:
 *   const { callStatus, initiateCall, cancelCall, callLogs, loadCallLogs } = useRingCentral();
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ringCentralService } from '../services/ringCentralService';
import { ringCentralConfig }  from '../config/ringcentral';

/**
 * Call status lifecycle:
 *   idle → dialing → connecting → active → ended | failed | cancelled
 */
export const CallStatus = {
  IDLE:        'idle',
  DIALING:     'dialing',
  CONNECTING:  'connecting',
  ACTIVE:      'active',
  ENDED:       'ended',
  FAILED:      'failed',
  CANCELLED:   'cancelled',
};

const POLL_INTERVAL_MS  = 2000; // poll RingOut status every 2 seconds
const MAX_POLL_ATTEMPTS = 60;   // stop polling after ~2 minutes

export function useRingCentral() {
  const [callStatus,  setCallStatus]  = useState(CallStatus.IDLE);
  const [callError,   setCallError]   = useState(null);
  const [currentCall, setCurrentCall] = useState(null); // { ringOutId, toNumber }
  const [myNumber,    setMyNumber]    = useState(null);
  const [callLogs,    setCallLogs]    = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const pollTimerRef = useRef(null);
  const pollCountRef = useRef(0);

  // ── Load current extension phone number on mount ──────────
  useEffect(() => {
    ringCentralService.getMyPhoneNumber()
      .then(num => { if (num) setMyNumber(num); })
      .catch(() => {});
  }, []);

  // ── Cleanup polling on unmount ────────────────────────────
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  // ── Poll RingOut status ───────────────────────────────────
  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollCountRef.current = 0;
  }, []);

  const startPolling = useCallback((ringOutId) => {
    pollCountRef.current = 0;

    pollTimerRef.current = setInterval(async () => {
      pollCountRef.current += 1;

      if (pollCountRef.current > MAX_POLL_ATTEMPTS) {
        stopPolling();
        setCallStatus(CallStatus.ENDED);
        return;
      }

      try {
        const data = await ringCentralService.getRingOutStatus(ringOutId);
        const callerStatus = data?.status?.callStatus ?? '';

        if (callerStatus === 'Success' || callerStatus === 'InProgress') {
          setCallStatus(CallStatus.ACTIVE);
        } else if (
          callerStatus === 'NoAnswerShort' ||
          callerStatus === 'CannotConnect' ||
          callerStatus === 'Voicemail'     ||
          callerStatus === 'Error'
        ) {
          stopPolling();
          setCallStatus(CallStatus.ENDED);
        } else if (callerStatus === 'Busy') {
          stopPolling();
          setCallStatus(CallStatus.FAILED);
          setCallError('Contact is busy.');
        }
      } catch {
        // ignore individual poll errors
      }
    }, POLL_INTERVAL_MS);
  }, [stopPolling]);

  // ── Resolve the "from" number robustly ───────────────────
  /**
   * Tries multiple strategies to find the caller's own phone number:
   *   1. Already cached in state (myNumber)
   *   2. Re-fetch from RC extension API (in case it loaded after mount)
   *   3. Use ringCentralConfig.username if it looks like a phone number
   *
   * Returns the number string, or null if all strategies fail.
   */
  const resolveFromNumber = useCallback(async () => {
    if (myNumber) return myNumber;

    // Retry the API call — it may have failed silently on mount
    try {
      const num = await ringCentralService.getMyPhoneNumber();
      if (num) {
        setMyNumber(num);
        return num;
      }
    } catch { /* fall through */ }

    // Last resort: use the username from config if it looks like a phone number
    const username = ringCentralConfig.username ?? '';
    const cleaned  = username.replace(/[\s\-().]/g, '');
    if (/^\+?\d{7,15}$/.test(cleaned)) {
      return username;
    }

    return null;
  }, [myNumber]);

  // ── Initiate call ─────────────────────────────────────────
  /**
   * @param {string} toNumber     - Phone number to call
   * @param {string} [fromNumber] - Override caller number (defaults to auto-detected)
   */
  const initiateCall = useCallback(async (toNumber, fromNumber) => {
    if (!toNumber) {
      setCallError('No phone number provided.');
      return;
    }

    // Resolve from-number using all fallback strategies
    const from = fromNumber ?? await resolveFromNumber();

    if (!from) {
      setCallError(
        'Could not find your RingCentral phone number.\n' +
        'Please set your phone number as the "username" in src/config/ringcentral.js ' +
        '(e.g. +1XXXXXXXXXX).'
      );
      return;
    }

    try {
      setCallError(null);
      setCallStatus(CallStatus.DIALING);

      const result = await ringCentralService.initiateRingOut({
        toNumber,
        fromNumber: from,
      });

      const ringOutId = result?.id;
      setCurrentCall({ ringOutId, toNumber });
      setCallStatus(CallStatus.CONNECTING);

      if (ringOutId) startPolling(ringOutId);
    } catch (err) {
      setCallStatus(CallStatus.FAILED);
      setCallError(err instanceof Error ? err.message : 'Call failed. Please try again.');
    }
  }, [resolveFromNumber, startPolling]);

  // ── Cancel / hang up ──────────────────────────────────────
  const cancelCall = useCallback(async () => {
    stopPolling();
    if (currentCall?.ringOutId) {
      try {
        await ringCentralService.cancelRingOut(currentCall.ringOutId);
      } catch { /* already ended */ }
    }
    setCurrentCall(null);
    setCallStatus(CallStatus.CANCELLED);
  }, [currentCall, stopPolling]);

  // ── Reset to idle ─────────────────────────────────────────
  const resetCall = useCallback(() => {
    stopPolling();
    setCurrentCall(null);
    setCallStatus(CallStatus.IDLE);
    setCallError(null);
  }, [stopPolling]);

  // ── Load call logs for a phone number ────────────────────
  const loadCallLogs = useCallback(async (phoneNumber) => {
    if (!phoneNumber) return;
    setLogsLoading(true);
    try {
      const logs = await ringCentralService.getCallLogsByNumber(phoneNumber);
      setCallLogs(logs);
    } catch {
      setCallLogs([]);
    } finally {
      setLogsLoading(false);
    }
  }, []);

  const isInCall = [
    CallStatus.DIALING,
    CallStatus.CONNECTING,
    CallStatus.ACTIVE,
  ].includes(callStatus);

  return {
    callStatus,
    callError,
    currentCall,
    myNumber,
    callLogs,
    logsLoading,
    isInCall,
    initiateCall,
    cancelCall,
    resetCall,
    loadCallLogs,
  };
}
