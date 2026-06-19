import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { ChoiceQuestion } from './types/ChoiceQuestion';
import { MatrixQuestion } from './types/MatrixQuestion';
import { MediaQuestion } from './types/MediaQuestion';
import { RatingQuestion } from './types/RatingQuestion';
import { TextQuestion } from './types/TextQuestion';

function renderQuestionInput({ question, value, onChange, onCaptureMedia }) {
  switch (question.type) {
    case 'TEXT':
    case 'NUMBER':
    case 'EMAIL':
    case 'PHONE':
    case 'DATE':
      return <TextQuestion question={question} value={value} onChange={onChange} />;
    case 'LIST':
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
    case 'YSNO':
      return <ChoiceQuestion question={question} value={value} onChange={onChange} />;
    case 'RATING':
      return <RatingQuestion question={question} value={value} onChange={onChange} />;
    case 'MATRIX_PAIR':
    case 'GROUPED_LIST':
    case 'GROUPED_SINGLE':
    case 'GROUPED_MULTI':
      return <MatrixQuestion question={question} value={value} onChange={onChange} />;
    case 'MEDIA':
      return (
        <MediaQuestion
          question={question}
          value={value}
          onChange={onChange}
          onCaptureMedia={onCaptureMedia}
        />
      );
    case 'HEADER':
      return null;
    default:
      return <TextQuestion question={question} value={value} onChange={onChange} />;
  }
}

export function QuestionRenderer({
  question,
  questionNumber,
  value,
  error,
  onChange,
  onCaptureMedia
}) {
  const content = renderQuestionInput({ question, value, onChange, onCaptureMedia });

  return (
    <View style={[styles.card, error ? styles.cardError : null]}>
      <View style={styles.content}>
        <View style={styles.topAccent} />

        {/* Number + question text inline, no wrapping box */}
        <View style={styles.questionRow}>
          <Text
            variant="titleMedium"
            style={[
              styles.number,
              question.required ? styles.numberRequired : styles.numberNormal,
            ]}
          >
            {questionNumber != null ? `${questionNumber}.` : question.code}
          </Text>
          <Text variant="titleMedium" style={styles.questionText}>
            {question.text}
          </Text>
        </View>

        {question.helpText ? (
          <Text variant="bodySmall" style={styles.helpText}>
            {question.helpText}
          </Text>
        ) : null}

        {content}

        {error ? (
          <Text variant="bodySmall" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 12,
    backgroundColor: '#fffaf0',
    shadowColor: '#3b2b16',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardError: {
    borderColor: '#cf967f',
    backgroundColor: '#fff6f2',
  },
  content: {
    padding: 15,
    gap: 10,
  },
  topAccent: {
    width: 52,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2f6054',
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  number: {
    fontWeight: '800',
    lineHeight: 24,
  },
  numberNormal: {
    color: '#1d3557',
  },
  numberRequired: {
    color: '#dc2626',
  },
  questionText: {
    flex: 1,
    color: '#2b2118',
    fontWeight: '800',
    lineHeight: 24,
  },
  helpText: {
    color: '#72614d',
    lineHeight: 18,
  },
  errorText: {
    color: '#9c4a35',
    fontWeight: '700',
  },
});