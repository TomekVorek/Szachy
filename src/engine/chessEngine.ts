import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type {
  BotProfile,
  ConsequenceLevel,
  MoveAnalysis,
  MoveClassification,
  MoveConsequence,
  RecordedMistake,
} from '../types/chess';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at row 0 down to rank 1 at row 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 6, 12, 12, 6, 6, -10],
  [-10, 0, 12, 12, 12, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [6, 12, 12, 12, 12, 12, 12, 6],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 6, 6, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstBonus(type: PieceSymbol, color: Color, row: number, col: number): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return KING_MID_PST[r][col];
  }
}

/**
 * Static board evaluation in centipawns from White's perspective (+ = White better).
 */
export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99000 : 99000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const value = PIECE_VALUES[piece.type] + getPstBonus(piece.type, piece.color, r, c);
      score += piece.color === 'w' ? value : -value;
    }
  }

  return score;
}

function scoreMoveOrder(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 60;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

interface SearchContext {
  nodes: number;
  maxNodes: number;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if (depth === 0 || chess.isGameOver() || ctx.nodes >= ctx.maxNodes) {
    const base = evaluateBoard(chess);
    // Prefer faster checkmates
    if (base > 90000) return base + depth * 50;
    if (base < -90000) return base - depth * 50;
    return base;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingWhite) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, false, ctx);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, true, ctx);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export interface EngineMoveResult {
  move: Move;
  evalWhiteCp: number;
}

export function findBestMove(
  fen: string,
  depth = 2,
  randomnessCp = 0
): EngineMoveResult | null {
  const chess = new Chess(fen);
  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  if (legalMoves.length === 0) return null;

  const isWhite = chess.turn() === 'w';
  const ctx: SearchContext = { nodes: 0, maxNodes: depth >= 3 ? 22000 : 8000 };

  const scoredMoves: { move: Move; scoreWhite: number; noisyScore: number }[] = [];

  for (const move of legalMoves) {
    chess.move(move);
    const scoreWhite = minimax(chess, Math.max(0, depth - 1), -Infinity, Infinity, !isWhite, ctx);
    chess.undo();

    const jitter = randomnessCp > 0 ? (Math.random() - 0.5) * 2 * randomnessCp : 0;
    scoredMoves.push({
      move,
      scoreWhite,
      noisyScore: scoreWhite + jitter,
    });
  }

  scoredMoves.sort((a, b) => (isWhite ? b.noisyScore - a.noisyScore : a.noisyScore - b.noisyScore));
  const chosen = scoredMoves[0];

  return {
    move: chosen.move,
    evalWhiteCp: chosen.scoreWhite,
  };
}

export function pickBotMove(fen: string, bot: BotProfile): EngineMoveResult | null {
  // For Level 1 (Pisklak), occasionally play a quirky legal move so a young beginner can win
  if (bot.level === 1 && Math.random() < 0.35) {
    const chess = new Chess(fen);
    const legal = chess.moves({ verbose: true });
    if (legal.length > 0) {
      const randomMove = legal[Math.floor(Math.random() * legal.length)];
      chess.move(randomMove);
      return { move: randomMove, evalWhiteCp: evaluateBoard(chess) };
    }
  }
  return findBestMove(fen, bot.searchDepth, bot.randomness);
}

export function classifyMoveDrop(dropCp: number, missedMate: boolean): MoveClassification {
  if (missedMate && dropCp > 500) return 'Poważny błąd';
  if (dropCp >= 380) return 'Poważny błąd';
  if (dropCp >= 180) return 'Błąd';
  if (dropCp >= 90) return 'Niedokładność';
  if (dropCp <= 25) return 'Świetny ruch';
  return 'Dobry ruch';
}

/**
 * Evaluates a move the player just made against the engine's optimal move in real time.
 */
