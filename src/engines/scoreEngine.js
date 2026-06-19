function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extractRawAnswer(answer) {
  if (answer === null || answer === undefined) {
    return null;
  }

  if (typeof answer === 'number' || typeof answer === 'string') {
    return answer;
  }

  if (isRecord(answer)) {
    if ('value' in answer) {
      return extractRawAnswer(answer.value);
    }

    if ('selected' in answer) {
      return extractRawAnswer(answer.selected);
    }
  }

  return null;
}

function getScoreFromOption(question, answerValue) {
  const option = (Array.isArray(question.options) ? question.options : []).find(
    item => String(item.value) === String(answerValue)
  );

  if (!option) {
    return null;
  }

  if (Number.isFinite(Number(option.scoreValue))) {
    return Number(option.scoreValue);
  }

  const index = question.options.findIndex(item => item.value === option.value);
  return index >= 0 ? index + 1 : null;
}

export function getQuestionScore(question, answer) {
  if (!question || question.type !== 'RATING') {
    return null;
  }

  const rawAnswer = extractRawAnswer(answer);
  if (rawAnswer === null || rawAnswer === '') {
    return null;
  }

  const numericAnswer = Number(rawAnswer);
  if (Number.isFinite(numericAnswer)) {
    return numericAnswer;
  }

  return getScoreFromOption(question, rawAnswer);
}

export function calculateSurveyScore(survey, answers) {
  const questions = Array.isArray(survey?.pages)
    ? survey.pages.flatMap(page => page.questions || [])
    : [];

  let total = 0;
  let count = 0;

  questions.forEach(question => {
    const score = getQuestionScore(question, answers?.[question.id]);
    if (score === null) {
      return;
    }

    total += score;
    count += 1;
  });

  return {
    total,
    count,
    average: count > 0 ? Number((total / count).toFixed(2)) : 0
  };
}
