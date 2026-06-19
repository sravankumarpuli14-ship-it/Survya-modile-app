import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Menu, Text, TextInput } from 'react-native-paper';

import { AppIcon } from '../AppIcon';

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getDisplayLabel(option) {
  if (!option) return '';
  return option.label;
}
function hasAdditionalTextOptions(options) {
  return Array.isArray(options) && options.some(option => option.capturesAdditionalText);
}

function getSingleState(value) {
  if (isRecord(value)) {
    return {
      value:
        typeof value.value === 'string'
          ? value.value
          : typeof value.selected === 'string'
            ? value.selected
            : '',
      additionalTextByOption: isRecord(value.additionalTextByOption) ? value.additionalTextByOption : {}
    };
  }

  return {
    value: typeof value === 'string' || typeof value === 'number' ? String(value) : '',
    additionalTextByOption: {}
  };
}

function getMultipleState(value) {
  if (isRecord(value)) {
    return {
      values: Array.isArray(value.values)
        ? value.values.map(item => String(item))
        : Array.isArray(value.selectedValues)
          ? value.selectedValues.map(item => String(item))
          : [],
      additionalTextByOption: isRecord(value.additionalTextByOption) ? value.additionalTextByOption : {}
    };
  }

  return {
    values: Array.isArray(value) ? value.map(item => String(item)) : [],
    additionalTextByOption: {}
  };
}
function persistSingleState(options, state) {
  return state;
}
function persistMultipleState(options, state) {
  return hasAdditionalTextOptions(options) ? state : state.values;
}

function updateAdditionalText(additionalTextByOption, optionValue, text) {
  const normalized = String(text ?? '').trim();
  if (normalized) {
    return {
      ...additionalTextByOption,
      [optionValue]: normalized
    };
  }

  const next = { ...additionalTextByOption };
  delete next[optionValue];
  return next;
}

function AdditionalInput({ option, state, onChange, persistState }) {
  if (!option?.capturesAdditionalText) {
    return null;
  }

  const optionValue = String(option.value);

  return (
    <View style={styles.additionalBlock}>
      <Text variant="bodySmall" style={styles.additionalLabel}>
        {option.additionalTextPrompt || 'Please specify'}
      </Text>
      <TextInput
        mode="outlined"
        value={state.additionalTextByOption?.[optionValue] || ''}
        onChangeText={text => 
          onChange(
            persistState({
              ...state,
              additionalTextByOption: updateAdditionalText(
                state.additionalTextByOption,
                optionValue,
                text
              )
            })
          )
        }
        placeholder={option.additionalTextPrompt || 'Please specify'}
        outlineStyle={styles.inputOutline}
        contentStyle={styles.inputContent}
      />
    </View>
  );
}

function SquareMarker({ selected, multiple = false }) {
  return (
    <View style={[styles.markerBox, selected ? styles.markerBoxSelected : null]}>
      {selected ? (
        <AppIcon
          name={multiple ? 'check' : 'check-bold'}
          size={14}
          color="#fffaf0"
        />
      ) : null}
    </View>
  );
}

function ChoiceRow({ label, selected, onPress, multiple = false }) {
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[styles.optionRow, selected ? styles.optionRowSelected : null]}
    >
      <SquareMarker selected={selected} multiple={multiple} />
      <Text variant="bodyMedium" style={[styles.optionLabel, selected ? styles.optionLabelSelected : null]}>
        {label}
      </Text>
      <AppIcon
        name="chevron-right"
        size={18}
        color={selected ? '#1d3557' : '#8f7d67'}
      />
    </TouchableOpacity>
  );
}

