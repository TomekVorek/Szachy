import type { BadgeDefinition, BotProfile, PlayerProfile } from '../types/chess';

export const COACH_AVATAR_URL = '/src/assets/images/coach_leo_avatar_1796153604317.jpg';

export const BOTS: BotProfile[] = [
  {
    id: 'pisklak',
    level: 1,
    name: 'Pisklak Franek',
    title: 'Poziom 1 · Początkujący',
    elo: 450,
    description: 'Bardzo przyjazny przeciwnik do pierwszych partii. Czasem zostawia figury bez obrony, żebyś mógł ćwiczyć bicie.',
    greeting: 'Cześć! Dopiero uczę się grać w szachy. Zagrajmy razem i sprawdźmy, co potrafisz!',
    winQuote: 'Hura! Udało mi się wygrać, ale grałeś naprawdę dzielnie!',
    loseQuote: 'Świetna partia! Masz bystre oko do szachów!',
    avatarUrl: '/src/assets/images/bot_pisklak_avatar_1796153603660.jpg',
    searchDepth: 1,
    randomness: 180,
    xpRewardWin: 60,
    xpRewardPlay: 20,
    accentHex: '#10B981',
  },
  {
    id: 'lisek',
    level: 2,
    name: 'Lisek Kuba',
    title: 'Poziom 2 · Odkrywca',
    elo: 750,
    description: 'Szybko zauważa niebronione pionki i lubi atakować. Idealny trening uważności przed większymi wyzwaniami.',
    greeting: 'Hej! Uważaj na swoje figurki, bo bardzo lubię sprytne pułapki!',
    winQuote: 'Sprytny lisek tym razem górą! Zobaczmy z Trenerem Lwem, gdzie ukrył się błąd.',
    loseQuote: 'Brawo! Przejrzałeś wszystkie moje sztuczki!',
    avatarUrl: '/src/assets/images/bot_lisek_avatar_1796153604164.jpg',
    searchDepth: 2,
    randomness: 85,
    xpRewardWin: 100,
    xpRewardPlay: 25,
    accentHex: '#F59E0B',
  },
  {
    id: 'sowa',
    level: 3,
    name: 'Sowa Zosia',
    title: 'Poziom 3 · Taktyk',
    elo: 1050,
    description: 'Spokojna i dokładna. Pilnuje centrum szachownicy, robi roszadę i karze za pośpieszne ruchy.',
    greeting: 'Dobry wieczór, młody szachisto. Pomyśl dwa razy przed każdym ruchem!',
    winQuote: 'Cierpliwość to klucz do mądrości. Chcesz przeanalizować tę partię?',
    loseQuote: 'Imponujące! Twoja taktyka była dziś bezbłędna.',
    avatarUrl: '/src/assets/images/bot_sowa_avatar_1796153604273.jpg',
    searchDepth: 3,
    randomness: 25,
    xpRewardWin: 150,
    xpRewardPlay: 30,
    accentHex: '#6366F1',
  },
  {
    id: 'smok',
    level: 4,
    name: 'Smok Ignacy',
    title: 'Poziom 4 · Mistrz',
    elo: 1350,
    description: 'Najgroźniejszy obrońca Królestwa Szachów. Szuka kombinacji na 3–4 ruchy naprzód.',
    greeting: 'Kto odważył się wyzwać Królewskiego Smoka? Pokaż swoją najlepszą strategię!',
    winQuote: 'Ognista obrona zadziałała! Ale z każdym ruchem jesteś coraz bliżej pokonania mnie.',
    loseQuote: 'Niesamowite! Pokonałeś samego Smoka Ignacego! Jesteś prawdziwym mistrzem!',
    avatarUrl: '/src/assets/images/bot_smok_avatar_1796153604818.jpg',
    searchDepth: 3,
    randomness: 5,
    xpRewardWin: 220,
    xpRewardPlay: 40,
    accentHex: '#EC4899',
  },
];

export interface RankTier {
  level: number;
  title: string;
  minXp: number;
  nextXp: number;
}

const RANK_TIERS: { title: string; minXp: number }[] = [
  { title: 'Mały Giermek', minXp: 0 },
  { title: 'Odważny Pionek', minXp: 150 },
  { title: 'Błyskotliwy Skoczek', minXp: 400 },
  { title: 'Królewski Goniec', minXp: 750 },
  { title: 'Złota Wieża', minXp: 1200 },
  { title: 'Młody Mistrz', minXp: 1800 },
  { title: 'Arcymistrz Junior', minXp: 2600 },
];

export function getRankInfo(xp: number): RankTier {
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (xp >= RANK_TIERS[i].minXp) {
      idx = i;
    }
  }
  const current = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1];
  return {
    level: idx + 1,
    title: current.title,
    minXp: current.minXp,
    nextXp: next ? next.minXp : current.minXp + 1000,
  };
}

