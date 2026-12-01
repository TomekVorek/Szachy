import { Chess } from 'chess.js';
import { BOTS, DEFAULT_PROFILE } from '../data/botsAndBadges';
import type {
  PlayerProfile,
  RecordedMistake,
  SavedAppPreferences,
  SavedGameState,
  SavedLessonSession,
} from '../types/chess';

const PROFILE_KEY = 'krolestwo_szachow_profile_v1';
const MISTAKES_KEY = 'krolestwo_szachow_mistakes_v1';
const GAME_STATE_KEY = 'krolestwo_szachow_game_state_v1';
const LESSON_SESSION_KEY = 'krolestwo_szachow_lesson_session_v1';
const PREFS_KEY = 'krolestwo_szachow_prefs_v1';

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
      lessonProgress: parsed.lessonProgress ?? {},
      botWins: parsed.botWins ?? {},
      recentGames: Array.isArray(parsed.recentGames) ? parsed.recentGames : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMistakes(): RecordedMistake[] {
  try {
    const raw = localStorage.getItem(MISTAKES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecordedMistake[]) : [];
  } catch {
    return [];
  }
}

export function saveMistakes(mistakes: RecordedMistake[]): void {
  try {
    localStorage.setItem(MISTAKES_KEY, JSON.stringify(mistakes.slice(0, 80)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGameState(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(GAME_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameState;
    if (!parsed || typeof parsed.fen !== 'string') return null;
    // Validate FEN is playable in chess.js
    new Chess(parsed.fen);
    return {
      ...parsed,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      playerColor: parsed.playerColor === 'b' ? 'b' : 'w',
      showConsequences: parsed.showConsequences ?? true,
      confirmMoveMode: parsed.confirmMoveMode ?? false,
      liveBestToggle: parsed.liveBestToggle ?? false,
    };
  } catch {
    return null;
  }
}

export function saveGameState(state: SavedGameState): void {
  try {
    localStorage.setItem(GAME_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLessonSession(): SavedLessonSession | null {
  try {
    const raw = localStorage.getItem(LESSON_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLessonSession;
    if (!parsed || !parsed.activeLessonId) return null;
    if (parsed.currentFen) {
      new Chess(parsed.currentFen);
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveLessonSession(session: SavedLessonSession | null): void {
  try {
    if (!session || !session.activeLessonId) {
      localStorage.removeItem(LESSON_SESSION_KEY);
    } else {
      localStorage.setItem(LESSON_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAppPreferences(fallbackBotLevel: number): SavedAppPreferences {
  const defaultBot = BOTS.find((b) => b.level === fallbackBotLevel)?.id ?? BOTS[0].id;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        section: 'play',
        selectedBotId: defaultBot,
        boardTheme: 'meadow',
        soundEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedAppPreferences>;
    return {
      section:
        parsed.section === 'play' ||
        parsed.section === 'lessons' ||
        parsed.section === 'mistakes' ||
        parsed.section === 'profile'
          ? parsed.section
          : 'play',
      selectedBotId:
        typeof parsed.selectedBotId === 'string' && BOTS.some((b) => b.id === parsed.selectedBotId)
          ? parsed.selectedBotId
          : defaultBot,
      boardTheme:
        parsed.boardTheme === 'meadow' ||
        parsed.boardTheme === 'sky' ||
        parsed.boardTheme === 'wood'
          ? parsed.boardTheme
          : 'meadow',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return {
      section: 'play',
      selectedBotId: defaultBot,
      boardTheme: 'meadow',
      soundEnabled: true,
    };
  }
}

export function saveAppPreferences(prefs: SavedAppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