export function ChoiceQuestion({ question, value, onChange }) {
  const [menuVisible, setMenuVisible] = useState(false);
  const options = useMemo(() => question.options || [], [question.options]);

  if (question.type === 'LIST') {
    const state = getSingleState(value);
    const selectedOption = options.find(option => String(option.value) === state.value) || null;

    return (
      <View style={styles.group}>
        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <TouchableOpacity activeOpacity={0.9} onPress={() => setMenuVisible(true)}>
              <View pointerEvents="none">
                <TextInput
                  mode="outlined"
                  value={selectedOption ? getDisplayLabel(selectedOption) : ''}
                  placeholder="Select an option"
                  editable={false}
                  right={<TextInput.Icon icon="menu-down" />}
                  outlineStyle={styles.inputOutline}
                  contentStyle={styles.inputContent}
                />
              </View>
            </TouchableOpacity>
          }
        >
          {options.map(option => (
            <Menu.Item
              key={`${question.id}-${option.id}`}
              title={getDisplayLabel(option)}
              onPress={() => {
                setMenuVisible(false);
                onChange(
                  persistSingleState(options, {
                    ...state,
                    value: String(option.value)
                  })
                );
              }}
            />
          ))}
        </Menu>

        {selectedOption ? (
          <AdditionalInput
            option={selectedOption}
            state={state}
            onChange={onChange}
            persistState={nextState => persistSingleState(options, nextState)}
          />
        ) : null}
      </View>
    );
  }
  if (question.type === 'MULTIPLE_CHOICE') {
    const state = getMultipleState(value);
  

    return (
      <View style={styles.group}>
        {options.map(option => {
          const optionValue = String(option.value);
          const selected = state.values.includes(optionValue);

          return (
            <View key={`${question.id}-${option.id}`} style={styles.optionShell}>
              <ChoiceRow
                label={getDisplayLabel(option)}
                selected={selected}
                multiple
                onPress={() => {
                  const nextValues = selected
                    ? state.values.filter(item => item !== optionValue)
                    : [...state.values, optionValue];

                  onChange(
                    persistMultipleState(options, {
                      ...state,
                      values: nextValues
                    })
                  );
                }}
              />
              {selected ? (
                <AdditionalInput
                  option={option}
                  state={state}
                  onChange={onChange}
                  persistState={nextState => persistMultipleState(options, nextState)}
                />
              ) : null}
            </View>
          );
        })}
      </View>
    );
  }
  
if (question.type === 'SINGLE_CHOICE') {
    const state = getSingleState(value);

  return (
    <View style={styles.group}>
      {options.map(option => {
        const selected = state.value === String(option.value);

        return (
          <View key={`${question.id}-${option.id}`} style={styles.optionShell}>
            <ChoiceRow
              label={getDisplayLabel(option)}
              selected={selected}
              onPress={() =>  
                onChange(
                  persistSingleState(options, {
                    ...state,
                    value: String(option.value)
                  })
                )
              }
            />
            {selected ? (
              <AdditionalInput
                option={option}
                state={state}
                onChange={onChange}
                persistState={nextState => persistSingleState(options, nextState)}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

if (question.type === 'YSNO') {
  const state = getSingleState(value);

  return (
    <View style={styles.group}>
      {options.map(option => {
        const selected = state.value === String(option.value);

        return (
          <View key={`${question.id}-${option.id}`} style={styles.optionShell}>
            
            <ChoiceRow
              label={getDisplayLabel(option)}
              selected={selected}
              onPress={() =>
                onChange(
                  persistSingleState(options, {
                    ...state,
                    value: String(option.value)
                  })
                )
              }
            />

        {selected && option.label?.toUpperCase() === 'YES' ? (
              <TextInput
                mode="outlined"
                placeholder="Enter description"
              value={state.additionalTextByOption?.[option.value] || ''}
                onChangeText={text =>
                  onChange(
                    persistSingleState(options, {
                      ...state,
                      additionalTextByOption: {
                        ...(state.additionalTextByOption || {}),
                        [option.value]: text
                      }
                    })
                  )
                }
                style={{ marginTop: 10 }}
              />
            ) : null}

          </View>
        );
      })}
    </View>
  );
}
}



const styles = StyleSheet.create({
  group: {
    gap: 8
  },
  optionShell: {
    gap: 0
  },
  optionRow: {
    borderWidth: 1,
    borderColor: '#d7c7aa',
    backgroundColor: '#fffdf8',
    borderRadius: 8,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  optionRowSelected: {
    borderColor: '#b6782e',
    backgroundColor: '#f7edda'
  },
  markerBox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8b7861',
    backgroundColor: '#fffaf0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  markerBoxSelected: {
    borderColor: '#1d3557',
    backgroundColor: '#1d3557'
  },
  optionLabel: {
    flex: 1,
    color: '#2a2218',
    fontWeight: '700',
    lineHeight: 20
  },
  optionLabelSelected: {
    color: '#1d3557'
  },
  additionalBlock: {
    gap: 6,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  additionalLabel: {
    color: '#725f47',
    fontWeight: '700'
  },
  inputOutline: {
    borderRadius: 8,
    borderColor: '#d7c7aa'
  },
  inputContent: {
    backgroundColor: '#fffdf8'
  }
});
