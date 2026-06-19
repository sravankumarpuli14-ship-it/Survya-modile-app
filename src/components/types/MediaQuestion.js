import React from 'react';
import { Alert } from 'react-native';
import { View } from 'react-native';
import { Button, Text } from 'react-native-paper';

function getActionLabel(question) {
  switch (question.mediaKind) {
    case 'audio':
      return 'Capture Audio';
    case 'video':
      return 'Capture Video';
    case 'photo':
      return 'Capture Photo';
    default:
      return 'Capture Media';
  }
}

export function MediaQuestion({ question, value, onCaptureMedia, onChange }) {
  return (
    <View style={{ gap: 10 }}>
      <Button
        mode="contained-tonal"
        onPress={async () => {
          try {
            const media = await onCaptureMedia(question);
            onChange(media);
          } catch (error) {
            Alert.alert(
              'Capture unavailable',
              error instanceof Error ? error.message : 'Media capture is not configured yet.'
            );
          }
        }}
      >
        {getActionLabel(question)}
      </Button>
      {value ? (
        <Text variant="bodySmall" style={{ color: '#637284' }}>
          Captured: {value.fileName || value.uri || String(value)}
        </Text>
      ) : null}
    </View>
  );
}
