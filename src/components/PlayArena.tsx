import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BOTS, COACH_AVATAR_URL, getRankInfo } from '../data/botsAndBadges';
import {
  analyzeCandidateMovesForSquare,
  analyzePlayerMove,
  evaluateBoard,
  findBestMove,
  formatEvalDisplay,
  getAdvantagePercent,
  getMaterialSummary,
  pickBotMove,
  PIECE_POLISH_NAMES,
} from '../engine/chessEngine';
import type {
  AiGameReview,
  AiHintResponse,
  AiMistakeExplanation,
  BoardThemeId,
  BotProfile,
  HistoryMoveEntry,
  MoveAnalysis,
  MoveConsequence,
  PlayerProfile,
  RecordedMistake,
  SavedGameEndSummary,
} from '../types/chess';
import {
  playCaptureSound,
  playCheckSound,
  playErrorSound,
  playMoveSound,
  playSuccessSound,
  playVictoryFanfare,
} from '../utils/soundFx';
import { loadGameState, saveGameState } from '../utils/storage';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { SafeAvatar } from './SafeAvatar';

interface PlayArenaProps {
  profile: PlayerProfile;
  selectedBotId: string;
  onSelectBot: (botId: string) => void;
  boardTheme: BoardThemeId;
  onChangeTheme: (theme: BoardThemeId) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRecordMistake: (mistake: RecordedMistake) => void;
  onGameFinished: (summary: {
    bot: BotProfile;
    result: 'win' | 'loss' | 'draw';
    movesCount: number;
    mistakesCount: number;
    greatMovesCount: number;
  }) => { xpEarned: number; unlockedBadgeIds: string[] };
  onOpenMistakeAnalyzer: () => void;
  gameResetNonce: number;
}

interface HistoryEntry {
  san: string;
  from: Square;
  to: Square;
  fenAfter: string;
  color: Color;
  moveNumber: number;
}

