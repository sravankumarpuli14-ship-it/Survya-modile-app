import Slider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Button, Checkbox, Menu, RadioButton, Text, TextInput } from 'react-native-paper';

import { AppIcon } from '../AppIcon';

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function buildFallbackOptions(question) {
  const totalOptions = question.type === 'MULTIPLE_CHOICE' || question.type === 'GROUPED_MULTI' ? 4 : 3;

  return Array.from({ length: totalOptions }, (_, index) => ({
    id: `${question.id}-fallback-${index + 1}`,
    label: `Option ${index + 1}`,
    value: String(index + 1),
    capturesAdditionalText: false,
    additionalTextPrompt: 'Please specify'
  }));
}

function getRenderableOptions(question) {
  return Array.isArray(question.options) && question.options.length > 0 ? question.options : buildFallbackOptions(question);
}

function getRealOptions(options) {
  return Array.isArray(options) ? options.filter(option => option && option.isDummy !== true) : [];
}

function buildOptionSignature(options) {
  return getRealOptions(options)
    .map(option => `${String(option.value)}::${String(option.label)}`)
    .join('||');
}

function resolveSharedGroupedOptions(question) {
  const parentOptions = getRealOptions(question?.options);
  if (parentOptions.length) {
    return parentOptions;
  }

  const optionSets = (Array.isArray(question?.subQuestions) ? question.subQuestions : [])
    .map(subQuestion => getRealOptions(subQuestion?.options))
    .filter(optionSet => optionSet.length > 0);

  if (!optionSets.length) {
    return [];
  }

  const firstSignature = buildOptionSignature(optionSets[0]);
  return optionSets.every(optionSet => buildOptionSignature(optionSet) === firstSignature) ? optionSets[0] : [];
}

function resolveSubQuestionOptions(question, subQuestion) {
  const subQuestionOptions = getRealOptions(subQuestion?.options);
  if (subQuestionOptions.length) {
    return subQuestionOptions;
  }

  const sharedOptions = resolveSharedGroupedOptions(question);
  if (sharedOptions.length) {
    return sharedOptions;
  }

  return getRenderableOptions(subQuestion || question);
}

function canUseGroupedMatrixLayout(question) {
  if (question?.type === 'GROUPED_LIST') {
    return false;
  }

  const subQuestions = Array.isArray(question?.subQuestions) ? question.subQuestions : [];
  const sharedOptions = resolveSharedGroupedOptions(question);

  if (subQuestions.length < 2 || sharedOptions.length < 2 || sharedOptions.length > 5) {
    return false;
  }

  const sharedSignature = buildOptionSignature(sharedOptions);
  return subQuestions.every(subQuestion => buildOptionSignature(resolveSubQuestionOptions(question, subQuestion)) === sharedSignature);
}

function shouldUseOptionGrid(options) {
  return Array.isArray(options) && options.length > 1 && options.length <= 4 && options.every(option => String(option?.label || '').length <= 18);
}

function normalizeLabel(label) {
  return String(label ?? '').trim().toLowerCase();
}

function getOptionDisplayLabel(option) {
  if (!option) {
    return '';
  }

  return option.capturesAdditionalText ? `${option.label} (add text)` : option.label;
}

function resolveSentimentVisual(label, index, total) {
  const normalized = normalizeLabel(label);

  if (
    normalized.includes('angry') ||
    normalized.includes('very unhappy') ||
    normalized.includes('very bad') ||
    normalized.includes('very poor') ||
    normalized.includes('strongly disagree') ||
    normalized.includes('very dissatisfied')
  ) {
    return { icon: 'emoticon-angry-outline', color: '#c04c35' };
  }

  if (
    normalized.includes('unhappy') ||
    normalized.includes('sad') ||
    normalized.includes('bad') ||
    normalized.includes('poor') ||
    normalized.includes('disagree') ||
    normalized.includes('dissatisfied')
  ) {
    return { icon: 'emoticon-sad-outline', color: '#d9793b' };
  }

  if (
    normalized.includes('neutral') ||
    normalized.includes('average') ||
    normalized.includes('okay') ||
    normalized.includes('ok')
  ) {
    return { icon: 'emoticon-neutral-outline', color: '#7b8796' };
  }

  if (
    normalized.includes('love') ||
    normalized.includes('excellent') ||
    normalized.includes('very happy') ||
    normalized.includes('strongly agree') ||
    normalized.includes('very satisfied')
  ) {
    return { icon: 'emoticon-excited-outline', color: '#2d7b75' };
  }

  if (
    normalized.includes('happy') ||
    normalized.includes('good') ||
    normalized.includes('agree') ||
    normalized.includes('satisfied')
  ) {
    return { icon: 'emoticon-happy-outline', color: '#2d7b75' };
  }

  const fallback = [
    { icon: 'emoticon-sad-outline', color: '#d9793b' },
    { icon: 'emoticon-neutral-outline', color: '#7b8796' },
    { icon: 'emoticon-happy-outline', color: '#2d7b75' },
    { icon: 'emoticon-happy-outline', color: '#2d7b75' },
    { icon: 'emoticon-excited-outline', color: '#1e6b5c' }
  ];

  return fallback[Math.min(index, Math.max(total - 1, 0), fallback.length - 1)] || fallback[2];
}

