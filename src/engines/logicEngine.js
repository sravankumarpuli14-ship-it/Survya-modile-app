function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeScalar(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  return value;
}

function unwrapAnswerValue(answer) {
  if (Array.isArray(answer)) {
    return answer.map(unwrapAnswerValue);
  }

  if (!isRecord(answer)) {
    return normalizeScalar(answer);
  }

  if ('value' in answer) {
    return unwrapAnswerValue(answer.value);
  }

  if ('selected' in answer) {
    return unwrapAnswerValue(answer.selected);
  }

  if ('response' in answer) {
    return unwrapAnswerValue(answer.response);
  }

  if ('values' in answer && Array.isArray(answer.values)) {
    return answer.values.map(unwrapAnswerValue);
  }

  if ('selectedValues' in answer && Array.isArray(answer.selectedValues)) {
    return answer.selectedValues.map(unwrapAnswerValue);
  }

  return Object.entries(answer).reduce((result, [key, value]) => {
    if (key.startsWith('__')) {
      return result;
    }

    result[key] = unwrapAnswerValue(value);
    return result;
  }, {});
}

function normalizeComparable(value) {
  const resolved = unwrapAnswerValue(value);

  if (Array.isArray(resolved)) {
    return resolved.map(normalizeComparable);
  }

  if (isRecord(resolved)) {
    return Object.values(resolved)
      .flatMap(item => {
        const normalized = normalizeComparable(item);
        return Array.isArray(normalized) ? normalized : [normalized];
      })
      .filter(item => item !== null && item !== '');
  }

  return normalizeScalar(resolved);
}

function toNumeric(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function compareEquals(left, right) {
  if (Array.isArray(left)) {
    return left.some(item => compareEquals(item, right));
  }

  return String(left ?? '') === String(right ?? '');
}

function compareIncludes(left, right) {
  if (Array.isArray(left)) {
    return left.some(item => compareIncludes(item, right));
  }

  if (typeof left === 'string') {
    return left.toLowerCase().includes(String(right ?? '').toLowerCase());
  }

  return false;
}

export function evaluateCondition(answer, condition) {
  if (!condition || typeof condition !== 'object') {
    return true;
  }

  const left = normalizeComparable(answer);
  const operator = String(condition.operator || 'equals').toLowerCase();
  const right = normalizeComparable(condition.value);

  switch (operator) {
    case 'equals':
      return compareEquals(left, right);
    case 'not_equals':
      return !compareEquals(left, right);
    case 'greater_than': {
      const leftNumber = toNumeric(left);
      const rightNumber = toNumeric(right);
      return leftNumber !== null && rightNumber !== null ? leftNumber > rightNumber : false;
    }
    case 'less_than': {
      const leftNumber = toNumeric(left);
      const rightNumber = toNumeric(right);
      return leftNumber !== null && rightNumber !== null ? leftNumber < rightNumber : false;
    }
    case 'includes':
      return compareIncludes(left, right);
    default:
      return false;
  }
}

export function evaluateLogicNode(answers, node) {
  if (!node) {
    return true;
  }

  if (Array.isArray(node)) {
    return node.every(item => evaluateLogicNode(answers, item));
  }

  if (node.showIf) {
    return evaluateLogicNode(answers, node.showIf);
  }

  if (Array.isArray(node.all)) {
    return node.all.every(item => evaluateLogicNode(answers, item));
  }

  if (Array.isArray(node.any)) {
    return node.any.some(item => evaluateLogicNode(answers, item));
  }

  const questionId = node.questionId || node.field || node.question || null;
  if (!questionId) {
    return true;
  }

  return evaluateCondition(answers?.[questionId], node);
}

export function isQuestionVisible(question, answers) {
  if (!question || question.hidden === true) {
    return false;
  }

  return evaluateLogicNode(answers, question.showIf || question.visibilityRules || null);
}

function normalizeToken(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value).trim().toLowerCase();
}

function toQuestionKey(question) {
  return normalizeToken(
    question?.id || question?.questionnaireQuestionId || question?.sourceQuestionId || question?.code
  );
}