export const BADGES: BadgeDefinition[] = [
  {
    id: 'first_win',
    title: 'Pierwsze Zwycięstwo',
    englishTag: 'First Win',
    description: 'Wygraj swoją pierwszą partię z dowolnym botem w Królestwie Szachów.',
    category: 'Zwycięstwa',
    xpBonus: 50,
    iconName: 'trophy',
    colorClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    id: 'perfect_lesson',
    title: 'Perfekcyjna Lekcja',
    englishTag: 'Perfect Lesson Score',
    description: 'Ukończ dowolną interaktywną lekcję na 3/3 gwiazdki bez żadnego błędu.',
    category: 'Lekcje',
    xpBonus: 50,
    iconName: 'star',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'tactical_master',
    title: 'Mistrz Taktyki',
    englishTag: 'Tactical Master',
    description: 'Wykonaj 10 świetnych ruchów w partiach lub opanuj wszystkie lekcje taktyczne.',
    category: 'Taktyka',
    xpBonus: 80,
    iconName: 'sparkles',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    id: 'lesson_explorer',
    title: 'Pilny Uczeń',
    englishTag: 'Lesson Explorer',
    description: 'Ukończ co najmniej 3 interaktywne lekcje dla początkujących.',
    category: 'Lekcje',
    xpBonus: 40,
    iconName: 'book',
    colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    id: 'academy_graduate',
    title: 'Absolwent Akademii',
    englishTag: 'Academy Graduate',
    description: 'Ukończ wszystkie 8 lekcji podstaw i taktyki szachowej.',
    category: 'Lekcje',
    xpBonus: 120,
    iconName: 'crown',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  {
    id: 'mistake_fixer',
    title: 'Łowca Błędów',
    englishTag: 'Mistake Hunter',
    description: 'Przeanalizuj i napraw na szachownicy swój historyczny błąd.',
    category: 'Taktyka',
    xpBonus: 45,
    iconName: 'target',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    id: 'fox_challenger',
    title: 'Pogromca Liska',
    englishTag: 'Fox Tamer',
    description: 'Pokonaj sprytnego Liska Kubę na Poziomie 2.',
    category: 'Zwycięstwa',
    xpBonus: 60,
    iconName: 'compass',
    colorClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  {
    id: 'owl_challenger',
    title: 'Mądrzejszy od Sowy',
    englishTag: 'Owl Scholar',
    description: 'Wygraj partię z Sową Zosią na Poziomie 3.',
    category: 'Zwycięstwa',
    xpBonus: 90,
    iconName: 'shield',
    colorClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    id: 'dragon_knight',
    title: 'Smoczy Rycerz',
    englishTag: 'Dragon Knight',
    description: 'Pokonaj Smoka Ignacego na najwyższym Poziomie 4.',
    category: 'Zwycięstwa',
    xpBonus: 150,
    iconName: 'flame',
    colorClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
];

export const DEFAULT_PROFILE: PlayerProfile = {
  playerName: 'Młody Szachista',
  xp: 0,
  estimatedElo: 400,
  gamesPlayed: 0,
  gamesWon: 0,
  gamesDrawn: 0,
  winStreak: 0,
  bestWinStreak: 0,
  greatMovesTotal: 0,
  mistakesFixedTotal: 0,
  recommendedBotLevel: 1,
  unlockedBadges: [],
  lessonProgress: {},
  botWins: {},
  recentGames: [],
};

export function evaluateNewBadges(profile: PlayerProfile): string[] {
  const newlyUnlocked: string[] = [];
  const has = (id: string) => profile.unlockedBadges.includes(id);

  const completedLessons = Object.values(profile.lessonProgress).filter((l) => l.completed);
  const perfectLessons = Object.values(profile.lessonProgress).filter((l) => l.stars === 3);

  if (!has('first_win') && profile.gamesWon >= 1) {
    newlyUnlocked.push('first_win');
  }
  if (!has('perfect_lesson') && perfectLessons.length >= 1) {
    newlyUnlocked.push('perfect_lesson');
  }
  if (
    !has('tactical_master') &&
    (profile.greatMovesTotal >= 10 ||
      (profile.lessonProgress['mate-in-1']?.completed && profile.lessonProgress['double-attack']?.completed))
  ) {
    newlyUnlocked.push('tactical_master');
  }
  if (!has('lesson_explorer') && completedLessons.length >= 3) {
    newlyUnlocked.push('lesson_explorer');
  }
  if (!has('academy_graduate') && completedLessons.length >= 8) {
    newlyUnlocked.push('academy_graduate');
  }
  if (!has('mistake_fixer') && profile.mistakesFixedTotal >= 1) {
    newlyUnlocked.push('mistake_fixer');
  }
  if (!has('fox_challenger') && (profile.botWins['lisek'] ?? 0) >= 1) {
    newlyUnlocked.push('fox_challenger');
  }
  if (!has('owl_challenger') && (profile.botWins['sowa'] ?? 0) >= 1) {
    newlyUnlocked.push('owl_challenger');
  }
  if (!has('dragon_knight') && (profile.botWins['smok'] ?? 0) >= 1) {
    newlyUnlocked.push('dragon_knight');
  }

  return newlyUnlocked;
}
