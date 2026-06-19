import { useCallback, useEffect, useMemo, useReducer } from 'react';

import { computeVisibleSurveyPages } from '../engines/logicEngine';
import { resolveNextPage, resolvePreviousPage } from '../engines/navigationEngine';
import { calculateSurveyScore } from '../engines/scoreEngine';
import { validatePage } from '../engines/validationEngine';

function buildInitialState(survey, draft) {
  const pages = Array.isArray(survey?.pages) ? survey.pages : [];
  const answers = draft?.answers && typeof draft.answers === 'object' ? draft.answers : {};
  const persistedPageId = draft?.currentPageId || pages[draft?.currentPageIndex || 0]?.id || pages[0]?.id || null;
  const visitedPageIds = Array.isArray(draft?.visitedPageIds)
    ? draft.visitedPageIds
    : pages
        .slice(0, Math.max(Number(draft?.maxVisitedPageIndex ?? draft?.currentPageIndex ?? 0), 0) + 1)
        .map(page => page.id);

  return {
    answers,
    currentPageId: persistedPageId,
    visitedPageIds: visitedPageIds.length ? visitedPageIds : persistedPageId ? [persistedPageId] : [],
    errors: {}
  };
}

function reducer(state, action) {
  switch (action.type) {
    case 'HYDRATE':
      return buildInitialState(action.survey, action.draft);
    case 'SET_ANSWER': {
      const nextErrors = { ...state.errors };
      delete nextErrors[action.questionId];

      return {
        ...state,
        answers: {
          ...state.answers,
          [action.questionId]: action.value
        },
        errors: nextErrors
      };
    }
    case 'SET_PAGE':
      return {
        ...state,
        currentPageId: action.pageId,
        visitedPageIds: state.visitedPageIds.includes(action.pageId)
          ? state.visitedPageIds
          : [...state.visitedPageIds, action.pageId]
      };
    case 'SET_ERRORS':
      return {
        ...state,
        errors: action.errors || {}
      };
    case 'PRUNE_HIDDEN_ANSWERS': {
      const visibleQuestionIds = new Set(action.visibleQuestionIds || []);
      const nextAnswers = Object.entries(state.answers).reduce((result, [questionId, value]) => {
        if (visibleQuestionIds.has(questionId)) {
          result[questionId] = value;
        }
        return result;
      }, {});

      if (Object.keys(nextAnswers).length === Object.keys(state.answers).length) {
        return state;
      }

      const nextErrors = Object.entries(state.errors || {}).reduce((result, [questionId, value]) => {
        if (visibleQuestionIds.has(questionId)) {
          result[questionId] = value;
        }
        return result;
      }, {});

      return {
        ...state,
        answers: nextAnswers,
        errors: nextErrors
      };
    }
    default:
      return state;
  }
}

export function useSurveyStore({ survey, draft }) {
  const [state, dispatch] = useReducer(reducer, buildInitialState(survey, draft));

  useEffect(() => {
    dispatch({
      type: 'HYDRATE',
      survey,
      draft
    });
  }, [draft, survey]);

  const visibilityProjection = useMemo(
    () => computeVisibleSurveyPages(survey, state.answers),
    [state.answers, survey]
  );
  const visiblePages = visibilityProjection.visiblePages;

  useEffect(() => {
    const visibleQuestionIds = visibilityProjection.visibleQuestionKeys || [];
    const hiddenAnswerIds = Object.keys(state.answers).filter(
      questionId => !visibleQuestionIds.includes(questionId)
    );

    if (!hiddenAnswerIds.length) {
      return;
    }

    dispatch({
      type: 'PRUNE_HIDDEN_ANSWERS',
      visibleQuestionIds
    });
  }, [state.answers, visibilityProjection.visibleQuestionKeys]);

  const currentPageId = useMemo(() => {
    if (!visiblePages.length) {
      return null;
    }

    return visiblePages.some(page => page.id === state.currentPageId)
      ? state.currentPageId
      : visiblePages[0].id;
  }, [state.currentPageId, visiblePages]);

  const currentPageIndex = Math.max(
    visiblePages.findIndex(page => page.id === currentPageId),
    0
  );
  const currentPage = visiblePages[currentPageIndex] || null;
  const currentQuestions = currentPage?.questions || [];
  const scoreSummary = useMemo(
    () => calculateSurveyScore(survey, state.answers),
    [state.answers, survey]
  );

  const setAnswer = useCallback((questionId, value) => {
    dispatch({
      type: 'SET_ANSWER',
      questionId,
      value
    });
  }, []);

  const validateCurrentPage = useCallback(() => {
    const result = validatePage(currentQuestions, state.answers);
    dispatch({
      type: 'SET_ERRORS',
      errors: result.errors
    });
    return result;
  }, [currentQuestions, state.answers]);

  const goToPage = useCallback(
    pageId => {
      if (!pageId || !visiblePages.some(page => page.id === pageId)) {
        return false;
      }

      dispatch({
        type: 'SET_PAGE',
        pageId
      });
      return true;
    },
    [visiblePages]
  );

  const goNext = useCallback(() => {
    const validation = validateCurrentPage();
    if (!validation.isValid) {
      return {
        ok: false,
        completed: false,
        errors: validation.errors
      };
    }

    const nextPageId = resolveNextPage({
      currentPageId,
      visiblePages,
      answers: state.answers
    });

    if (!nextPageId) {
      return {
        ok: true,
        completed: true,
        errors: {}
      };
    }

    dispatch({
      type: 'SET_PAGE',
      pageId: nextPageId
    });

    return {
      ok: true,
      completed: false,
      errors: {}
    };
  }, [currentPageId, state.answers, validateCurrentPage, visiblePages]);

  const goBack = useCallback(() => {
    const previousPageId = resolvePreviousPage(currentPageId, visiblePages);
    if (!previousPageId) {
      return false;
    }

    dispatch({
      type: 'SET_PAGE',
      pageId: previousPageId
    });
    return true;
  }, [currentPageId, visiblePages]);

  return {
    answers: state.answers,
    errors: state.errors,
    currentPage,
    currentPageIndex,
    currentPageId,
    currentQuestions,
    visiblePages,
    visitedPageIds: state.visitedPageIds,
    scoreSummary,
    setAnswer,
    validateCurrentPage,
    goNext,
    goBack,
    goToPage
  };
}
