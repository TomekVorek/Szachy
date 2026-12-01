import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('Brak klucza GEMINI_API_KEY w ustawieniach aplikacji.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('overloaded') ||
        msg.includes('high demand');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delay = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function handleGeminiError(res: Response, error: unknown) {
  console.error('Gemini API error:', error);
  const rawMessage =
    error instanceof Error ? error.message : 'Nieznany błąd podczas komunikacji z Trenerem AI.';

  let friendlyMessage = rawMessage;
  let status = 500;

  if (rawMessage.includes('GEMINI_API_KEY') || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    status = 403;
    friendlyMessage =
      'Trener AI wymaga poprawnego klucza API w ustawieniach (Settings > Secrets).';
  } else if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE') || rawMessage.includes('high demand')) {
    status = 503;
    friendlyMessage =
      'Trener AI jest chwilowo bardzo zajęty (duże obciążenie serwera). Spróbuj ponownie za chwilę!';
  } else if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    status = 429;
    friendlyMessage =
      'Przekroczono chwilowy limit zapytań do Trenera AI. Odczekaj moment i spróbuj ponownie.';
  } else {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { message?: string; code?: number } };
      if (parsed?.error?.message) {
        friendlyMessage = parsed.error.message;
        if (parsed.error.code) status = parsed.error.code;
      }
    } catch {
      // Keep rawMessage
    }
  }

  res.status(status).json({ error: friendlyMessage });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/coach/hint', async (req: Request, res: Response) => {
    try {
      const { fen, bestMoveSan, bestMoveFrom, bestMoveTo, turn, moveNumber, botName } = req.body ?? {};
      if (!fen || !bestMoveSan) {
        res.status(400).json({ error: 'Wymagane są pola fen oraz bestMoveSan.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Pozycja szachowa (FEN): ${fen}`,
            `Ruch do wykonania: ${turn === 'w' ? 'Białe' : 'Czarne'} (ruch nr ${moveNumber ?? 1})`,
            `Przeciwnik: ${botName ?? 'Bot szachowy'}`,
            `Najlepszy ruch według silnika: ${bestMoveSan} (z pola ${bestMoveFrom ?? '?'} na ${bestMoveTo ?? '?'})`,
            'Wyjaśnij dziecku w 2–3 krótkich, radosnych zdaniach po polsku, dlaczego ten ruch jest świetny (np. rozwój figury, obrona, atak, bezpieczeństwo króla). Nie używaj trudnego żargonu.',
          ].join('\n'),
          config: {
            systemInstruction:
              'Jesteś Trenerem Lwem — ciepłym, cierpliwym i bardzo przyjaznym trenerem szachów dla dziecka (7–12 lat). Odpowiadasz wyłącznie po polsku, prostym i zachęcającym językiem.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: {
                  type: Type.STRING,
                  description: 'Krótki, zachęcający tytuł podpowiedzi (maks. 6 słów).',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Proste wyjaśnienie dla dziecka w 2 zdaniach, dlaczego warto zagrać ten ruch.',
                },
                tacticTag: {
                  type: Type.STRING,
                  description: 'Krótka nazwa pomysłu szachowego (np. Kontrola centrum, Bezpieczny król, Atak na figurę).',
                },
              },
              required: ['headline', 'explanation', 'tacticTag'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error);
    }
  });

  app.post('/api/coach/analyze-mistake', async (req: Request, res: Response) => {
    try {
      const { fenBefore, playedSan, bestSan, evalDrop, classification, contextLabel } = req.body ?? {};
      if (!fenBefore || !playedSan || !bestSan) {
        res.status(400).json({ error: 'Wymagane są pola fenBefore, playedSan oraz bestSan.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Pozycja przed ruchem (FEN): ${fenBefore}`,
            `Ruch zagrany przez ucznia: ${playedSan}`,
            `Optymalny ruch w tej pozycji: ${bestSan}`,
            `Ocena pomyłki: ${classification ?? 'Błąd'} (strata ok. ${Math.round((evalDrop ?? 150) / 100 * 10) / 10} piona)`,
            `Kontekst: ${contextLabel ?? 'Partia treningowa'}`,
            'Przeanalizuj ten konkretny błąd dla dziecka po polsku. Wyjaśnij spokojnie, co poszło nie tak po zagraniu ucznia, dlaczego ruch optymalny był lepszy i podaj jedną krótką złotą zasadę szachową do zapamiętania.',
          ].join('\n'),
          config: {
            systemInstruction:
              'Jesteś Trenerem Lwem — osobistym nauczycielem szachów dla dziecka. Nigdy nie krytykujesz ostro; tłumaczysz błędy ciepło, konkretnie i zrozumiale po polsku.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description: 'Jednozdaniowe podsumowanie sytuacji.',
                },
                whyMistake: {
                  type: Type.STRING,
                  description: 'Proste wyjaśnienie, co grozi lub co zostało stracone po zagranym ruchu.',
                },
                whyBest: {
                  type: Type.STRING,
                  description: 'Proste wyjaśnienie, dlaczego ruch optymalny chroni figury lub daje przewagę.',
                },
                goldenRule: {
                  type: Type.STRING,
                  description: 'Krótka złota zasada szachowa do zapamiętania na przyszłość.',
                },
              },
              required: ['summary', 'whyMistake', 'whyBest', 'goldenRule'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error);
    }
  });

  app.post('/api/coach/review-game', async (req: Request, res: Response) => {
    try {
      const { pgn, resultText, botName, mistakeCount, greatMovesCount } = req.body ?? {};
      if (!pgn) {
        res.status(400).json({ error: 'Wymagany jest zapis partii PGN.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Przeciwnik: ${botName ?? 'Bot'}`,
            `Wynik partii: ${resultText ?? 'Zakończona'}`,
            `Liczba świetnych ruchów: ${greatMovesCount ?? 0}, liczba błędów: ${mistakeCount ?? 0}`,
            `Zapis ruchów (PGN): ${pgn}`,
            'Podsumuj tę partię dla młodego szachisty po polsku: pochwal za konkretne dobre rzeczy i wskaż jedną przyjazną wskazówkę na kolejną grę.',
          ].join('\n'),
          config: {
            systemInstruction:
              'Jesteś Trenerem Lwem. Piszesz radosne, motywujące podsumowanie partii szachowej dla dziecka po polsku.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                praise: {
                  type: Type.STRING,
                  description: 'Pochwała i ocena postawy w partii (2 zdania).',
                },
                nextFocus: {
                  type: Type.STRING,
                  description: 'Jedna konkretna, łatwa do zapamiętania rzecz do poćwiczenia w następnej grze.',
                },
              },
              required: ['praise', 'nextFocus'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Królestwo Szachów server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