function questionReferenceTokens(question) {
  const directTokens = Array.isArray(question?.referenceTokens) && question.referenceTokens.length
    ? question.referenceTokens
    : [
        question?.id,
        question?.sourceQuestionId,
        question?.questionnaireQuestionId,
        question?.code,
      ];
  const subQuestionTokens = Array.isArray(question?.subQuestions)
    ? question.subQuestions.flatMap(item => questionReferenceTokens(item))
    : [];

  return [...new Set([...directTokens, ...subQuestionTokens].map(normalizeToken).filter(Boolean))];
}

function hasAnswerValue(answer) {
  if (answer === null || answer === undefined) {
    return false;
  }

  if (typeof answer === 'string') {
    return answer.trim().length > 0;
  }

  if (typeof answer === 'number' || typeof answer === 'boolean') {
    return true;
  }

  if (Array.isArray(answer)) {
    return answer.some(item => hasAnswerValue(item));
  }

  if (isRecord(answer)) {
    return Object.entries(answer)
      .filter(([key]) => !key.startsWith('__'))
      .some(([, value]) => hasAnswerValue(value));
  }

  return false;
}

function extractChoiceValues(value) {
  if (value === null || value === undefined) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap(item => extractChoiceValues(item));
  }

  if (!isRecord(value)) {
    return [String(value)];
  }

  if ('value' in value) {
    return extractChoiceValues(value.value);
  }

  if ('selected' in value) {
    return extractChoiceValues(value.selected);
  }

  if (Array.isArray(value.values)) {
    return value.values.flatMap(item => extractChoiceValues(item));
  }

  if (Array.isArray(value.selectedValues)) {
    return value.selectedValues.flatMap(item => extractChoiceValues(item));
  }

  return Object.entries(value)
    .filter(([key]) => !key.startsWith('__'))
    .flatMap(([, item]) => extractChoiceValues(item));
}

function collectSelectedOptionsFromState(options, state) {
  const selectedValues = new Set(extractChoiceValues(state).map(item => String(item)));

  return (Array.isArray(options) ? options : []).filter(option =>
    selectedValues.has(String(option?.value)) ||
    selectedValues.has(String(option?.code)) ||
    selectedValues.has(String(option?.label))
  );
}

function collectSelectedOptions(question, answer) {
  if (!question) {
    return [];
  }

  if (
    Array.isArray(question.subQuestions) &&
    question.subQuestions.length > 0 &&
    isRecord(answer) &&
    !('value' in answer) &&
    !('selected' in answer) &&
    !('values' in answer) &&
    !('selectedValues' in answer)
  ) {
    return question.subQuestions.flatMap(row => {
      const rowAnswer = answer[row.id];
      const rowOptions = Array.isArray(row.options) && row.options.length
        ? row.options
        : question.options || [];
      return collectSelectedOptionsFromState(rowOptions, rowAnswer);
    });
  }

  return collectSelectedOptionsFromState(question.options || [], answer);
}

function getQuestionByAnyId(allQuestions, rawId) {
  const token = normalizeToken(rawId);
  if (!token) {
    return null;
  }

  return allQuestions.find(question => questionReferenceTokens(question).includes(token)) || null;
}

function matchesTargetQuestion(targets, question) {
  const candidateTokens = questionReferenceTokens(question);

  return (
    candidateTokens.some(token => targets.ids.has(token)) ||
    candidateTokens.some(token => targets.refs.has(token))
  );
}

function isPositiveOption(option) {
  if (!option) {
    return false;
  }

  if (option.qualifyingResponse === true) {
    return true;
  }

  const value = normalizeToken(option.value);
  const label = normalizeToken(option.label);
  return ['yes', 'y', 'true', '1', 'happy', 'very happy'].includes(value) ||
    ['yes', 'y', 'true', '1', 'happy', 'very happy'].includes(label);
}

function hasPositiveSelection(question, answer) {
  const selectedOptions = collectSelectedOptions(question, answer);

  if (selectedOptions.length) {
    return selectedOptions.some(isPositiveOption);
  }

  return extractChoiceValues(answer).some(item => {
    const token = normalizeToken(item);
    return ['yes', 'y', 'true', '1', 'happy', 'very happy'].includes(token);
  });
}