function getSliderStops(question, options) {
  if (Array.isArray(options) && options.length > 1) {
    return options.map((option, index) => ({
      index,
      label: option.label,
      value: String(option.value)
    }));
  }

  return Array.from({ length: question.maxRating ?? 5 }, (_, index) => ({
    index,
    label: String(index + 1),
    value: String(index + 1)
  }));
}

function getSliderSelectedIndex(stops, value) {
  const normalizedValue = getInputValue(value);
  const matchedIndex = stops.findIndex(stop => stop.value === normalizedValue);
  if (matchedIndex >= 0) {
    return matchedIndex;
  }

  const numericValue = Number(normalizedValue);
  if (Number.isFinite(numericValue)) {
    return Math.max(0, Math.min(stops.length - 1, numericValue - 1));
  }

  return 0;
}

function getOptionKey(question, option, index) {
  return `${question.id}-${option?.id ?? option?.value ?? index}`;
}

function getSubQuestionKey(subQuestion, index) {
  return String(subQuestion?.id || subQuestion?.sourceQuestionId || subQuestion?.code || `sub-${index + 1}`);
}

function getInputValue(value) {
  if (typeof value === 'number') {
    return String(value);
  }

  return typeof value === 'string' ? value : '';
}

function questionHasOptionFollowups(options) {
  return Array.isArray(options) && options.some(option => option.capturesAdditionalText);
}

function normalizeAdditionalMap(value) {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (typeof item !== 'string') {
      return result;
    }

    const normalized = item.trim();
    if (!normalized) {
      return result;
    }

    return {
      ...result,
      [key]: normalized
    };
  }, {});
}

function getSingleChoiceState(value) {
  if (!isRecord(value)) {
    return {
      selected: getInputValue(value),
      additionalByValue: {}
    };
  }

  return {
    selected: getInputValue(value.selected),
    additionalByValue: normalizeAdditionalMap(value.additionalByValue)
  };
}

function getMultiChoiceState(value) {
  if (Array.isArray(value)) {
    return {
      selectedValues: value.map(item => String(item)),
      additionalByValue: {}
    };
  }

  if (!isRecord(value)) {
    return {
      selectedValues: [],
      additionalByValue: {}
    };
  }

  const selectedValues = Array.isArray(value.selectedValues)
    ? value.selectedValues.map(item => String(item))
    : [];

  return {
    selectedValues,
    additionalByValue: normalizeAdditionalMap(value.additionalByValue)
  };
}

function getGroupedSingleState(value) {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    const normalized = getInputValue(item);
    if (!normalized) {
      return result;
    }

    return {
      ...result,
      [key]: normalized
    };
  }, {});
}

function getGroupedMultiState(value) {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (!Array.isArray(item)) {
      return result;
    }

    const normalized = item.map(entry => String(entry)).filter(Boolean);
    if (!normalized.length) {
      return result;
    }

    return {
      ...result,
      [key]: normalized
    };
  }, {});
}

function persistSingleChoiceState(options, state) {
  if (questionHasOptionFollowups(options)) {
    return state;
  }

  return state.selected;
}

function persistMultiChoiceState(options, state) {
  if (questionHasOptionFollowups(options)) {
    return state;
  }

  return state.selectedValues;
}

function updateAdditionalMap(additionalByValue, optionValue, text) {
  const normalized = String(text ?? '').trim();
  if (normalized) {
    return {
      ...additionalByValue,
      [optionValue]: normalized
    };
  }

  const next = { ...additionalByValue };
  delete next[optionValue];
  return next;
}

