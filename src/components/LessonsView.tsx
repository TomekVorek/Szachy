import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { ArrowLeft, CheckCircle2, Lightbulb, RotateCcw, Star, Trophy } from 'lucide-react';
import { COACH_AVATAR_URL } from '../data/botsAndBadges';
import { CHESS_LESSONS } from '../data/lessons';
import type { BoardThemeId, ChessLesson, LessonProgress } from '../types/chess';
import { playErrorSound, playSuccessSound, playVictoryFanfare } from '../utils/soundFx';
import { loadLessonSession, saveLessonSession } from '../utils/storage';
import { ChessBoard } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { SafeAvatar } from './SafeAvatar';

interface LessonsViewProps {
  lessonProgress: Record<string, LessonProgress>;
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  onCompleteLesson: (lesson: ChessLesson, stars: 1 | 2 | 3, accuracy: number) => {
    xpEarned: number;
    unlockedBadgeIds: string[];
  };
}

export const LessonsView: React.FC<LessonsViewProps> = ({
  lessonProgress,
  boardTheme,
  soundEnabled,
  onCompleteLesson,
}) => {
  const [savedSession] = useState(() => loadLessonSession());
  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    savedSession?.activeLessonId ?? null
  );
  const [challengeIdx, setChallengeIdx] = useState(savedSession?.challengeIdx ?? 0);
  const [currentFen, setCurrentFen] = useState<string>(savedSession?.currentFen ?? '');
  const [stepSolved, setStepSolved] = useState(savedSession?.stepSolved ?? false);
  const [showHint, setShowHint] = useState(savedSession?.showHint ?? false);
  const [mistakesInLesson, setMistakesInLesson] = useState(savedSession?.mistakesInLesson ?? 0);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    savedSession?.feedback ?? null
  );
  const [lessonSummary, setLessonSummary] = useState<{
    stars: 1 | 2 | 3;
    xpEarned: number;
    unlockedBadgeIds: string[];
  } | null>(savedSession?.lessonSummary ?? null);

  useEffect(() => {
    if (!activeLessonId) {
      saveLessonSession(null);
      return;
    }
    saveLessonSession({
      activeLessonId,
      challengeIdx,
      currentFen,
      stepSolved,
      showHint,
      mistakesInLesson,
      feedback,
      lessonSummary,
    });
  }, [
    activeLessonId,
    challengeIdx,
    currentFen,
    stepSolved,
    showHint,
    mistakesInLesson,
    feedback,
    lessonSummary,
  ]);

  const activeLesson = useMemo(
    () => CHESS_LESSONS.find((l) => l.id === activeLessonId) ?? null,
    [activeLessonId]
  );

  const currentChallenge = activeLesson ? activeLesson.challenges[challengeIdx] : null;

  const startLesson = (lesson: ChessLesson) => {
    setActiveLessonId(lesson.id);
    setChallengeIdx(0);
    setCurrentFen(lesson.challenges[0].fen);
    setStepSolved(false);
    setShowHint(false);
    setMistakesInLesson(0);
    setFeedback(null);
    setLessonSummary(null);
  };

  const resetCurrentChallenge = () => {
    if (!currentChallenge) return;
    setCurrentFen(currentChallenge.fen);
    setStepSolved(false);
    setFeedback(null);
  };

  const handleLessonMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (!activeLesson || !currentChallenge || stepSolved) return false;
    const game = new Chess(currentFen);

    let executed;
    try {
      executed = game.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false;
    }

    const uci = `${from}${to}`;
    const isCorrect = currentChallenge.isCheckmateGoal
      ? game.isCheckmate()
      : Boolean(
          currentChallenge.expectedMoves?.includes(uci) ||
            currentChallenge.expectedMoves?.includes(executed.san)
        );

    if (isCorrect) {
      setCurrentFen(game.fen());
      setStepSolved(true);
      setFeedback({ type: 'success', text: currentChallenge.successMessage });
      playSuccessSound(soundEnabled);
      return true;
    } else {
      setMistakesInLesson((m) => m + 1);
      setFeedback({
        type: 'error',
        text: 'To nie ten ruch! Spróbuj jeszcze raz albo kliknij „Podpowiedź”.',
      });
      playErrorSound(soundEnabled);
      return false;
    }
  };

  const handleNextStep = () => {
    if (!activeLesson) return;
    const nextIdx = challengeIdx + 1;
    if (nextIdx < activeLesson.challenges.length) {
      setChallengeIdx(nextIdx);
      setCurrentFen(activeLesson.challenges[nextIdx].fen);
      setStepSolved(false);
      setShowHint(false);
      setFeedback(null);
    } else {
      const stars: 1 | 2 | 3 = mistakesInLesson === 0 ? 3 : mistakesInLesson <= 2 ? 2 : 1;
      const totalActions = activeLesson.challenges.length + mistakesInLesson;
      const accuracy = Math.round((activeLesson.challenges.length / Math.max(1, totalActions)) * 100);
      const outcome = onCompleteLesson(activeLesson, stars, accuracy);
      playVictoryFanfare(soundEnabled);
      setLessonSummary({
        stars,
        xpEarned: outcome.xpEarned,
        unlockedBadgeIds: outcome.unlockedBadgeIds,
      });
    }
  };

  // Interactive Lesson Player Screen
  if (activeLesson && currentChallenge) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveLessonId(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-blue-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Wróć do listy lekcji
          </button>
          <div className="text-sm font-semibold text-slate-600 tabular-nums">
            Lekcja {activeLesson.order} z {CHESS_LESSONS.length} · Zadanie {challengeIdx + 1} z{' '}
            {activeLesson.challenges.length}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <ChessBoard
              fen={currentFen}
              orientation="w"
              interactive={!stepSolved && !lessonSummary}
              allowedColor="w"
              theme={boardTheme}
              onMove={handleLessonMove}
            />
          </div>

          <div className="lg:col-span-5 space-y-4">
            {lessonSummary ? (
              <div className="bg-white rounded-2xl border-2 border-emerald-300 p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      Lekcja ukończona!
                    </h2>
                    <p className="text-sm text-slate-600">{activeLesson.title}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 py-2">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-8 h-8 ${
                        s <= lessonSummary.stars
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-200 fill-slate-100'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-sm font-bold text-slate-800 tabular-nums">
                    {lessonSummary.stars}/3 gwiazdki
                    {lessonSummary.stars === 3 ? ' · Perfekcyjny wynik!' : ''}
                  </span>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm font-semibold text-amber-900 tabular-nums">
                  Zdobyte doświadczenie: +{lessonSummary.xpEarned} XP
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveLessonId(null)}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                  >
                    Wybierz następną lekcję
                  </button>
                  <button
                    type="button"
                    onClick={() => startLesson(activeLesson)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
                  >
                    Powtórz lekcję
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <SafeAvatar
                    src={COACH_AVATAR_URL}
                    alt="Trener Lew"
                    fallbackLabel="TL"
                    className="w-12 h-12 rounded-xl border border-slate-200"
                  />
                  <div>
                    <div className="text-xs font-semibold text-blue-700">
                      {activeLesson.category}
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {currentChallenge.title}
                    </h2>
                  </div>
                </div>

                {/* Progress dots */}
                <div className="flex items-center gap-2">
                  {activeLesson.challenges.map((c, idx) => (
                    <div
                      key={c.id}
                      className={`h-2 flex-1 rounded-full transition-colors ${
                        idx < challengeIdx || (idx === challengeIdx && stepSolved)
                          ? 'bg-emerald-500'
                          : idx === challengeIdx
                          ? 'bg-blue-600'
                          : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>

                <p className="text-base text-slate-800 leading-relaxed">
                  {currentChallenge.instruction}
                </p>

                {showHint && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm text-amber-950">
                    <span className="font-bold">Podpowiedź: </span>
                    {currentChallenge.hint}
                  </div>
                )}

                {feedback && (
                  <div
                    className={`rounded-xl border p-3.5 text-sm font-medium ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!stepSolved ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-sm font-semibold transition-colors"
                      >
                        <Lightbulb className="w-4 h-4" />
                        Podpowiedź
                      </button>
                      <button
                        type="button"
                        onClick={resetCurrentChallenge}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Resetuj zadanie
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                    >
                      {challengeIdx + 1 < activeLesson.challenges.length
                        ? 'Następne zadanie'
                        : 'Odbierz gwiazdki i XP!'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Lessons Curriculum Grid
  const completedCount = Object.values(lessonProgress).filter((l) => l.completed).length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <SafeAvatar
            src={COACH_AVATAR_URL}
            alt="Trener Lew"
            fallbackLabel="TL"
            className="w-16 h-16 rounded-2xl border border-slate-200"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Akademia Szachowa dla Początkujących
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Rozwiązuj zadania bezpośrednio na szachownicy. Za bezbłędną lekcję zdobędziesz 3 gwiazdki i bonusowe XP!
            </p>
          </div>
        </div>
        <div className="text-sm font-semibold text-slate-700 shrink-0 tabular-nums">
          Ukończono {completedCount} z {CHESS_LESSONS.length} lekcji
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {CHESS_LESSONS.map((lesson) => {
          const prog = lessonProgress[lesson.id];
          const stars = prog?.stars ?? 0;

          return (
            <div
              key={lesson.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-3 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 p-1.5 shrink-0">
                  <ChessPieceSvg type={lesson.pieceSymbol} color="w" />
                </div>
                {prog?.completed && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-label="Ukończono" />
                )}
              </div>

              <div>
                <div className="text-xs text-slate-500">
                  Lekcja {lesson.order} · {lesson.category}
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 mt-0.5 leading-snug">
                  {lesson.title}
                </h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {lesson.subtitle}
                </p>
              </div>

              <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5" aria-label={`Gwiazdki: ${stars} z 3`}>
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= stars
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-200 fill-slate-100'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-semibold text-amber-700 tabular-nums">
                  +{lesson.xpReward} XP
                </span>
              </div>

              <button
                type="button"
                onClick={() => startLesson(lesson)}
                className={`w-full py-2 px-4 rounded-xl text-sm font-semibold transition-colors ${
                  prog?.completed
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {prog?.completed ? 'Ćwicz ponownie' : 'Rozpocznij lekcję'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