function prerequisiteSatisfied(question, allQuestions, answers) {
  if (!question?.prerequisiteQuestionId) {
    return false;
  }

  const prerequisiteQuestion = getQuestionByAnyId(allQuestions, question.prerequisiteQuestionId);
  if (!prerequisiteQuestion) {
    return false;
  }

  const prerequisiteAnswer = answers?.[prerequisiteQuestion.id];
  if (!hasAnswerValue(prerequisiteAnswer)) {
    return false;
  }

  const positive = hasPositiveSelection(prerequisiteQuestion, prerequisiteAnswer);
  return question.qualifyIfYes === false ? !positive : positive;
}

function matchesRuntimeRule(rule, question, answers) {
  const sourceAnswer = answers?.[question.id];
  if (!hasAnswerValue(sourceAnswer)) {
    return false;
  }

  if (rule.sourceSubQuestionId && isRecord(sourceAnswer)) {
    const row = (question.subQuestions || []).find(item =>
      questionReferenceTokens(item).includes(normalizeToken(rule.sourceSubQuestionId)) ||
      toQuestionKey(item) === normalizeToken(rule.sourceSubQuestionId)
    );

    if (!row) {
      return false;
    }

    const rowAnswer = sourceAnswer[row.id];
    if (!hasAnswerValue(rowAnswer)) {
      return false;
    }

    if (rule.optionCode) {
      const rowOptions = Array.isArray(row.options) && row.options.length ? row.options : question.options || [];
      const selectedCodes = new Set(
        collectSelectedOptionsFromState(rowOptions, rowAnswer).map(option => String(option.code || option.value).toUpperCase())
      );
      return selectedCodes.has(String(rule.optionCode).toUpperCase());
    }

    if (rule.comparisonValue !== null && rule.comparisonValue !== undefined && rule.comparisonValue !== '') {
      return evaluateCondition(rowAnswer, {
        operator: rule.operator || 'equals',
        value: rule.comparisonValue,
      });
    }

    return true;
  }

  if (rule.optionCode) {
    const selectedCodes = new Set(
      collectSelectedOptions(question, sourceAnswer).map(option => String(option.code || option.value).toUpperCase())
    );
    return selectedCodes.has(String(rule.optionCode).toUpperCase());
  }

  if (rule.comparisonValue !== null && rule.comparisonValue !== undefined && rule.comparisonValue !== '') {
    return evaluateCondition(sourceAnswer, {
      operator: rule.operator || 'equals',
      value: rule.comparisonValue,
    });
  }

  return true;
}

function getActiveLinkedTargets(question, answers) {
  const targets = {
    ids: new Set(),
    refs: new Set(),
  };

  const answer = answers?.[question.id];
  if (!hasAnswerValue(answer)) {
    return targets;
  }

  collectSelectedOptions(question, answer).forEach(option => {
    const targetId = normalizeToken(option?.linkQuestionId);
    const targetRef = normalizeToken(option?.linkQuestionRef);
    if (targetId) {
      targets.ids.add(targetId);
    }
    if (targetRef) {
      targets.refs.add(targetRef);
    }
  });

  (Array.isArray(question.navigationRules) ? question.navigationRules : []).forEach(rule => {
    if (!rule?.targetQuestionId) {
      return;
    }

    if (evaluateLogicNode(answers, rule.when || null)) {
      targets.ids.add(normalizeToken(rule.targetQuestionId));
    }
  });

  (Array.isArray(question.runtimeOutboundRules) ? question.runtimeOutboundRules : []).forEach(rule => {
    if (!matchesRuntimeRule(rule, question, answers)) {
      return;
    }

    if (rule.targetQuestionId) {
      targets.ids.add(normalizeToken(rule.targetQuestionId));
    }
    if (rule.targetSubQuestionId) {
      targets.ids.add(normalizeToken(rule.targetSubQuestionId));
    }
    (rule.targetQuestionRefs || []).forEach(ref => targets.refs.add(normalizeToken(ref)));
    (rule.targetSubQuestionRefs || []).forEach(ref => targets.refs.add(normalizeToken(ref)));
  });

  return targets;
}