function parseStoredDate(value) {
  const normalized = getInputValue(value);
  if (!normalized) {
    return new Date();
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatDateValue(value) {
  const normalized = getInputValue(value);
  if (!normalized) {
    return '';
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return normalized;
  }

  return parsed.toISOString().slice(0, 10);
}

function getTextInputProps(question) {
  switch (question.type) {
    case 'NUMBER':
      return {
        keyboardType: 'numeric',
        inputMode: 'numeric',
        placeholder: question.responseFormat || 'Enter number'
      };
    case 'EMAIL':
      return {
        keyboardType: 'email-address',
        inputMode: 'email',
        autoCapitalize: 'none',
        autoCorrect: false,
        autoComplete: 'email',
        textContentType: 'emailAddress',
        placeholder: question.responseFormat || 'name@example.com'
      };
    case 'PHONE':
      return {
        keyboardType: 'phone-pad',
        inputMode: 'tel',
        autoComplete: 'tel',
        textContentType: 'telephoneNumber',
        placeholder: question.responseFormat || 'Enter phone number'
      };
    default:
      return {
        placeholder: question.responseFormat || 'Enter response'
      };
  }
}

function getMediaActionLabel(question) {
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

function getFollowupPrompt(option) {
  return option?.additionalTextPrompt || 'Please specify';
}

function SelectionCell({ selected, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={styles.matrixChoiceButton}>
      <View style={[styles.matrixMarker, selected ? styles.matrixMarkerSelected : null]}>
        {selected ? <View style={styles.matrixMarkerInner} /> : null}
      </View>
    </TouchableOpacity>
  );
}

function MatrixSingleSelect({ question, value, onChange }) {
  const groupedValue = getGroupedSingleState(value);
  const options = useMemo(() => resolveSharedGroupedOptions(question), [question]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.matrixTable}>
        <View style={styles.matrixHeaderRow}>
          <View style={[styles.matrixHeaderCell, styles.matrixPromptCell]}>
            <Text variant="labelMedium" style={styles.matrixHeaderText}>
              Statement
            </Text>
          </View>
          {options.map((option, index) => (
            <View key={getOptionKey(question, option, index)} style={styles.matrixHeaderCell}>
              <Text variant="labelSmall" style={styles.matrixHeaderText}>
                {option.label}
              </Text>
            </View>
          ))}
        </View>

        {question.subQuestions.map((subQuestion, subIndex) => {
          const subKey = getSubQuestionKey(subQuestion, subIndex);
          const selectedValue = getInputValue(groupedValue[subKey]);

          return (
            <View key={`${question.id}-${subKey}`} style={styles.matrixBodyRow}>
              <View style={[styles.matrixBodyCell, styles.matrixPromptCell]}>
                <Text variant="bodyMedium" style={styles.matrixPromptText}>
                  {subQuestion.code ? `${subQuestion.code}. ` : ''}
                  {subQuestion.text}
                </Text>
              </View>

              {options.map((option, optionIndex) => {
                const optionValue = String(option.value);
                const selected = selectedValue === optionValue;

                return (
                  <View key={getOptionKey(question, option, optionIndex)} style={styles.matrixBodyCell}>
                    <SelectionCell
                      selected={selected}
                      onPress={() =>
                        onChange({
                          ...groupedValue,
                          [subKey]: optionValue
                        })
                      }
                    />
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function MatrixMultiSelect({ question, value, onChange }) {
  const groupedValue = getGroupedMultiState(value);
  const options = useMemo(() => resolveSharedGroupedOptions(question), [question]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.matrixTable}>
        <View style={styles.matrixHeaderRow}>
          <View style={[styles.matrixHeaderCell, styles.matrixPromptCell]}>
            <Text variant="labelMedium" style={styles.matrixHeaderText}>
              Statement
            </Text>
          </View>
          {options.map((option, index) => (
            <View key={getOptionKey(question, option, index)} style={styles.matrixHeaderCell}>
              <Text variant="labelSmall" style={styles.matrixHeaderText}>
                {option.label}
              </Text>
            </View>
          ))}
        </View>

        {question.subQuestions.map((subQuestion, subIndex) => {
          const subKey = getSubQuestionKey(subQuestion, subIndex);
          const selectedValues = Array.isArray(groupedValue[subKey]) ? groupedValue[subKey] : [];

          return (
            <View key={`${question.id}-${subKey}`} style={styles.matrixBodyRow}>
              <View style={[styles.matrixBodyCell, styles.matrixPromptCell]}>
                <Text variant="bodyMedium" style={styles.matrixPromptText}>
                  {subQuestion.code ? `${subQuestion.code}. ` : ''}
                  {subQuestion.text}
                </Text>
              </View>

              {options.map((option, optionIndex) => {
                const optionValue = String(option.value);
                const selected = selectedValues.includes(optionValue);

                return (
                  <View key={getOptionKey(question, option, optionIndex)} style={styles.matrixBodyCell}>
                    <SelectionCell
                      selected={selected}
                      onPress={() => {
                        const nextValues = selected
                          ? selectedValues.filter(item => item !== optionValue)
                          : [...selectedValues, optionValue];

                        onChange({
                          ...groupedValue,
                          [subKey]: nextValues
                        });
                      }}
                    />
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function GroupedSingleStack({ question, value, onChange, useListControl = false }) {
  const groupedValue = getGroupedSingleState(value);
  const [menuKey, setMenuKey] = useState(null);

  return (
    <View style={styles.groupedStack}>
      {question.subQuestions.map((subQuestion, subIndex) => {
        const subKey = getSubQuestionKey(subQuestion, subIndex);
        const selectedValue = getInputValue(groupedValue[subKey]);
        const rowOptions = resolveSubQuestionOptions(question, subQuestion);
        const selectedOption = rowOptions.find(option => String(option.value) === selectedValue) ?? null;
        const additionalByValue = isRecord(value?.additionalByValue) ? value.additionalByValue : {};

        return (
          <View key={`${question.id}-${subKey}`} style={styles.groupedSubQuestionCard}>
            <View style={styles.groupedSubQuestionHeader}>
              <View style={styles.groupedSubQuestionCodeBox}>
                <Text variant="labelLarge" style={styles.groupedSubQuestionCode}>
                  {subQuestion.code || `S${subIndex + 1}`}
                </Text>
              </View>
              <Text variant="bodyMedium" style={styles.groupedSubQuestionText}>
                {subQuestion.text}
              </Text>
            </View>

            {useListControl ? (
              <Menu
                visible={menuKey === subKey}
                onDismiss={() => setMenuKey(null)}
                anchor={
                  <TouchableOpacity activeOpacity={0.86} onPress={() => setMenuKey(subKey)}>
                    <View pointerEvents="none">
                      <TextInput
                        mode="outlined"
                        value={getOptionDisplayLabel(selectedOption)}
                        placeholder="Select an option"
                        editable={false}
                        right={<TextInput.Icon icon="menu-down" />}
                      />
                    </View>
                  </TouchableOpacity>
                }
              >
                {rowOptions.map((option, optionIndex) => (
                  <Menu.Item
                    key={getOptionKey(question, option, optionIndex)}
                    title={getOptionDisplayLabel(option)}
                    onPress={() => {
                      setMenuKey(null);
                      onChange({
                        ...groupedValue,
                        [subKey]: String(option.value)
                      });
                    }}
                  />
                ))}
              </Menu>
            ) : (
              <View style={styles.groupedOptionWrap}>
                {rowOptions.map((option, optionIndex) => {
                  const optionValue = String(option.value);
                  const selected = selectedValue === optionValue;

                  return (
                    <TouchableOpacity
                      key={getOptionKey(question, option, optionIndex)}
                      activeOpacity={0.88}
                      onPress={() =>
                        onChange({
                          ...groupedValue,
                          [subKey]: optionValue
                        })
                      }
                      style={[styles.inlineChoiceChip, selected ? styles.inlineChoiceChipSelected : null]}
                    >
                      <View style={[styles.inlineChoiceMarker, selected ? styles.inlineChoiceMarkerSelected : null]}>
                        {selected ? <View style={styles.inlineChoiceMarkerInner} /> : null}
                      </View>
                      <Text
                        variant="bodySmall"
                        style={[styles.inlineChoiceLabel, selected ? styles.inlineChoiceLabelSelected : null]}
                      >
                        {getOptionDisplayLabel(option)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {useListControl && selectedOption?.capturesAdditionalText ? (
              <View style={styles.followupBlock}>
                <Text variant="bodySmall" style={styles.followupLabel}>
                  {getFollowupPrompt(selectedOption)}
                </Text>
                <TextInput
                  mode="outlined"
                  value={additionalByValue[subKey] || ''}
                  onChangeText={text =>
                    onChange({
                      ...groupedValue,
                      additionalByValue: updateAdditionalMap(additionalByValue, subKey, text)
                    })
                  }
                  placeholder={getFollowupPrompt(selectedOption)}
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function GroupedMultiStack({ question, value, onChange }) {
  const groupedValue = getGroupedMultiState(value);

  return (
    <View style={styles.groupedStack}>
      {question.subQuestions.map((subQuestion, subIndex) => {
        const subKey = getSubQuestionKey(subQuestion, subIndex);
        const selectedValues = Array.isArray(groupedValue[subKey]) ? groupedValue[subKey] : [];
        const rowOptions = resolveSubQuestionOptions(question, subQuestion);

        return (
          <View key={`${question.id}-${subKey}`} style={styles.groupedSubQuestionCard}>
            <View style={styles.groupedSubQuestionHeader}>
              <View style={styles.groupedSubQuestionCodeBox}>
                <Text variant="labelLarge" style={styles.groupedSubQuestionCode}>
                  {subQuestion.code || `S${subIndex + 1}`}
                </Text>
              </View>
              <Text variant="bodyMedium" style={styles.groupedSubQuestionText}>
                {subQuestion.text}
              </Text>
            </View>

            <View style={styles.groupedOptionWrap}>
              {rowOptions.map((option, optionIndex) => {
                const optionValue = String(option.value);
                const selected = selectedValues.includes(optionValue);

                return (
                  <TouchableOpacity
                    key={getOptionKey(question, option, optionIndex)}
                    activeOpacity={0.88}
                    onPress={() => {
                      const nextValues = selected
                        ? selectedValues.filter(item => item !== optionValue)
                        : [...selectedValues, optionValue];

                      onChange({
                        ...groupedValue,
                        [subKey]: nextValues
                      });
                    }}
                    style={[styles.inlineChoiceChip, selected ? styles.inlineChoiceChipSelected : null]}
                  >
                    <View style={[styles.inlineCheckMarker, selected ? styles.inlineCheckMarkerSelected : null]}>
                      {selected ? <AppIcon name="check" size={12} color="#f7fbff" /> : null}
                    </View>
                    <Text
                      variant="bodySmall"
                      style={[styles.inlineChoiceLabel, selected ? styles.inlineChoiceLabelSelected : null]}
                    >
                      {getOptionDisplayLabel(option)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export const QuestionRenderer = React.memo(function QuestionRenderer({
  question,
  value,
  onChange,
  onCaptureMedia
}) {
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [listMenuVisible, setListMenuVisible] = useState(false);
  const renderableOptions = useMemo(() => getRenderableOptions(question), [question]);

  if (question.type === 'HEADER') {
    return (
      <View style={styles.sectionCard}>
        <View style={styles.sectionAccent} />
        <Text variant="titleLarge" style={styles.sectionTitle}>
          {question.text}
        </Text>
        {question.helpText ? (
          <Text variant="bodyMedium" style={styles.sectionHelpText}>
            {question.helpText}
          </Text>
        ) : null}
      </View>
    );
  }

  const renderSingleChoice = () => {
    const state = getSingleChoiceState(value);
    const useGrid = shouldUseOptionGrid(renderableOptions);

    return (
      <RadioButton.Group
        onValueChange={selected =>
          onChange(
            persistSingleChoiceState(renderableOptions, {
              ...state,
              selected
            })
          )
        }
        value={state.selected}
      >
        <View style={[styles.optionGroup, useGrid ? styles.optionGrid : null]}>
          {renderableOptions.map((option, index) => {
            const optionValue = String(option.value);
            const selected = state.selected === optionValue;

            return (
              <View
                key={getOptionKey(question, option, index)}
                style={[
                  styles.optionBlock,
                  useGrid ? styles.optionBlockGrid : null,
                  selected ? styles.optionBlockSelected : null
                ]}
              >
                <RadioButton.Item
                  label={getOptionDisplayLabel(option)}
                  value={optionValue}
                  mode="android"
                  style={styles.choiceItem}
                  labelStyle={styles.choiceLabel}
                />
                {selected && option.capturesAdditionalText ? (
                  <View style={styles.followupBlock}>
                    <Text variant="bodySmall" style={styles.followupLabel}>
                      {getFollowupPrompt(option)}
                    </Text>
                    <TextInput
                      mode="outlined"
                      value={state.additionalByValue[optionValue] || ''}
                      onChangeText={text =>
                        onChange(
                          persistSingleChoiceState(renderableOptions, {
                            ...state,
                            additionalByValue: updateAdditionalMap(state.additionalByValue, optionValue, text)
                          })
                        )
                      }
                      placeholder={getFollowupPrompt(option)}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </RadioButton.Group>
    );
  };

  const renderSentimentChoice = () => {
    const state = getSingleChoiceState(value);

    return (
      <View style={styles.sentimentList}>
        {renderableOptions.map((option, index) => {
          const optionValue = String(option.value);
          const selected = state.selected === optionValue;
          const visual = resolveSentimentVisual(option.label, index, renderableOptions.length);

          return (
            <TouchableOpacity
              key={getOptionKey(question, option, index)}
              activeOpacity={0.88}
              onPress={() =>
                onChange(
                  persistSingleChoiceState(renderableOptions, {
                    ...state,
                    selected: optionValue
                  })
                )
              }
              style={[
                styles.sentimentListItem,
                selected ? styles.sentimentListItemSelected : null
              ]}
            >
              <View style={styles.sentimentLead}>
                <AppIcon
                  name={visual.icon}
                  size={26}
                  color={selected ? '#163c74' : visual.color}
                />
                <Text
                  variant="bodyMedium"
                  style={[styles.sentimentListLabel, selected ? styles.sentimentListLabelSelected : null]}
                >
                  {getOptionDisplayLabel(option)}
                </Text>
              </View>
              <View style={[styles.sentimentRadio, selected ? styles.sentimentRadioSelected : null]}>
                {selected ? <View style={styles.sentimentRadioInner} /> : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderSliderChoice = () => {
    const stops = getSliderStops(question, renderableOptions);
    const selectedIndex = getSliderSelectedIndex(stops, value);
    const selectedStop = stops[selectedIndex] ?? stops[0];

    return (
      <View style={styles.sliderCard}>
        <View style={styles.sliderHeader}>
          <Text variant="titleSmall" style={styles.sliderValueLabel}>
            {selectedStop?.label || 'Select'}
          </Text>
          <View style={styles.sliderValueChip}>
            <Text variant="labelSmall" style={styles.sliderValueChipText}>
              {selectedStop ? selectedIndex + 1 : 0}
            </Text>
          </View>
        </View>

        <Slider
          minimumValue={0}
          maximumValue={Math.max(stops.length - 1, 0)}
          step={1}
          value={selectedIndex}
          minimumTrackTintColor="#163c74"
          maximumTrackTintColor="#d7e1ec"
          thumbTintColor="#163c74"
          onSlidingComplete={index => {
            const nextStop = stops[Math.round(index)] ?? stops[0];
            const numericValue = Number(nextStop?.value);
            onChange(Number.isFinite(numericValue) ? numericValue : nextStop?.value || '');
          }}
        />

        <View style={styles.sliderLegend}>
          <Text variant="bodySmall" style={styles.sliderLegendEdge}>
            {question.lowLabel || stops[0]?.label || 'Low'}
          </Text>
          <Text variant="bodySmall" style={styles.sliderLegendEdge}>
            {question.highLabel || stops[stops.length - 1]?.label || 'High'}
          </Text>
        </View>

        <View style={styles.sliderStops}>
          {stops.map((stop, index) => (
            <View key={getOptionKey(question, stop, index)} style={styles.sliderStop}>
              <View style={[styles.sliderTick, index <= selectedIndex ? styles.sliderTickActive : null]} />
              <Text
                numberOfLines={2}
                variant="labelSmall"
                style={[styles.sliderStopLabel, index === selectedIndex ? styles.sliderStopLabelActive : null]}
              >
                {stop.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderMultipleChoice = () => {
    const state = getMultiChoiceState(value);
    const useGrid = shouldUseOptionGrid(renderableOptions);

    return (
      <View style={[styles.optionGroup, useGrid ? styles.optionGrid : null]}>
        {renderableOptions.map((option, index) => {
          const optionValue = String(option.value);
          const checked = state.selectedValues.includes(optionValue);

          return (
            <View
              key={getOptionKey(question, option, index)}
              style={[
                styles.optionBlock,
                useGrid ? styles.optionBlockGrid : null,
                checked ? styles.optionBlockSelected : null
              ]}
            >
                <Checkbox.Item
                label={getOptionDisplayLabel(option)}
                status={checked ? 'checked' : 'unchecked'}
                style={styles.choiceItem}
                labelStyle={styles.choiceLabel}
                onPress={() => {
                  const nextSelectedValues = checked
                    ? state.selectedValues.filter(item => item !== optionValue)
                    : [...state.selectedValues, optionValue];

                  onChange(
                    persistMultiChoiceState(renderableOptions, {
                      ...state,
                      selectedValues: nextSelectedValues
                    })
                  );
                }}
              />
              {checked && option.capturesAdditionalText ? (
                <View style={styles.followupBlock}>
                  <Text variant="bodySmall" style={styles.followupLabel}>
                    {getFollowupPrompt(option)}
                  </Text>
                  <TextInput
                    mode="outlined"
                    value={state.additionalByValue[optionValue] || ''}
                    onChangeText={text =>
                      onChange(
                        persistMultiChoiceState(renderableOptions, {
                          ...state,
                          additionalByValue: updateAdditionalMap(state.additionalByValue, optionValue, text)
                        })
                      )
                    }
                    placeholder={getFollowupPrompt(option)}
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    );
  };

  const renderListChoice = () => {
    const state = getSingleChoiceState(value);
    const selectedOption = renderableOptions.find(option => String(option.value) === state.selected) ?? null;

    return (
      <View style={styles.listField}>
        <Menu
          visible={listMenuVisible}
          onDismiss={() => setListMenuVisible(false)}
          anchor={
            <TouchableOpacity activeOpacity={0.86} onPress={() => setListMenuVisible(true)}>
              <View pointerEvents="none">
                <TextInput
                  mode="outlined"
                  value={getOptionDisplayLabel(selectedOption)}
                  placeholder="Select an option"
                  editable={false}
                  right={<TextInput.Icon icon="menu-down" />}
                />
              </View>
            </TouchableOpacity>
          }
        >
          {renderableOptions.map((option, index) => {
            const optionValue = String(option.value);
            return (
              <Menu.Item
                key={getOptionKey(question, option, index)}
                title={getOptionDisplayLabel(option)}
                onPress={() => {
                  setListMenuVisible(false);
                  onChange(
                    persistSingleChoiceState(renderableOptions, {
                      ...state,
                      selected: optionValue
                    })
                  );
                }}
              />
            );
          })}
        </Menu>

        {selectedOption?.capturesAdditionalText ? (
          <View style={styles.followupBlock}>
            <Text variant="bodySmall" style={styles.followupLabel}>
              {getFollowupPrompt(selectedOption)}
            </Text>
            <TextInput
              mode="outlined"
              value={state.additionalByValue[String(selectedOption.value)] || ''}
              onChangeText={text =>
                onChange(
                  persistSingleChoiceState(renderableOptions, {
                    ...state,
                    additionalByValue: updateAdditionalMap(
                      state.additionalByValue,
                      String(selectedOption.value),
                      text
                    )
                  })
                )
              }
              placeholder={getFollowupPrompt(selectedOption)}
            />
          </View>
        ) : null}
      </View>
    );
  };

  const renderDateInput = () => (
    <View style={styles.dateField}>
      <TouchableOpacity activeOpacity={0.86} onPress={() => setDatePickerVisible(true)}>
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            value={formatDateValue(value)}
            placeholder="Select date"
            editable={false}
            right={<TextInput.Icon icon="calendar" />}
          />
        </View>
      </TouchableOpacity>
      {datePickerVisible ? (
        <DateTimePicker
          value={parseStoredDate(value)}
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

  const renderInput = () => {
    switch (question.type) {
      case 'TEXT':
      case 'NUMBER':
      case 'EMAIL':
      case 'PHONE': {
        const inputProps = getTextInputProps(question);
        return (
          <TextInput
            mode="outlined"
            value={getInputValue(value)}
            onChangeText={text => onChange(text)}
            placeholder={inputProps.placeholder}
            keyboardType={inputProps.keyboardType}
            inputMode={inputProps.inputMode}
            autoCapitalize={inputProps.autoCapitalize}
            autoCorrect={inputProps.autoCorrect}
            autoComplete={inputProps.autoComplete}
            textContentType={inputProps.textContentType}
            maxLength={typeof question.maxLength === 'number' ? question.maxLength : undefined}
            multiline={question.type === 'TEXT' && (!question.maxLength || question.maxLength > 80)}
            numberOfLines={question.type === 'TEXT' ? 3 : 1}
          />
        );
      }
      case 'DATE':
        return renderDateInput();
      case 'PAIR_CHOICE':
        if (question.subQuestions?.length) {
          return <GroupedSingleStack question={question} value={value} onChange={onChange} useListControl />;
        }
        return renderListChoice();
      case 'GROUPED_LIST':
        if (question.subQuestions?.length) {
          return <GroupedSingleStack question={question} value={value} onChange={onChange} useListControl />;
        }
        return renderListChoice();
      case 'GROUPED_SINGLE':
        if (question.subQuestions?.length) {
          if (canUseGroupedMatrixLayout(question)) {
            return <MatrixSingleSelect question={question} value={value} onChange={onChange} />;
          }

          return <GroupedSingleStack question={question} value={value} onChange={onChange} />;
        }
        return renderSingleChoice();
      case 'LIST':
        return renderListChoice();
      case 'SINGLE_CHOICE':
        if (question.uiVariant === 'sentiment') {
          return renderSentimentChoice();
        }
        return renderSingleChoice();
      case 'GROUPED_MULTI':
        if (question.subQuestions?.length) {
          if (canUseGroupedMatrixLayout(question)) {
            return <MatrixMultiSelect question={question} value={value} onChange={onChange} />;
          }

          return <GroupedMultiStack question={question} value={value} onChange={onChange} />;
        }
        return renderMultipleChoice();
      case 'MULTIPLE_CHOICE':
        return renderMultipleChoice();
      case 'RATING': {
        if (question.uiVariant === 'slider') {
          return renderSliderChoice();
        }

        if (question.uiVariant === 'sentiment') {
          return renderSentimentChoice();
        }

        const ratingValue = getInputValue(value);
        const ratingOptions =
          renderableOptions.length > 0
            ? renderableOptions.map(option => ({
                id: option.id,
                label: option.label,
                value: String(option.value)
              }))
            : Array.from({ length: question.maxRating ?? 5 }, (_, index) => ({
                id: `rating-${index + 1}`,
                label: String(index + 1),
                value: String(index + 1)
              }));

        return (
          <View style={styles.ratingBlock}>
            <View style={styles.ratingRow}>
              {ratingOptions.map((option, index) => (
                <Button
                  key={getOptionKey(question, option, index)}
                  mode={ratingValue === option.value ? 'contained' : 'outlined'}
                  compact
                  onPress={() => onChange(Number.isFinite(Number(option.value)) ? Number(option.value) : option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </View>
            {question.lowLabel || question.highLabel ? (
              <View style={styles.ratingLegend}>
                <Text variant="bodySmall" style={styles.ratingLabel}>
                  {question.lowLabel || 'Low'}
                </Text>
                <Text variant="bodySmall" style={styles.ratingLabel}>
                  {question.highLabel || 'High'}
                </Text>
              </View>
            ) : null}
          </View>
        );
      }
      case 'MEDIA':
        return (
          <View style={styles.mediaBlock}>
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
              {getMediaActionLabel(question)}
            </Button>
            {value && typeof value === 'object' ? (
              <Text variant="bodySmall" style={styles.mediaLabel}>
                Captured: {value.fileName || value.uri || 'Media file selected'}
              </Text>
            ) : typeof value === 'string' && value ? (
              <Text variant="bodySmall" style={styles.mediaLabel}>
                Captured: {value}
              </Text>
            ) : null}
          </View>
        );
      default:
        return (
          <TextInput
            mode="outlined"
            value={getInputValue(value)}
            onChangeText={text => onChange(text)}
            placeholder={question.responseFormat || 'Enter response'}
          />
        );
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.content}>
        <View style={styles.topAccent} />
        <View style={styles.header}>
          <View style={styles.codeWrap}>
            <Text variant="labelLarge" style={styles.code}>
              {question.code}
            </Text>
          </View>
          {question.required ? (
            <Text variant="labelMedium" style={styles.required}>
              Required
            </Text>
          ) : null}
        </View>
        <Text variant="titleMedium" style={styles.questionText}>
          {question.text}
        </Text>
        {question.helpText ? (
          <Text variant="bodySmall" style={styles.helpText}>
            {question.helpText}
          </Text>
        ) : null}
        {renderInput()}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#d7e1ec',
    borderRadius: 16,
    backgroundColor: '#ffffff',
    shadowColor: '#16314f',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 6
    },
    elevation: 3
  },
  content: {
    padding: 14,
    gap: 10
  },
  topAccent: {
    width: 52,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#2d7b75'
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10
  },
  codeWrap: {
    borderWidth: 1,
    borderColor: '#d5deeb',
    borderRadius: 12,
    backgroundColor: '#eef5fb',
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  code: {
    color: '#163c74',
    fontWeight: '800',
    letterSpacing: 0.45
  },
  required: {
    color: '#b64932',
    fontWeight: '800',
    backgroundColor: '#fff1ec',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999
  },
  questionText: {
    color: '#142033',
    fontWeight: '800',
    lineHeight: 24
  },
  helpText: {
    color: '#637284',
    lineHeight: 18
  },
  optionGroup: {
    gap: 8
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap'
  },
  optionBlock: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e9f1',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    paddingVertical: 2
  },
  optionBlockGrid: {
    width: '48%'
  },
  optionBlockSelected: {
    borderColor: '#bcd2ea',
    backgroundColor: '#eef5fb'
  },
  choiceItem: {
    paddingHorizontal: 4
  },
  choiceLabel: {
    color: '#213248',
    fontWeight: '700',
    fontSize: 14
  },
  followupBlock: {
    gap: 6,
    paddingLeft: 12,
    paddingRight: 12,
    paddingBottom: 12
  },
  followupLabel: {
    color: '#637284',
    fontWeight: '700'
  },
  listField: {
    gap: 8
  },
  dateField: {
    gap: 8
  },
  matrixTable: {
    borderWidth: 1,
    borderColor: '#d7e1ec',
    borderRadius: 16,
    backgroundColor: '#ffffff',
    minWidth: 580
  },
  matrixHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#eef5fb'
  },
  matrixBodyRow: {
    flexDirection: 'row'
  },
  matrixHeaderCell: {
    minWidth: 96,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#d7e1ec',
    paddingHorizontal: 8,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  matrixBodyCell: {
    minWidth: 96,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#e5ecf4',
    paddingHorizontal: 8,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center'
  },
  matrixPromptCell: {
    minWidth: 200,
    alignItems: 'flex-start'
  },
  matrixHeaderText: {
    color: '#163c74',
    fontWeight: '800',
    textAlign: 'center'
  },
  matrixPromptText: {
    color: '#223248'
  },
  matrixChoiceButton: {
    padding: 4
  },
  matrixMarker: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: '#163c74',
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff'
  },
  matrixMarkerSelected: {
    backgroundColor: '#163c74'
  },
  matrixMarkerInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#f7fbff'
  },
  groupedStack: {
    gap: 10
  },
  groupedSubQuestionCard: {
    borderWidth: 1,
    borderColor: '#dbe4ee',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    padding: 12,
    gap: 10
  },
  groupedSubQuestionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10
  },
  groupedSubQuestionCodeBox: {
    minWidth: 36,
    height: 36,
    borderWidth: 1,
    borderColor: '#d8e2ee',
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  groupedSubQuestionCode: {
    color: '#163c74',
    fontWeight: '800'
  },
  groupedSubQuestionText: {
    flex: 1,
    color: '#1f3045',
    lineHeight: 20,
    fontWeight: '700'
  },
  groupedOptionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  inlineChoiceChip: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#d7e1ec',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  inlineChoiceChipSelected: {
    borderColor: '#163c74',
    backgroundColor: '#eef5fb'
  },
  inlineChoiceMarker: {
    width: 18,
    height: 18,
    borderWidth: 2,
    borderColor: '#163c74',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff'
  },
  inlineChoiceMarkerSelected: {
    backgroundColor: '#163c74'
  },
  inlineChoiceMarkerInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f7fbff'
  },
  inlineCheckMarker: {
    width: 18,
    height: 18,
    borderWidth: 2,
    borderColor: '#163c74',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff'
  },
  inlineCheckMarkerSelected: {
    backgroundColor: '#163c74'
  },
  inlineChoiceLabel: {
    color: '#23374f',
    fontWeight: '700'
  },
  inlineChoiceLabelSelected: {
    color: '#163c74'
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: '#d7e1ec',
    borderRadius: 16,
    backgroundColor: '#f7fbff',
    padding: 14,
    gap: 8
  },
  sectionAccent: {
    width: 56,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#d9793b'
  },
  sectionTitle: {
    color: '#142033',
    fontWeight: '900',
    letterSpacing: 0.6
  },
  sectionHelpText: {
    color: '#637284'
  },
  ratingBlock: {
    gap: 8
  },
  sentimentList: {
    gap: 8
  },
  sentimentListItem: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#d7e1ec',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  sentimentListItemSelected: {
    borderColor: '#163c74',
    backgroundColor: '#eef5fb'
  },
  sentimentLead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  sentimentListLabel: {
    color: '#213248',
    fontWeight: '700'
  },
  sentimentListLabelSelected: {
    color: '#163c74'
  },
  sentimentRadio: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: '#9bb0c7',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff'
  },
  sentimentRadioSelected: {
    borderColor: '#163c74'
  },
  sentimentRadioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#163c74'
  },
  sliderCard: {
    borderWidth: 1,
    borderColor: '#dde6ef',
    borderRadius: 14,
    backgroundColor: '#f9fbfe',
    padding: 12,
    gap: 10
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  sliderValueLabel: {
    color: '#142033',
    fontWeight: '800',
    flex: 1
  },
  sliderValueChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#163c74'
  },
  sliderValueChipText: {
    color: '#f7fbff',
    fontWeight: '800'
  },
  sliderLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8
  },
  sliderLegendEdge: {
    color: '#6a7889',
    fontWeight: '700'
  },
  sliderStops: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6
  },
  sliderStop: {
    flex: 1,
    alignItems: 'center',
    gap: 5
  },
  sliderTick: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#d3dce6'
  },
  sliderTickActive: {
    backgroundColor: '#163c74'
  },
  sliderStopLabel: {
    color: '#7b8796',
    textAlign: 'center'
  },
  sliderStopLabelActive: {
    color: '#163c74',
    fontWeight: '800'
  },
  ratingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  ratingLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  ratingLabel: {
    color: '#637284',
    fontWeight: '700'
  },
  mediaBlock: {
    gap: 8
  },
  mediaLabel: {
    color: '#2d7b75'
  }
});
