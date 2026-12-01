import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, X } from 'lucide-react';
import { LessonsView } from './components/LessonsView';
import { MistakesAnalyzerView } from './components/MistakesAnalyzerView';
import { PlayArena } from './components/PlayArena';
import { ProfileDashboardView } from './components/ProfileDashboardView';
import { BADGES, BOTS, evaluateNewBadges } from './data/botsAndBadges';
import type {
  AiMistakeExplanation,
  AppSection,
  BoardThemeId,
  BotProfile,
  ChessLesson,
  PlayerProfile,
  RecordedMistake,
} from './types/chess';
import {
  loadAppPreferences,
  loadMistakes,
  loadProfile,
  saveAppPreferences,
  saveMistakes,
  saveProfile,
} from './utils/storage';

interface CelebrationNotice {
  id: number;
  title: string;
  subtitle: string;
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const profileRef = useRef<PlayerProfile>(profile);
  const [initialPrefs] = useState(() => loadAppPreferences(profile.recommendedBotLevel));
  const [section, setSection] = useState<AppSection>(initialPrefs.section);
  const [mistakes, setMistakes] = useState<RecordedMistake[]>(() => loadMistakes());
  const [selectedBotId, setSelectedBotId] = useState<string>(initialPrefs.selectedBotId);
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(initialPrefs.boardTheme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [gameResetNonce, setGameResetNonce] = useState<number>(0);
  const [celebration, setCelebration] = useState<CelebrationNotice | null>(null);

  useEffect(() => {
    profileRef.current = profile;
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveMistakes(mistakes);
  }, [mistakes]);

  useEffect(() => {
    saveAppPreferences({ section, selectedBotId, boardTheme, soundEnabled });
  }, [section, selectedBotId, boardTheme, soundEnabled]);

  const showCelebration = useCallback((title: string, subtitle: string) => {
    setCelebration({ id: Date.now(), title, subtitle });
  }, []);

  useEffect(() => {
    if (!celebration) return;
    const t = window.setTimeout(() => setCelebration(null), 5500);
    return () => window.clearTimeout(t);
  }, [celebration]);

  const applyBadgesAndSave = useCallback(
    (draft: PlayerProfile, baseXpEarned: number, reasonTitle: string): {
      finalProfile: PlayerProfile;
      totalXpEarned: number;
      unlockedBadgeIds: string[];
    } => {
      const newBadgeIds = evaluateNewBadges(draft);
      let badgeXp = 0;
      for (const id of newBadgeIds) {
        const def = BADGES.find((b) => b.id === id);
        if (def) badgeXp += def.xpBonus;
      }

      const finalProfile: PlayerProfile = {
        ...draft,
        xp: draft.xp + badgeXp,
        unlockedBadges: [...draft.unlockedBadges, ...newBadgeIds],
      };

      const totalXpEarned = baseXpEarned + badgeXp;

      if (newBadgeIds.length > 0) {
        const firstBadge = BADGES.find((b) => b.id === newBadgeIds[0]);
        showCelebration(
          `Nowa odznaka: ${firstBadge?.title ?? 'Osiągnięcie'}!`,
          `Zdobyto łącznie +${totalXpEarned} XP (${reasonTitle}).`
        );
      } else if (totalXpEarned > 0) {
        showCelebration(`+${totalXpEarned} XP!`, reasonTitle);
      }

      return { finalProfile, totalXpEarned, unlockedBadgeIds: newBadgeIds };
    },
    [showCelebration]
  );

  const handleRecordMistake = useCallback((mistake: RecordedMistake) => {
    setMistakes((prev) => [mistake, ...prev]);
  }, []);

  const handleSaveAiExplanation = useCallback(
    (mistakeId: string, explanation: AiMistakeExplanation) => {
      setMistakes((prev) =>
        prev.map((m) => (m.id === mistakeId ? { ...m, aiExplanation: explanation } : m))
      );
    },
    []
  );

  const handleDeleteMistake = useCallback((mistakeId: string) => {
    setMistakes((prev) => prev.filter((m) => m.id !== mistakeId));
  }, []);

  const handleImportMistakes = useCallback((newMistakes: RecordedMistake[]) => {
    setMistakes((prev) => [...newMistakes, ...prev]);
  }, []);

  const handleMarkMastered = useCallback(
    (mistakeId: string): { xpEarned: number } => {
      const target = mistakes.find((m) => m.id === mistakeId);
      if (!target || target.mastered) {
        return { xpEarned: 0 };
      }

      setMistakes((prev) =>
        prev.map((m) => (m.id === mistakeId ? { ...m, mastered: true } : m))
      );

      const prev = profileRef.current;
      const draft: PlayerProfile = {
        ...prev,
        xp: prev.xp + 35,
        mistakesFixedTotal: prev.mistakesFixedTotal + 1,
      };
      const res = applyBadgesAndSave(draft, 35, 'Naprawiony błąd z analizy');
      profileRef.current = res.finalProfile;
      setProfile(res.finalProfile);

      return { xpEarned: res.totalXpEarned };
    },
    [mistakes, applyBadgesAndSave]
  );

  const handleGameFinished = useCallback(
    (summary: {
      bot: BotProfile;
      result: 'win' | 'loss' | 'draw';
      movesCount: number;
      mistakesCount: number;
      greatMovesCount: number;
    }): { xpEarned: number; unlockedBadgeIds: string[] } => {
      const baseXp =
        summary.result === 'win'
          ? summary.bot.xpRewardWin
          : summary.result === 'draw'
          ? Math.round(summary.bot.xpRewardWin * 0.5)
          : summary.bot.xpRewardPlay;

      const prev = profileRef.current;
      const nextWinStreak = summary.result === 'win' ? prev.winStreak + 1 : 0;
      const nextBestStreak = Math.max(prev.bestWinStreak, nextWinStreak);

      const eloDelta =
        summary.result === 'win'
          ? Math.max(12, Math.round((summary.bot.elo - prev.estimatedElo) * 0.12) + 22)
          : summary.result === 'draw'
          ? 5
          : -8;
      const nextElo = Math.max(350, Math.min(1800, prev.estimatedElo + eloDelta));

      const nextBotWins = {
        ...prev.botWins,
        [summary.bot.id]:
          (prev.botWins[summary.bot.id] ?? 0) + (summary.result === 'win' ? 1 : 0),
      };

      // Adaptive difficulty recommendation
      let nextRec = prev.recommendedBotLevel;
      if (
        summary.result === 'win' &&
        summary.bot.level >= prev.recommendedBotLevel &&
        prev.recommendedBotLevel < 4
      ) {
        nextRec = (prev.recommendedBotLevel + 1) as 1 | 2 | 3 | 4;
      } else if (
        summary.result === 'loss' &&
        nextWinStreak === 0 &&
        summary.mistakesCount >= 3 &&
        prev.recommendedBotLevel > 1 &&
        summary.bot.level === prev.recommendedBotLevel
      ) {
        nextRec = (prev.recommendedBotLevel - 1) as 1 | 2 | 3 | 4;
      }

      const draft: PlayerProfile = {
        ...prev,
        xp: prev.xp + baseXp,
        estimatedElo: nextElo,
        gamesPlayed: prev.gamesPlayed + 1,
        gamesWon: prev.gamesWon + (summary.result === 'win' ? 1 : 0),
        gamesDrawn: prev.gamesDrawn + (summary.result === 'draw' ? 1 : 0),
        winStreak: nextWinStreak,
        bestWinStreak: nextBestStreak,
        greatMovesTotal: prev.greatMovesTotal + summary.greatMovesCount,
        recommendedBotLevel: nextRec,
        botWins: nextBotWins,
        recentGames: [
          {
            id: `g-${Date.now()}`,
            date: new Date().toISOString(),
            botId: summary.bot.id,
            botName: summary.bot.name,
            result: summary.result,
            movesCount: summary.movesCount,
            mistakesCount: summary.mistakesCount,
            greatMovesCount: summary.greatMovesCount,
            xpEarned: baseXp,
          },
          ...prev.recentGames.slice(0, 14),
        ],
      };

      const res = applyBadgesAndSave(
        draft,
        baseXp,
        summary.result === 'win' ? `Wygrana z ${summary.bot.name}` : `Partia z ${summary.bot.name}`
      );
      profileRef.current = res.finalProfile;
      setProfile(res.finalProfile);

      return {
        xpEarned: res.totalXpEarned,
        unlockedBadgeIds: res.unlockedBadgeIds,
      };
    },
    [applyBadgesAndSave]
  );

  const handleCompleteLesson = useCallback(
    (
      lesson: ChessLesson,
      stars: 1 | 2 | 3,
      accuracy: number
    ): { xpEarned: number; unlockedBadgeIds: string[] } => {
      const prev = profileRef.current;
      const existing = prev.lessonProgress[lesson.id];
      const alreadyCompleted = Boolean(existing?.completed);
      const alreadyPerfect = existing?.stars === 3;

      let baseXp = alreadyCompleted ? 15 : lesson.xpReward;
      if (stars === 3 && !alreadyPerfect) {
        baseXp += lesson.perfectBonusXp;
      }

      const bestStars = Math.max(existing?.stars ?? 0, stars) as 0 | 1 | 2 | 3;
      const bestAcc = Math.max(existing?.bestAccuracy ?? 0, accuracy);

      const draft: PlayerProfile = {
        ...prev,
        xp: prev.xp + baseXp,
        lessonProgress: {
          ...prev.lessonProgress,
          [lesson.id]: {
            completed: true,
            stars: bestStars,
            bestAccuracy: bestAcc,
          },
        },
      };

      const res = applyBadgesAndSave(draft, baseXp, `Ukończono lekcję: ${lesson.title}`);
      profileRef.current = res.finalProfile;
      setProfile(res.finalProfile);

      return {
        xpEarned: res.totalXpEarned,
        unlockedBadgeIds: res.unlockedBadgeIds,
      };
    },
    [applyBadgesAndSave]
  );

  const handleStartNewGameFromHeader = () => {
    setSection('play');
    setGameResetNonce((n) => n + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-slate-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#play"
            onClick={(e) => {
              e.preventDefault();
              setSection('play');
            }}
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Królestwo Szachów
          </a>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold">
            {(
              [
                { id: 'play', label: 'Graj z Botem' },
                { id: 'lessons', label: 'Lekcje' },
                { id: 'mistakes', label: 'Błędy i Analiza' },
                { id: 'profile', label: 'Profil i Odznaki' },
              ] as { id: AppSection; label: string }[]
            ).map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleStartNewGameFromHeader}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Nowa Partia
            </button>
          </div>
        </div>

        {/* Mobile Navigation Strip (visible < md) */}
        <nav className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center justify-around gap-1 bg-white">
          {(
            [
              { id: 'play', label: 'Graj' },
              { id: 'lessons', label: 'Lekcje' },
              { id: 'mistakes', label: 'Błędy' },
              { id: 'profile', label: 'Profil' },
            ] as { id: AppSection; label: string }[]
          ).map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-blue-50 text-blue-700' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {section === 'play' && (
          <PlayArena
            profile={profile}
            selectedBotId={selectedBotId}
            onSelectBot={(id) => setSelectedBotId(id)}
            boardTheme={boardTheme}
            onChangeTheme={setBoardTheme}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onRecordMistake={handleRecordMistake}
            onGameFinished={handleGameFinished}
            onOpenMistakeAnalyzer={() => setSection('mistakes')}
            gameResetNonce={gameResetNonce}
          />
        )}

        {section === 'lessons' && (
          <LessonsView
            lessonProgress={profile.lessonProgress}
            boardTheme={boardTheme}
            soundEnabled={soundEnabled}
            onCompleteLesson={handleCompleteLesson}
          />
        )}

        {section === 'mistakes' && (
          <MistakesAnalyzerView
            mistakes={mistakes}
            boardTheme={boardTheme}
            soundEnabled={soundEnabled}
            onSaveAiExplanation={handleSaveAiExplanation}
            onMarkMastered={handleMarkMastered}
            onImportMistakes={handleImportMistakes}
            onDeleteMistake={handleDeleteMistake}
            onGoToPlay={() => setSection('play')}
          />
        )}

        {section === 'profile' && (
          <ProfileDashboardView
            profile={profile}
            onUpdateName={(name) =>
              setProfile((prev) => ({ ...prev, playerName: name }))
            }
            onPlayBot={(botId) => {
              setSelectedBotId(botId);
              setSection('play');
              setGameResetNonce((n) => n + 1);
            }}
            onOpenLessons={() => setSection('lessons')}
          />
        )}
      </main>

      {/* Gamification XP / Badge Unlocked Toast */}
      {celebration && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border-2 border-amber-300 rounded-2xl shadow-lg p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display font-bold text-slate-900 text-sm">
              {celebration.title}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{celebration.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Zamknij powiadomienie"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
