function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isBlank(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function getSingleChoiceState(answer) {
  if (isRecord(answer) && !Array.isArray(answer)) {
    return {
      value: typeof answer.value === 'string' ? answer.value : typeof answer.selected === 'string' ? answer.selected : '',
      additionalTextByOption: isRecord(answer.additionalTextByOption) ? answer.additionalTextByOption : {}
    };
  }

  return {
    value: typeof answer === 'string' || typeof answer === 'number' ? String(answer) : '',
    additionalTextByOption: {}
  };
}

function getMultipleChoiceState(answer) {
  if (isRecord(answer) && !Array.isArray(answer)) {
    const values = Array.isArray(answer.values)
      ? answer.values.map(item => String(item))
      : Array.isArray(answer.selectedValues)
        ? answer.selectedValues.map(item => String(item))
        : [];

    return {
      values,
      additionalTextByOption: isRecord(answer.additionalTextByOption) ? answer.additionalTextByOption : {}
    };
  }

  return {
    values: Array.isArray(answer) ? answer.map(item => String(item)) : [],
    additionalTextByOption: {}
  };
}

function getMatrixValueMap(answer) {
  if (!isRecord(answer)) {
    return {};
  }

  return Object.entries(answer).reduce((result, [key, value]) => {
    if (key.startsWith('__')) {
      return result;
    }

    const normalized = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    if (!normalized) {
      return result;
    }

    result[key] = normalized;
    return result;
  }, {});
}

function getMatrixMultiMap(answer) {
  if (!isRecord(answer)) {
    return {};
  }

  return Object.entries(answer).reduce((result, [key, value]) => {
    if (key.startsWith('__') || !Array.isArray(value)) {
      return result;
    }

    const normalized = value.map(item => String(item)).filter(Boolean);
    if (!normalized.length) {
      return result;
    }

    result[key] = normalized;
    return result;
  }, {});
}

function getAdditionalTextError(option, textValue) {
  if (!option?.capturesAdditionalText) {
    return '';
  }

  return isBlank(textValue) ? option.additionalTextPrompt || 'Please provide additional details.' : '';
}
function validateSingleChoice(question, answer) {
  const state = getSingleChoiceState(answer);
  const selectedOption = question.options.find(
    option => String(option.value) === state.value
  ) || null;

  if (question.required && !state.value) {
    return 'Please select an option.';
  }

  if (selectedOption) {
    if (selectedOption.label?.toUpperCase() === 'YES') {
      return getAdditionalTextError(
        selectedOption,
        state.additionalTextByOption?.[state.value]
      );
    }
  }

  return '';
}
function validateMultipleChoice(question, answer) {
  const state = getMultipleChoiceState(answer);
  const selectionCount = state.values.length;
  const minSelections = question.minSelections || (question.required ? 1 : 0);
  const maxSelections = question.maxSelections || null;

  if (selectionCount < minSelections) {
    return minSelections > 1
      ? `Please select at least ${minSelections} options.`
      : 'Please select at least one option.';
  }

  if (maxSelections && selectionCount > maxSelections) {
    return `Please select no more than ${maxSelections} options.`;
  }

  for (const optionValue of state.values) {
    const option = question.options.find(item => String(item.value) === optionValue);
    const optionError = getAdditionalTextError(option, state.additionalTextByOption?.[optionValue]);
    if (optionError) {
      return optionError;
    }
  }

  return '';
}

function validateMatrixSingle(question, answer) {
  const valueMap = getMatrixValueMap(answer);
  const rows = Array.isArray(question.subQuestions) ? question.subQuestions : [];

  if (!question.required) {
    return '';
  }

  const missingRow = rows.find(row => !valueMap[row.id]);
  return missingRow ? 'Please answer every row before continuing.' : '';
}

function validateMatrixMulti(question, answer) {
  const valueMap = getMatrixMultiMap(answer);
  const rows = Array.isArray(question.subQuestions) ? question.subQuestions : [];
  const minSelections = question.minSelections || (question.required ? 1 : 0);
  const maxSelections = question.maxSelections || null;

  for (const row of rows) {
    const selections = valueMap[row.id] || [];

    if (selections.length < minSelections) {
      return minSelections > 1
        ? `Please select at least ${minSelections} options in each row.`
        : 'Please answer every row before continuing.';
    }

    if (maxSelections && selections.length > maxSelections) {
      return `Please select no more than ${maxSelections} options in each row.`;
    }
  }

  return '';
}

function validateText(question, answer) {
  const normalized = typeof answer === 'string' ? answer.trim() : typeof answer === 'number' ? String(answer) : '';

  if (question.required && !normalized) {
    return 'This question is required.';
  }

  if (!normalized) {
    return '';
  }

  if (question.type === 'EMAIL') {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailPattern.test(normalized) ? '' : 'Please enter a valid email address.';
  }

  if (question.type === 'PHONE') {
    const digits = normalized.replace(/[^\d+]/g, '');
    return digits.length >= 7 ? '' : 'Please enter a valid phone number.';
  }

  if (question.type === 'NUMBER') {
    return Number.isFinite(Number(normalized)) ? '' : 'Please enter a valid number.';
  }

  return '';
}

export function validateQuestion(question, answer) {
  switch (question.type) {
    case 'SINGLE_CHOICE':
    case 'LIST':
    case 'RATING':
    case 'YSNO': 
      return validateSingleChoice(question, answer);
    case 'MULTIPLE_CHOICE':
      return validateMultipleChoice(question, answer);
    case 'MATRIX_PAIR':
    case 'GROUPED_LIST':
    case 'GROUPED_SINGLE':
      return validateMatrixSingle(question, answer);
    case 'GROUPED_MULTI':
      return validateMatrixMulti(question, answer);
    case 'MEDIA':
      return question.required && !answer ? 'Please capture the required media.' : '';
    case 'HEADER':
      return '';
    default:
      return validateText(question, answer);
  }
}

export function validatePage(questions, answers) {
  const errors = {};

  (Array.isArray(questions) ? questions : []).forEach(question => {
    const error = validateQuestion(question, answers?.[question.id]);
    if (error) {
      errors[question.id] = error;
    }
  });

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}
