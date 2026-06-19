import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Menu, Text, TextInput } from 'react-native-paper';

import { AppIcon } from '../AppIcon';

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getDisplayLabel(option) {
  return option.capturesAdditionalText ? `${option.label} (add text)` : option.label;
}

function getSingleMap(value) {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (key.startsWith('__')) {
      return result;
    }

    if (typeof item === 'string' || typeof item === 'number') {
      result[key] = String(item);
    }

    return result;
  }, {});
}

function getMultiMap(value) {
  if (!isRecord(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (key.startsWith('__') || !Array.isArray(item)) {
      return result;
    }

    result[key] = item.map(entry => String(entry)).filter(Boolean);
    return result;
  }, {});
}

function canUseMatrixTable(question) {
  if (!Array.isArray(question.subQuestions) || question.subQuestions.length < 2) {
    return false;
  }

  if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 5) {
    return false;
  }

  return question.type === 'GROUPED_SINGLE' || question.type === 'GROUPED_MULTI';
}

function MatrixCell({ selected, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={styles.matrixChoiceButton}>
      <View style={[styles.matrixMarker, selected ? styles.matrixMarkerSelected : null]}>
        {selected ? <AppIcon name="check" size={14} color="#fffaf0" /> : null}
      </View>
    </TouchableOpacity>
  );
}

