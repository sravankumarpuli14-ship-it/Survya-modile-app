import { evaluateLogicNode } from './logicEngine';

function resolveTargetPageId(rule, pageIds, questionPageLookup) {
  if (!rule) {
    return null;
  }

  if (rule.targetPageId && pageIds.includes(rule.targetPageId)) {
    return rule.targetPageId;
  }

  if (rule.targetQuestionId) {
    return questionPageLookup.get(rule.targetQuestionId) || null;
  }

  return null;
}

function ruleMatches(rule, answers) {
  if (!rule?.when) {
    return true;
  }

  return evaluateLogicNode(answers, rule.when);
}

export function resolveNextPage({
  currentPageId,
  visiblePages,
  answers
}) {
  if (!Array.isArray(visiblePages) || !visiblePages.length) {
    return null;
  }

  const pageIds = visiblePages.map(page => page.id);
  const currentIndex = Math.max(pageIds.indexOf(currentPageId), 0);
  const questionPageLookup = new Map();

  visiblePages.forEach(page => {
    page.questions.forEach(question => {
      questionPageLookup.set(question.id, page.id);
    });
  });

  const currentPage = visiblePages[currentIndex];
  const candidateQuestions = [...currentPage.questions].sort(
    (left, right) => left.sequence - right.sequence
  );

  for (const question of candidateQuestions) {
    const rules = Array.isArray(question.navigationRules) ? question.navigationRules : [];
    for (const rule of rules) {
      if (!ruleMatches(rule, answers)) {
        continue;
      }

      const targetPageId = resolveTargetPageId(rule, pageIds, questionPageLookup);
      if (targetPageId) {
        return targetPageId;
      }
    }
  }

  return visiblePages[currentIndex + 1]?.id ?? null;
}

export function resolvePreviousPage(currentPageId, visiblePages) {
  if (!Array.isArray(visiblePages) || !visiblePages.length) {
    return null;
  }

  const currentIndex = Math.max(
    visiblePages.findIndex(page => page.id === currentPageId),
    0
  );

  return visiblePages[currentIndex - 1]?.id ?? null;
}
