import type { Color, PieceSymbol, Square } from 'chess.js';

export type AppSection = 'play' | 'lessons' | 'mistakes' | 'profile';

export type BoardThemeId = 'meadow' | 'sky' | 'wood';

export type MoveClassification =
  | 'Świetny ruch'
  | 'Dobry ruch'
  | 'Niedokładność'
  | 'Błąd'
  | 'Poważny błąd';

export interface BotProfile {
  id: string;
  level: 1 | 2 | 3 | 4;
  name: string;
  title: string;
  elo: number;
  description: string;
  greeting: string;
  winQuote: string;
  loseQuote: string;
  avatarUrl: string;
  searchDepth: number;
  randomness: number; // 0 = deterministic, higher = more human-like beginner slips
  xpRewardWin: number;
  xpRewardPlay: number;
  accentHex: string;
}

export type ConsequenceLevel = 'great' | 'safe' | 'caution' | 'danger';

export interface MoveConsequence {
  from: Square;
  to: Square;
  san: string;
  promotion?: PieceSymbol;
  level: ConsequenceLevel;
  headline: string;
  positives: string[];
  warnings: string[];
  opponentReply?: {
    san: string;
    from: Square;
    to: Square;
    isCaptureOnDest: boolean;
    capturedPiece?: PieceSymbol;
  };
  isCheck: boolean;
  isCheckmate: boolean;
  capturedPiece?: PieceSymbol;
  evalDeltaCp: number;
}

export interface MoveAnalysis {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedFrom: Square;
  playedTo: Square;
  bestSan: string;
  bestFrom: Square;
  bestTo: Square;
  evalBeforeCp: number; // From White's perspective
  evalAfterCp: number;  // From White's perspective
  evalDropCp: number;   // Loss from player's perspective (>= 0)
  classification: MoveClassification;
  moveNumber: number;
  playerColor: Color;
}

export interface AiMistakeExplanation {
  summary: string;
  whyMistake: string;
  whyBest: string;
  goldenRule: string;
}

export interface AiHintResponse {
  headline: string;
  explanation: string;
  tacticTag: string;
}

export interface AiGameReview {
  praise: string;
  nextFocus: string;
}

export interface RecordedMistake {
  id: string;
  createdAt: string;
  fenBefore: string;
  playedSan: string;
  playedFrom: Square;
  playedTo: Square;
  bestSan: string;
  bestFrom: Square;
  bestTo: Square;
  evalDropCp: number;
  classification: MoveClassification;
  moveNumber: number;
  playerColor: Color;
  botName: string;
  mastered: boolean;
  aiExplanation?: AiMistakeExplanation;
}

export interface LessonChallenge {
  id: string;
  title: string;
  fen: string;
  instruction: string;
  hint: string;
  expectedMoves?: string[]; // SAN or from-to like "d4d8"
  isCheckmateGoal?: boolean;
  successMessage: string;
}

export interface ChessLesson {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  pieceSymbol: PieceSymbol;
  category: 'Podstawy figur' | 'Zasady specjalne' | 'Taktyka i mat';
  xpReward: number;
  perfectBonusXp: number;
  challenges: LessonChallenge[];
}

export interface LessonProgress {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestAccuracy: number;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  englishTag: string;
  description: string;
  category: 'Zwycięstwa' | 'Lekcje' | 'Taktyka';
  xpBonus: number;
  iconName: 'trophy' | 'sparkles' | 'star' | 'target' | 'crown' | 'shield' | 'flame' | 'book' | 'compass';
  colorClass: string;
}

export interface GameSummaryRecord {
  id: string;
  date: string;
  botId: string;
  botName: string;
  result: 'win' | 'loss' | 'draw';
  movesCount: number;
  mistakesCount: number;
  greatMovesCount: number;
  xpEarned: number;
}

export interface PlayerProfile {
  playerName: string;
  xp: number;
  estimatedElo: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesDrawn: number;
  winStreak: number;
  bestWinStreak: number;
  greatMovesTotal: number;
  mistakesFixedTotal: number;
  recommendedBotLevel: 1 | 2 | 3 | 4;
  unlockedBadges: string[];
  lessonProgress: Record<string, LessonProgress>;
  botWins: Record<string, number>;
  recentGames: GameSummaryRecord[];
}

export interface HistoryMoveEntry {
  san: string;
  from: Square;
  to: Square;
  fenAfter: string;
  color: Color;
  moveNumber: number;
}

export interface SavedGameEndSummary {
  result: 'win' | 'loss' | 'draw';
  headline: string;
  detail: string;
  xpEarned: number;
  unlockedBadgeIds: string[];
}

export interface SavedGameState {
  botId: string;
  playerColor: Color;
  fen: string;
  history: HistoryMoveEntry[];
  lastMoveAnalysis: MoveAnalysis | null;
  mistakeCountInGame: number;
  greatMovesInGame: number;
  gameEndSummary: SavedGameEndSummary | null;
  showConsequences: boolean;
  confirmMoveMode: boolean;
  liveBestToggle: boolean;
  updatedAt: string;
}

export interface SavedLessonSession {
  activeLessonId: string | null;
  challengeIdx: number;
  currentFen: string;
  stepSolved: boolean;
  showHint: boolean;
  mistakesInLesson: number;
  feedback: { type: 'success' | 'error'; text: string } | null;
  lessonSummary: {
    stars: 1 | 2 | 3;
    xpEarned: number;
    unlockedBadgeIds: string[];
  } | null;
}

export interface SavedAppPreferences {
  section: AppSection;
  selectedBotId: string;
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
}

