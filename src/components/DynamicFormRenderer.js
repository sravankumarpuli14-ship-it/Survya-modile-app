import React from 'react';
import { FlatList, View } from 'react-native';
import { Text } from 'react-native-paper';

import { QuestionRenderer } from './QuestionRenderer';

export function DynamicFormRenderer({
  questions,
  answers,
  errors,
  onAnswerChange,
  onCaptureMedia,
  contentContainerStyle,
  style
}) {
  return (
    <FlatList
      style={style}
      data={questions}
      keyExtractor={item => item.id}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={contentContainerStyle}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      ListEmptyComponent={
        <View
          style={{
            borderWidth: 1,
            borderColor: '#d7e1ec',
            borderRadius: 16,
            backgroundColor: '#ffffff',
            padding: 18
          }}
        >
          <Text variant="bodyMedium" style={{ color: '#637284' }}>
            No questions are visible on this page yet.
          </Text>
        </View>
      }
      renderItem={({ item, index }) => (
        <QuestionRenderer
          question={item}
          questionNumber={index + 1}
          value={answers?.[item.id] ?? null}
          error={errors?.[item.id] || ''}
          onChange={nextValue => onAnswerChange(item, nextValue)}
          onCaptureMedia={onCaptureMedia}
        />
      )}
    />
  );
}
