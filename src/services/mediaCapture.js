import {
  AudioEncoderAndroidType,
  AudioSourceAndroidType,
  OutputFormatAndroidType
} from 'react-native-nitro-sound';
import Sound from 'react-native-nitro-sound';
import { launchCamera } from 'react-native-image-picker';
import { PermissionsAndroid, Platform } from 'react-native';

const audioRecorder = Sound;

const defaultAudioSettings = {
  AudioSourceAndroid: AudioSourceAndroidType.MIC,
  OutputFormatAndroid: OutputFormatAndroidType.MPEG_4,
  AudioEncoderAndroid: AudioEncoderAndroidType.AAC
};

function fileNameFromUri(uri, fallbackPrefix) {
  const normalizedUri = String(uri ?? '').split('?')[0];
  const lastSegment = normalizedUri.split('/').filter(Boolean).pop();

  if (lastSegment) {
    return lastSegment;
  }

  return `${fallbackPrefix}-${Date.now()}`;
}

function buildCaptureError(result, fallbackMessage) {
  if (result?.didCancel) {
    return new Error('Capture canceled.');
  }

  if (result?.errorMessage) {
    return new Error(result.errorMessage);
  }

  if (result?.errorCode) {
    return new Error(`${fallbackMessage} (${result.errorCode})`);
  }

  return new Error(fallbackMessage);
}

function normalizeAsset(asset, mediaKind) {
  if (!asset?.uri) {
    throw new Error('The capture completed but no media file was returned.');
  }

  return {
    uri: asset.uri,
    fileName: asset.fileName || fileNameFromUri(asset.uri, mediaKind),
    type:
      asset.type ||
      (mediaKind === 'photo'
        ? 'image/jpeg'
        : mediaKind === 'video'
          ? 'video/mp4'
          : 'audio/mp4'),
    fileSize: asset.fileSize ?? null,
    duration: asset.duration ?? null,
    width: asset.width ?? null,
    height: asset.height ?? null,
    mediaKind,
    capturedAt: new Date().toISOString()
  };
}

async function ensurePermissions(permissions) {
  if (Platform.OS !== 'android' || !permissions.length) {
    return true;
  }

  const uniquePermissions = [...new Set(permissions)];
  const granted = await Promise.all(uniquePermissions.map(permission => PermissionsAndroid.check(permission)));

  if (granted.every(Boolean)) {
    return true;
  }

  const result = await PermissionsAndroid.requestMultiple(uniquePermissions);
  return uniquePermissions.every(permission => result[permission] === PermissionsAndroid.RESULTS.GRANTED);
}

export class MediaCaptureService {
  constructor() {
    this.isAudioRecording = false;
    this.currentAudioUri = null;
  }

  async capturePhoto(options = {}) {
    const granted = await ensurePermissions([PermissionsAndroid.PERMISSIONS.CAMERA]);

    if (!granted) {
      throw new Error('Camera permission is required to capture a photo.');
    }

    const result = await launchCamera({
      mediaType: 'photo',
      cameraType: options.cameraType === 'front' ? 'front' : 'back',
      includeExtra: true,
      saveToPhotos: false,
      selectionLimit: 1,
      quality: typeof options.quality === 'number' ? options.quality : 0.9,
      presentationStyle: 'fullScreen'
    });

    if (!result?.assets?.length) {
      throw buildCaptureError(result, 'Unable to capture the photo.');
    }

    return normalizeAsset(result.assets[0], 'photo');
  }

  async captureVideo(options = {}) {
    const granted = await ensurePermissions([
      PermissionsAndroid.PERMISSIONS.CAMERA,
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
    ]);

    if (!granted) {
      throw new Error('Camera and microphone permissions are required to capture a video.');
    }

    const result = await launchCamera({
      mediaType: 'video',
      cameraType: options.cameraType === 'front' ? 'front' : 'back',
      durationLimit: Number(options.durationLimit) || 60,
      saveToPhotos: false,
      videoQuality: 'medium',
      presentationStyle: 'fullScreen'
    });

    if (!result?.assets?.length) {
      throw buildCaptureError(result, 'Unable to capture the video.');
    }

    return normalizeAsset(result.assets[0], 'video');
  }

  async startAudioCapture(onProgress) {
    const granted = await ensurePermissions([PermissionsAndroid.PERMISSIONS.RECORD_AUDIO]);

    if (!granted) {
      throw new Error('Microphone permission is required to capture audio.');
    }

    if (this.isAudioRecording) {
      return {
        uri: this.currentAudioUri,
        startedAt: new Date().toISOString()
      };
    }

    audioRecorder.setSubscriptionDuration(0.25);
    audioRecorder.removeRecordBackListener();

    if (typeof onProgress === 'function') {
      audioRecorder.addRecordBackListener(onProgress);
    }

    const uri = await audioRecorder.startRecorder(undefined, defaultAudioSettings, true);
    this.isAudioRecording = true;
    this.currentAudioUri = uri;

    return {
      uri,
      startedAt: new Date().toISOString()
    };
  }

  async stopAudioCapture() {
    if (!this.isAudioRecording) {
      throw new Error('Audio recording is not in progress.');
    }

    const uri = await audioRecorder.stopRecorder();
    audioRecorder.removeRecordBackListener();

    const resolvedUri = uri || this.currentAudioUri;
    this.isAudioRecording = false;
    this.currentAudioUri = null;

    return normalizeAsset({ uri: resolvedUri }, 'audio');
  }

  async cancelAudioCapture() {
    if (!this.isAudioRecording) {
      return null;
    }

    try {
      await audioRecorder.stopRecorder();
    } catch {
      // Ignore recorder stop errors during cancel.
    }

    audioRecorder.removeRecordBackListener();
    this.isAudioRecording = false;
    this.currentAudioUri = null;
    return null;
  }

  async captureAudio() {
    throw new Error('Use the in-app recorder controls to capture audio.');
  }
}

export const mediaCaptureService = new MediaCaptureService();
