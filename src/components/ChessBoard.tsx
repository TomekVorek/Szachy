import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { BoardThemeId, MoveConsequence } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

export interface BoardArrow {
  from: Square;
  to: Square;
  color: 'emerald' | 'amber' | 'rose' | 'sky';
}

interface ChessBoardProps {
  fen: string;
  orientation?: Color;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  theme?: BoardThemeId;
  lastMove?: { from: Square; to: Square } | null;
  arrows?: BoardArrow[];
  highlightSquares?: Square[];
  consequences?: Map<Square, MoveConsequence>;
  previewSquare?: Square | null;
  confirmMoveMode?: boolean;
  onSelectedSquareChange?: (sq: Square | null) => void;
  onPreviewSquareChange?: (sq: Square | null) => void;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean | void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const BOARD_THEMES: Record<
  BoardThemeId,
  { light: string; dark: string; coordLight: string; coordDark: string; border: string }
> = {
  meadow: {
    light: 'bg-[#F8FAEE]',
    dark: 'bg-[#6DB077]',
    coordLight: 'text-[#4D8A56]',
    coordDark: 'text-[#F8FAEE]',
    border: 'border-[#579460]',
  },
  sky: {
    light: 'bg-[#F6F9FD]',
    dark: 'bg-[#5B95D2]',
    coordLight: 'text-[#3F74AD]',
    coordDark: 'text-[#F6F9FD]',
    border: 'border-[#4980BA]',
  },
  wood: {
    light: 'bg-[#F5E6D0]',
    dark: 'bg-[#B98557]',
    coordLight: 'text-[#8C5E35]',
    coordDark: 'text-[#F5E6D0]',
    border: 'border-[#9B6B40]',
  },
};

function squareToCoords(sq: Square, orientation: Color): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation = 'w',
  interactive = true,
  allowedColor = 'w',
  theme = 'meadow',
  lastMove = null,
  arrows = [],
  highlightSquares = [],
  consequences,
  previewSquare = null,
  confirmMoveMode = false,
  onSelectedSquareChange,
  onPreviewSquareChange,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  const selectSquare = (sq: Square | null) => {
    setSelectedSquare(sq);
    onSelectedSquareChange?.(sq);
    if (!sq) {
      onPreviewSquareChange?.(null);
    }
  };