export function analyzePlayerMove(
  fenBefore: string,
  playedMove: Move,
  playerColor: Color
): MoveAnalysis {
  const bestResult = findBestMove(fenBefore, 2, 0);

  const chessAfter = new Chess(fenBefore);
  chessAfter.move(playedMove);
  const fenAfter = chessAfter.fen();

  // Evaluate position after player's move from opponent's reply perspective (depth 1 reply check)
  const opponentBest = findBestMove(fenAfter, 1, 0);
  const evalAfterCp = opponentBest ? opponentBest.evalWhiteCp : evaluateBoard(chessAfter);

  const bestMove = bestResult ? bestResult.move : playedMove;
  const evalBeforeCp = bestResult ? bestResult.evalWhiteCp : evalAfterCp;

  const evalDropRaw =
    playerColor === 'w' ? evalBeforeCp - evalAfterCp : evalAfterCp - evalBeforeCp;
  const evalDropCp = Math.max(0, Math.round(evalDropRaw));

  const sameAsBest =
    playedMove.from === bestMove.from &&
    playedMove.to === bestMove.to &&
    playedMove.promotion === bestMove.promotion;

  const missedMate = Math.abs(evalBeforeCp) > 90000 && Math.abs(evalAfterCp) < 90000;
  const classification: MoveClassification = sameAsBest
    ? 'Świetny ruch'
    : classifyMoveDrop(evalDropCp, missedMate);

  const moveNumber = Number(fenBefore.split(' ')[5] ?? '1');

  return {
    fenBefore,
    fenAfter,
    playedSan: playedMove.san,
    playedFrom: playedMove.from,
    playedTo: playedMove.to,
    bestSan: bestMove.san,
    bestFrom: bestMove.from,
    bestTo: bestMove.to,
    evalBeforeCp,
    evalAfterCp,
    evalDropCp: sameAsBest ? 0 : evalDropCp,
    classification,
    moveNumber,
    playerColor,
  };
}

export function getAdvantagePercent(evalWhiteCp: number): number {
  if (evalWhiteCp > 90000) return 96;
  if (evalWhiteCp < -90000) return 4;
  // Smooth sigmoid-like mapping for +/- 800 cp
  const clamped = Math.max(-900, Math.min(900, evalWhiteCp));
  return Math.round(50 + 46 * Math.tanh(clamped / 380));
}

export function formatEvalDisplay(evalWhiteCp: number): string {
  if (evalWhiteCp > 90000) return 'Mat dla Białych';
  if (evalWhiteCp < -90000) return 'Mat dla Czarnych';
  const pawns = evalWhiteCp / 100;
  if (Math.abs(pawns) < 0.25) return 'Równa gra (0.0)';
  return pawns > 0 ? `Białe +${pawns.toFixed(1)}` : `Czarne +${Math.abs(pawns).toFixed(1)}`;
}

export interface MaterialSummary {
  whiteCaptured: PieceSymbol[];
  blackCaptured: PieceSymbol[];
  diffForWhite: number;
}

export function getMaterialSummary(fen: string): MaterialSummary {
  const startCounts: Record<Exclude<PieceSymbol, 'k'>, number> = {
    q: 1,
    r: 2,
    b: 2,
    n: 2,
    p: 8,
  };
  const currentWhite: Record<Exclude<PieceSymbol, 'k'>, number> = {
    q: 0,
    r: 0,
    b: 0,
    n: 0,
    p: 0,
  };
  const currentBlack: Record<Exclude<PieceSymbol, 'k'>, number> = {
    q: 0,
    r: 0,
    b: 0,
    n: 0,
    p: 0,
  };

  const chess = new Chess(fen);
  const board = chess.board();
  let whiteMat = 0;
  let blackMat = 0;

  for (const row of board) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      if (sq.color === 'w') {
        currentWhite[sq.type]++;
        whiteMat += PIECE_VALUES[sq.type];
      } else {
        currentBlack[sq.type]++;
        blackMat += PIECE_VALUES[sq.type];
      }
    }
  }

  const order: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: PieceSymbol[] = [];
  const blackCaptured: PieceSymbol[] = [];

  for (const piece of order) {
    const missingBlack = Math.max(0, startCounts[piece] - currentBlack[piece]);
    for (let i = 0; i < missingBlack; i++) whiteCaptured.push(piece);
    const missingWhite = Math.max(0, startCounts[piece] - currentWhite[piece]);
    for (let i = 0; i < missingWhite; i++) blackCaptured.push(piece);
  }

  return {
    whiteCaptured,
    blackCaptured,
    diffForWhite: Math.round((whiteMat - blackMat) / 100),
  };
}

export const PIECE_POLISH_NAMES: Record<PieceSymbol, string> = {
  p: 'Pionek',
  n: 'Skoczek',
  b: 'Goniec',
  r: 'Wieża',
  q: 'Hetman',
  k: 'Król',
};

/**
 * Scans a pasted PGN game and extracts mistakes for the chosen color.
 */