function shouldRevealHiddenQuestion(question, allQuestions, answers) {
  const explicitVisibility = evaluateLogicNode(
    answers,
    question?.showIf || question?.visibilityRules || null
  );

  if (!question?.hidden) {
    return explicitVisibility;
  }

  if (explicitVisibility) {
    return true;
  }

  if (prerequisiteSatisfied(question, allQuestions, answers)) {
    return true;
  }

  return allQuestions.some(sourceQuestion => {
    if (sourceQuestion.id === question.id) {
      return false;
    }

    const targets = getActiveLinkedTargets(sourceQuestion, answers);
    return matchesTargetQuestion(targets, question);
  });
}

function resolveLinkedNavigationState(visibleQuestions, answers) {
  for (let index = visibleQuestions.length - 1; index >= 0; index -= 1) {
    const sourceQuestion = visibleQuestions[index];
    if (!hasAnswerValue(answers?.[sourceQuestion.id])) {
      continue;
    }

    const targets = getActiveLinkedTargets(sourceQuestion, answers);
    if (!targets.ids.size && !targets.refs.size) {
      continue;
    }

    const findTarget = preferUnanswered =>
      visibleQuestions.find((candidate, candidateIndex) => {
        if (candidateIndex <= index) {
          return false;
        }

        if (preferUnanswered && hasAnswerValue(answers?.[candidate.id])) {
          return false;
        }

        return matchesTargetQuestion(targets, candidate);
      }) || null;

    const targetQuestion = findTarget(true) || findTarget(false);
    if (!targetQuestion) {
      continue;
    }

    const targetIndex = visibleQuestions.findIndex(question => question.id === targetQuestion.id);
    const skippedQuestionKeys = new Set();
    for (let skippedIndex = index + 1; skippedIndex < targetIndex; skippedIndex += 1) {
      skippedQuestionKeys.add(toQuestionKey(visibleQuestions[skippedIndex]));
    }

    return {
      targetKey: toQuestionKey(targetQuestion),
      skippedQuestionKeys,
    };
  }

  return null;
}

export function computeVisibleSurveyPages(survey, answers) {
  const pages = Array.isArray(survey?.pages) ? survey.pages : [];
  const allQuestions = pages
    .flatMap(page => page.questions || [])
    .sort((left, right) => {
      const pageDiff = Number(left?.pageNumber || 0) - Number(right?.pageNumber || 0);
      return pageDiff || Number(left?.sequence || 0) - Number(right?.sequence || 0);
    });

  const visibleKeys = new Set();
  allQuestions.forEach(question => {
    if (!question.hidden && evaluateLogicNode(answers, question.showIf || question.visibilityRules || null)) {
      visibleKeys.add(toQuestionKey(question));
    }
  });

  let changed = true;
  while (changed) {
    changed = false;
    allQuestions.forEach(question => {
      const key = toQuestionKey(question);
      if (visibleKeys.has(key)) {
        return;
      }

      if (shouldRevealHiddenQuestion(question, allQuestions, answers)) {
        visibleKeys.add(key);
        changed = true;
      }
    });
  }

  const linkedNavigationState = resolveLinkedNavigationState(
    allQuestions.filter(question => visibleKeys.has(toQuestionKey(question))),
    answers
  );

  if (linkedNavigationState?.skippedQuestionKeys?.size) {
    linkedNavigationState.skippedQuestionKeys.forEach(questionKey => visibleKeys.delete(questionKey));
  }

  const visiblePages = pages
    .map(page => ({
      ...page,
      questions: (page.questions || []).filter(question => visibleKeys.has(toQuestionKey(question))),
    }))
    .filter(page => page.questions.length > 0);

  return {
    visiblePages,
    visibleQuestionKeys: [...visibleKeys],
    linkedNavigationQuestionKey: linkedNavigationState?.targetKey || null,
  };
}
