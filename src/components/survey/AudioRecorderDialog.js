import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Modal, Portal, Text } from 'react-native-paper';

import { mediaCaptureService } from '../../services/mediaCapture';

function formatDuration(milliseconds) {
  const safeMilliseconds = Number(milliseconds) || 0;
  const totalSeconds = Math.max(0, Math.floor(safeMilliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function AudioRecorderDialog({ visible, onCancel, onCaptured }) {
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!visible) {
      setRecording(false);
      setWorking(false);
      setElapsedMs(0);
    }
  }, [visible]);

  const handleStart = async () => {
    setWorking(true);

    try {
      await mediaCaptureService.startAudioCapture(progress => {
        setElapsedMs(progress?.currentPosition ?? progress?.recordSecs ?? 0);
      });
      setRecording(true);
    } catch (error) {
      Alert.alert('Audio capture unavailable', error instanceof Error ? error.message : 'Unable to start recording.');
    } finally {
      setWorking(false);
    }
  };

  const handleStop = async () => {
    setWorking(true);

    try {
      const media = await mediaCaptureService.stopAudioCapture();
      setRecording(false);
      setElapsedMs(0);
      onCaptured(media);
    } catch (error) {
      Alert.alert('Audio capture unavailable', error instanceof Error ? error.message : 'Unable to save recording.');
    } finally {
      setWorking(false);
    }
  };

  const handleCancel = async () => {
    if (recording) {
      setWorking(true);

      try {
        await mediaCaptureService.cancelAudioCapture();
      } catch {
        // Ignore cancellation errors and close the dialog.
      } finally {
        setWorking(false);
      }
    }

    setRecording(false);
    setElapsedMs(0);
    onCancel();
  };

  return (
    <Portal>
      <Modal visible={visible} dismissable={!working} contentContainerStyle={styles.modal}>
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.title}>
            Audio Capture
          </Text>
          <Text variant="bodyMedium" style={styles.copy}>
            {recording ? 'Recording is in progress.' : 'Press Start Recording to capture audio.'}
          </Text>
          <Text variant="displaySmall" style={styles.timer}>
            {formatDuration(elapsedMs)}
          </Text>

          {working ? <ActivityIndicator /> : null}

          <View style={styles.actions}>
            <Button mode="outlined" onPress={handleCancel} disabled={working}>
              Cancel
            </Button>
            {recording ? (
              <Button mode="contained" onPress={handleStop} disabled={working}>
                Stop And Use
              </Button>
            ) : (
              <Button mode="contained" onPress={handleStart} disabled={working}>
                Start Recording
              </Button>
            )}
          </View>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modal: {
    margin: 20,
    backgroundColor: '#fcfaf5',
    borderWidth: 1,
    borderColor: '#d7cab2'
  },
  content: {
    padding: 20,
    gap: 14
  },
  title: {
    color: '#182033',
    fontWeight: '800'
  },
  copy: {
    color: '#6a604f'
  },
  timer: {
    color: '#0f5d66',
    fontWeight: '800',
    textAlign: 'center'
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12
  }
});