export const PlayArena: React.FC<PlayArenaProps> = ({
  profile,
  selectedBotId,
  onSelectBot,
  boardTheme,
  onChangeTheme,
  soundEnabled,
  onToggleSound,
  onRecordMistake,
  onGameFinished,
  onOpenMistakeAnalyzer,
  gameResetNonce,
}) => {
  const [savedInitial] = useState(() => (gameResetNonce === 0 ? loadGameState() : null));

  const activeBot = useMemo(
    () => BOTS.find((b) => b.id === selectedBotId) ?? BOTS[0],
    [selectedBotId]
  );

  const [playerColor, setPlayerColor] = useState<Color>(savedInitial?.playerColor ?? 'w');
  const [fen, setFen] = useState<string>(() => savedInitial?.fen ?? new Chess().fen());
  const [history, setHistory] = useState<HistoryMoveEntry[]>(() => savedInitial?.history ?? []);
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);

  // Real-time coaching state
  const [liveBestToggle, setLiveBestToggle] = useState(savedInitial?.liveBestToggle ?? false);
  const [showConsequences, setShowConsequences] = useState(savedInitial?.showConsequences ?? true);
  const [confirmMoveMode, setConfirmMoveMode] = useState(savedInitial?.confirmMoveMode ?? false);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [previewSquare, setPreviewSquare] = useState<Square | null>(null);
  const [showHintArrow, setShowHintArrow] = useState(false);
  const [lastMoveAnalysis, setLastMoveAnalysis] = useState<MoveAnalysis | null>(
    savedInitial?.lastMoveAnalysis ?? null
  );
  const [mistakeCountInGame, setMistakeCountInGame] = useState(
    savedInitial?.mistakeCountInGame ?? 0
  );
  const [greatMovesInGame, setGreatMovesInGame] = useState(savedInitial?.greatMovesInGame ?? 0);

  // Gemini AI coaching requests
  const [aiHint, setAiHint] = useState<AiHintResponse | null>(null);
  const [aiHintLoading, setAiHintLoading] = useState(false);
  const [aiHintError, setAiHintError] = useState<string | null>(null);

  const [liveMistakeExplain, setLiveMistakeExplain] = useState<AiMistakeExplanation | null>(null);
  const [liveMistakeLoading, setLiveMistakeLoading] = useState(false);
  const [liveMistakeError, setLiveMistakeError] = useState<string | null>(null);

  const [gameEndSummary, setGameEndSummary] = useState<SavedGameEndSummary | null>(
    savedInitial?.gameEndSummary ?? null
  );
  const [aiReview, setAiReview] = useState<AiGameReview | null>(null);
  const [aiReviewLoading, setAiReviewLoading] = useState(false);
  const [aiReviewError, setAiReviewError] = useState<string | null>(null);

  const [showBotPicker, setShowBotPicker] = useState(false);
  const botTimerRef = useRef<number | null>(null);
  const gameRecordedRef = useRef(
    Boolean(savedInitial?.gameEndSummary || (savedInitial?.fen && new Chess(savedInitial.fen).isGameOver()))
  );
  const historyRef = useRef<HistoryMoveEntry[]>(savedInitial?.history ?? []);

  useEffect(() => {
    saveGameState({
      botId: activeBot.id,
      playerColor,
      fen,
      history,
      lastMoveAnalysis,
      mistakeCountInGame,
      greatMovesInGame,
      gameEndSummary,
      showConsequences,
      confirmMoveMode,
      liveBestToggle,
      updatedAt: new Date().toISOString(),
    });
  }, [
    activeBot.id,
    playerColor,
    fen,
    history,
    lastMoveAnalysis,
    mistakeCountInGame,
    greatMovesInGame,
    gameEndSummary,
    showConsequences,
    confirmMoveMode,
    liveBestToggle,
  ]);

  const chessInstance = useMemo(() => new Chess(fen), [fen]);
  const isInspecting = inspectIndex !== null && inspectIndex < history.length - 1;
  const displayedFen =
    inspectIndex !== null && history[inspectIndex] ? history[inspectIndex].fenAfter : fen;
  const displayedLastMove =
    inspectIndex !== null && history[inspectIndex]
      ? { from: history[inspectIndex].from, to: history[inspectIndex].to }
      : history.length > 0
      ? { from: history[history.length - 1].from, to: history[history.length - 1].to }
      : null;

  // Real-time best move suggestion when it's player's turn (only shown on demand)
  const realtimeBestMove = useMemo(() => {
    if (isInspecting || chessInstance.isGameOver() || chessInstance.turn() !== playerColor) {
      return null;
    }
    return findBestMove(fen, 2, 0);
  }, [fen, chessInstance, playerColor, isInspecting]);

  // Real-time educational consequences for every legal move of the currently selected piece
  const pieceConsequences = useMemo(() => {
    if (
      !showConsequences ||
      !selectedSquare ||
      isInspecting ||
      isBotThinking ||
      chessInstance.isGameOver() ||
      chessInstance.turn() !== playerColor
    ) {
      return new Map<Square, MoveConsequence>();
    }
    return analyzeCandidateMovesForSquare(fen, selectedSquare);
  }, [showConsequences, selectedSquare, isInspecting, isBotThinking, chessInstance, playerColor, fen]);

  const previewConsequence = useMemo(() => {
    if (!previewSquare) return null;
    return pieceConsequences.get(previewSquare) ?? null;
  }, [previewSquare, pieceConsequences]);

  const selectedPieceInfo = useMemo(() => {
    if (!selectedSquare) return null;
    const p = chessInstance.get(selectedSquare);
    if (!p) return null;
    return {
      square: selectedSquare,
      name: PIECE_POLISH_NAMES[p.type],
    };
  }, [selectedSquare, chessInstance]);

  // Board evaluation for advantage meter
  const evalWhiteCp = useMemo(() => {
    if (realtimeBestMove) return realtimeBestMove.evalWhiteCp;
    return evaluateBoard(new Chess(displayedFen));
  }, [realtimeBestMove, displayedFen]);

  const advantagePercent = getAdvantagePercent(evalWhiteCp);
  const evalDisplayText = formatEvalDisplay(evalWhiteCp);
  const material = useMemo(() => getMaterialSummary(displayedFen), [displayedFen]);

  const startNewGame = useCallback(
    (overrideColor?: Color) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      const nextColor = overrideColor ?? playerColor;
      const fresh = new Chess();
      historyRef.current = [];
      setFen(fresh.fen());
      setHistory([]);
      setInspectIndex(null);
      setSelectedSquare(null);
      setPreviewSquare(null);
      setIsBotThinking(false);
      setShowHintArrow(false);
      setLastMoveAnalysis(null);
      setMistakeCountInGame(0);
      setGreatMovesInGame(0);
      setAiHint(null);
      setAiHintError(null);
      setLiveMistakeExplain(null);
      setLiveMistakeError(null);
      setGameEndSummary(null);
      setAiReview(null);
      setAiReviewError(null);
      gameRecordedRef.current = false;
      if (overrideColor) {
        setPlayerColor(nextColor);
      }
    },
    [playerColor]
  );

  // Trigger reset when Top Bar "Nowa Partia" CTA is clicked
  useEffect(() => {
    if (gameResetNonce > 0) {
      startNewGame();
    }
  }, [gameResetNonce, startNewGame]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
      }
    };
  }, []);

  // Finalize game when checkmate/draw occurs
  const finalizeIfGameOver = useCallback(
    (game: Chess, movesLen: number, mistakesCount: number, greatCount: number) => {
      if (!game.isGameOver() || gameRecordedRef.current) return;
      gameRecordedRef.current = true;

      let result: 'win' | 'loss' | 'draw' = 'draw';
      let headline = 'Remis!';
      let detail = 'Zacięta walka do samego końca.';

      if (game.isCheckmate()) {
        const winnerColor: Color = game.turn() === 'w' ? 'b' : 'w';
        if (winnerColor === playerColor) {
          result = 'win';
          headline = 'Szach-Mat! Wygrałeś!';
          detail = activeBot.loseQuote;
          playVictoryFanfare(soundEnabled);
        } else {
          result = 'loss';
          headline = `${activeBot.name} dał mata!`;
          detail = activeBot.winQuote;
          playErrorSound(soundEnabled);
        }
      } else {
        result = 'draw';
        headline = game.isStalemate() ? 'Pat — Remis!' : 'Partia zakończona remisem!';
        detail = 'Nikt nie dał się pokonać. Świetna obrona!';
        playSuccessSound(soundEnabled);
      }

      const outcome = onGameFinished({
        bot: activeBot,
        result,
        movesCount: movesLen,
        mistakesCount,
        greatMovesCount: greatCount,
      });

      setGameEndSummary({
        result,
        headline,
        detail,
        xpEarned: outcome.xpEarned,
        unlockedBadgeIds: outcome.unlockedBadgeIds,
      });
    },
    [activeBot, onGameFinished, playerColor, soundEnabled]
  );

  // Bot automatic turn trigger
  useEffect(() => {
    const game = new Chess(fen);
    if (game.isGameOver()) return;
    if (game.turn() === playerColor) return;

    setIsBotThinking(true);
    const delayMs = 550 + activeBot.level * 110;

    botTimerRef.current = window.setTimeout(() => {
      const current = new Chess(fen);
      if (current.isGameOver() || current.turn() === playerColor) {
        setIsBotThinking(false);
        return;
      }

      const botResult = pickBotMove(fen, activeBot);
      if (!botResult) {
        setIsBotThinking(false);
        return;
      }

      const moveNumber = current.moveNumber();
      const executed: Move = current.move({
        from: botResult.move.from,
        to: botResult.move.to,
        promotion: botResult.move.promotion,
      });

      if (current.inCheck()) {
        playCheckSound(soundEnabled);
      } else if (executed.captured) {
        playCaptureSound(soundEnabled);
      } else {
        playMoveSound(soundEnabled);
      }

      const nextEntry: HistoryEntry = {
        san: executed.san,
        from: executed.from,
        to: executed.to,
        fenAfter: current.fen(),
        color: executed.color,
        moveNumber,
      };

      const updatedHistory = [...historyRef.current, nextEntry];
      historyRef.current = updatedHistory;
      setFen(current.fen());
      setHistory(updatedHistory);
      setInspectIndex(null);
      setIsBotThinking(false);
      finalizeIfGameOver(current, updatedHistory.length, mistakeCountInGame, greatMovesInGame);
    }, delayMs);

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [
    fen,
    playerColor,
    activeBot,
    soundEnabled,
    finalizeIfGameOver,
    mistakeCountInGame,
    greatMovesInGame,
  ]);

  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (isInspecting || isBotThinking) return false;
    const game = new Chess(fen);
    if (game.isGameOver() || game.turn() !== playerColor) return false;

    const fenBefore = game.fen();
    const moveNumber = game.moveNumber();

    let executed: Move;
    try {
      executed = game.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false;
    }

    // Play audio feedback
    if (game.inCheck()) {
      playCheckSound(soundEnabled);
    } else if (executed.captured) {
      playCaptureSound(soundEnabled);
    } else {
      playMoveSound(soundEnabled);
    }

    // Real-time coach move analysis
    const analysis = analyzePlayerMove(fenBefore, executed, playerColor);
    setLastMoveAnalysis(analysis);
    setShowHintArrow(false);
    setAiHint(null);
    setAiHintError(null);
    setLiveMistakeExplain(null);
    setLiveMistakeError(null);

    let nextMistakeCount = mistakeCountInGame;
    let nextGreatCount = greatMovesInGame;

    if (analysis.classification === 'Świetny ruch') {
      nextGreatCount += 1;
      setGreatMovesInGame(nextGreatCount);
    }

    if (
      analysis.classification === 'Błąd' ||
      analysis.classification === 'Poważny błąd'
    ) {
      nextMistakeCount += 1;
      setMistakeCountInGame(nextMistakeCount);
      onRecordMistake({
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        fenBefore,
        playedSan: analysis.playedSan,
        playedFrom: analysis.playedFrom,
        playedTo: analysis.playedTo,
        bestSan: analysis.bestSan,
        bestFrom: analysis.bestFrom,
        bestTo: analysis.bestTo,
        evalDropCp: analysis.evalDropCp,
        classification: analysis.classification,
        moveNumber: analysis.moveNumber,
        playerColor,
        botName: activeBot.name,
        mastered: false,
      });
    }

    const nextEntry: HistoryEntry = {
      san: executed.san,
      from: executed.from,
      to: executed.to,
      fenAfter: game.fen(),
      color: executed.color,
      moveNumber,
    };

    const updatedHistory = [...historyRef.current, nextEntry];
    historyRef.current = updatedHistory;
    setFen(game.fen());
    setHistory(updatedHistory);
    setInspectIndex(null);
    finalizeIfGameOver(game, updatedHistory.length, nextMistakeCount, nextGreatCount);
    return true;
  };

  const handleUndo = () => {
    if (history.length === 0 || isBotThinking || gameEndSummary) return;
    // Undo back to player's previous turn
    let targetLen = history.length - 1;
    if (history[targetLen]?.color !== playerColor && targetLen > 0) {
      targetLen -= 1;
    }
    const sliced = history.slice(0, targetLen);
    historyRef.current = sliced;
    const nextFen = sliced.length > 0 ? sliced[sliced.length - 1].fenAfter : new Chess().fen();
    setHistory(sliced);
    setFen(nextFen);
    setInspectIndex(null);
    setSelectedSquare(null);
    setPreviewSquare(null);
    setShowHintArrow(false);
    setAiHint(null);
    setAiHintError(null);
    setLastMoveAnalysis(null);
    setLiveMistakeExplain(null);
    setLiveMistakeError(null);
  };

  const handleAskCoachHint = async () => {
    if (!realtimeBestMove) return;
    setShowHintArrow(true);
    setAiHintLoading(true);
    setAiHintError(null);

    try {
      const res = await fetch('/api/coach/hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen,
          bestMoveSan: realtimeBestMove.move.san,
          bestMoveFrom: realtimeBestMove.move.from,
          bestMoveTo: realtimeBestMove.move.to,
          turn: playerColor,
          moveNumber: chessInstance.moveNumber(),
          botName: activeBot.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Nie udało się pobrać podpowiedzi.');
      }
      setAiHint(data as AiHintResponse);
    } catch (err) {
      setAiHintError(
        err instanceof Error ? err.message : 'Błąd połączenia z Trenerem AI.'
      );
    } finally {
      setAiHintLoading(false);
    }
  };

  const handleExplainLiveMistake = async () => {
    if (!lastMoveAnalysis) return;
    setLiveMistakeLoading(true);
    setLiveMistakeError(null);
    try {
      const res = await fetch('/api/coach/analyze-mistake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fenBefore: lastMoveAnalysis.fenBefore,
          playedSan: lastMoveAnalysis.playedSan,
          bestSan: lastMoveAnalysis.bestSan,
          evalDrop: lastMoveAnalysis.evalDropCp,
          classification: lastMoveAnalysis.classification,
          contextLabel: `Partia z ${activeBot.name}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Nie udało się przeanalizować ruchu.');
      }
      setLiveMistakeExplain(data as AiMistakeExplanation);
    } catch (err) {
      setLiveMistakeError(err instanceof Error ? err.message : 'Błąd połączenia.');
    } finally {
      setLiveMistakeLoading(false);
    }
  };

  const handleRequestGameReview = async () => {
    if (!gameEndSummary) return;
    setAiReviewLoading(true);
    setAiReviewError(null);
    try {
      const gameForPgn = new Chess();
      for (const h of history) {
        gameForPgn.move(h.san);
      }
      const res = await fetch('/api/coach/review-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pgn: gameForPgn.pgn() || history.map((h) => h.san).join(' '),
          resultText: gameEndSummary.headline,
          botName: activeBot.name,
          mistakeCount: mistakeCountInGame,
          greatMovesCount: greatMovesInGame,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Błąd podsumowania partii.');
      }
      setAiReview(data as AiGameReview);
    } catch (err) {
      setAiReviewError(err instanceof Error ? err.message : 'Błąd połączenia.');
    } finally {
      setAiReviewLoading(false);
    }
  };

  // Board arrows for move-consequence preview & optional hint
  const boardArrows: BoardArrow[] = useMemo(() => {
    if (isInspecting) return [];
    const list: BoardArrow[] = [];
    if (previewConsequence) {
      list.push({
        from: previewConsequence.from,
        to: previewConsequence.to,
        color: 'sky',
      });
      if (
        previewConsequence.opponentReply &&
        (previewConsequence.level === 'danger' ||
          previewConsequence.level === 'caution' ||
          Boolean(previewConsequence.opponentReply.capturedPiece))
      ) {
        list.push({
          from: previewConsequence.opponentReply.from,
          to: previewConsequence.opponentReply.to,
          color: 'rose',
        });
      }
    }
    if ((liveBestToggle || showHintArrow) && realtimeBestMove) {
      list.push({
        from: realtimeBestMove.move.from,
        to: realtimeBestMove.move.to,
        color: showHintArrow ? 'emerald' : 'amber',
      });
    }
    return list;
  }, [isInspecting, previewConsequence, liveBestToggle, showHintArrow, realtimeBestMove]);

  // Group history into move pairs for algebraic notation table
  const moveRows = useMemo(() => {
    const rows: { num: number; white?: HistoryEntry & { idx: number }; black?: HistoryEntry & { idx: number } }[] = [];
    for (let i = 0; i < history.length; i++) {
      const entry = history[i];
      if (entry.color === 'w') {
        rows.push({ num: entry.moveNumber, white: { ...entry, idx: i } });
      } else {
        const last = rows[rows.length - 1];
        if (last && !last.black) {
          last.black = { ...entry, idx: i };
        } else {
          rows.push({ num: entry.moveNumber, black: { ...entry, idx: i } });
        }
      }
    }
    return rows;
  }, [history]);

  const rank = getRankInfo(profile.xp);
  const botColor: Color = playerColor === 'w' ? 'b' : 'w';
  const topCaptured = botColor === 'w' ? material.whiteCaptured : material.blackCaptured;
  const bottomCaptured = playerColor === 'w' ? material.whiteCaptured : material.blackCaptured;

  const feedbackTone = useMemo(() => {
    if (!lastMoveAnalysis) return null;
    const c = lastMoveAnalysis.classification;
    if (c === 'Świetny ruch') {
      return {
        bg: 'bg-emerald-50 border-emerald-200',
        titleColor: 'text-emerald-800',
        label: 'Świetny ruch!',
        text: `Ruch ${lastMoveAnalysis.playedSan} był dokładnie tym, co poleca Trener Lew!`,
      };
    }
    if (c === 'Dobry ruch') {
      return {
        bg: 'bg-sky-50 border-sky-200',
        titleColor: 'text-sky-800',
        label: 'Dobry ruch',
        text: `Solidne zagranie ${lastMoveAnalysis.playedSan}. W tej pozycji bardzo dobrze wyglądało też ${lastMoveAnalysis.bestSan}.`,
      };
    }
    if (c === 'Niedokładność') {
      return {
        bg: 'bg-amber-50 border-amber-200',
        titleColor: 'text-amber-900',
        label: 'Mała niedokładność',
        text: `Po ruchu ${lastMoveAnalysis.playedSan} można było zagrać dokładniej: ${lastMoveAnalysis.bestSan}.`,
      };
    }
    return {
      bg: 'bg-rose-50 border-rose-200',
      titleColor: 'text-rose-900',
      label: c === 'Poważny błąd' ? 'Uwaga — poważny błąd!' : 'Uwaga — błąd w pozycji',
      text: `Zagrałeś ${lastMoveAnalysis.playedSan}, a silniejszy był ruch ${lastMoveAnalysis.bestSan}. Zapisaliśmy tę pozycję do powtórki.`,
    };
  }, [lastMoveAnalysis]);

  return (
    <div className="space-y-6">
      {/* Bot & Color Selector Bar (Collapsible) */}
      {showBotPicker && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Wybierz przeciwnika i kolor figur
              </h2>
              <p className="text-sm text-slate-600">
                Rekomendowany poziom dla Ciebie teraz: Poziom {profile.recommendedBotLevel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startNewGame('w')}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap ${
                  playerColor === 'w'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Graj Białymi
              </button>
              <button
                type="button"
                onClick={() => startNewGame('b')}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap ${
                  playerColor === 'b'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Graj Czarnymi
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BOTS.map((bot) => {
              const selected = bot.id === activeBot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => {
                    onSelectBot(bot.id);
                    setShowBotPicker(false);
                    startNewGame();
                  }}
                  className={`text-left p-4 rounded-2xl border transition-all flex flex-col gap-3 ${
                    selected
                      ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <SafeAvatar
                      src={bot.avatarUrl}
                      alt={bot.name}
                      fallbackLabel={bot.name}
                      className="w-14 h-14 rounded-xl border border-slate-200"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-slate-900 truncate">
                        {bot.name}
                      </div>
                      <div className="text-xs text-slate-600">
                        {bot.title} · {bot.elo} ELO
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {bot.description}
                  </p>
                  <div className="mt-auto text-xs font-semibold text-blue-700">
                    Wygrana: +{bot.xpRewardWin} XP
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Two-Zone Chess Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone: Board & Player Bars */}
        <div className="lg:col-span-7 space-y-3">
          {/* Opponent Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <SafeAvatar
                src={activeBot.avatarUrl}
                alt={activeBot.name}
                fallbackLabel={activeBot.name}
                className="w-11 h-11 rounded-xl border border-slate-200"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-slate-900 truncate">
                    {activeBot.name}
                  </span>
                  {isBotThinking && (
                    <span className="text-xs font-medium text-blue-600 flex items-center gap-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Myśli...
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {activeBot.title} · {activeBot.elo} ELO
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center -space-x-1">
                {topCaptured.slice(0, 8).map((p, idx) => (
                  <div key={`${p}-${idx}`} className="w-5 h-5">
                    <ChessPieceSvg type={p} color={playerColor} />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowBotPicker((v) => !v)}
                className="ml-2 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors whitespace-nowrap"
              >
                {showBotPicker ? 'Zamknij listę' : 'Zmień bota'}
              </button>
            </div>
          </div>

          {/* Interactive Chessboard */}
          <ChessBoard
            fen={displayedFen}
            orientation={playerColor}
            interactive={!isInspecting && !isBotThinking && !gameEndSummary}
            allowedColor={playerColor}
            theme={boardTheme}
            lastMove={displayedLastMove}
            arrows={boardArrows}
            consequences={showConsequences ? pieceConsequences : undefined}
            previewSquare={previewSquare}
            confirmMoveMode={confirmMoveMode}
            onSelectedSquareChange={setSelectedSquare}
            onPreviewSquareChange={setPreviewSquare}
            onMove={handlePlayerMove}
          />

          {/* Move Consequence Legend & Learning Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-700 font-medium">
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">★</span>
                Korzystny
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3.5 h-3.5 rounded-full bg-sky-600/80 inline-block" />
                Bezpieczny
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center justify-center">?</span>
                Wymiana / Ostrożnie
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">!</span>
                Ryzyko straty
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowConsequences((v) => !v);
                  setPreviewSquare(null);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors whitespace-nowrap ${
                  showConsequences
                    ? 'bg-sky-50 border-sky-200 text-sky-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {showConsequences ? 'Konsekwencje: Wł.' : 'Konsekwencje: Wył.'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmMoveMode((v) => !v);
                  setPreviewSquare(null);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors whitespace-nowrap ${
                  confirmMoveMode
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {confirmMoveMode ? '2 kliknięcia: Wł.' : 'Kliknij i rusz'}
              </button>
            </div>
          </div>

          {/* Player Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-display font-bold flex items-center justify-center text-sm shrink-0">
                {rank.level}
              </div>
              <div>
                <div className="font-display font-bold text-slate-900">
                  {profile.playerName}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {rank.title} · {profile.xp} XP
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center -space-x-1">
                {bottomCaptured.slice(0, 8).map((p, idx) => (
                  <div key={`${p}-${idx}`} className="w-5 h-5">
                    <ChessPieceSvg type={p} color={botColor} />
                  </div>
                ))}
              </div>
              {material.diffForWhite !== 0 && (
                <span className="text-xs font-bold text-slate-700 tabular-nums">
                  {((playerColor === 'w' && material.diffForWhite > 0) ||
                    (playerColor === 'b' && material.diffForWhite < 0)) &&
                    `+${Math.abs(material.diffForWhite)}`}
                </span>
              )}
              <div className="text-xs font-semibold text-slate-700">
                {chessInstance.isGameOver()
                  ? 'Koniec partii'
                  : chessInstance.turn() === playerColor
                  ? 'Twój ruch'
                  : `Ruch: ${activeBot.name}`}
              </div>
            </div>
          </div>

          {/* Quick Board Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0 || isBotThinking || Boolean(gameEndSummary)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Cofnij ruch
              </button>
              <button
                type="button"
                onClick={() => startNewGame(playerColor === 'w' ? 'b' : 'w')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Zamień kolor
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                {soundEnabled ? 'Dźwięk wł.' : 'Wyciszony'}
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'meadow', label: 'Łąka' },
                  { id: 'sky', label: 'Niebo' },
                  { id: 'wood', label: 'Drewno' },
                ] as { id: BoardThemeId; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    boardTheme === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Zone: Real-Time Coach Leo & Move History */}
        <div className="lg:col-span-5 space-y-4">
          {/* End of Game Summary Banner */}
          {gameEndSummary && (
            <div className="bg-white rounded-2xl border-2 border-amber-300 p-5 shadow-sm space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    {gameEndSummary.headline}
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">{gameEndSummary.detail}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-slate-800 pt-1 border-t border-slate-100 tabular-nums">
                <span className="text-amber-700">+{gameEndSummary.xpEarned} XP zdobyte</span>
                <span className="text-slate-300">·</span>
                <span>Świetne ruchy: {greatMovesInGame}</span>
                <span className="text-slate-300">·</span>
                <span>Błędy: {mistakeCountInGame}</span>
              </div>

              {aiReview && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3.5 space-y-1.5 text-sm">
                  <div className="font-bold text-sky-900">Opinia Trenera Lwa:</div>
                  <p className="text-slate-700">{aiReview.praise}</p>
                  <p className="text-sky-800 font-medium">Na następny raz: {aiReview.nextFocus}</p>
                </div>
              )}
              {aiReviewError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                  {aiReviewError}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Zagraj ponownie
                </button>
                <button
                  type="button"
                  onClick={handleRequestGameReview}
                  disabled={aiReviewLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {aiReviewLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  Podsumowanie Trenera AI
                </button>
                {mistakeCountInGame > 0 && (
                  <button
                    type="button"
                    onClick={onOpenMistakeAnalyzer}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Przejrzyj błędy
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Real-Time Evaluation & Advantage Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Ocena pozycji na żywo</span>
              <span className="font-mono tabular-nums text-slate-900">{evalDisplayText}</span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden flex border border-slate-200">
              <div
                className="h-full bg-amber-300 transition-all duration-300"
                style={{ width: `${advantagePercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLiveBestToggle((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-blue-700 transition-colors"
              >
                {liveBestToggle ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                {liveBestToggle ? 'Strzałka podpowiedzi: Włączona' : 'Strzałka podpowiedzi: Ukryta (sam decydujesz)'}
              </button>
              {liveBestToggle && realtimeBestMove && (
                <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                  Optymalny: {realtimeBestMove.move.san}
                </span>
              )}
            </div>
          </div>

          {/* Coach Leo Real-Time Coaching & Consequence Simulator Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <SafeAvatar
                src={COACH_AVATAR_URL}
                alt="Trener Lew"
                fallbackLabel="TL"
                className="w-14 h-14 rounded-2xl border border-slate-200"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Trener Lew
                </h2>
                <p className="text-xs text-slate-500">
                  Pokazuje skutki ruchów — decyzja zawsze należy do Ciebie!
                </p>
              </div>
            </div>

            {isInspecting && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-900">
                  Oglądasz wcześniejszy ruch z historii.
                </span>
                <button
                  type="button"
                  onClick={() => setInspectIndex(null)}
                  className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Wróć do gry
                </button>
              </div>
            )}

            {/* Educational Move Consequence Preview Panel */}
            {showConsequences && selectedPieceInfo && !isInspecting && !isBotThinking && (
              <div
                className={`rounded-xl border p-4 space-y-2.5 ${
                  previewConsequence
                    ? previewConsequence.level === 'danger'
                      ? 'bg-rose-50/80 border-rose-200'
                      : previewConsequence.level === 'caution'
                      ? 'bg-amber-50/80 border-amber-200'
                      : previewConsequence.level === 'great'
                      ? 'bg-emerald-50/80 border-emerald-200'
                      : 'bg-sky-50/80 border-sky-200'
                    : 'bg-sky-50/60 border-sky-200'
                }`}
              >
                {previewConsequence ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                        {previewConsequence.level === 'danger' ? (
                          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        ) : previewConsequence.level === 'caution' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : previewConsequence.level === 'great' ? (
                          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Check className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                        <span>
                          Podgląd ruchu <span className="font-mono">{previewConsequence.san}</span> ·{' '}
                          {previewConsequence.headline}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                      {previewConsequence.positives.map((item, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <span className="font-bold text-emerald-700 shrink-0">+</span>
                          <span>{item}</span>
                        </div>
                      ))}
                      {previewConsequence.warnings.map((warn, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 text-rose-900 font-medium">
                          <span className="font-bold text-rose-600 shrink-0">!</span>
                          <span>{warn}</span>
                        </div>
                      ))}
                      {previewConsequence.opponentReply && (
                        <div className="pt-1.5 border-t border-slate-200/70 text-slate-600">
                          Przewidywana odpowiedź rywala:{' '}
                          <span className="font-mono font-semibold text-slate-900">
                            {previewConsequence.opponentReply.san}
                          </span>
                          {previewConsequence.opponentReply.isCaptureOnDest
                            ? ' (atakuje to pole!)'
                            : ''}
                        </div>
                      )}
                    </div>

                    {confirmMoveMode && (
                      <button
                        type="button"
                        onClick={() =>
                          handlePlayerMove(
                            previewConsequence.from,
                            previewConsequence.to,
                            previewConsequence.promotion
                          )
                        }
                        className="w-full mt-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                      >
                        Zdecydowałem się — wykonaj ruch {previewConsequence.san}
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                    <Compass className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-slate-900 mb-0.5">
                        Wybrano: {selectedPieceInfo.name} ({selectedPieceInfo.square})
                      </div>
                      <p>
                        {pieceConsequences.size === 0
                          ? 'Ta figura nie ma teraz żadnego dozwolonego ruchu.'
                          : `${
                              confirmMoveMode
                                ? 'Kliknij dowolne oznaczone pole, aby zobaczyć konsekwencje ruchu przed zagraniem.'
                                : 'Najedź kursorem na dowolne oznaczone pole na szachownicy, żeby zobaczyć co się po nim wydarzy — i sam wybierz najlepszy ruch!'
                            }`}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Latest Move Evaluation */}
            {feedbackTone ? (
              <div className={`rounded-xl border p-3.5 space-y-2 ${feedbackTone.bg}`}>
                <div className={`text-sm font-bold ${feedbackTone.titleColor}`}>
                  {feedbackTone.label}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{feedbackTone.text}</p>
                {(lastMoveAnalysis?.classification === 'Błąd' ||
                  lastMoveAnalysis?.classification === 'Poważny błąd' ||
                  lastMoveAnalysis?.classification === 'Niedokładność') && (
                  <button
                    type="button"
                    onClick={handleExplainLiveMistake}
                    disabled={liveMistakeLoading}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:text-rose-950 underline underline-offset-2"
                  >
                    {liveMistakeLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Zapytaj Trenera, dlaczego ten ruch był słabszy
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm text-slate-700 leading-relaxed">
                {activeBot.greeting} Kliknij wybraną figurę, aby zobaczyć podświetlone pola ruchu, albo poproś mnie o podpowiedź!
              </div>
            )}

            {/* Live Mistake Explanation from Gemini */}
            {liveMistakeExplain && (
              <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3.5 space-y-2 text-xs text-slate-700">
                <div className="font-bold text-rose-900">{liveMistakeExplain.summary}</div>
                <p>{liveMistakeExplain.whyMistake}</p>
                <p className="text-emerald-800 font-medium">{liveMistakeExplain.whyBest}</p>
                <div className="pt-1 border-t border-rose-200/70 font-semibold text-slate-800">
                  Złota zasada: {liveMistakeExplain.goldenRule}
                </div>
              </div>
            )}
            {liveMistakeError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {liveMistakeError}
              </div>
            )}

            {/* AI Hint Response */}
            {aiHint && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-emerald-700 font-semibold">
                  <span>{aiHint.tacticTag}</span>
                  {realtimeBestMove && (
                    <span className="font-mono">Ruch: {realtimeBestMove.move.san}</span>
                  )}
                </div>
                <div className="font-display font-bold text-sm text-emerald-950">
                  {aiHint.headline}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{aiHint.explanation}</p>
              </div>
            )}
            {aiHintError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {aiHintError}
              </div>
            )}

            {/* Ask Coach Hint Action */}
            <button
              type="button"
              onClick={handleAskCoachHint}
              disabled={!realtimeBestMove || aiHintLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-40"
            >
              {aiHintLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lightbulb className="w-4 h-4" />
              )}
              Podpowiedź Trenera Lwa (wyjaśnij najlepszy ruch)
            </button>
          </div>

          {/* Algebraic Notation Move History */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Zapis partii
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {history.length} {history.length === 1 ? 'półruch' : 'półruchów'}
              </span>
            </div>

            {moveRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Wykonaj pierwszy ruch białymi figurami (np. pionkiem e2 na e4), aby rozpocząć zapis.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-sm font-mono tabular-nums">
                {moveRows.map((row) => (
                  <div key={row.num} className="grid grid-cols-12 py-1.5 items-center">
                    <span className="col-span-2 text-xs text-slate-400">{row.num}.</span>
                    <div className="col-span-5">
                      {row.white && (
                        <button
                          type="button"
                          onClick={() => setInspectIndex(row.white!.idx)}
                          className={`px-2 py-0.5 rounded text-left transition-colors ${
                            inspectIndex === row.white.idx ||
                            (inspectIndex === null && row.white.idx === history.length - 1)
                              ? 'bg-blue-100 text-blue-900 font-semibold'
                              : 'text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {row.white.san}
                        </button>
                      )}
                    </div>
                    <div className="col-span-5">
                      {row.black && (
                        <button
                          type="button"
                          onClick={() => setInspectIndex(row.black!.idx)}
                          className={`px-2 py-0.5 rounded text-left transition-colors ${
                            inspectIndex === row.black.idx ||
                            (inspectIndex === null && row.black.idx === history.length - 1)
                              ? 'bg-blue-100 text-blue-900 font-semibold'
                              : 'text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {row.black.san}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
