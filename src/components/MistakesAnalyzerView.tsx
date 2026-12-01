import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import {
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { COACH_AVATAR_URL } from '../data/botsAndBadges';
import { extractMistakesFromPgn } from '../engine/chessEngine';
import type { AiMistakeExplanation, BoardThemeId, RecordedMistake } from '../types/chess';
import { playErrorSound, playSuccessSound } from '../utils/soundFx';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { SafeAvatar } from './SafeAvatar';

interface MistakesAnalyzerViewProps {
  mistakes: RecordedMistake[];
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  onSaveAiExplanation: (mistakeId: string, explanation: AiMistakeExplanation) => void;
  onMarkMastered: (mistakeId: string) => { xpEarned: number };
  onImportMistakes: (newMistakes: RecordedMistake[]) => void;
  onDeleteMistake: (mistakeId: string) => void;
  onGoToPlay: () => void;
}

const SAMPLE_PGN_SCHOLAR = `[Event "Trening obrony przed Matem Szewskim"]
1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#`;

const SAMPLE_PGN_FORK = `[Event "Przykładowa partia treningowa"]
1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Ng5 Qxg5`;

export const MistakesAnalyzerView: React.FC<MistakesAnalyzerViewProps> = ({
  mistakes,
  boardTheme,
  soundEnabled,
  onSaveAiExplanation,
  onMarkMastered,
  onImportMistakes,
  onDeleteMistake,
  onGoToPlay,
}) => {
  const [filter, setFilter] = useState<'all' | 'todo' | 'mastered'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(() => mistakes[0]?.id ?? null);
  const [practiceMode, setPracticeMode] = useState(false);
  const [practiceFen, setPracticeFen] = useState<string | null>(null);
  const [practiceFeedback, setPracticeFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [showPgnPanel, setShowPgnPanel] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnColor, setPgnColor] = useState<Color>('w');
  const [pgnError, setPgnError] = useState<string | null>(null);

  const filteredMistakes = useMemo(() => {
    if (filter === 'todo') return mistakes.filter((m) => !m.mastered);
    if (filter === 'mastered') return mistakes.filter((m) => m.mastered);
    return mistakes;
  }, [mistakes, filter]);

  const activeMistake = useMemo(() => {
    if (filteredMistakes.length === 0) return null;
    return filteredMistakes.find((m) => m.id === selectedId) ?? filteredMistakes[0];
  }, [filteredMistakes, selectedId]);

  const activeMistakeId = activeMistake?.id ?? null;

  useEffect(() => {
    setPracticeMode(false);
    setPracticeFen(null);
    setPracticeFeedback(null);
    setAiError(null);
  }, [activeMistakeId]);

  const selectMistake = (m: RecordedMistake) => {
    setSelectedId(m.id);
    setPracticeMode(false);
    setPracticeFen(null);
    setPracticeFeedback(null);
    setAiError(null);
  };

  const handleAnalyzeWithAi = async () => {
    if (!activeMistake) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/coach/analyze-mistake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fenBefore: activeMistake.fenBefore,
          playedSan: activeMistake.playedSan,
          bestSan: activeMistake.bestSan,
          evalDrop: activeMistake.evalDropCp,
          classification: activeMistake.classification,
          contextLabel: activeMistake.botName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Nie udało się wygenerować wyjaśnienia.');
      }
      onSaveAiExplanation(activeMistake.id, data as AiMistakeExplanation);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Błąd połączenia z Trenerem AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const startPracticeFix = () => {
    if (!activeMistake) return;
    setPracticeMode(true);
    setPracticeFen(activeMistake.fenBefore);
    setPracticeFeedback(null);
  };

  const handlePracticeMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (!activeMistake || !practiceMode) return false;
    const game = new Chess(practiceFen ?? activeMistake.fenBefore);
    let executed;
    try {
      executed = game.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false;
    }

    const matchedBest =
      (from === activeMistake.bestFrom && to === activeMistake.bestTo) ||
      executed.san === activeMistake.bestSan;

    if (matchedBest) {
      setPracticeFen(game.fen());
      playSuccessSound(soundEnabled);
      const { xpEarned } = onMarkMastered(activeMistake.id);
      setPracticeFeedback({
        type: 'success',
        text:
          xpEarned > 0
            ? `Brawo! Zagrałeś optymalny ruch ${activeMistake.bestSan} i zdobyłeś +${xpEarned} XP!`
            : `Świetnie! Ponownie potwierdziłeś najlepszy ruch ${activeMistake.bestSan}.`,
      });
      setPracticeMode(false);
      return true;
    } else {
      playErrorSound(soundEnabled);
      setPracticeFeedback({
        type: 'error',
        text: `Zagrałeś ${executed.san}, ale Trener szuka jeszcze silniejszego ruchu. Spróbuj ponownie!`,
      });
      return false;
    }
  };

  const handleScanPgn = (pgnText: string, color: Color, label: string) => {
    setPgnError(null);
    if (!pgnText.trim()) {
      setPgnError('Wklej najpierw zapis partii w formacie PGN.');
      return;
    }
    try {
      const found = extractMistakesFromPgn(pgnText, color, label);
      if (found.length === 0) {
        setPgnError(
          'Nie wykryto w tej partii żadnych poważnych błędów dla wybranego koloru! Świetna gra.'
        );
        return;
      }
      onImportMistakes(found);
      setSelectedId(found[0].id);
      setShowPgnPanel(false);
      setPgnInput('');
      playSuccessSound(soundEnabled);
    } catch {
      setPgnError('Nie udało się odczytać tego zapisu PGN. Sprawdź poprawność ruchów.');
    }
  };

  const arrows: BoardArrow[] = useMemo(() => {
    if (!activeMistake || practiceMode) return [];
    return [
      { from: activeMistake.playedFrom, to: activeMistake.playedTo, color: 'rose' },
      { from: activeMistake.bestFrom, to: activeMistake.bestTo, color: 'emerald' },
    ];
  }, [activeMistake, practiceMode]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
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
              Analiza Historycznych Błędów
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Każda pomyłka z Twoich partii trafia tutaj. Zobacz wyjaśnienie Trenera Lwa i zagraj lepszy ruch, aby zdobyć bonusowe XP!
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPgnPanel((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <ClipboardPaste className="w-4 h-4 text-blue-600" />
          {showPgnPanel ? 'Ukryj import PGN' : 'Przeanalizuj własne PGN'}
        </button>
      </div>

      {/* PGN Import Panel */}
      {showPgnPanel && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Wklej zapis partii (PGN) do automatycznego wykrycia błędów
              </h2>
              <p className="text-xs text-slate-500">
                Silnik sprawdzi każdy ruch wybranego koloru i wyłapie przeoczone szanse.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPgnColor('w')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  pgnColor === 'w'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Analizuj Białe
              </button>
              <button
                type="button"
                onClick={() => setPgnColor('b')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  pgnColor === 'b'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Analizuj Czarne
              </button>
            </div>
          </div>

          <textarea
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            rows={3}
            placeholder="Np. 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#"
            className="w-full rounded-xl border border-slate-200 p-3 text-sm font-mono text-slate-800 focus:outline-2 focus:outline-blue-600"
          />

          {pgnError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {pgnError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Przykłady do przetestowania:</span>
              <button
                type="button"
                onClick={() => {
                  setPgnColor('b');
                  handleScanPgn(SAMPLE_PGN_SCHOLAR, 'b', 'Trening: Obrona przed Matem Szewskim');
                }}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Mat Szewski (czarne)
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => {
                  setPgnColor('w');
                  handleScanPgn(SAMPLE_PGN_FORK, 'w', 'Trening: Błąd w debiucie');
                }}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Zostawiony Skoczek (białe)
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleScanPgn(pgnInput, pgnColor, 'Własna partia PGN')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              Skanuj partię
            </button>
          </div>
        </div>
      )}

      {/* Empty State when no mistakes saved yet */}
      {mistakes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-2xl mx-auto space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-sky-50 text-blue-600 flex items-center justify-center mx-auto">
            <Target className="w-7 h-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Nie masz jeszcze zapisanych błędów
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Zagraj partię z botem lub wklej zapis PGN powyżej. Gdy w trakcie gry zdarzy się błąd lub przeoczona szansa, automatycznie zapiszemy tę pozycję do wspólnej nauki z Trenerem Lwem.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToPlay}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              Zagraj partię z botem
            </button>
            <button
              type="button"
              onClick={() => setShowPgnPanel(true)}
              className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
            >
              Przetestuj przykład PGN
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left List of Recorded Mistakes */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              {(
                [
                  { id: 'all', label: `Wszystkie (${mistakes.length})` },
                  { id: 'todo', label: `Do poprawy (${mistakes.filter((m) => !m.mastered).length})` },
                  { id: 'mastered', label: `Opanowane (${mistakes.filter((m) => m.mastered).length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {filteredMistakes.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                  Brak pozycji w tej kategorii.
                </div>
              ) : (
                filteredMistakes.map((m) => {
                  const selected = activeMistake?.id === m.id;
                  return (
                    <div
                      key={m.id}
                      onClick={() => selectMistake(m)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') selectMistake(m);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                        selected
                          ? 'bg-white border-blue-600 ring-2 ring-blue-600/15'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            Ruch {m.moveNumber} · {m.botName}
                          </div>
                          <div className="font-display font-bold text-slate-900 mt-0.5 tabular-nums">
                            Zagrano <span className="text-rose-600 font-mono">{m.playedSan}</span>{' '}
                            <span className="text-slate-400">zamiast</span>{' '}
                            <span className="text-emerald-700 font-mono">{m.bestSan}</span>
                          </div>
                        </div>
                        {m.mastered ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteMistake(m.id);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                            aria-label="Usuń wpis"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                        <span
                          className={
                            m.classification === 'Poważny błąd'
                              ? 'text-rose-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {m.classification}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>Strata: {(m.evalDropCp / 100).toFixed(1)} piona</span>
                        {m.mastered && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-emerald-700 font-semibold">Opanowane</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Interactive Mistake Board & AI Coach Explanation */}
          {activeMistake && (
            <div className="lg:col-span-8 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 space-y-3">
                <ChessBoard
                  fen={practiceMode && practiceFen ? practiceFen : activeMistake.fenBefore}
                  orientation={activeMistake.playerColor}
                  interactive={practiceMode}
                  allowedColor={activeMistake.playerColor}
                  theme={boardTheme}
                  arrows={arrows}
                  onMove={handlePracticeMove}
                />

                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-rose-700">
                      Czerwona strzałka: Twój ruch ({activeMistake.playedSan})
                    </span>
                    <span className="font-semibold text-emerald-700">
                      Zielona strzałka: Optymalny ({activeMistake.bestSan})
                    </span>
                  </div>
                </div>
              </div>

              <div className="xl:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      {activeMistake.botName} · Ruch {activeMistake.moveNumber}
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                      {activeMistake.classification}: {activeMistake.playedSan}
                    </h2>
                  </div>

                  {practiceFeedback && (
                    <div
                      className={`rounded-xl border p-3.5 text-sm font-medium ${
                        practiceFeedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {practiceFeedback.text}
                    </div>
                  )}

                  {practiceMode ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2">
                      <div className="text-sm font-bold text-amber-950">
                        Tryb ćwiczenia aktywny!
                      </div>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        Przesuń figurę na szachownicy, aby wykonać najlepszy ruch w tej pozycji i zdobyć +35 XP.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeMode(false);
                          setPracticeFen(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 underline"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Wróć do podglądu strzałek
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startPracticeFix}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                    >
                      <Target className="w-4 h-4" />
                      {activeMistake.mastered
                        ? 'Poćwicz naprawę ponownie'
                        : 'Napraw błąd na szachownicy (+35 XP)'}
                    </button>
                  )}

                  {/* AI Explanation Section */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    {activeMistake.aiExplanation ? (
                      <div className="space-y-3 text-sm">
                        <div className="font-display font-bold text-slate-900">
                          Wyjaśnienie Trenera Lwa
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          {activeMistake.aiExplanation.summary}
                        </p>
                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-slate-800 space-y-1">
                          <div className="font-bold text-rose-800">Co poszło nie tak?</div>
                          <p>{activeMistake.aiExplanation.whyMistake}</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-slate-800 space-y-1">
                          <div className="font-bold text-emerald-800">Dlaczego {activeMistake.bestSan} wygrywa?</div>
                          <p>{activeMistake.aiExplanation.whyBest}</p>
                        </div>
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-950">
                          Złota zasada: {activeMistake.aiExplanation.goldenRule}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Chcesz dokładnie zrozumieć, dlaczego ruch{' '}
                          <strong className="font-mono">{activeMistake.playedSan}</strong> był słabszy niż{' '}
                          <strong className="font-mono">{activeMistake.bestSan}</strong>? Zapytaj Trenera Lwa!
                        </p>
                        <button
                          type="button"
                          onClick={handleAnalyzeWithAi}
                          disabled={aiLoading}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-50"
                        >
                          {aiLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                          Wyjaśnij błąd z Trenerem AI
                        </button>
                      </div>
                    )}

                    {aiError && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                        {aiError}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