function MatrixTable({ question, value, onChange }) {
  const singleMap = getSingleMap(value);
  const multiMap = getMultiMap(value);
  const multiple = question.type === 'GROUPED_MULTI';

  return (
    <View style={styles.matrixWrapper}>
      <View style={styles.matrixFixedCol}>
        <View style={styles.matrixFixedHeaderCell}>
          <Text variant="labelMedium" style={styles.matrixHeaderText}>
            Statement
          </Text>
        </View>

        {question.subQuestions.map(row => (
          <View key={`fixed-${row.id}`} style={styles.matrixFixedBodyCell}>
            <Text variant="bodySmall" style={styles.matrixPromptText}>
              {row.code ? `${row.code}. ` : ''}{row.text}
            </Text>
          </View>
        ))}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={true}
        bounces={false}
        style={styles.matrixScrollArea}
      >
        <View>
        
          <View style={styles.matrixHeaderRow}>
            {question.options.map(option => (
              <View key={`${question.id}-${option.id}`} style={styles.matrixHeaderCell}>
                <Text variant="labelSmall" style={styles.matrixHeaderText}>
                  {option.label}
                </Text>
              </View>
            ))}
          </View>

         
          {question.subQuestions.map(row => (
            <View key={`${question.id}-${row.id}`} style={styles.matrixBodyRow}>
              {question.options.map(option => {
                const optionValue = String(option.value);
                const selected = multiple
                  ? (multiMap[row.id] || []).includes(optionValue)
                  : singleMap[row.id] === optionValue;

                return (
                  <View key={`${question.id}-${row.id}-${option.id}`} style={styles.matrixBodyCell}>
                    <MatrixCell
                      selected={selected}
                      onPress={() => {
                        if (multiple) {
                          const rowValues = multiMap[row.id] || [];
                          const nextValues = selected
                            ? rowValues.filter(item => item !== optionValue)
                            : [...rowValues, optionValue];
                          onChange({ ...multiMap, [row.id]: nextValues });
                          return;
                        }
                        onChange({ ...singleMap, [row.id]: optionValue });
                      }}
                    />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function RowOption({ label, selected, onPress }) {
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[styles.rowOption, selected ? styles.rowOptionSelected : null]}
    >
      <View style={[styles.rowMarker, selected ? styles.rowMarkerSelected : null]}>
        {selected ? <AppIcon name="check" size={14} color="#fffaf0" /> : null}
      </View>
      <Text variant="bodyMedium" style={[styles.rowOptionLabel, selected ? styles.rowOptionLabelSelected : null]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function RowSelectList({ question, value, onChange, multiple = false }) {
  const [menuKey, setMenuKey] = useState(null);
  const singleMap = getSingleMap(value);
  const multiMap = getMultiMap(value);
  const options = useMemo(() => question.options || [], [question.options]);

  return (
    <View style={styles.rowStack}>
      {question.subQuestions.map(row => {
        const selectedValue = singleMap[row.id] || '';
        const selectedValues = multiMap[row.id] || [];
        const selectedOption = options.find(option => String(option.value) === selectedValue) || null;

        return (
          <View key={`${question.id}-${row.id}`} style={styles.rowCard}>
            <View style={styles.rowHeader}>
              <View style={styles.rowCodeBox}>
                <Text variant="labelLarge" style={styles.rowCode}>
                  {row.code || '?'}
                </Text>
              </View>
              <Text variant="bodyMedium" style={styles.rowText}>
                {row.text}
              </Text>
            </View>

            {multiple ? (
              <View style={styles.rowOptionsWrap}>
                {options.map(option => {
                  const optionValue = String(option.value);
                  const checked = selectedValues.includes(optionValue);

                  return (
                    <RowOption
                      key={`${row.id}-${option.id}`}
                      label={getDisplayLabel(option)}
                      selected={checked}
                      onPress={() => {
                        const nextValues = checked
                          ? selectedValues.filter(item => item !== optionValue)
                          : [...selectedValues, optionValue];

                        onChange({
                          ...multiMap,
                          [row.id]: nextValues
                        });
                      }}
                    />
                  );
                })}
              </View>
            ) : question.type === 'MATRIX_PAIR' || question.type === 'GROUPED_LIST' ? (
              <Menu
                visible={menuKey === row.id}
                onDismiss={() => setMenuKey(null)}
                anchor={
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setMenuKey(row.id)}>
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
                    key={`${row.id}-${option.id}`}
                    title={getDisplayLabel(option)}
                    onPress={() => {
                      setMenuKey(null);
                      onChange({
                        ...singleMap,
                        [row.id]: String(option.value)
                      });
                    }}
                  />
                ))}
              </Menu>
            ) : (
              <View style={styles.rowOptionsWrap}>
                {options.map(option => (
                  <RowOption
                    key={`${row.id}-${option.id}`}
                    label={getDisplayLabel(option)}
                    selected={selectedValue === String(option.value)}
                    onPress={() =>
                      onChange({
                        ...singleMap,
                        [row.id]: String(option.value)
                      })
                    }
                  />
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function MatrixQuestion({ question, value, onChange }) {
  if (canUseMatrixTable(question)) {
    return <MatrixTable question={question} value={value} onChange={onChange} />;
  }

  return (
    <RowSelectList
      question={question}
      value={value}
      onChange={onChange}
      multiple={question.type === 'GROUPED_MULTI'}
    />
  );
}

const styles = StyleSheet.create({
  matrixTable: {
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 10,
    backgroundColor: '#fffaf0',
    minWidth: 520,   
    overflow: 'hidden'
  },
  matrixHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#efe3c8',
        height: 48,
  },
  matrixBodyRow: {
    flexDirection: 'row',
     alignItems: 'stretch'
  },
  matrixHeaderCell: {
      width: 90,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#d9c8ab',
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  matrixBodyCell: {
    width: 90,
    minHeight: 75,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#e7dcc9',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fffdf8',
        alignSelf: 'stretch',
  },
  matrixPromptCell: {
      minWidth: 200,        
    maxWidth: 200, 
    alignItems: 'flex-start',
   
  },
  matrixHeaderText: {
   color: '#1d3557',
    fontWeight: '800',
    textAlign: 'center',
    fontSize: 12,
  },
  matrixPromptText: {
    color: '#2a2218',
    lineHeight: 18,
    fontSize: 12,
  },
  matrixChoiceButton: {
    padding: 4
  },
  matrixMarker: {
  width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8d7a64',
    backgroundColor: '#fffaf0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  matrixMarkerSelected: {
    borderColor: '#1d3557',
    backgroundColor: '#1d3557'
  },
  rowStack: {
    gap: 10
  },
  rowCard: {
    borderWidth: 1,
    borderColor: '#d8c8ac',
    borderRadius: 10,
    backgroundColor: '#fffdf8',
    padding: 12,
    gap: 10
  },
  rowHeader: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start'
  },
  rowCodeBox: {
    minWidth: 38,
    height: 38,
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 6,
    backgroundColor: '#efe3c8',
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowCode: {
    color: '#1d3557',
    fontWeight: '800'
  },
  rowText: {
    flex: 1,
    color: '#2a2218',
    fontWeight: '700',
    lineHeight: 21
  },
  rowOptionsWrap: {
    gap: 8
  },
  rowOption: {
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 8,
    backgroundColor: '#fffaf0',
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  rowOptionSelected: {
    borderColor: '#b6782e',
    backgroundColor: '#f7edda'
  },
  rowMarker: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8b7861',
    backgroundColor: '#fffaf0',
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowMarkerSelected: {
    borderColor: '#1d3557',
    backgroundColor: '#1d3557'
  },
  rowOptionLabel: {
    flex: 1,
    color: '#2a2218',
    fontWeight: '700'
  },
  rowOptionLabelSelected: {
    color: '#1d3557'
  },
  inputOutline: {
    borderRadius: 8,
    borderColor: '#d7c7aa'
  },
  inputContent: {
    backgroundColor: '#fffdf8'
  },
    matrixScrollContent: {
    paddingBottom: 4,     
  },
    matrixWrapper: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#d7c7aa',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#fffaf0',
  },
  matrixFixedCol: {
    width: 140,
    borderRightWidth: 2,
    borderRightColor: '#c9b99a',
    backgroundColor: '#fffaf0',
    zIndex: 1,
   alignItems: 'stretch',
  },
    matrixFixedHeaderCell: {
    height: 48,
    backgroundColor: '#efe3c8',
    borderBottomWidth: 1,
    borderBottomColor: '#d9c8ab',
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
    matrixFixedBodyCell: {
    minHeight: 75,
    borderBottomWidth: 1,
    borderBottomColor: '#e7dcc9',
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
    backgroundColor: '#fffdf8',
        alignSelf: 'stretch',
  },
    matrixScrollArea: {
    flex: 1,
  }
});
