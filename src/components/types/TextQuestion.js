import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { TextInput } from 'react-native-paper';

function toInputValue(value) {
  if (typeof value === 'number') {
    return String(value);
  }

  return typeof value === 'string' ? value : '';
}

function parseDate(value) {
  const normalized = toInputValue(value);
  if (!normalized) {
    return new Date();
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatDate(value) {
  const normalized = toInputValue(value);
  if (!normalized) {
    return '';
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? normalized : parsed.toISOString().slice(0, 10);
}

function getInputProps(question) {
  switch (question.type) {
    case 'NUMBER':
      return {
        keyboardType: 'numeric',
        inputMode: 'numeric'
      };
    case 'EMAIL':
      return {
        keyboardType: 'email-address',
        autoCapitalize: 'none',
        autoCorrect: false,
        autoComplete: 'email',
        textContentType: 'emailAddress'
      };
    case 'PHONE':
      return {
        keyboardType: 'phone-pad',
        inputMode: 'tel',
        autoComplete: 'tel',
        textContentType: 'telephoneNumber'
      };
    default:
      return {};
  }
}

export function TextQuestion({ question, value, onChange }) {
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const inputProps = useMemo(() => getInputProps(question), [question]);

  if (question.type === 'DATE') {
    return (
      <View>
        <TouchableOpacity activeOpacity={0.88} onPress={() => setDatePickerVisible(true)}>
          <View pointerEvents="none">
            <TextInput
              mode="outlined"
              value={formatDate(value)}
              placeholder="Select date"
              editable={false}
              right={<TextInput.Icon icon="calendar" />}
              outlineStyle={styles.inputOutline}
              contentStyle={styles.inputContent}
            />
          </View>
        </TouchableOpacity>

        {datePickerVisible ? (
          <DateTimePicker
            value={parseDate(value)}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
              setDatePickerVisible(false);
              if (event.type === 'set' && selectedDate) {
                onChange(selectedDate.toISOString().slice(0, 10));
              }
            }}
          />
        ) : null}
      </View>
    );
  }

  const textValue = toInputValue(value);

  return (
    <TextInput
      mode="outlined"
      value={textValue}
      onChangeText={text => onChange(text)}
      placeholder={question.responseFormat || 'Enter response'}
      keyboardType={inputProps.keyboardType}
      inputMode={inputProps.inputMode}
      autoCapitalize={inputProps.autoCapitalize}
      autoCorrect={inputProps.autoCorrect}
      autoComplete={inputProps.autoComplete}
      textContentType={inputProps.textContentType}
      maxLength={typeof question.maxLength === 'number' ? question.maxLength : undefined}
      multiline={question.type === 'TEXT' && (!question.maxLength || question.maxLength > 80)}
      numberOfLines={question.type === 'TEXT' ? 4 : 1}
      outlineStyle={styles.inputOutline}
      contentStyle={styles.inputContent}
    />
  );
}

const styles = StyleSheet.create({
  inputOutline: {
    borderRadius: 8,
    borderColor: '#d7c7aa'
  },
  inputContent: {
    backgroundColor: '#fffdf8'
  }
});