  useEffect(() => {
    setSelectedSquare(null);
    onSelectedSquareChange?.(null);
    onPreviewSquareChange?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turn = chess.turn();
  const canInteractTurn =
    interactive && (allowedColor === 'both' || allowedColor === turn) && !chess.isGameOver();

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !canInteractTurn) return new Map<Square, Move>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<Square, Move>();
    for (const m of moves) {
      map.set(m.to, m);
    }
    return map;
  }, [chess, selectedSquare, canInteractTurn]);

  const checkKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${RANKS[r]}` as Square;
        }
      }
    }
    return null;
  }, [chess, turn]);

  const tryExecuteMove = (from: Square, to: Square) => {
    if (!canInteractTurn) return;
    const legalMoves = chess.moves({ square: from, verbose: true });
    const matching = legalMoves.filter((m) => m.to === to);
    if (matching.length === 0) {
      selectSquare(null);
      return;
    }

    const needsPromotion = matching.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      setPendingPromotion({ from, to, color: turn });
      selectSquare(null);
      return;
    }

    onMove(from, to);
    selectSquare(null);
  };

  const handleSquareClick = (sq: Square) => {
    if (!canInteractTurn) return;
    const piece = chess.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        selectSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        if (confirmMoveMode && previewSquare !== sq) {
          onPreviewSquareChange?.(sq);
          return;
        }
        tryExecuteMove(selectedSquare, sq);
        return;
      }
    }

    if (piece && piece.color === turn && (allowedColor === 'both' || piece.color === allowedColor)) {
      selectSquare(sq);
      onPreviewSquareChange?.(null);
    } else {
      selectSquare(null);
    }
  };

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const palette = BOARD_THEMES[theme];

  return (
    <div className="relative w-full max-w-[540px] mx-auto select-none">
      <div
        className={`relative aspect-square w-full rounded-2xl overflow-hidden border-4 ${palette.border} shadow-md bg-white`}
        role="grid"
        aria-label="Interaktywna szachownica"
      >
        <div
          className="grid grid-cols-8 grid-rows-8 w-full h-full"
          onMouseLeave={() => {
            if (!confirmMoveMode) {
              onPreviewSquareChange?.(null);
            }
          }}
        >
          {displayRanks.map((rank, rIdx) =>
            displayFiles.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const fileReal = FILES.indexOf(file);
              const rankReal = RANKS.indexOf(rank);
              const isLight = (fileReal + rankReal) % 2 === 0;
              const piece = chess.get(sq);

              const isSelected = selectedSquare === sq;
              const isPreviewed = previewSquare === sq;
              const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
              const isLegalTarget = legalTargets.has(sq);
              const isCaptureTarget = isLegalTarget && Boolean(piece);
              const isCheckSquare = checkKingSquare === sq;
              const isHighlighted = highlightSquares.includes(sq);
              const consequence = isLegalTarget ? consequences?.get(sq) : undefined;

              let squareBg = isLight ? palette.light : palette.dark;
              if (isSelected) {
                squareBg = 'bg-amber-300';
              } else if (isPreviewed && isLegalTarget) {
                squareBg = 'bg-sky-200';
              } else if (isLastMove) {
                squareBg = isLight ? 'bg-amber-100' : 'bg-amber-400/75';
              } else if (isHighlighted) {
                squareBg = isLight ? 'bg-sky-200' : 'bg-sky-500/80';
              }

              const showRankCoord = fIdx === 0;
              const showFileCoord = rIdx === 7;
              const coordColor = isLight ? palette.coordLight : palette.coordDark;

              const isDraggable =
                canInteractTurn &&
                Boolean(piece) &&
                piece?.color === turn &&
                (allowedColor === 'both' || piece?.color === allowedColor);

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareClick(sq)}
                  onMouseEnter={() => {
                    if (isLegalTarget && !confirmMoveMode) {
                      onPreviewSquareChange?.(sq);
                    } else if (!confirmMoveMode && !isLegalTarget) {
                      onPreviewSquareChange?.(null);
                    }
                  }}
                  draggable={isDraggable}
                  onDragStart={(e) => {
                    if (!isDraggable) return;
                    setDraggedFrom(sq);
                    selectSquare(sq);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', sq);
                  }}
                  onDragOver={(e) => {
                    if (draggedFrom) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromSq = (draggedFrom || e.dataTransfer.getData('text/plain')) as Square;
                    setDraggedFrom(null);
                    if (fromSq && fromSq !== sq) {
                      tryExecuteMove(fromSq, sq);
                    }
                  }}
                  onDragEnd={() => setDraggedFrom(null)}
                  className={`relative flex items-center justify-center w-full h-full transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${squareBg}`}
                  aria-label={`Pole ${sq}${piece ? `, figura ${piece.type}` : ''}${
                    consequence ? `, ${consequence.headline}` : ''
                  }`}
                >
                  {isCheckSquare && (
                    <span
                      className="absolute inset-0 bg-radial from-rose-500/80 via-rose-500/45 to-transparent pointer-events-none"
                      aria-hidden="true"
                    />
                  )}

                  {showRankCoord && (
                    <span
                      className={`absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none ${coordColor}`}
                    >
                      {rank}
                    </span>
                  )}
                  {showFileCoord && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none ${coordColor}`}
                    >
                      {file}
                    </span>
                  )}

                  {isLegalTarget && !isCaptureTarget && (
                    consequence ? (
                      <span
                        className={`w-[38%] h-[38%] rounded-full flex items-center justify-center text-[11px] font-extrabold leading-none shadow-xs pointer-events-none z-10 ${
                          consequence.level === 'danger'
                            ? 'bg-rose-500 text-white ring-2 ring-white/80'
                            : consequence.level === 'caution'
                            ? 'bg-amber-400 text-slate-950 ring-2 ring-white/80'
                            : consequence.level === 'great'
                            ? 'bg-emerald-500 text-white ring-2 ring-white/80'
                            : 'bg-sky-600/80 text-white'
                        }`}
                        aria-hidden="true"
                      >
                        {consequence.level === 'danger'
                          ? '!'
                          : consequence.level === 'caution'
                          ? '?'
                          : consequence.level === 'great'
                          ? '★'
                          : ''}
                      </span>
                    ) : (
                      <span
                        className="w-[28%] h-[28%] rounded-full bg-slate-900/25 pointer-events-none z-10"
                        aria-hidden="true"
                      />
                    )
                  )}

                  {isCaptureTarget && (
                    <>
                      <span
                        className={`absolute inset-[6%] rounded-full border-[4px] pointer-events-none z-10 ${
                          consequence?.level === 'danger'
                            ? 'border-rose-500'
                            : consequence?.level === 'caution'
                            ? 'border-amber-400'
                            : consequence?.level === 'great'
                            ? 'border-emerald-500'
                            : 'border-slate-900/30'
                        }`}
                        aria-hidden="true"
                      />
                      {consequence && (
                        <span
                          className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-extrabold leading-none z-30 shadow-xs pointer-events-none ${
                            consequence.level === 'danger'
                              ? 'bg-rose-600 text-white'
                              : consequence.level === 'caution'
                              ? 'bg-amber-400 text-slate-950'
                              : consequence.level === 'great'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-600 text-white'
                          }`}
                          aria-hidden="true"
                        >
                          {consequence.level === 'danger'
                            ? '!'
                            : consequence.level === 'caution'
                            ? '?'
                            : consequence.level === 'great'
                            ? '★'
                            : '•'}
                        </span>
                      )}
                    </>
                  )}

                  {piece && (
                    <div className="w-[82%] h-[82%] z-20 transition-transform duration-150 ease-out hover:scale-105 active:scale-95">
                      <ChessPieceSvg type={piece.type} color={piece.color} />
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* SVG Tactical & Coaching Arrows Overlay */}
        {arrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none z-30"
            aria-hidden="true"
          >
            <defs>
              <marker id="arrow-emerald" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="#059669" />
              </marker>
              <marker id="arrow-amber" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="#D97706" />
              </marker>
              <marker id="arrow-rose" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="#E11D48" />
              </marker>
              <marker id="arrow-sky" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="#0284C7" />
              </marker>
            </defs>
            {arrows.map((arrow, idx) => {
              const start = squareToCoords(arrow.from, orientation);
              const end = squareToCoords(arrow.to, orientation);
              const dx = end.x - start.x;
              const dy = end.y - start.y;
              const len = Math.hypot(dx, dy) || 1;
              // Shorten slightly at tip so arrowhead lands cleanly inside square
              const endX = end.x - (dx / len) * 20;
              const endY = end.y - (dy / len) * 20;
              const strokeColor =
                arrow.color === 'emerald'
                  ? '#059669'
                  : arrow.color === 'amber'
                  ? '#D97706'
                  : arrow.color === 'sky'
                  ? '#0284C7'
                  : '#E11D48';

              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={start.x}
                  y1={start.y}
                  x2={endX}
                  y2={endY}
                  stroke={strokeColor}
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeOpacity="0.82"
                  markerEnd={`url(#arrow-${arrow.color})`}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker */}
        {pendingPromotion && (
          <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-[2px] z-40 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-5 max-w-xs w-full text-center">
              <h3 className="font-display text-lg font-bold text-slate-900 mb-1">
                Awans pionka!
              </h3>
              <p className="text-sm text-slate-600 mb-4">
                Wybierz nową figurę dla swojego pionka:
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove(pendingPromotion.from, pendingPromotion.to, promo);
                      setPendingPromotion(null);
                    }}
                    className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 transition-colors flex flex-col items-center gap-1"
                  >
                    <div className="w-10 h-10">
                      <ChessPieceSvg type={promo} color={pendingPromotion.color} />
                    </div>
                    <span className="text-xs font-semibold text-slate-700">
                      {promo === 'q' ? 'Hetman' : promo === 'r' ? 'Wieża' : promo === 'b' ? 'Goniec' : 'Skoczek'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