export function extractMistakesFromPgn(
  pgn: string,
  playerColor: Color = 'w',
  label = 'Analiza własnej partii'
): RecordedMistake[] {
  const loader = new Chess();
  loader.loadPgn(pgn);
  const history = loader.history({ verbose: true });

  const replay = new Chess();
  const mistakes: RecordedMistake[] = [];

  for (const move of history) {
    const fenBefore = replay.fen();
    if (move.color === playerColor) {
      const analysis = analyzePlayerMove(fenBefore, move, playerColor);
      if (
        analysis.classification === 'Błąd' ||
        analysis.classification === 'Poważny błąd' ||
        analysis.classification === 'Niedokładność'
      ) {
        mistakes.push({
          id: `pgn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
          botName: label,
          mastered: false,
        });
      }
    }
    replay.move(move);
  }

  return mistakes;
}

const CENTER_SQUARES = new Set<Square>(['d4', 'd5', 'e4', 'e5']);

/**
 * Computes educational move consequences for every legal move from a selected square.
 * Does NOT force the player's choice — shows what each square achieves and what risks it carries.
 */
export function analyzeCandidateMovesForSquare(
  fen: string,
  from: Square
): Map<Square, MoveConsequence> {
  const result = new Map<Square, MoveConsequence>();
  const chess = new Chess(fen);
  const playerColor = chess.turn();
  const legalMoves = chess.moves({ square: from, verbose: true });
  if (legalMoves.length === 0) return result;

  // Baseline evaluation before moving (depth 1 fast lookahead)
  const baselineMove = findBestMove(fen, 1, 0);
  const evalBeforeWhite = baselineMove ? baselineMove.evalWhiteCp : evaluateBoard(chess);

  // Deduplicate by destination square (keep queen promotion as primary preview)
  const byDest = new Map<Square, Move>();
  for (const m of legalMoves) {
    const existing = byDest.get(m.to);
    if (!existing || m.promotion === 'q') {
      byDest.set(m.to, m);
    }
  }

  for (const [to, move] of byDest.entries()) {
    const gameAfter = new Chess(fen);
    gameAfter.move(move);

    const isCheckmate = gameAfter.isCheckmate();
    const isCheck = gameAfter.inCheck();
    const positives: string[] = [];
    const warnings: string[] = [];

    if (isCheckmate) {
      positives.push('SZACH-MAT! Ten ruch kończy partię Twoim zwycięstwem!');
      result.set(to, {
        from,
        to,
        san: move.san,
        promotion: move.promotion,
        level: 'great',
        headline: 'Wygrana partia — Szach-Mat!',
        positives,
        warnings,
        isCheck: true,
        isCheckmate: true,
        capturedPiece: move.captured,
        evalDeltaCp: 99000,
      });
      continue;
    }

    if (move.captured) {
      positives.push(`Zbijasz figurę przeciwnika: ${PIECE_POLISH_NAMES[move.captured]}.`);
    }
    if (isCheck) {
      positives.push('Dajesz szacha — Król przeciwnika musi się bronić!');
    }
    if (move.san === 'O-O' || move.san === 'O-O-O') {
      positives.push('Bezpieczna roszada: chowasz Króla i uaktywniasz Wieżę.');
    }
    if (move.promotion) {
      positives.push('Pionek dociera na koniec planszy i zamienia się w nową figurę!');
    }
    if (CENTER_SQUARES.has(to)) {
      positives.push('Zajmujesz lub kontrolujesz ważne centrum szachownicy.');
    }
    if (
      (move.piece === 'n' || move.piece === 'b') &&
      ((playerColor === 'w' && move.from[1] === '1') ||
        (playerColor === 'b' && move.from[1] === '8'))
    ) {
      positives.push('Wyprowadzasz lekką figurę z pierwszej linii do gry.');
    }

    // Check immediate opponent captures on destination square
    const opponentMoves = gameAfter.moves({ verbose: true });
    const capturersOnDest = opponentMoves
      .filter((m) => m.to === to)
      .sort((a, b) => PIECE_VALUES[a.piece] - PIECE_VALUES[b.piece]);

    let destDanger: 'none' | 'trade' | 'losing' = 'none';
    let primaryThreat: Move | null = null;

    if (capturersOnDest.length > 0) {
      const lowestCapturer = capturersOnDest[0];
      primaryThreat = lowestCapturer;

      // Test if our moved piece has a defender on `to`
      const gameAfterCapture = new Chess(gameAfter.fen());
      gameAfterCapture.move(lowestCapturer);
      const canRecapture = gameAfterCapture
        .moves({ verbose: true })
        .some((r) => r.to === to);

      const ourVal = PIECE_VALUES[move.promotion ?? move.piece];
      const capVal = PIECE_VALUES[lowestCapturer.piece];

      if (!canRecapture) {
        destDanger = 'losing';
        warnings.push(
          `Pole ${to} nie jest bronione! ${PIECE_POLISH_NAMES[lowestCapturer.piece]} (${lowestCapturer.from}) może zbić Twoją figurę za darmo.`
        );
      } else if (capVal < ourVal - 30) {
        destDanger = 'losing';
        warnings.push(
          `Ryzykowne pole! Tańszy ${PIECE_POLISH_NAMES[lowestCapturer.piece]} (${lowestCapturer.from}) może zbić Twoją cenniejszą figurę.`
        );
      } else {
        destDanger = 'trade';
        warnings.push(
          `Pole pod atakiem (${PIECE_POLISH_NAMES[lowestCapturer.piece]} z ${lowestCapturer.from}), ale masz tam obronę — możliwa wymiana.`
        );
      }
    }

    // Depth-1 opponent best reply check to catch hanging other pieces or tactical drops
    const fenAfter = gameAfter.fen();
    const oppReplyResult = findBestMove(fenAfter, 1, 0);
    const evalAfterWhite = oppReplyResult ? oppReplyResult.evalWhiteCp : evaluateBoard(gameAfter);
    const evalDeltaRaw =
      playerColor === 'w' ? evalAfterWhite - evalBeforeWhite : evalBeforeWhite - evalAfterWhite;
    const evalDeltaCp = Math.round(evalDeltaRaw);

    let opponentReplyObj: MoveConsequence['opponentReply'] | undefined;
    if (oppReplyResult) {
      const rep = oppReplyResult.move;
      opponentReplyObj = {
        san: rep.san,
        from: rep.from,
        to: rep.to,
        isCaptureOnDest: rep.to === to,
        capturedPiece: rep.captured,
      };

      if (rep.captured && rep.to !== to && evalDeltaCp <= -150) {
        warnings.push(
          `Uwaga na inną figurę! Po tym ruchu rywal może zbić Twojego ${PIECE_POLISH_NAMES[rep.captured]}a na ${rep.to} (${rep.san}).`
        );
      }
    } else if (primaryThreat) {
      opponentReplyObj = {
        san: primaryThreat.san,
        from: primaryThreat.from,
        to: primaryThreat.to,
        isCaptureOnDest: true,
        capturedPiece: primaryThreat.captured,
      };
    }

    if (positives.length === 0) {
      positives.push('Bezpieczny ruch przygotowujący pozycję na dalszą walkę.');
    }

    let level: ConsequenceLevel = 'safe';
    let headline = 'Bezpieczny ruch';

    if (destDanger === 'losing' || evalDeltaCp <= -200) {
      level = 'danger';
      headline = 'Uwaga — duże ryzyko straty!';
    } else if (destDanger === 'trade' || evalDeltaCp <= -90) {
      level = 'caution';
      headline = destDanger === 'trade' ? 'Możliwa wymiana figur' : 'Ruch wymaga ostrożności';
    } else if (
      (move.captured && destDanger === 'none') ||
      evalDeltaCp >= 90 ||
      isCheck ||
      move.san === 'O-O' ||
      move.san === 'O-O-O'
    ) {
      level = 'great';
      headline = move.captured ? 'Korzystne bicie!' : isCheck ? 'Groźny szach!' : 'Bardzo dobry ruch!';
    }

    result.set(to, {
      from,
      to,
      san: move.san,
      promotion: move.promotion,
      level,
      headline,
      positives,
      warnings,
      opponentReply:
        level === 'danger' || level === 'caution'
          ? primaryThreat
            ? {
                san: primaryThreat.san,
                from: primaryThreat.from,
                to: primaryThreat.to,
                isCaptureOnDest: true,
                capturedPiece: primaryThreat.captured,
              }
            : opponentReplyObj
          : opponentReplyObj,
      isCheck,
      isCheckmate: false,
      capturedPiece: move.captured,
      evalDeltaCp,
    });
  }

  return result;
}
