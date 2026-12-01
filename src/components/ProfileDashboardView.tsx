import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Crown,
  Edit3,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { BADGES, BOTS, COACH_AVATAR_URL, getRankInfo } from '../data/botsAndBadges';
import { CHESS_LESSONS } from '../data/lessons';
import type { BadgeDefinition, PlayerProfile } from '../types/chess';
import { SafeAvatar } from './SafeAvatar';

interface ProfileDashboardViewProps {
  profile: PlayerProfile;
  onUpdateName: (name: string) => void;
  onPlayBot: (botId: string) => void;
  onOpenLessons: () => void;
}

function renderBadgeIcon(name: BadgeDefinition['iconName'], unlocked: boolean) {
  const cls = `w-6 h-6 ${unlocked ? '' : 'text-slate-400'}`;
  switch (name) {
    case 'trophy':
      return <Trophy className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    case 'star':
      return <Star className={cls} />;
    case 'target':
      return <Target className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'book':
      return <BookOpen className={cls} />;
    case 'compass':
      return <Compass className={cls} />;
  }
}

export const ProfileDashboardView: React.FC<ProfileDashboardViewProps> = ({
  profile,
  onUpdateName,
  onPlayBot,
  onOpenLessons,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.playerName);
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'Zwycięstwa' | 'Lekcje' | 'Taktyka'>('all');

  const rank = getRankInfo(profile.xp);
  const xpIntoLevel = profile.xp - rank.minXp;
  const xpSpan = Math.max(1, rank.nextXp - rank.minXp);
  const xpPercent = Math.min(100, Math.round((xpIntoLevel / xpSpan) * 100));

  const completedLessons = Object.values(profile.lessonProgress).filter((l) => l.completed).length;
  const totalStars = Object.values(profile.lessonProgress).reduce((acc, l) => acc + l.stars, 0);

  const recommendedBot =
    BOTS.find((b) => b.level === profile.recommendedBotLevel) ?? BOTS[0];

  const filteredBadges =
    badgeFilter === 'all' ? BADGES : BADGES.filter((b) => b.category === badgeFilter);

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (cleaned) {
      onUpdateName(cleaned);
    }
    setEditingName(false);
  };

  return (
    <div className="space-y-8">
      {/* Hero Profile & XP Level Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5">
            <SafeAvatar
              src={COACH_AVATAR_URL}
              alt="Trener Lew i profil gracza"
              fallbackLabel={profile.playerName}
              className="w-20 h-20 rounded-2xl border border-slate-200"
            />
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {editingName ? (
                  <form onSubmit={saveName} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={28}
                      autoFocus
                      className="px-3 py-1.5 rounded-xl border border-blue-400 text-base font-display font-bold text-slate-900 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                    >
                      Zapisz
                    </button>
                  </form>
                ) : (
                  <>
                    <h1 className="font-display text-2xl font-bold text-slate-900 truncate">
                      {profile.playerName}
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(profile.playerName);
                        setEditingName(true);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                      aria-label="Zmień imię gracza"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 tabular-nums">
                <span className="font-semibold text-blue-700">
                  Poziom {rank.level}: {rank.title}
                </span>
                <span className="text-slate-300">·</span>
                <span>Szacowany ranking: {profile.estimatedElo} ELO</span>
                <span className="text-slate-300">·</span>
                <span>Odznaki: {profile.unlockedBadges.length}/{BADGES.length}</span>
              </div>

              {/* XP Progress Bar */}
              <div className="pt-1 space-y-1.5 max-w-md">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 tabular-nums">
                  <span>{profile.xp} XP</span>
                  <span>Następny poziom: {rank.nextXp} XP</span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 rounded-full transition-all duration-300"
                    style={{ width: `${xpPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Adaptive Difficulty Recommendation */}
          <div className="lg:col-span-5 rounded-2xl bg-sky-50 border border-sky-200 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <SafeAvatar
                src={recommendedBot.avatarUrl}
                alt={recommendedBot.name}
                fallbackLabel={recommendedBot.name}
                className="w-14 h-14 rounded-xl border border-sky-200"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-blue-700">
                  Dopasowany rywal na teraz
                </div>
                <div className="font-display font-bold text-slate-900 truncate">
                  {recommendedBot.name}
                </div>
                <div className="text-xs text-slate-600">
                  {recommendedBot.title} · +{recommendedBot.xpRewardWin} XP
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onPlayBot(recommendedBot.id)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Zagraj
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Zdobyte doświadczenie</div>
          <div className="font-display text-3xl font-bold text-amber-600 mt-1 tabular-nums">
            {profile.xp} XP
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Najlepsza seria wygranych: {profile.bestWinStreak}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Wygrane partie</div>
          <div className="font-display text-3xl font-bold text-slate-900 mt-1 tabular-nums">
            {profile.gamesWon} / {profile.gamesPlayed}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Remisy: {profile.gamesDrawn}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Ukończone lekcje</div>
          <div className="font-display text-3xl font-bold text-emerald-600 mt-1 tabular-nums">
            {completedLessons} / {CHESS_LESSONS.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Zdobyte gwiazdki: {totalStars} / {CHESS_LESSONS.length * 3}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Naprawione błędy</div>
          <div className="font-display text-3xl font-bold text-blue-600 mt-1 tabular-nums">
            {profile.mistakesFixedTotal}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Świetne ruchy: {profile.greatMovesTotal}
          </div>
        </div>
      </section>

      {/* Badges & Milestones Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              Odznaki i Kamienie Milowe
            </h2>
            <p className="text-sm text-slate-600">
              Zdobywaj odznaki za pierwsze zwycięstwo, perfekcyjne lekcje i mistrzowską taktykę.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(['all', 'Zwycięstwa', 'Lekcje', 'Taktyka'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setBadgeFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  badgeFilter === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'Wszystkie' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBadges.map((badge) => {
            const unlocked = profile.unlockedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-5 flex items-start gap-4 transition-all ${
                  unlocked
                    ? 'bg-white border-amber-300 shadow-xs'
                    : 'bg-slate-50/80 border-slate-200 opacity-80'
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                    unlocked ? badge.colorClass : 'bg-slate-100 border-slate-200 text-slate-400'
                  }`}
                >
                  {unlocked ? renderBadgeIcon(badge.iconName, true) : <Lock className="w-5 h-5" />}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-slate-900 truncate">
                      {badge.title}
                    </h3>
                  </div>
                  <div className="text-xs text-slate-500">
                    {badge.englishTag} · {badge.category} · +{badge.xpBonus} XP
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-0.5">
                    {badge.description}
                  </p>
                  <div className="pt-1 text-xs font-semibold">
                    {unlocked ? (
                      <span className="text-emerald-700">Odblokowano!</span>
                    ) : (
                      <span className="text-slate-400">Do zdobycia</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Skill Levels & Bot Arena */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Poziomy Trudności i Rywale
            </h2>
            <p className="text-sm text-slate-600">
              Zacznij od Pisklaka Franka i pokonuj kolejnych przeciwników, aby rosnąć w rankingu.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLessons}
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Przejdź do lekcji dla początkujących
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BOTS.map((bot) => {
            const wins = profile.botWins[bot.id] ?? 0;
            return (
              <div
                key={bot.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <SafeAvatar
                    src={bot.avatarUrl}
                    alt={bot.name}
                    fallbackLabel={bot.name}
                    className="w-14 h-14 rounded-xl border border-slate-200"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-slate-900 truncate">
                      {bot.name}
                    </h3>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {bot.title} · {bot.elo} ELO
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed flex-1">
                  {bot.description}
                </p>
                <div className="text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span>Twoje wygrane: {wins}</span>
                  <span className="font-semibold text-amber-700">+{bot.xpRewardWin} XP</span>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayBot(bot.id)}
                  className="w-full py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                >
                  Wyzwij na partię
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Games Table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Ostatnie Rozegrane Partie
        </h2>
        {profile.recentGames.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nie rozegrałeś jeszcze żadnej partii z botem. Kliknij „Nowa Partia” w górnym pasku, aby zacząć!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Przeciwnik</th>
                  <th className="py-2.5 pr-4 font-semibold">Wynik</th>
                  <th className="py-2.5 pr-4 font-semibold">Ruchy</th>
                  <th className="py-2.5 pr-4 font-semibold">Świetne ruchy</th>
                  <th className="py-2.5 pr-4 font-semibold">Błędy</th>
                  <th className="py-2.5 font-semibold text-right">Zdobyte XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile.recentGames.map((g) => (
                  <tr key={g.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{g.botName}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={
                          g.result === 'win'
                            ? 'text-emerald-700 font-semibold'
                            : g.result === 'loss'
                            ? 'text-rose-700 font-semibold'
                            : 'text-slate-600 font-semibold'
                        }
                      >
                        {g.result === 'win'
                          ? 'Wygrana'
                          : g.result === 'loss'
                          ? 'Przegrana'
                          : 'Remis'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{g.movesCount}</td>
                    <td className="py-3 pr-4 text-emerald-700">{g.greatMovesCount}</td>
                    <td className="py-3 pr-4 text-rose-700">{g.mistakesCount}</td>
                    <td className="py-3 text-right font-semibold text-amber-700">
                      +{g.xpEarned} XP
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
