import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  Alert,
  Linking,
  Animated,
  Platform,
  Modal,
  PanResponder,
  Share,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';

const createEmptyGrid = () => Array.from({ length: 9 }, () => Array(9).fill(0));
const cloneGrid = (grid) => grid.map((row) => [...row]);

const DIFFICULTY_CONFIG = {
  easy: { key: 'easy', label: '🟢 Facile', clues: 44 },
  medium: { key: 'medium', label: '🟡 Medio', clues: 34 },
  hard: { key: 'hard', label: '🔴 Difficile', clues: 26 },
};

const DEFAULT_GRID_CORNERS = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 100, y: 0 },
  bottomRight: { x: 100, y: 100 },
  bottomLeft: { x: 0, y: 100 },
};

const OVERLAY_BOX_SIZE = 252;
const APK_DOWNLOAD_URL =
  'https://expo.dev/artifacts/eas/Uo1QKZ29oG7IPRIVVlre5g1gjxz4ajP4CQpQefLOXX0.apk';

const APK_INSTALL_STEPS = [
  {
    step: '1',
    title: 'Scarica il file .apk sul telefono Android',
    detail:
      'Apri il link ufficiale dell’artefatto EAS direttamente dal browser del tuo dispositivo Android (Chrome, Firefox, ecc.) e attendi il completamento del download.',
  },
  {
    step: '2',
    title: 'Consenti l’installazione da browser/file',
    detail:
      'Se Android mostra un avviso di sicurezza, tocca "Impostazioni" e abilita "Consenti da questa fonte" per il browser o per l’app Archivio/Download, poi torna indietro.',
  },
  {
    step: '3',
    title: 'Avvia l’installazione e concedi i permessi',
    detail:
      'Apri il file .apk scaricato, premi "Installa" e, al primo avvio, consenti fotocamera e galleria per fotografare le griglie Sudoku.',
  },
  {
    step: '4',
    title: 'Controlla la connessione al server AI',
    detail:
      'L’app usa il server remoto configurato per l’analisi delle immagini e la sincronizzazione dello storico: assicurati di avere una connessione dati o Wi-Fi attiva.',
  },
];

// Lezioni per principianti che partono da zero
const BEGINNER_LESSONS = [
  {
    id: 'lesson-1',
    badge: 'Lezione 1 • Zero assoluto',
    title: 'Cos’è il Sudoku e qual è l’obiettivo?',
    summary:
      'Non serve fare calcoli o somme: il Sudoku è un gioco di pura logica in cui devi completare una griglia 9x9 con i numeri da 1 a 9.',
    points: [
      'La griglia è formata da 81 caselle divise in 9 righe orizzontali e 9 colonne verticali.',
      'Alcuni numeri sono già stampati all’inizio (gli "indizi"): non vanno mai modificati.',
      'Ogni casella vuota va riempita con un solo numero da 1 a 9 senza mai ripetere lo stesso numero nella stessa riga o colonna.',
      'Non serve la matematica: i numeri da 1 a 9 sono solo simboli distinti.',
    ],
    exampleTitle: 'Esempio pratico: controlla la prima riga',
    exampleGrid: [
      [5, 3, 0, 0, 7, 0, 0, 0, 0],
      [6, 0, 0, 1, 9, 5, 0, 0, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [8, 0, 0, 0, 6, 0, 0, 0, 3],
      [4, 0, 0, 8, 0, 3, 0, 0, 1],
      [7, 0, 0, 0, 2, 0, 0, 0, 6],
      [0, 6, 0, 0, 0, 0, 2, 8, 0],
      [0, 0, 0, 4, 1, 9, 0, 0, 5],
      [0, 0, 0, 0, 8, 0, 0, 7, 9],
    ],
    exampleHighlight: { row: 0, col: 2, value: 4 },
    exampleExplanation:
      'Nella riga 1 ci sono già 5, 3 e 7. Se osservi anche la colonna 3 (dove compaiono già 8 e 6) e il blocco in alto a sinistra (dove ci sono 5, 3, 6, 9, 8), l’unico numero che resta libero e valido è 4.',
  },
  {
    id: 'lesson-2',
    badge: 'Lezione 2 • Regola d’oro',
    title: 'Righe, colonne e blocchi 3x3: la regola dei 9',
    summary:
      'Il segreto del Sudoku è che ogni numero da 1 a 9 deve comparire UNA sola volta in ciascuna delle 3 aree: riga, colonna e riquadro 3x3.',
    points: [
      'La griglia è suddivisa da linee più spesse in 9 riquadri più piccoli da 3x3 celle (detti "blocchi" o "box").',
      'Prima di scrivere un numero in una cella vuota, guarda: 1) la sua riga, 2) la sua colonna, 3) il suo blocco 3x3.',
      'Se quel numero è già presente in una di queste tre zone, non puoi metterlo lì.',
    ],
    exampleTitle: 'Esempio pratico: guarda il blocco in alto a sinistra',
    exampleGrid: [
      [5, 3, 0, 0, 7, 0, 0, 0, 0],
      [6, 0, 0, 1, 9, 5, 0, 0, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [8, 0, 0, 0, 6, 0, 0, 0, 3],
      [4, 0, 0, 8, 0, 3, 0, 0, 1],
      [7, 0, 0, 0, 2, 0, 0, 0, 6],
      [0, 6, 0, 0, 0, 0, 2, 8, 0],
      [0, 0, 0, 4, 1, 9, 0, 0, 5],
      [0, 0, 0, 0, 8, 0, 0, 7, 9],
    ],
    exampleHighlight: { row: 1, col: 1, value: 2 },
    exampleExplanation:
      'Nel blocco 3x3 in alto a sinistra mancano 1, 2, 4 e 7. Nella cella centrale (Riga 2, Colonna 2) non possono stare 1 (è già nella riga 2), né 4 o 7 (già presenti nel blocco o nella riga 1): il numero adatto in quello schema è 2.',
  },
  {
    id: 'lesson-3',
    badge: 'Lezione 3 • Metodo facile',
    title: 'Come trovare subito i primi numeri senza tirare a indovinare',
    summary:
      'Non andare a caso: inizia sempre dalle zone quasi complete o cerca un numero che compare già in più righe/colonne.',
    points: [
      'Cerca le righe, colonne o blocchi che hanno già 6, 7 o 8 numeri inseriti: lì restano pochissime caselle libere.',
      'Usa l’eliminazione: se in un blocco 3x3 devi piazzare il numero 7 e due righe del blocco contengono già un 7, il 7 può andare solo nella terza riga del blocco.',
      'Mai "provare a caso" sperando che vada bene: se una cella ha troppi dubbi, passa oltre e torna dopo.',
    ],
    exampleTitle: 'Esempio pratico: cerca il numero mancante quasi ovvio',
    exampleGrid: [
      [5, 3, 4, 6, 7, 8, 9, 1, 2],
      [6, 7, 2, 1, 9, 5, 3, 4, 8],
      [1, 9, 8, 3, 4, 2, 5, 6, 7],
      [8, 5, 9, 7, 6, 1, 4, 2, 3],
      [4, 2, 6, 8, 5, 3, 7, 9, 1],
      [7, 1, 3, 9, 2, 4, 8, 5, 6],
      [9, 6, 1, 5, 3, 7, 2, 8, 4],
      [2, 8, 7, 4, 1, 9, 6, 3, 5],
      [3, 4, 5, 2, 8, 6, 1, 7, 0],
    ],
    exampleHighlight: { row: 8, col: 8, value: 9 },
    exampleExplanation:
      'In basso a destra (Riga 9, Colonna 9) manca un solo numero: controllando i numeri da 1 a 8, l’unico che non compare è il 9.',
  },
  {
    id: 'lesson-4',
    badge: 'Lezione 4 • Trucco dell’app',
    title: 'Come usare questa app per imparare passo passo',
    summary:
      'Puoi esercitarti su schemi casuali oppure fotografare un Sudoku su carta o schermo e farti guidare.',
    points: [
      'Genera un "Sudoku Random" partendo da Facile (più numeri già presenti, ideale per iniziare).',
      'Tocca una cella vuota e usa il tastierino numerico per inserire un numero; l’app ti mostra subito se è giusto (verde) o sbagliato (rosso).',
      'Se ti blocchi, usa "Verifica Mossa Corretta" e gli hint progressivi (1. Blocco → 2. Cella → 3. Valore & Logica), oppure ascolta la spiegazione vocale.',
    ],
    exampleTitle: 'Esempio pratico: il tuo primo passo guidato',
    exampleGrid: [
      [5, 3, 0, 0, 7, 0, 0, 0, 0],
      [6, 0, 0, 1, 9, 5, 0, 0, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [8, 0, 0, 0, 6, 0, 0, 0, 3],
      [4, 0, 0, 8, 0, 3, 0, 0, 1],
      [7, 0, 0, 0, 2, 0, 0, 0, 6],
      [0, 6, 0, 0, 0, 0, 2, 8, 0],
      [0, 0, 0, 4, 1, 9, 0, 0, 5],
      [0, 0, 0, 0, 8, 0, 0, 7, 9],
    ],
    exampleHighlight: { row: 0, col: 2, value: 4 },
    exampleExplanation:
      'Premi "Prova questo schema in Gioca" qui sotto per caricare una partita di esempio e provare subito a inserire numeri e chiedere un suggerimento.',
  },
];

// Catena di fallback richiesta: Gemini 3.5 -> 3.6 -> 3.8
const MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
];
const MODEL_TIMEOUT_MS = 12000;
const LOCAL_HISTORY_STORAGE_KEY = 'ai_sudoku_vision_permanent_history_v2';
const IDB_DB_NAME = 'ai_sudoku_vision_db';
const IDB_STORE_NAME = 'history_store';

// URL server opzionale per APK/Expo Go (sul web usa automaticamente window.location.origin)
const REMOTE_SERVER_URL = 'https://ai-sudoku-vision-app.vercel.app';

function getServerBaseUrl() {
  const configuredUrl = REMOTE_SERVER_URL.trim().replace(/\/+$/, '');
  if (configuredUrl) {
    return configuredUrl;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

async function fetchWithTimeout(url, options, timeoutMs = MODEL_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonLoose(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (_) {
      return null;
    }
  }
}

function normalize9x9Grid(candidate) {
  if (!Array.isArray(candidate) || candidate.length !== 9) return null;
  const grid = [];
  for (let r = 0; r < 9; r++) {
    const row = candidate[r];
    if (!Array.isArray(row) || row.length !== 9) return null;
    const normRow = [];
    for (let c = 0; c < 9; c++) {
      const n = Number(row[c]);
      if (!Number.isInteger(n) || n < 0 || n > 9) return null;
      normRow.push(n);
    }
    grid.push(normRow);
  }
  return grid;
}

function normalizeGridCorners(rawCorners, rawBox) {
  const clamp = (val, fallback) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(100, num));
  };

  if (
    rawCorners &&
    rawCorners.topLeft &&
    rawCorners.topRight &&
    rawCorners.bottomRight &&
    rawCorners.bottomLeft
  ) {
    const tl = {
      x: clamp(rawCorners.topLeft.x, 0),
      y: clamp(rawCorners.topLeft.y, 0),
    };
    const tr = {
      x: clamp(rawCorners.topRight.x, 100),
      y: clamp(rawCorners.topRight.y, 0),
    };
    const br = {
      x: clamp(rawCorners.bottomRight.x, 100),
      y: clamp(rawCorners.bottomRight.y, 100),
    };
    const bl = {
      x: clamp(rawCorners.bottomLeft.x, 0),
      y: clamp(rawCorners.bottomLeft.y, 100),
    };

    const widthTop = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const heightLeft = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    if (widthTop >= 20 && heightLeft >= 20) {
      return { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl };
    }
  }

  if (rawBox && typeof rawBox === 'object') {
    const left = clamp(rawBox.left ?? rawBox.x, 0);
    const top = clamp(rawBox.top ?? rawBox.y, 0);
    const width = clamp(rawBox.width, 100 - left);
    const height = clamp(rawBox.height, 100 - top);
    if (width >= 20 && height >= 20) {
      return {
        topLeft: { x: left, y: top },
        topRight: { x: Math.min(100, left + width), y: top },
        bottomRight: { x: Math.min(100, left + width), y: Math.min(100, top + height) },
        bottomLeft: { x: left, y: Math.min(100, top + height) },
      };
    }
  }

  return {
    topLeft: { ...DEFAULT_GRID_CORNERS.topLeft },
    topRight: { ...DEFAULT_GRID_CORNERS.topRight },
    bottomRight: { ...DEFAULT_GRID_CORNERS.bottomRight },
    bottomLeft: { ...DEFAULT_GRID_CORNERS.bottomLeft },
  };
}

// Interpolazione bilineare sul quadrilatero (u, v in [0, 1]) per adattare l'overlay anche a foto storte/inclinate
function interpolateQuadPoint(corners, u, v) {
  const { topLeft, topRight, bottomRight, bottomLeft } = corners || DEFAULT_GRID_CORNERS;
  const x =
    (1 - u) * (1 - v) * topLeft.x +
    u * (1 - v) * topRight.x +
    u * v * bottomRight.x +
    (1 - u) * v * bottomLeft.x;
  const y =
    (1 - u) * (1 - v) * topLeft.y +
    u * (1 - v) * topRight.y +
    u * v * bottomRight.y +
    (1 - u) * v * bottomLeft.y;
  return { x, y };
}

function getValidCandidates(grid, r, c) {
  if (grid[r][c] !== 0) return [];
  const used = new Set();

  for (let i = 0; i < 9; i++) {
    if (grid[r][i] !== 0) used.add(grid[r][i]);
    if (grid[i][c] !== 0) used.add(grid[i][c]);
  }

  const boxRow = Math.floor(r / 3) * 3;
  const boxCol = Math.floor(c / 3) * 3;
  for (let r2 = boxRow; r2 < boxRow + 3; r2++) {
    for (let c2 = boxCol; c2 < boxCol + 3; c2++) {
      if (grid[r2][c2] !== 0) used.add(grid[r2][c2]);
    }
  }

  const candidates = [];
  for (let num = 1; num <= 9; num++) {
    if (!used.has(num)) candidates.push(num);
  }
  return candidates;
}

function hasGridConflicts(grid) {
  for (let r = 0; r < 9; r++) {
    const seen = new Set();
    for (let c = 0; c < 9; c++) {
      const v = grid[r][c];
      if (v !== 0) {
        if (seen.has(v)) return `Duplicato del numero ${v} nella riga ${r + 1}`;
        seen.add(v);
      }
    }
  }

  for (let c = 0; c < 9; c++) {
    const seen = new Set();
    for (let r = 0; r < 9; r++) {
      const v = grid[r][c];
      if (v !== 0) {
        if (seen.has(v)) return `Duplicato del numero ${v} nella colonna ${c + 1}`;
        seen.add(v);
      }
    }
  }

  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const seen = new Set();
      for (let r = br * 3; r < br * 3 + 3; r++) {
        for (let c = bc * 3; c < bc * 3 + 3; c++) {
          const v = grid[r][c];
          if (v !== 0) {
            if (seen.has(v)) {
              return `Duplicato del numero ${v} nel blocco (${br + 1},${bc + 1})`;
            }
            seen.add(v);
          }
        }
      }
    }
  }

  return null;
}

function solveSudokuBacktracking(inputGrid) {
  if (hasGridConflicts(inputGrid)) return null;
  const grid = cloneGrid(inputGrid);

  const backtrack = () => {
    let bestCell = null;
    let bestCandidates = null;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] === 0) {
          const candidates = getValidCandidates(grid, r, c);
          if (candidates.length === 0) return false;
          if (!bestCandidates || candidates.length < bestCandidates.length) {
            bestCell = { r, c };
            bestCandidates = candidates;
            if (candidates.length === 1) break;
          }
        }
      }
      if (bestCandidates && bestCandidates.length === 1) break;
    }

    if (!bestCell) return true;

    const { r, c } = bestCell;
    for (const num of bestCandidates) {
      grid[r][c] = num;
      if (backtrack()) return true;
      grid[r][c] = 0;
    }

    return false;
  };

  return backtrack() ? grid : null;
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function fillBoardRandomly(grid) {
  let bestCell = null;
  let bestCandidates = null;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) {
        const candidates = getValidCandidates(grid, r, c);
        if (candidates.length === 0) return false;
        if (!bestCandidates || candidates.length < bestCandidates.length) {
          bestCell = { r, c };
          bestCandidates = candidates;
          if (candidates.length === 1) break;
        }
      }
    }
    if (bestCandidates && bestCandidates.length === 1) break;
  }

  if (!bestCell) return true;

  const { r, c } = bestCell;
  for (const num of shuffleArray(bestCandidates)) {
    grid[r][c] = num;
    if (fillBoardRandomly(grid)) return true;
    grid[r][c] = 0;
  }
  return false;
}

function generateRandomSudokuBoard(difficultyKey = 'medium') {
  const config = DIFFICULTY_CONFIG[difficultyKey] || DIFFICULTY_CONFIG.medium;
  const solution = createEmptyGrid();
  fillBoardRandomly(solution);
  const puzzle = cloneGrid(solution);
  const positions = shuffleArray(
    Array.from({ length: 81 }, (_, idx) => [Math.floor(idx / 9), idx % 9])
  );
  const toRemove = Math.max(18, Math.min(58, 81 - config.clues));
  for (let i = 0; i < toRemove; i++) {
    const [r, c] = positions[i];
    puzzle[r][c] = 0;
  }
  return { puzzle, solution, difficultyLabel: config.label };
}

function isUserCellCorrect(r, c, currentGrid, initialGrid, solutionGrid) {
  if (!initialGrid || initialGrid[r][c] !== 0) return null;
  const val = currentGrid[r][c];
  if (!val) return null;

  if (solutionGrid && solutionGrid[r][c] !== 0) {
    return val === solutionGrid[r][c];
  }

  const copyWithoutCell = cloneGrid(currentGrid);
  copyWithoutCell[r][c] = 0;
  const validPlacement = getValidCandidates(copyWithoutCell, r, c).includes(val);
  return validPlacement && Boolean(solveSudokuBacktracking(currentGrid));
}

function calculateAttemptStats(currentGrid, initialGrid, solutionGrid) {
  let rightCount = 0;
  let wrongCount = 0;
  let totalFilledByUser = 0;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const check = isUserCellCorrect(r, c, currentGrid, initialGrid, solutionGrid);
      if (check !== null) {
        totalFilledByUser++;
        if (check) rightCount++;
        else wrongCount++;
      }
    }
  }

  const totalAnswered = rightCount + wrongCount;
  const accuracyPct = totalAnswered > 0 ? Math.round((rightCount / totalAnswered) * 100) : 0;
  const isCompleted =
    currentGrid.every((row, r) =>
      row.every((val, c) => {
        if (val === 0) return false;
        if (solutionGrid && solutionGrid[r][c] !== 0) return val === solutionGrid[r][c];
        return true;
      })
    ) && wrongCount === 0;

  return {
    rightCount,
    wrongCount,
    totalFilledByUser,
    accuracyPct,
    isCompleted,
  };
}

// Chiama il server AI (/api/gemini) provando in ordine 3.5 -> 3.6 -> 3.8
async function callAiServerChain({ prompt, imageBase64, mode, onModelAttempt }) {
  const baseUrl = getServerBaseUrl();
  if (!baseUrl) {
    throw new Error('URL del server AI non configurato.');
  }

  let lastError = 'Il server AI non ha restituito una risposta valida.';

  for (const modelName of MODEL_CHAIN) {
    if (typeof onModelAttempt === 'function') {
      onModelAttempt(modelName);
    }

    try {
      const res = await fetchWithTimeout(
        `${baseUrl}/api/gemini`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: modelName,
            mode,
            prompt,
            imageBase64: imageBase64 || null,
            mimeType: 'image/jpeg',
          }),
        },
        MODEL_TIMEOUT_MS
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastError = `Modello ${modelName}: errore HTTP ${res.status}${errBody ? ` (${errBody.slice(0, 120)})` : ''}`;
        continue;
      }

      const data = await res.json();
      const rawText = typeof data?.text === 'string' ? data.text.trim() : '';
      if (rawText || data?.grid) {
        return {
          text: rawText,
          payload: data,
          modelUsed: data?.modelUsed || data?.model || modelName,
        };
      }

      lastError = `Modello ${modelName}: risposta vuota dal server.`;
    } catch (err) {
      lastError =
        err?.name === 'AbortError'
          ? `Modello ${modelName}: timeout superato.`
          : `Modello ${modelName}: errore di connessione al server AI.`;
    }
  }

  throw new Error(lastError);
}

// --- PERSISTENZA CRONOLOGIA (Server + IndexedDB + localStorage + memoria) ---

function mergeHistoryLists(primaryList = [], secondaryList = []) {
  const byId = new Map();
  for (const item of [...primaryList, ...secondaryList]) {
    if (!item || !item.id) continue;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
    } else {
      const existingMoves = (existing.rightCount || 0) + (existing.wrongCount || 0);
      const itemMoves = (item.rightCount || 0) + (item.wrongCount || 0);
      if (
        (item.status === 'Completato' && existing.status !== 'Completato') ||
        itemMoves >= existingMoves
      ) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
    .slice(0, 100);
}

function readLocalStorageHistory() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (_) {}
  return Array.isArray(global.__SUDOKU_PERMANENT_HISTORY__) ? global.__SUDOKU_PERMANENT_HISTORY__ : [];
}

function writeLocalStorageHistory(items) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_HISTORY_STORAGE_KEY, JSON.stringify(items));
    }
  } catch (_) {}
  global.__SUDOKU_PERMANENT_HISTORY__ = items;
}

function readIndexedDbHistory() {
  return new Promise((resolve) => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.indexedDB) {
      resolve([]);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE_NAME, 'readonly');
          const store = tx.objectStore(IDB_STORE_NAME);
          const getReq = store.get('items');
          getReq.onsuccess = () => {
            resolve(Array.isArray(getReq.result) ? getReq.result : []);
          };
          getReq.onerror = () => resolve([]);
        } catch (_) {
          resolve([]);
        }
      };
      req.onerror = () => resolve([]);
    } catch (_) {
      resolve([]);
    }
  });
}

function writeIndexedDbHistory(items) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.indexedDB) return;
  try {
    const req = window.indexedDB.open(IDB_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        tx.objectStore(IDB_STORE_NAME).put(items, 'items');
      } catch (_) {}
    };
  } catch (_) {}
}

async function fetchServerHistoryIfAvailable() {
  const baseUrl = getServerBaseUrl();
  if (!baseUrl) return [];
  try {
    const res = await fetchWithTimeout(`${baseUrl}/api/history`, { method: 'GET' }, 4500);
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.history)) return data.history;
    return [];
  } catch (_) {
    return [];
  }
}

async function syncHistoryToServerIfAvailable(items) {
  const baseUrl = getServerBaseUrl();
  if (!baseUrl) return;
  try {
    await fetchWithTimeout(
      `${baseUrl}/api/history`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: items }),
      },
      4500
    );
  } catch (_) {}
}

function writeAllLocalStores(items) {
  writeLocalStorageHistory(items);
  writeIndexedDbHistory(items);
}

function getLocalMoveForTarget(inputGrid, preferredCell = null, preferredBlock = null) {
  const conflict = hasGridConflicts(inputGrid);
  if (conflict) {
    return { error: `Griglia non valida: ${conflict}.` };
  }

  const solved = solveSudokuBacktracking(inputGrid);
  if (!solved) {
    return {
      error:
        'Questa griglia non ha una soluzione valida. Controlla eventuali cifre lette male o inserite a mano.',
    };
  }

  if (preferredCell) {
    const { row, col } = preferredCell;
    if (inputGrid[row][col] !== 0) {
      return {
        error: `La cella Riga ${row + 1}, Colonna ${col + 1} contiene già ${inputGrid[row][col]}. Seleziona una cella vuota per suggerire una mossa.`,
      };
    }
    const candidates = getValidCandidates(inputGrid, row, col);
    const val = solved[row][col];
    return {
      hint: {
        row,
        col,
        valore: val,
        spiegazione:
          candidates.length === 1
            ? `Nella cella scelta (Riga ${row + 1}, Colonna ${col + 1}) l'unico numero possibile è ${val}.`
            : `Nella cella scelta (Riga ${row + 1}, Colonna ${col + 1}), tra i candidati [${candidates.join(', ')}], il valore corretto per completare lo schema è ${val}.`,
      },
    };
  }

  const pickBestCellInRange = (rStart, rEnd, cStart, cEnd, scopeLabel) => {
    let bestNakedSingle = null;
    let bestMrvCell = null;

    for (let r = rStart; r < rEnd; r++) {
      for (let c = cStart; c < cEnd; c++) {
        if (inputGrid[r][c] === 0) {
          const candidates = getValidCandidates(inputGrid, r, c);
          if (candidates.length === 0) continue;

          if (candidates.length === 1 && !bestNakedSingle) {
            bestNakedSingle = {
              row: r,
              col: c,
              valore: candidates[0],
              spiegazione: `${scopeLabel}, in Riga ${r + 1}, Colonna ${c + 1} c'è un solo numero valido (${candidates[0]}) rispetto a riga, colonna e blocco 3x3.`,
            };
          }

          if (!bestMrvCell || candidates.length < bestMrvCell.count) {
            bestMrvCell = {
              row: r,
              col: c,
              count: candidates.length,
              valore: solved[r][c],
              spiegazione: `${scopeLabel}, in Riga ${r + 1}, Colonna ${c + 1} (soli ${candidates.length} candidati: [${candidates.join(', ')}]), il valore corretto è ${solved[r][c]}.`,
            };
          }
        }
      }
    }

    if (bestNakedSingle) return bestNakedSingle;
    if (bestMrvCell) {
      const { row, col, valore, spiegazione } = bestMrvCell;
      return { row, col, valore, spiegazione };
    }
    return null;
  };

  if (preferredBlock) {
    const { br, bc } = preferredBlock;
    const blockHint = pickBestCellInRange(
      br * 3,
      br * 3 + 3,
      bc * 3,
      bc * 3 + 3,
      `Nel blocco (${br + 1},${bc + 1})`
    );
    if (!blockHint) {
      return { error: `Il blocco (${br + 1},${bc + 1}) non ha celle vuote risolvibili.` };
    }
    return { hint: blockHint };
  }

  const autoHint = pickBestCellInRange(0, 9, 0, 9, 'Analizzando i vincoli della griglia');
  if (!autoHint) {
    return { error: 'Il Sudoku è già completo o non ci sono mosse disponibili.' };
  }
  return { hint: autoHint };
}

function verifyOrSuggestMoveLocal(
  inputGrid,
  interaction = 'edit',
  preferredCell = null,
  preferredBlock = null,
  editedCell = null
) {
  if (interaction === 'block' && preferredBlock) {
    return getLocalMoveForTarget(inputGrid, null, preferredBlock);
  }

  if (interaction === 'cell' && preferredCell) {
    const { row, col } = preferredCell;
    const cellVal = inputGrid[row][col];

    if (cellVal === 0) {
      return getLocalMoveForTarget(inputGrid, preferredCell, null);
    }

    const tempWithoutCell = cloneGrid(inputGrid);
    tempWithoutCell[row][col] = 0;
    const validNow = getValidCandidates(tempWithoutCell, row, col).includes(cellVal);
    const solvedWithCell = solveSudokuBacktracking(inputGrid);
    const solvedWithoutCell = solveSudokuBacktracking(tempWithoutCell);

    if (validNow && solvedWithCell) {
      return {
        hint: {
          row,
          col,
          valore: cellVal,
          insertedValue: cellVal,
          isRight: true,
          spiegazione: `Mossa GIUSTA! Il numero ${cellVal} in Riga ${row + 1}, Colonna ${col + 1} rispetta riga, colonna e blocco 3x3 e mantiene risolvibile lo schema.`,
        },
      };
    }

    const suggestedVal = solvedWithoutCell ? solvedWithoutCell[row][col] : null;
    return {
      hint: {
        row,
        col,
        valore: suggestedVal,
        insertedValue: cellVal,
        isRight: false,
        spiegazione: !validNow
          ? `Mossa SBAGLIATA! Il numero ${cellVal} è già presente nella stessa riga, colonna o blocco 3x3 di Riga ${row + 1}, Colonna ${col + 1}.${suggestedVal ? ` Un valore valido è ${suggestedVal}.` : ''}`
          : `Mossa SBAGLIATA! Con il numero ${cellVal} in Riga ${row + 1}, Colonna ${col + 1} la griglia non è risolvibile.${suggestedVal ? ` Un valore valido è ${suggestedVal}.` : ''}`,
      },
    };
  }

  if (interaction === 'edit' && editedCell && inputGrid[editedCell.row]?.[editedCell.col] !== 0) {
    const { row, col } = editedCell;
    const userVal = inputGrid[row][col];
    const tempWithoutCell = cloneGrid(inputGrid);
    tempWithoutCell[row][col] = 0;
    const validNow = getValidCandidates(tempWithoutCell, row, col).includes(userVal);
    const solvedWithCell = solveSudokuBacktracking(inputGrid);
    const solvedWithoutCell = solveSudokuBacktracking(tempWithoutCell);

    if (validNow && solvedWithCell) {
      return {
        hint: {
          row,
          col,
          valore: userVal,
          insertedValue: userVal,
          isRight: true,
          spiegazione: `Mossa GIUSTA! Il numero ${userVal} inserito in Riga ${row + 1}, Colonna ${col + 1} rispetta riga, colonna e blocco 3x3 e mantiene risolvibile lo schema.`,
        },
      };
    }

    const suggestedVal = solvedWithoutCell ? solvedWithoutCell[row][col] : null;
    return {
      hint: {
        row,
        col,
        valore: suggestedVal,
        insertedValue: userVal,
        isRight: false,
        spiegazione: !validNow
          ? `Mossa SBAGLIATA! Il numero ${userVal} crea un conflitto in riga, colonna o blocco 3x3 in Riga ${row + 1}, Colonna ${col + 1}.${suggestedVal ? ` Un valore valido è ${suggestedVal}.` : ''}`
          : `Mossa SBAGLIATA! Con ${userVal} in Riga ${row + 1}, Colonna ${col + 1} la griglia non ammette soluzione.${suggestedVal ? ` Un valore valido è ${suggestedVal}.` : ''}`,
      },
    };
  }

  return getLocalMoveForTarget(inputGrid, null, null);
}

// Maniglia trascinabile per calibrare i 4 angoli dell'overlay AR
function CornerDragHandle({ cornerKey, point, onMoveCorner }) {
  const startRef = useRef({ x: point.x, y: point.y });
  const latestPointRef = useRef(point);
  latestPointRef.current = point;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startRef.current = { x: latestPointRef.current.x, y: latestPointRef.current.y };
      },
      onPanResponderMove: (_, gesture) => {
        const dxPct = (gesture.dx / OVERLAY_BOX_SIZE) * 100;
        const dyPct = (gesture.dy / OVERLAY_BOX_SIZE) * 100;
        const nextX = Math.max(0, Math.min(100, startRef.current.x + dxPct));
        const nextY = Math.max(0, Math.min(100, startRef.current.y + dyPct));
        onMoveCorner(cornerKey, { x: nextX, y: nextY });
      },
    })
  ).current;

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.cornerHandle,
        {
          left: `${point.x}%`,
          top: `${point.y}%`,
        },
      ]}
    >
      <View style={styles.cornerHandleDot} />
    </View>
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState('play'); // 'play' | 'lessons' | 'install' | 'history'
  const [selectedLessonIndex, setSelectedLessonIndex] = useState(0);

  const [selectedMode, setSelectedMode] = useState('move'); // 'move' | 'solve'
  const [randomDifficulty, setRandomDifficulty] = useState('medium'); // 'easy' | 'medium' | 'hard'

  // 'edit' | 'cell' | 'block'
  const [gridInteraction, setGridInteraction] = useState('edit');
  const [chosenBlock, setChosenBlock] = useState({ br: 0, bc: 0 });

  const [image, setImage] = useState(null);
  const [overlayCorners, setOverlayCorners] = useState(() =>
    normalizeGridCorners(DEFAULT_GRID_CORNERS)
  );
  const [calibratingOverlay, setCalibratingOverlay] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [sessionId, setSessionId] = useState(() => `sudoku-${Date.now()}`);
  const [initialGrid, setInitialGrid] = useState(() => createEmptyGrid());
  const [solutionGrid, setSolutionGrid] = useState(null);
  const [grid, setGrid] = useState(() => createEmptyGrid());
  const [hasGrid, setHasGrid] = useState(false);
  const [selectedCell, setSelectedCell] = useState(null);
  const [lastEditedCell, setLastEditedCell] = useState(null);

  const [moveHint, setMoveHint] = useState(null);
  const [hintLevel, setHintLevel] = useState(1);

  const [solvedGrid, setSolvedGrid] = useState(null);

  const [showOverlay, setShowOverlay] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [history, setHistory] = useState(() => readLocalStorageHistory());
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);
  const [syncingHistory, setSyncingHistory] = useState(false);

  // Stato per webcam quando Platform.OS === 'web'
  const [webcamModalVisible, setWebcamModalVisible] = useState(false);
  const [webcamError, setWebcamError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  const currentStats = useMemo(
    () => calculateAttemptStats(grid, initialGrid, solutionGrid),
    [grid, initialGrid, solutionGrid]
  );

  const selectedHistoryItem = useMemo(
    () => history.find((item) => item.id === selectedHistoryId) || null,
    [history, selectedHistoryId]
  );

  const activeLesson = BEGINNER_LESSONS[selectedLessonIndex] || BEGINNER_LESSONS[0];

  // Ripristina cronologia da Server (/api/history) + IndexedDB + localStorage anche se cookies/localStorage vengono cancellati
  const reloadHistoryFromAllSources = async () => {
    setSyncingHistory(true);
    try {
      const [idbItems, serverItems] = await Promise.all([
        readIndexedDbHistory(),
        fetchServerHistoryIfAvailable(),
      ]);
      const localItems = readLocalStorageHistory();
      const merged = mergeHistoryLists(serverItems, mergeHistoryLists(idbItems, localItems));
      setHistory(merged);
      writeAllLocalStores(merged);
      if (merged.length > serverItems.length) {
        await syncHistoryToServerIfAvailable(merged);
      }
    } finally {
      setSyncingHistory(false);
    }
  };

  useEffect(() => {
    reloadHistoryFromAllSources();
  }, []);

  useEffect(() => {
    writeAllLocalStores(history);
  }, [history]);

  useEffect(() => {
    if (!hasGrid) return;
    const stats = calculateAttemptStats(grid, initialGrid, solutionGrid);
    if (stats.totalFilledByUser === 0 && !stats.isCompleted) return;

    const record = {
      id: sessionId,
      updatedAtMs: Date.now(),
      savedAt: new Date().toLocaleString('it-IT'),
      status: stats.isCompleted ? 'Completato' : 'Incompleto',
      rightCount: stats.rightCount,
      wrongCount: stats.wrongCount,
      accuracyPct: stats.accuracyPct,
      note: stats.isCompleted ? 'Partita completata' : 'Partita in corso / salvata',
      initialGrid: cloneGrid(initialGrid),
      solutionGrid: solutionGrid ? cloneGrid(solutionGrid) : null,
      userGrid: cloneGrid(grid),
    };

    setHistory((prev) => {
      const updated = mergeHistoryLists([record], prev);
      writeAllLocalStores(updated);
      syncHistoryToServerIfAvailable(updated);
      return updated;
    });
  }, [hasGrid, grid, initialGrid, solutionGrid, sessionId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const flushHistoryNow = () => {
      const latest = readLocalStorageHistory();
      writeAllLocalStores(latest);
      if (navigator.sendBeacon && getServerBaseUrl()) {
        try {
          const blob = new Blob([JSON.stringify({ history: latest })], {
            type: 'application/json',
          });
          navigator.sendBeacon(`${getServerBaseUrl()}/api/history`, blob);
        } catch (_) {}
      }
    };
    window.addEventListener('beforeunload', flushHistoryNow);
    document.addEventListener('visibilitychange', flushHistoryNow);
    return () => {
      window.removeEventListener('beforeunload', flushHistoryNow);
      document.removeEventListener('visibilitychange', flushHistoryNow);
    };
  }, []);

  const persistCurrentToHistory = (gridSnapshot = grid, noteLabel = '') => {
    if (!hasGrid) return;
    const stats = calculateAttemptStats(gridSnapshot, initialGrid, solutionGrid);
    if (stats.totalFilledByUser === 0 && !stats.isCompleted) return;

    const record = {
      id: sessionId,
      updatedAtMs: Date.now(),
      savedAt: new Date().toLocaleString('it-IT'),
      status: stats.isCompleted ? 'Completato' : 'Incompleto',
      rightCount: stats.rightCount,
      wrongCount: stats.wrongCount,
      accuracyPct: stats.accuracyPct,
      note: noteLabel,
      initialGrid: cloneGrid(initialGrid),
      solutionGrid: solutionGrid ? cloneGrid(solutionGrid) : null,
      userGrid: cloneGrid(gridSnapshot),
    };

    setHistory((prev) => {
      const next = mergeHistoryLists([record], prev);
      writeAllLocalStores(next);
      syncHistoryToServerIfAvailable(next);
      return next;
    });
  };

  const stopWebcamStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (Platform.OS === 'web' && videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const closeWebcamModal = () => {
    stopWebcamStream();
    setWebcamError('');
    setWebcamModalVisible(false);
  };

  const openWebWebcam = async () => {
    setWebcamError('');
    setWebcamModalVisible(true);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setWebcamError(
        'Questo browser non supporta l’accesso diretto alla webcam. Usa "Scegli da Galleria".'
      );
      return;
    }

    try {
      stopWebcamStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      console.error(err);
      setWebcamError(
        'Impossibile accedere alla webcam del PC. Controlla i permessi del browser (e che il sito sia su localhost o HTTPS).'
      );
    }
  };

  const captureFromWebWebcam = async () => {
    if (Platform.OS !== 'web' || !videoRef.current || typeof document === 'undefined') return;
    const videoEl = videoRef.current;
    const srcWidth = videoEl.videoWidth || 0;
    const srcHeight = videoEl.videoHeight || 0;

    if (!srcWidth || !srcHeight) {
      setWebcamError('Webcam non ancora pronta. Attendi un istante e riprova.');
      return;
    }

    // Ritaglio quadrato centrale identico a ciò che viene mostrato nel riquadro 1:1
    const side = Math.min(srcWidth, srcHeight);
    const sx = Math.floor((srcWidth - side) / 2);
    const sy = Math.floor((srcHeight - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, side, side);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64Data = dataUrl.split(',')[1] || '';

    closeWebcamModal();
    setImage(dataUrl);
    await processPhotoWithServerAi(base64Data, selectedMode);
  };

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.07, duration: 750, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      stopWebcamStream();
      Speech.stop?.();
    };
  }, [pulseAnim]);

  const getAvatarState = () => {
    if (activeSection === 'install') return { emoji: '📲', label: 'Installazione APK' };
    if (activeSection === 'lessons') return { emoji: '🎓', label: 'Lezione base' };
    if (errorMsg) return { emoji: '🤔', label: 'Controlliamo insieme' };
    if (loading) return { emoji: '🧠', label: 'Analizzo la foto...' };
    if (solvedGrid) return { emoji: '🎉', label: 'Sudoku completato!' };
    if (moveHint?.isRight === true) return { emoji: '✅', label: 'Mossa giusta!' };
    if (moveHint?.isRight === false) return { emoji: '❌', label: 'Mossa sbagliata' };
    if (moveHint) return { emoji: '💡', label: 'Mossa trovata!' };
    return { emoji: '🦉', label: 'Pronto ad aiutarti' };
  };

  const handleOpenApkDownload = async () => {
    try {
      const supported = await Linking.canOpenURL(APK_DOWNLOAD_URL);
      if (supported) {
        await Linking.openURL(APK_DOWNLOAD_URL);
      } else {
        Alert.alert('Link APK', APK_DOWNLOAD_URL);
      }
    } catch (_) {
      Alert.alert('Link APK', APK_DOWNLOAD_URL);
    }
  };

  const handleShareApkLink = async () => {
    try {
      await Share.share({
        message: `Scarica e installa l'APK di AI Sudoku Vision: ${APK_DOWNLOAD_URL}`,
        url: APK_DOWNLOAD_URL,
      });
    } catch (_) {
      Alert.alert('Link APK', APK_DOWNLOAD_URL);
    }
  };

  const toggleSpeakExplanation = (text) => {
    if (!text) return;
    if (isSpeaking) {
      Speech.stop?.();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    Speech.speak?.(text, {
      language: 'it-IT',
      rate: 0.98,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const loadLessonBoardIntoPlay = (lesson) => {
    if (!lesson?.exampleGrid) return;
    Speech.stop?.();
    setIsSpeaking(false);
    persistCurrentToHistory(grid, 'Salvato prima di una lezione');

    const puzzleCopy = cloneGrid(lesson.exampleGrid);
    const solvedCopy = solveSudokuBacktracking(puzzleCopy);

    setSessionId(`sudoku-${Date.now()}`);
    setInitialGrid(cloneGrid(puzzleCopy));
    setSolutionGrid(solvedCopy ? cloneGrid(solvedCopy) : null);
    setGrid(cloneGrid(puzzleCopy));
    setHasGrid(true);
    setImage(null);
    setOverlayCorners(normalizeGridCorners(DEFAULT_GRID_CORNERS));
    setCalibratingOverlay(false);
    setGridInteraction('cell');
    setSelectedCell({ row: lesson.exampleHighlight.row, col: lesson.exampleHighlight.col });
    setLastEditedCell(null);
    setSolvedGrid(null);
    setErrorMsg('');
    setSelectedMode('move');
    setMoveHint({
      row: lesson.exampleHighlight.row,
      col: lesson.exampleHighlight.col,
      valore: lesson.exampleHighlight.value,
      spiegazione: lesson.exampleExplanation,
    });
    setHintLevel(3);
    setActiveSection('play');
  };

  const generateRandomSudokuAction = (
    modeToRun = selectedMode,
    difficultyToUse = randomDifficulty
  ) => {
    Speech.stop?.();
    setIsSpeaking(false);
    persistCurrentToHistory(grid, 'Salvato prima di un nuovo Sudoku');
    const generated = generateRandomSudokuBoard(difficultyToUse);
    setSessionId(`sudoku-${Date.now()}`);
    setInitialGrid(cloneGrid(generated.puzzle));
    setSolutionGrid(cloneGrid(generated.solution));
    setGrid(cloneGrid(generated.puzzle));
    setHasGrid(true);
    setImage(null);
    setOverlayCorners(normalizeGridCorners(DEFAULT_GRID_CORNERS));
    setCalibratingOverlay(false);
    setSelectedCell(null);
    setLastEditedCell(null);
    setSolvedGrid(null);
    setErrorMsg('');
    if (modeToRun === 'move') {
      const localMove = verifyOrSuggestMoveLocal(generated.puzzle, 'edit');
      setMoveHint(localMove.hint || null);
      setHintLevel(1);
    } else {
      setMoveHint(null);
      setSolvedGrid(cloneGrid(generated.solution));
    }
  };

  const pickImageFromGallery = async () => {
    const existingPermission = await ImagePicker.getMediaLibraryPermissionsAsync();
    let finalPermission = existingPermission;

    if (!existingPermission.granted) {
      finalPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    }

    if (!finalPermission.granted) {
      Alert.alert(
        'Permesso Galleria Necessario',
        "Hai rifiutato l'accesso alla galleria. Apri le impostazioni del telefono per abilitarlo.",
        [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Apri Impostazioni', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });

    if (!pickerResult.canceled && pickerResult.assets?.[0]) {
      const asset = pickerResult.assets[0];
      setImage(asset.uri);
      await processPhotoWithServerAi(asset.base64, selectedMode);
    }
  };

  const takePhotoWithCamera = async () => {
    if (Platform.OS === 'web') {
      await openWebWebcam();
      return;
    }

    const existingPermission = await ImagePicker.getCameraPermissionsAsync();
    let finalPermission = existingPermission;

    if (!existingPermission.granted) {
      finalPermission = await ImagePicker.requestCameraPermissionsAsync();
    }

    if (!finalPermission.granted) {
      Alert.alert(
        'Permesso Fotocamera Necessario',
        "Hai rifiutato l'accesso alla fotocamera. Apri le impostazioni del telefono per abilitarlo.",
        [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Apri Impostazioni', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }

    const cameraResult = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });

    if (!cameraResult.canceled && cameraResult.assets?.[0]) {
      const asset = cameraResult.assets[0];
      setImage(asset.uri);
      await processPhotoWithServerAi(asset.base64, selectedMode);
    }
  };

  // Analizza la foto sul server AI (/api/gemini) estraendo griglia, soluzione/mossa e i 4 angoli della griglia nella foto
  const processPhotoWithServerAi = async (base64Data, modeToRun) => {
    Speech.stop?.();
    setIsSpeaking(false);

    if (!base64Data) {
      setErrorMsg('Impossibile leggere i dati della foto. Riprova a scattare o scegliere l’immagine.');
      return;
    }

    setLoading(true);
    setLoadingLabel('Invio foto al server AI (3.5 → 3.6 → 3.8)...');
    setErrorMsg('');
    setMoveHint(null);
    setSolvedGrid(null);
    setSelectedCell(null);
    setLastEditedCell(null);
    setHintLevel(1);
    setShowOverlay(true);
    setCalibratingOverlay(false);
    setOverlayCorners(normalizeGridCorners(DEFAULT_GRID_CORNERS));

    try {
      const cornersInstruction =
        'Rileva anche i 4 vertici esterni esatti della griglia Sudoku 9x9 nell’immagine (coordinate percentuali 0..100, anche se la foto è storta o inclinata): "corners":{"topLeft":{"x":0,"y":0},"topRight":{"x":100,"y":0},"bottomRight":{"x":100,"y":100},"bottomLeft":{"x":0,"y":100}}.';

      const requestedTaskDescription =
        modeToRun === 'solve'
          ? `Estrai la griglia 9x9 dalla foto (0 per le celle vuote) E risolvila completamente. ${cornersInstruction} Rispondi SOLO con JSON: {"grid":[[...9x9...]],"solvedGrid":[[...9x9...]],"corners":{...}}.`
          : `Estrai la griglia 9x9 dalla foto (0 per le celle vuote) E suggerisci la prossima mossa valida. ${cornersInstruction} Rispondi SOLO con JSON: {"grid":[[...9x9...]],"hint":{"row":0,"col":0,"valore":1,"spiegazione":"..."},"corners":{...}}.`;

      const outcome = await callAiServerChain({
        prompt: requestedTaskDescription,
        imageBase64: base64Data,
        mode: modeToRun,
        onModelAttempt: (modelName) => {
          setLoadingLabel(
            `Server AI (${modelName}): elaboro la foto per "${
              modeToRun === 'solve' ? 'Risolvi Sudoku' : 'Verifica Mossa Corretta'
            }"...`
          );
        },
      });

      const parsed = parseJsonLoose(outcome.text);
      const rawGrid = parsed?.grid ?? parsed?.puzzle ?? outcome.payload?.grid;
      const cleanGrid = normalize9x9Grid(rawGrid);

      if (!cleanGrid) {
        throw new Error(
          `Il server AI (${outcome.modelUsed}) non ha restituito una griglia Sudoku 9x9 valida dalla foto.`
        );
      }

      const detectedCorners = normalizeGridCorners(
        parsed?.corners ?? outcome.payload?.corners,
        parsed?.box ?? outcome.payload?.box
      );
      setOverlayCorners(detectedCorners);

      const aiSolvedGrid = normalize9x9Grid(parsed?.solvedGrid ?? outcome.payload?.solvedGrid);
      const computedSolution = aiSolvedGrid || solveSudokuBacktracking(cleanGrid);

      persistCurrentToHistory(grid, 'Salvato prima di una nuova foto');
      setSessionId(`sudoku-${Date.now()}`);
      setInitialGrid(cloneGrid(cleanGrid));
      setSolutionGrid(computedSolution ? cloneGrid(computedSolution) : null);
      setGrid(cloneGrid(cleanGrid));
      setHasGrid(true);

      if (modeToRun === 'solve') {
        if (!computedSolution) {
          setErrorMsg(
            `Griglia estratta dalla foto tramite ${outcome.modelUsed}, ma non risulta risolvibile. Controlla eventuali cifre errate.`
          );
        } else {
          setSolvedGrid(cloneGrid(computedSolution));
          persistCurrentToHistory(computedSolution, `Risolto da foto (${outcome.modelUsed})`);
        }
      } else {
        const aiHint = parsed?.hint || outcome.payload?.hint;
        const hintRow = Number(aiHint?.row);
        const hintCol = Number(aiHint?.col);
        const hintVal = Number(aiHint?.valore ?? aiHint?.value);

        if (
          Number.isInteger(hintRow) &&
          hintRow >= 0 &&
          hintRow < 9 &&
          Number.isInteger(hintCol) &&
          hintCol >= 0 &&
          hintCol < 9 &&
          Number.isInteger(hintVal) &&
          hintVal >= 1 &&
          hintVal <= 9
        ) {
          setMoveHint({
            row: hintRow,
            col: hintCol,
            valore: hintVal,
            spiegazione:
              aiHint.spiegazione ||
              aiHint.explanation ||
              `Mossa suggerita da ${outcome.modelUsed} per la griglia nella foto: inserisci ${hintVal} in Riga ${hintRow + 1}, Colonna ${hintCol + 1}.`,
          });
          setHintLevel(1);
        } else {
          const localMove = verifyOrSuggestMoveLocal(cleanGrid, 'edit');
          if (localMove.hint) {
            setMoveHint(localMove.hint);
            setHintLevel(1);
          } else {
            setErrorMsg(localMove.error || 'Impossibile determinare una mossa dalla griglia nella foto.');
          }
        }
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err?.message ||
          'Errore durante l’analisi della foto sul server AI. Verifica che /api/gemini sia attivo e risponda.'
      );
    } finally {
      setLoading(false);
      setLoadingLabel('');
    }
  };

  const runSuggestMove = async (
    currentGrid = grid,
    interaction = gridInteraction,
    cellOverride = selectedCell,
    blockOverride = chosenBlock,
    editedOverride = lastEditedCell
  ) => {
    Speech.stop?.();
    setIsSpeaking(false);
    setErrorMsg('');
    setSolvedGrid(null);
    setHintLevel(1);

    const prefCell = interaction === 'cell' ? cellOverride : null;
    const prefBlock = interaction === 'block' ? blockOverride : null;
    const activeEdited = interaction === 'edit' ? editedOverride : null;

    const localRes = verifyOrSuggestMoveLocal(
      currentGrid,
      interaction,
      prefCell,
      prefBlock,
      activeEdited
    );

    if (localRes.hint) {
      setMoveHint(localRes.hint);
      setHintLevel(localRes.hint.isRight !== undefined ? 3 : 1);
    } else {
      setMoveHint(null);
      setErrorMsg(localRes.error || 'Nessuna mossa trovata.');
    }
  };

  const runSolveSudoku = async (currentGrid = grid) => {
    Speech.stop?.();
    setIsSpeaking(false);
    setErrorMsg('');
    setMoveHint(null);

    const localSolution = solveSudokuBacktracking(currentGrid);
    if (localSolution) {
      setSolutionGrid(localSolution);
      setSolvedGrid(localSolution);
      persistCurrentToHistory(localSolution, 'Risolto');
      return;
    }

    const conflict = hasGridConflicts(currentGrid);
    setErrorMsg(
      conflict
        ? `Griglia non risolvibile: ${conflict}.`
        : 'Griglia non risolvibile: verifica eventuali cifre errate.'
    );
  };

  const setCellValue = (val) => {
    if (!selectedCell) return;
    const { row, col } = selectedCell;
    const updated = cloneGrid(grid);
    updated[row][col] = val;
    setGrid(updated);
    setLastEditedCell(val !== 0 ? { row, col, valore: val } : null);
    setMoveHint(null);
    setSolvedGrid(null);
    setErrorMsg('');

    const stats = calculateAttemptStats(updated, initialGrid, solutionGrid);
    if (stats.isCompleted) {
      persistCurrentToHistory(updated, 'Sudoku completato!');
    }
  };

  const handleSelectMode = async (mode) => {
    setSelectedMode(mode);
    if (!hasGrid || loading) return;
    if (mode === 'move') {
      await runSuggestMove(grid);
    } else {
      await runSolveSudoku(grid);
    }
  };

  const handlePressGridCell = (rIdx, cIdx) => {
    if (solvedGrid) return;
    const nextCell = { row: rIdx, col: cIdx };
    const nextBlock = { br: Math.floor(rIdx / 3), bc: Math.floor(cIdx / 3) };

    if (gridInteraction === 'edit') {
      setSelectedCell(nextCell);
      setLastEditedCell(null);
      setMoveHint(null);
      setErrorMsg('');
      return;
    }

    if (gridInteraction === 'cell') {
      setSelectedCell(nextCell);
      setLastEditedCell(null);
      runSuggestMove(grid, 'cell', nextCell, nextBlock, null);
      return;
    }

    if (gridInteraction === 'block') {
      setChosenBlock(nextBlock);
      setLastEditedCell(null);
      runSuggestMove(grid, 'block', nextCell, nextBlock, null);
    }
  };

  const handleSelectBlockButton = (br, bc) => {
    const nextBlock = { br, bc };
    setChosenBlock(nextBlock);
    setGridInteraction('block');
    setLastEditedCell(null);
    if (hasGrid) {
      runSuggestMove(grid, 'block', selectedCell, nextBlock, null);
    }
  };

  const handleUpdateCorner = (cornerKey, nextPoint) => {
    setOverlayCorners((prev) => ({
      ...prev,
      [cornerKey]: nextPoint,
    }));
  };

  const resetAll = () => {
    persistCurrentToHistory(grid, 'Salvato prima del reset');
    Speech.stop?.();
    setIsSpeaking(false);
    setImage(null);
    setOverlayCorners(normalizeGridCorners(DEFAULT_GRID_CORNERS));
    setCalibratingOverlay(false);
    setGrid(createEmptyGrid());
    setHasGrid(false);
    setSelectedCell(null);
    setLastEditedCell(null);
    setMoveHint(null);
    setSolvedGrid(null);
    setErrorMsg('');
    setHintLevel(1);
    setGridInteraction('edit');
  };

  const isSameBlock = (r1, c1, r2, c2) =>
    Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3);

  const activeGrid = solvedGrid || grid;
  const avatar = getAvatarState();
  const hasActiveHint = Boolean(moveHint) && !solvedGrid;

  // Calcola posizione e dimensioni di ciascuna cella AR usando i 4 angoli prospettici (rilevati o calibrati)
  const arCellsLayout = useMemo(() => {
    if (!hasGrid) return [];
    const items = [];
    for (let rIdx = 0; rIdx < 9; rIdx++) {
      for (let cIdx = 0; cIdx < 9; cIdx++) {
        const u0 = cIdx / 9;
        const u1 = (cIdx + 1) / 9;
        const v0 = rIdx / 9;
        const v1 = (rIdx + 1) / 9;

        const pTL = interpolateQuadPoint(overlayCorners, u0, v0);
        const pTR = interpolateQuadPoint(overlayCorners, u1, v0);
        const pBR = interpolateQuadPoint(overlayCorners, u1, v1);
        const pBL = interpolateQuadPoint(overlayCorners, u0, v1);

        const left = Math.min(pTL.x, pBL.x);
        const right = Math.max(pTR.x, pBR.x);
        const top = Math.min(pTL.y, pTR.y);
        const bottom = Math.max(pBL.y, pBR.y);

        const wasEmpty = grid[rIdx][cIdx] === 0;
        const isHintTarget =
          hasActiveHint && moveHint.row === rIdx && moveHint.col === cIdx;
        const isHintArea =
          hasActiveHint &&
          hintLevel === 1 &&
          isSameBlock(rIdx, cIdx, moveHint.row, moveHint.col);

        let overlayNum = '';
        if (solvedGrid) {
          overlayNum = wasEmpty ? String(solvedGrid[rIdx][cIdx]) : '';
        } else if (isHintTarget && moveHint.valore) {
          overlayNum = String(moveHint.valore);
        } else if (isHintArea) {
          overlayNum = '•';
        }

        items.push({
          key: `${rIdx}-${cIdx}`,
          leftPct: `${left}%`,
          topPct: `${top}%`,
          widthPct: `${Math.max(1, right - left)}%`,
          heightPct: `${Math.max(1, bottom - top)}%`,
          overlayNum,
          isTarget: isHintTarget,
        });
      }
    }
    return items;
  }, [hasGrid, overlayCorners, grid, solvedGrid, hasActiveHint, moveHint, hintLevel]);

  const getInteractionHelpText = () => {
    if (solvedGrid) {
      return 'Griglia completata: i numeri in viola scuro erano già presenti, quelli in viola chiaro sono stati inseriti.';
    }
    if (gridInteraction === 'edit') {
      return 'Verde = numero giusto, Rosso = numero sbagliato. Tocca una cella, inserisci un numero e premi "Verifica Mossa Corretta".';
    }
    if (gridInteraction === 'cell') {
      return 'Tocca una cella per verificare il valore inserito o chiedere la mossa corretta su quella cella.';
    }
    return `Blocco attivo: (${chosenBlock.br + 1},${chosenBlock.bc + 1}). Tocca un altro blocco qui sopra o una cella nel blocco desiderato.`;
  };

  const renderColoredBoard = (
    boardToRender,
    initBoard,
    solBoard,
    { interactive = true, allowHintHighlight = true, highlightCellOverride = null } = {}
  ) => (
    <View style={styles.board}>
      {boardToRender.map((rowArr, rIdx) => (
        <View key={rIdx} style={styles.boardRow}>
          {rowArr.map((cellVal, cIdx) => {
            const isOriginal = initBoard?.[rIdx]?.[cIdx] !== 0;
            const userCorrectness =
              !isOriginal && cellVal !== 0
                ? isUserCellCorrect(rIdx, cIdx, boardToRender, initBoard, solBoard)
                : null;

            const isRightUserCell = userCorrectness === true;
            const isWrongUserCell = userCorrectness === false;
            const isAiFilled = Boolean(solvedGrid) && interactive && !isOriginal;
            const isSelected = interactive && selectedCell?.row === rIdx && selectedCell?.col === cIdx;

            const isLessonTarget =
              highlightCellOverride &&
              highlightCellOverride.row === rIdx &&
              highlightCellOverride.col === cIdx;

            const isHintCell =
              allowHintHighlight && hasActiveHint && moveHint.row === rIdx && moveHint.col === cIdx;
            const isHintBlock =
              allowHintHighlight &&
              hasActiveHint &&
              isSameBlock(rIdx, cIdx, moveHint.row, moveHint.col);

            const highlightBlock = allowHintHighlight
              ? hasActiveHint
                ? isHintBlock && hintLevel >= 1
                : interactive &&
                  !solvedGrid &&
                  gridInteraction === 'block' &&
                  Math.floor(rIdx / 3) === chosenBlock.br &&
                  Math.floor(cIdx / 3) === chosenBlock.bc
              : false;

            const highlightCell = allowHintHighlight && hasActiveHint && isHintCell && hintLevel >= 2;
            const revealValue =
              allowHintHighlight &&
              hasActiveHint &&
              isHintCell &&
              hintLevel >= 3 &&
              (grid[rIdx][cIdx] === 0 || moveHint.isRight === false);

            const displayNumber =
              solvedGrid && interactive
                ? cellVal
                : revealValue && moveHint.valore
                ? moveHint.valore
                : cellVal !== 0
                ? cellVal
                : '';

            return (
              <TouchableOpacity
                key={cIdx}
                disabled={!interactive}
                style={[
                  styles.cell,
                  cIdx % 3 === 2 && cIdx !== 8 && styles.cellRightThick,
                  rIdx % 3 === 2 && rIdx !== 8 && styles.cellBottomThick,
                  isRightUserCell && styles.cellRightGreen,
                  isWrongUserCell && styles.cellWrongRed,
                  !isRightUserCell && !isWrongUserCell && highlightBlock && styles.cellBlockHint,
                  !isRightUserCell && !isWrongUserCell && highlightCell && styles.cellTargetHint,
                  !isRightUserCell && !isWrongUserCell && isLessonTarget && styles.cellLessonTarget,
                  !isRightUserCell && !isWrongUserCell && isSelected && styles.cellSelected,
                  !isRightUserCell && !isWrongUserCell && isAiFilled && styles.cellAiSolved,
                ]}
                onPress={() => interactive && handlePressGridCell(rIdx, cIdx)}
              >
                <Text
                  style={[
                    styles.cellText,
                    isOriginal && styles.cellTextOriginal,
                    isRightUserCell && styles.cellTextRightGreen,
                    isWrongUserCell && styles.cellTextWrongRed,
                    !isRightUserCell && !isWrongUserCell && isAiFilled && styles.cellTextAi,
                    revealValue && styles.cellTextHintVal,
                    isLessonTarget && styles.cellTextLessonTarget,
                  ]}
                >
                  {isLessonTarget && !displayNumber ? '?' : displayNumber}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.headerCard}>
            <View style={styles.headerTopRow}>
              <View style={styles.headerTextCol}>
                <Text style={styles.title}>AI Sudoku Vision & Tutor</Text>
                <Text style={styles.subtitle}>
                  Lezioni Base • APK Android • Foto AI (3.5 → 3.6 → 3.8)
                </Text>
              </View>

              <Animated.View style={[styles.avatarBox, { transform: [{ scale: pulseAnim }] }]}>
                <Text style={styles.avatarEmoji}>{avatar.emoji}</Text>
                <Text style={styles.avatarCaption}>{avatar.label}</Text>
              </Animated.View>
            </View>
          </View>

          <View style={styles.sectionSwitchRow}>
            <TouchableOpacity
              style={[styles.sectionSwitchBtn, activeSection === 'play' && styles.sectionSwitchActive]}
              onPress={() => setActiveSection('play')}
            >
              <Text
                style={[
                  styles.sectionSwitchText,
                  activeSection === 'play' && styles.sectionSwitchTextActive,
                ]}
              >
                🧩 Gioca
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.sectionSwitchBtn,
                activeSection === 'lessons' && styles.sectionSwitchActive,
              ]}
              onPress={() => setActiveSection('lessons')}
            >
              <Text
                style={[
                  styles.sectionSwitchText,
                  activeSection === 'lessons' && styles.sectionSwitchTextActive,
                ]}
              >
                📚 Lezioni
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.sectionSwitchBtn,
                activeSection === 'install' && styles.sectionSwitchActive,
              ]}
              onPress={() => setActiveSection('install')}
            >
              <Text
                style={[
                  styles.sectionSwitchText,
                  activeSection === 'install' && styles.sectionSwitchTextActive,
                ]}
              >
                📲 APK
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.sectionSwitchBtn,
                activeSection === 'history' && styles.sectionSwitchActive,
              ]}
              onPress={() => {
                persistCurrentToHistory(grid, 'Salvato aprendo la cronologia');
                setActiveSection('history');
                reloadHistoryFromAllSources();
              }}
            >
              <Text
                style={[
                  styles.sectionSwitchText,
                  activeSection === 'history' && styles.sectionSwitchTextActive,
                ]}
              >
                📊 ({history.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeSection === 'install' ? (
            <View style={styles.installContainerCard}>
              <Text style={styles.sectionTitle}>Installazione App APK su Android</Text>
              <Text style={styles.interactionHelp}>
                Scarica l’artefatto APK generato tramite EAS Build e installalo direttamente sul tuo dispositivo Android seguendo questi passaggi.
              </Text>

              <View style={styles.apkLinkBox}>
                <Text style={styles.apkLinkLabel}>Link diretto APK (EAS Artifact):</Text>
                <Text selectable style={styles.apkLinkText}>
                  {APK_DOWNLOAD_URL}
                </Text>

                <View style={styles.apkButtonsRow}>
                  <TouchableOpacity
                    style={styles.apkPrimaryBtn}
                    onPress={handleOpenApkDownload}
                  >
                    <Text style={styles.apkPrimaryBtnText}>⬇️ Scarica APK</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.apkSecondaryBtn}
                    onPress={handleShareApkLink}
                  >
                    <Text style={styles.apkSecondaryBtnText}>📤 Condividi Link</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.installStepsList}>
                {APK_INSTALL_STEPS.map((item) => (
                  <View key={item.step} style={styles.installStepCard}>
                    <View style={styles.installStepHeader}>
                      <View style={styles.installStepBadge}>
                        <Text style={styles.installStepBadgeText}>{item.step}</Text>
                      </View>
                      <Text style={styles.installStepTitle}>{item.title}</Text>
                    </View>
                    <Text style={styles.installStepDetail}>{item.detail}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : activeSection === 'lessons' ? (
            <View style={styles.lessonsContainerCard}>
              <Text style={styles.sectionTitle}>Corso Base per Principianti (Da Zero)</Text>
              <Text style={styles.interactionHelp}>
                Non hai mai giocato a Sudoku? Segui queste 4 brevi lezioni in ordine: nessun calcolo complicato, solo logica passo dopo passo.
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.lessonTabsRow}
              >
                {BEGINNER_LESSONS.map((lesson, idx) => {
                  const active = idx === selectedLessonIndex;
                  return (
                    <TouchableOpacity
                      key={lesson.id}
                      style={[styles.lessonTabPill, active && styles.lessonTabPillActive]}
                      onPress={() => setSelectedLessonIndex(idx)}
                    >
                      <Text
                        style={[
                          styles.lessonTabText,
                          active && styles.lessonTabTextActive,
                        ]}
                      >
                        Lezione {idx + 1}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.lessonDetailCard}>
                <View style={styles.lessonBadgeRow}>
                  <Text style={styles.lessonBadgeText}>{activeLesson.badge}</Text>
                  <TouchableOpacity
                    style={styles.speechBtn}
                    onPress={() =>
                      toggleSpeakExplanation(
                        `${activeLesson.title}. ${activeLesson.summary}. ${activeLesson.exampleExplanation}`
                      )
                    }
                  >
                    <Text style={styles.speechBtnText}>
                      {isSpeaking ? '⏹ Stop Voce' : '🔊 Ascolta'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.lessonTitle}>{activeLesson.title}</Text>
                <Text style={styles.lessonSummary}>{activeLesson.summary}</Text>

                <View style={styles.lessonPointsBox}>
                  {activeLesson.points.map((pt, i) => (
                    <Text key={i} style={styles.lessonPointItem}>
                      • {pt}
                    </Text>
                  ))}
                </View>

                <Text style={styles.lessonExampleTitle}>{activeLesson.exampleTitle}</Text>
                <View style={styles.lessonBoardWrapper}>
                  {renderColoredBoard(activeLesson.exampleGrid, activeLesson.exampleGrid, null, {
                    interactive: false,
                    allowHintHighlight: false,
                    highlightCellOverride: activeLesson.exampleHighlight,
                  })}
                </View>

                <Text style={styles.lessonExplanationText}>
                  {activeLesson.exampleExplanation}
                </Text>

                <TouchableOpacity
                  style={styles.lessonTryBtn}
                  onPress={() => loadLessonBoardIntoPlay(activeLesson)}
                >
                  <Text style={styles.lessonTryBtnText}>
                    ▶️ Prova questo schema in "Gioca"
                  </Text>
                </TouchableOpacity>

                <View style={styles.lessonNavRow}>
                  <TouchableOpacity
                    style={[
                      styles.lessonNavBtn,
                      selectedLessonIndex === 0 && styles.lessonNavBtnDisabled,
                    ]}
                    disabled={selectedLessonIndex === 0}
                    onPress={() => setSelectedLessonIndex((prev) => Math.max(0, prev - 1))}
                  >
                    <Text style={styles.lessonNavBtnText}>← Precedente</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.lessonNavBtn,
                      selectedLessonIndex === BEGINNER_LESSONS.length - 1 &&
                        styles.lessonNavBtnDisabled,
                    ]}
                    disabled={selectedLessonIndex === BEGINNER_LESSONS.length - 1}
                    onPress={() =>
                      setSelectedLessonIndex((prev) =>
                        Math.min(BEGINNER_LESSONS.length - 1, prev + 1)
                      )
                    }
                  >
                    <Text style={styles.lessonNavBtnText}>Prossima →</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : activeSection === 'play' ? (
            <>
              <View style={styles.modeCard}>
                <Text style={styles.modeLabel}>1. Cosa vuoi che faccia il server AI sulla foto:</Text>
                <View style={styles.modeRow}>
                  <TouchableOpacity
                    style={[styles.modePill, selectedMode === 'move' && styles.modePillActive]}
                    onPress={() => handleSelectMode('move')}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        selectedMode === 'move' && styles.modePillTextActive,
                      ]}
                    >
                      ✅ Verifica Mossa Corretta
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.modePill, selectedMode === 'solve' && styles.modePillActive]}
                    onPress={() => handleSelectMode('solve')}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        selectedMode === 'solve' && styles.modePillTextActive,
                      ]}
                    >
                      🧩 Risolvi Sudoku
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.buttonGroup}>
                <TouchableOpacity style={styles.primaryButton} onPress={takePhotoWithCamera}>
                  <Text style={styles.primaryButtonText}>
                    📷 {Platform.OS === 'web' ? 'Scatta Foto (Webcam)' : 'Scatta Foto'} (
                    {selectedMode === 'move' ? 'Mossa' : 'Risolvi'})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.secondaryButton} onPress={pickImageFromGallery}>
                  <Text style={styles.secondaryButtonText}>
                    🖼️ Scegli da Galleria ({selectedMode === 'move' ? 'Mossa' : 'Risolvi'})
                  </Text>
                </TouchableOpacity>

                <Text style={styles.photoTipText}>
                  💡 Suggerimento: ritaglia il Sudoku il più possibile a filo dei 4 bordi. Se la foto è inclinata, usa "🎯 Calibra Bordi" sull'anteprima.
                </Text>

                <View style={styles.randomCard}>
                  <Text style={styles.randomCardLabel}>
                    🎲 Oppure genera un Sudoku Random (scegli difficoltà):
                  </Text>
                  <View style={styles.difficultyRow}>
                    {Object.values(DIFFICULTY_CONFIG).map((diff) => {
                      const active = randomDifficulty === diff.key;
                      return (
                        <TouchableOpacity
                          key={diff.key}
                          style={[styles.diffPill, active && styles.diffPillActive]}
                          onPress={() => setRandomDifficulty(diff.key)}
                        >
                          <Text
                            style={[styles.diffPillText, active && styles.diffPillTextActive]}
                          >
                            {diff.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    style={styles.randomGenerateBtn}
                    onPress={() => generateRandomSudokuAction(selectedMode, randomDifficulty)}
                  >
                    <Text style={styles.randomButtonText}>
                      🎲 Genera Sudoku Random ({DIFFICULTY_CONFIG[randomDifficulty].label})
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {image && (
                <View style={styles.imageCard}>
                  <View style={styles.overlayWrapper}>
                    <Image
                      source={{ uri: image }}
                      style={styles.previewImage}
                      resizeMode="cover"
                    />

                    {showOverlay && hasGrid && (
                      <View
                        pointerEvents={calibratingOverlay ? 'box-none' : 'none'}
                        style={styles.overlayGrid}
                      >
                        <View style={styles.arStatusPill}>
                          <Text style={styles.arStatusText}>
                            {calibratingOverlay
                              ? 'Trascina i 4 pallini sugli angoli'
                              : solvedGrid
                              ? 'AR: Griglia Risolta'
                              : hasActiveHint
                              ? `AR: R${moveHint.row + 1} C${moveHint.col + 1} → ${moveHint.valore}`
                              : 'AR: Attivo'}
                          </Text>
                        </View>

                        {arCellsLayout.map((cell) => (
                          <View
                            key={cell.key}
                            pointerEvents="none"
                            style={[
                              styles.overlayQuadCell,
                              calibratingOverlay && styles.overlayQuadCellCalibrate,
                              {
                                left: cell.leftPct,
                                top: cell.topPct,
                                width: cell.widthPct,
                                height: cell.heightPct,
                              },
                            ]}
                          >
                            {cell.overlayNum !== '' ? (
                              <View
                                style={[
                                  styles.overlayBadge,
                                  cell.overlayNum === '•' && styles.overlayDotBadge,
                                  cell.isTarget && styles.overlayTargetBadge,
                                ]}
                              >
                                <Text style={styles.overlayNumText}>{cell.overlayNum}</Text>
                              </View>
                            ) : null}
                          </View>
                        ))}

                        {calibratingOverlay &&
                          ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'].map((key) => (
                            <CornerDragHandle
                              key={key}
                              cornerKey={key}
                              point={overlayCorners[key]}
                              onMoveCorner={handleUpdateCorner}
                            />
                          ))}
                      </View>
                    )}
                  </View>

                  {calibratingOverlay && (
                    <Text style={styles.calibrateHelpText}>
                      Sposta i 4 pallini viola sui 4 vertici esterni della griglia Sudoku nella foto, poi premi "Fine Calibrazione".
                    </Text>
                  )}

                  <View style={styles.imageActionsRow}>
                    {hasGrid && (
                      <TouchableOpacity
                        style={styles.overlayToggleBtn}
                        onPress={() => setShowOverlay((prev) => !prev)}
                      >
                        <Text style={styles.overlayToggleText}>
                          {showOverlay ? '👁️ Nascondi AR' : '👁️ Mostra AR'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {hasGrid && showOverlay && (
                      <TouchableOpacity
                        style={[
                          styles.calibrateBtn,
                          calibratingOverlay && styles.calibrateBtnActive,
                        ]}
                        onPress={() => setCalibratingOverlay((prev) => !prev)}
                      >
                        <Text
                          style={[
                            styles.calibrateBtnText,
                            calibratingOverlay && styles.calibrateBtnTextActive,
                          ]}
                        >
                          {calibratingOverlay ? '✓ Fine Calibrazione' : '🎯 Calibra Bordi'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {calibratingOverlay && (
                      <TouchableOpacity
                        style={styles.resetBtn}
                        onPress={() =>
                          setOverlayCorners(normalizeGridCorners(DEFAULT_GRID_CORNERS))
                        }
                      >
                        <Text style={styles.resetBtnText}>↺ Reset Bordi</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.resetBtn} onPress={resetAll}>
                      <Text style={styles.resetBtnText}>↺ Nuova Foto</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {loading && (
                <View style={styles.loadingCard}>
                  <ActivityIndicator size="large" color="#6b21a8" />
                  <Text style={styles.loadingText}>
                    {loadingLabel || 'Elaborazione in corso...'}
                  </Text>
                </View>
              )}

              {errorMsg ? (
                <View style={styles.errorCard}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              {hasGrid && (
                <View style={styles.gridCard}>
                  <Text style={styles.sectionTitle}>
                    {solvedGrid ? 'Griglia Completata' : 'Griglia 9x9 Interattiva'}
                  </Text>

                  <View style={styles.liveStatsBanner}>
                    <Text style={styles.statRightText}>✅ Giusti: {currentStats.rightCount}</Text>
                    <Text style={styles.statWrongText}>❌ Sbagliati: {currentStats.wrongCount}</Text>
                    <Text style={styles.statPctText}>📈 {currentStats.accuracyPct}%</Text>
                  </View>

                  {!solvedGrid && (
                    <View style={styles.interactionBar}>
                      {[
                        { key: 'edit', label: '✏️ Correggi Cella' },
                        { key: 'cell', label: '📍 Verifica Cella' },
                        { key: 'block', label: '⬜ Verifica Blocco' },
                      ].map((tab) => (
                        <TouchableOpacity
                          key={tab.key}
                          style={[
                            styles.interactionTab,
                            gridInteraction === tab.key && styles.interactionTabActive,
                          ]}
                          onPress={() => {
                            setGridInteraction(tab.key);
                            setLastEditedCell(null);
                            setMoveHint(null);
                            setErrorMsg('');
                          }}
                        >
                          <Text
                            style={[
                              styles.interactionTabText,
                              gridInteraction === tab.key && styles.interactionTabTextActive,
                            ]}
                          >
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {!solvedGrid && gridInteraction === 'block' && (
                    <View style={styles.blockSelectorGrid}>
                      {[0, 1, 2].map((br) => (
                        <View key={br} style={styles.blockSelectorRow}>
                          {[0, 1, 2].map((bc) => {
                            const active = chosenBlock.br === br && chosenBlock.bc === bc;
                            return (
                              <TouchableOpacity
                                key={bc}
                                style={[styles.blockBtn, active && styles.blockBtnActive]}
                                onPress={() => handleSelectBlockButton(br, bc)}
                              >
                                <Text
                                  style={[
                                    styles.blockBtnText,
                                    active && styles.blockBtnTextActive,
                                  ]}
                                >
                                  Blocco ({br + 1},{bc + 1})
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  )}

                  <Text style={styles.interactionHelp}>{getInteractionHelpText()}</Text>

                  {renderColoredBoard(activeGrid, initialGrid, solutionGrid, {
                    interactive: true,
                    allowHintHighlight: true,
                  })}

                  {!solvedGrid && gridInteraction === 'edit' && selectedCell && (
                    <View style={styles.keypad}>
                      <Text style={styles.keypadTitle}>
                        Cella R{selectedCell.row + 1} · C{selectedCell.col + 1} (attuale:{' '}
                        {grid[selectedCell.row][selectedCell.col] || 'vuota'}):
                      </Text>
                      <View style={styles.keypadRow}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((num) => (
                          <TouchableOpacity
                            key={num}
                            style={[styles.keyBtn, num === 0 && styles.keyBtnClear]}
                            onPress={() => setCellValue(num)}
                          >
                            <Text style={styles.keyText}>{num === 0 ? '✕' : num}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={styles.actionHalfPrimary}
                      onPress={() => runSuggestMove(grid)}
                    >
                      <Text style={styles.actionHalfPrimaryText}>✅ Verifica Mossa Corretta</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.actionHalfSecondary}
                      onPress={() => {
                        persistCurrentToHistory(grid, 'Salvato manualmente in cronologia');
                        Alert.alert(
                          'Cronologia aggiornata',
                          `Salvato in modo permanente: ${currentStats.rightCount} giusti, ${currentStats.wrongCount} sbagliati (${currentStats.accuracyPct}%).`
                        );
                      }}
                    >
                      <Text style={styles.actionHalfSecondaryText}>💾 Salva Storico</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.solveFullBtn}
                    onPress={() => runSolveSudoku(grid)}
                  >
                    <Text style={styles.solveFullBtnText}>🧩 Risolvi Sudoku Completo</Text>
                  </TouchableOpacity>
                </View>
              )}

              {hasActiveHint && (
                <View style={styles.hintCard}>
                  <View style={styles.hintHeaderRow}>
                    <Text style={styles.sectionTitle}>Tutor Logico — Hint Progressivi</Text>

                    {hintLevel >= 3 && (
                      <TouchableOpacity
                        style={styles.speechBtn}
                        onPress={() => toggleSpeakExplanation(moveHint.spiegazione)}
                      >
                        <Text style={styles.speechBtnText}>
                          {isSpeaking ? '⏹ Stop Voce' : '🔊 Ascolta'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {typeof moveHint.isRight === 'boolean' && (
                    <View
                      style={[
                        styles.verdictBadge,
                        moveHint.isRight ? styles.verdictRight : styles.verdictWrong,
                      ]}
                    >
                      <Text style={styles.verdictText}>
                        {moveHint.isRight
                          ? '✅ Mossa giusta! Il numero inserito è corretto.'
                          : '❌ Mossa sbagliata: controlla il valore corretto.'}
                      </Text>
                    </View>
                  )}

                  <View style={styles.hintStepsRow}>
                    {[
                      { lvl: 1, label: '1. Blocco' },
                      { lvl: 2, label: '2. Cella' },
                      { lvl: 3, label: '3. Valore & Logica' },
                    ].map((step) => (
                      <TouchableOpacity
                        key={step.lvl}
                        style={[styles.stepPill, hintLevel === step.lvl && styles.stepPillActive]}
                        onPress={() => setHintLevel(step.lvl)}
                      >
                        <Text
                          style={[
                            styles.stepPillText,
                            hintLevel === step.lvl && styles.stepPillTextActive,
                          ]}
                        >
                          {step.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {hintLevel >= 1 && (
                    <Text style={styles.hintLine}>
                      • <Text style={styles.bold}>Blocco 3x3:</Text> Riga{' '}
                      {Math.floor(moveHint.row / 3) * 3 + 1}–{Math.floor(moveHint.row / 3) * 3 + 3},
                      Colonna {Math.floor(moveHint.col / 3) * 3 + 1}–
                      {Math.floor(moveHint.col / 3) * 3 + 3}
                    </Text>
                  )}

                  {hintLevel >= 2 && (
                    <Text style={styles.hintLine}>
                      • <Text style={styles.bold}>Cella target:</Text> Riga {moveHint.row + 1},
                      Colonna {moveHint.col + 1}
                    </Text>
                  )}

                  {hintLevel >= 3 && (
                    <>
                      {moveHint.valore ? (
                        <Text style={styles.hintValueBadge}>Valore suggerito: {moveHint.valore}</Text>
                      ) : null}
                      <Text style={styles.hintExplanation}>{moveHint.spiegazione}</Text>
                    </>
                  )}
                </View>
              )}
            </>
          ) : (
            <View style={styles.historyContainerCard}>
              <View style={styles.historyHeaderRow}>
                <Text style={styles.sectionTitle}>
                  Cronologia Permanente Sudoku (Completati e Incompleti)
                </Text>
                <TouchableOpacity
                  style={styles.syncHistoryBtn}
                  onPress={reloadHistoryFromAllSources}
                  disabled={syncingHistory}
                >
                  <Text style={styles.syncHistoryBtnText}>
                    {syncingHistory ? '⏳' : '🔄 Sincronizza'}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.interactionHelp}>
                I dati vengono sincronizzati sul server (/api/history) oltre che salvati in locale, così non vanno persi nemmeno se su Vercel vengono eliminati cookies o dati del browser.
              </Text>

              {history.length === 0 ? (
                <Text style={styles.emptyHistoryText}>
                  Nessun Sudoku registrato ancora. Inserisci almeno un numero nella griglia per salvarlo automaticamente nella cronologia permanente.
                </Text>
              ) : (
                history.map((item) => {
                  const isSelected = selectedHistoryId === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.historyEntryCard, isSelected && styles.historyEntrySelected]}
                      onPress={() => setSelectedHistoryId(isSelected ? null : item.id)}
                    >
                      <View style={styles.historyTopRow}>
                        <Text style={styles.historyStatusBadge}>
                          {item.status === 'Completato' ? '🏁 Completato' : '⏳ Incompleto'} •{' '}
                          {item.savedAt}
                        </Text>
                        <Text style={styles.statPctText}>{item.accuracyPct}%</Text>
                      </View>

                      <View style={styles.liveStatsBanner}>
                        <Text style={styles.statRightText}>Giusti: {item.rightCount}</Text>
                        <Text style={styles.statWrongText}>Sbagliati: {item.wrongCount}</Text>
                        <Text style={styles.statPctText}>Precisione: {item.accuracyPct}%</Text>
                      </View>

                      {item.note ? <Text style={styles.historyNote}>{item.note}</Text> : null}
                    </TouchableOpacity>
                  );
                })
              )}

              {selectedHistoryItem && (
                <View style={styles.historyDetailBox}>
                  <Text style={styles.sectionTitle}>
                    Dettaglio Griglia ({selectedHistoryItem.status}) — {selectedHistoryItem.accuracyPct}%
                  </Text>
                  <Text style={styles.historyDetailSummary}>
                    Numeri giusti: {selectedHistoryItem.rightCount} • Numeri sbagliati:{' '}
                    {selectedHistoryItem.wrongCount} • Percentuale: {selectedHistoryItem.accuracyPct}%
                  </Text>

                  {renderColoredBoard(
                    selectedHistoryItem.userGrid,
                    selectedHistoryItem.initialGrid,
                    selectedHistoryItem.solutionGrid,
                    { interactive: false, allowHintHighlight: false }
                  )}
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {Platform.OS === 'web' && (
          <Modal
            visible={webcamModalVisible}
            transparent
            animationType="fade"
            onRequestClose={closeWebcamModal}
          >
            <View style={styles.webcamBackdrop}>
              <View style={styles.webcamCard}>
                <Text style={styles.webcamTitle}>Allinea il Sudoku dentro il mirino</Text>
                {webcamError ? (
                  <Text style={styles.webcamErrorText}>{webcamError}</Text>
                ) : (
                  <View style={styles.webcamVideoBox}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        minWidth: '100%',
                        minHeight: '100%',
                        width: 'auto',
                        height: 'auto',
                        objectFit: 'cover',
                        display: 'block',
                        backgroundColor: '#111827',
                      }}
                    />

                    {/* Mirino guida 9x9 centrato sull'area 1:1 catturata */}
                    <View pointerEvents="none" style={styles.webcamGuideOverlay}>
                      <View style={styles.webcamGuideFrame}>
                        {Array.from({ length: 9 }).map((_, rIdx) => (
                          <View key={rIdx} style={styles.webcamGuideRow}>
                            {Array.from({ length: 9 }).map((__, cIdx) => (
                              <View
                                key={cIdx}
                                style={[
                                  styles.webcamGuideCell,
                                  cIdx % 3 === 2 && cIdx !== 8 && styles.webcamGuideRightThick,
                                  rIdx % 3 === 2 && rIdx !== 8 && styles.webcamGuideBottomThick,
                                ]}
                              />
                            ))}
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                )}

                <View style={styles.webcamActions}>
                  {!webcamError && (
                    <TouchableOpacity
                      style={styles.webcamCaptureBtn}
                      onPress={captureFromWebWebcam}
                    >
                      <Text style={styles.webcamCaptureText}>📸 Cattura Foto</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.webcamCloseBtn} onPress={closeWebcamModal}>
                    <Text style={styles.webcamCloseText}>Chiudi</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3e8ff',
  },
  scrollContainer: {
    padding: 18,
    alignItems: 'center',
    paddingBottom: 42,
  },
  headerCard: {
    width: '100%',
    backgroundColor: '#581c87',
    paddingVertical: 20,
    paddingHorizontal: 18,
    borderRadius: 20,
    marginBottom: 14,
    elevation: 5,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#e9d5ff',
    marginTop: 5,
  },
  avatarBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    minWidth: 88,
  },
  avatarEmoji: {
    fontSize: 26,
  },
  avatarCaption: {
    fontSize: 10,
    fontWeight: '700',
    color: '#581c87',
    marginTop: 2,
    textAlign: 'center',
  },
  sectionSwitchRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 5,
    marginBottom: 14,
  },
  sectionSwitchBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 3,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#d8b4fe',
    alignItems: 'center',
  },
  sectionSwitchActive: {
    backgroundColor: '#581c87',
    borderColor: '#4c1d95',
  },
  sectionSwitchText: {
    fontWeight: '700',
    fontSize: 11.5,
    color: '#581c87',
  },
  sectionSwitchTextActive: {
    color: '#ffffff',
  },
  installContainerCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  apkLinkBox: {
    backgroundColor: '#faf5ff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#d8b4fe',
    marginBottom: 14,
    gap: 8,
  },
  apkLinkLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#581c87',
  },
  apkLinkText: {
    fontSize: 11.5,
    color: '#334155',
    backgroundColor: '#ffffff',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  apkButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  apkPrimaryBtn: {
    flex: 1,
    backgroundColor: '#7c3aed',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  apkPrimaryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12.5,
  },
  apkSecondaryBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#7c3aed',
  },
  apkSecondaryBtnText: {
    color: '#581c87',
    fontWeight: '700',
    fontSize: 12.5,
  },
  installStepsList: {
    gap: 10,
  },
  installStepCard: {
    backgroundColor: '#faf5ff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  installStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  installStepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#581c87',
    alignItems: 'center',
    justifyContent: 'center',
  },
  installStepBadgeText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
  },
  installStepTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#3b0764',
  },
  installStepDetail: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  lessonsContainerCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  lessonTabsRow: {
    gap: 8,
    paddingBottom: 12,
  },
  lessonTabPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#f3e8ff',
    borderWidth: 1,
    borderColor: '#d8b4fe',
  },
  lessonTabPillActive: {
    backgroundColor: '#7c3aed',
    borderColor: '#581c87',
  },
  lessonTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#581c87',
  },
  lessonTabTextActive: {
    color: '#ffffff',
  },
  lessonDetailCard: {
    backgroundColor: '#faf5ff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  lessonBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  lessonBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6b21a8',
    backgroundColor: '#ede9fe',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  lessonTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#3b0764',
    marginBottom: 6,
  },
  lessonSummary: {
    fontSize: 13.5,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 10,
  },
  lessonPointsBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e9d5ff',
    marginBottom: 12,
    gap: 6,
  },
  lessonPointItem: {
    fontSize: 13,
    color: '#1e293b',
    lineHeight: 19,
  },
  lessonExampleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#581c87',
    marginBottom: 8,
  },
  lessonBoardWrapper: {
    alignItems: 'center',
    marginBottom: 10,
  },
  lessonExplanationText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
    marginBottom: 12,
  },
  lessonTryBtn: {
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  lessonTryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13.5,
  },
  lessonNavRow: {
    flexDirection: 'row',
    gap: 10,
  },
  lessonNavBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c4b5fd',
    alignItems: 'center',
  },
  lessonNavBtnDisabled: {
    opacity: 0.45,
  },
  lessonNavBtnText: {
    color: '#581c87',
    fontWeight: '700',
    fontSize: 12.5,
  },
  cellLessonTarget: {
    backgroundColor: '#fef08a',
    borderColor: '#ca8a04',
    borderWidth: 1.5,
  },
  cellTextLessonTarget: {
    fontWeight: '800',
    color: '#854d0e',
  },
  modeCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  modeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#581c87',
    marginBottom: 10,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modePill: {
    flexGrow: 1,
    minWidth: '45%',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#f3e8ff',
    borderWidth: 1.5,
    borderColor: '#d8b4fe',
    alignItems: 'center',
  },
  modePillActive: {
    backgroundColor: '#7c3aed',
    borderColor: '#581c87',
  },
  modePillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#581c87',
    textAlign: 'center',
  },
  modePillTextActive: {
    color: '#ffffff',
  },
  interactionBar: {
    flexDirection: 'row',
    width: '100%',
    gap: 6,
    marginBottom: 10,
  },
  interactionTab: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: '#faf5ff',
    borderWidth: 1,
    borderColor: '#d8b4fe',
    alignItems: 'center',
  },
  interactionTabActive: {
    backgroundColor: '#6b21a8',
    borderColor: '#4c1d95',
  },
  interactionTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#581c87',
    textAlign: 'center',
  },
  interactionTabTextActive: {
    color: '#ffffff',
  },
  interactionHelp: {
    width: '100%',
    fontSize: 12,
    color: '#475569',
    marginBottom: 12,
    lineHeight: 17,
  },
  blockSelectorGrid: {
    width: '100%',
    marginBottom: 10,
    gap: 6,
  },
  blockSelectorRow: {
    flexDirection: 'row',
    gap: 6,
  },
  blockBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
  },
  blockBtnActive: {
    backgroundColor: '#7c3aed',
  },
  blockBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#581c87',
  },
  blockBtnTextActive: {
    color: '#ffffff',
  },
  buttonGroup: {
    width: '100%',
    gap: 12,
    marginBottom: 16,
  },
  primaryButton: {
    backgroundColor: '#7c3aed',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    elevation: 3,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#ffffff',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#7c3aed',
  },
  secondaryButtonText: {
    color: '#7c3aed',
    fontSize: 16,
    fontWeight: '700',
  },
  photoTipText: {
    fontSize: 12,
    color: '#581c87',
    lineHeight: 17,
    paddingHorizontal: 4,
  },
  randomCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#d8b4fe',
    gap: 10,
  },
  randomCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#581c87',
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  diffPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f3e8ff',
    borderWidth: 1.5,
    borderColor: '#d8b4fe',
    alignItems: 'center',
  },
  diffPillActive: {
    backgroundColor: '#581c87',
    borderColor: '#4c1d95',
  },
  diffPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#581c87',
  },
  diffPillTextActive: {
    color: '#ffffff',
  },
  randomGenerateBtn: {
    width: '100%',
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  randomButtonText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  imageCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  overlayWrapper: {
    width: OVERLAY_BOX_SIZE,
    height: OVERLAY_BOX_SIZE,
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    zIndex: 1,
  },
  overlayGrid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 2,
  },
  arStatusPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    zIndex: 3,
    backgroundColor: 'rgba(88, 28, 135, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  arStatusText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  overlayQuadCell: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayQuadCellCalibrate: {
    borderWidth: 0.6,
    borderColor: 'rgba(124, 58, 237, 0.55)',
    backgroundColor: 'rgba(124, 58, 237, 0.06)',
  },
  overlayBadge: {
    backgroundColor: 'rgba(124, 58, 237, 0.92)',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  overlayDotBadge: {
    backgroundColor: 'rgba(124, 58, 237, 0.55)',
    paddingHorizontal: 5,
  },
  overlayTargetBadge: {
    backgroundColor: 'rgba(22, 163, 74, 0.95)',
  },
  overlayNumText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  cornerHandle: {
    position: 'absolute',
    width: 28,
    height: 28,
    marginLeft: -14,
    marginTop: -14,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerHandleDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#7c3aed',
    borderWidth: 2.5,
    borderColor: '#ffffff',
    elevation: 4,
  },
  calibrateHelpText: {
    marginTop: 8,
    fontSize: 11.5,
    color: '#581c87',
    textAlign: 'center',
    lineHeight: 16,
  },
  imageActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  overlayToggleBtn: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#ede9fe',
  },
  overlayToggleText: {
    color: '#5b21b6',
    fontWeight: '700',
    fontSize: 12,
  },
  calibrateBtn: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#f3e8ff',
    borderWidth: 1,
    borderColor: '#7c3aed',
  },
  calibrateBtnActive: {
    backgroundColor: '#7c3aed',
  },
  calibrateBtnText: {
    color: '#581c87',
    fontWeight: '700',
    fontSize: 12,
  },
  calibrateBtnTextActive: {
    color: '#ffffff',
  },
  resetBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f3e8ff',
  },
  resetBtnText: {
    color: '#581c87',
    fontWeight: '600',
    fontSize: 12,
  },
  loadingCard: {
    marginVertical: 16,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: '#581c87',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorCard: {
    width: '100%',
    backgroundColor: '#fef2f2',
    borderColor: '#ef4444',
    borderWidth: 1,
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
  },
  errorText: {
    color: '#991b1b',
    fontSize: 14,
  },
  gridCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  liveStatsBanner: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#faf5ff',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e9d5ff',
    marginBottom: 10,
  },
  statRightText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803d',
  },
  statWrongText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#b91c1c',
  },
  statPctText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#581c87',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#581c87',
    marginBottom: 10,
    flexShrink: 1,
  },
  board: {
    borderWidth: 2.5,
    borderColor: '#581c87',
    backgroundColor: '#ffffff',
  },
  boardRow: {
    flexDirection: 'row',
  },
  cell: {
    width: 34,
    height: 34,
    borderWidth: 0.6,
    borderColor: '#d8b4fe',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  cellRightThick: {
    borderRightWidth: 2.2,
    borderRightColor: '#581c87',
  },
  cellBottomThick: {
    borderBottomWidth: 2.2,
    borderBottomColor: '#581c87',
  },
  cellRightGreen: {
    backgroundColor: '#dcfce7',
    borderColor: '#16a34a',
  },
  cellWrongRed: {
    backgroundColor: '#fee2e2',
    borderColor: '#dc2626',
  },
  cellBlockHint: {
    backgroundColor: '#f3e8ff',
  },
  cellTargetHint: {
    backgroundColor: '#e9d5ff',
    borderColor: '#7c3aed',
    borderWidth: 1.5,
  },
  cellSelected: {
    backgroundColor: '#ddd6fe',
    borderColor: '#581c87',
    borderWidth: 1.5,
  },
  cellAiSolved: {
    backgroundColor: '#faf5ff',
  },
  cellText: {
    fontSize: 15,
    color: '#1e293b',
  },
  cellTextOriginal: {
    fontWeight: '800',
    color: '#3b0764',
  },
  cellTextRightGreen: {
    fontWeight: '800',
    color: '#15803d',
  },
  cellTextWrongRed: {
    fontWeight: '800',
    color: '#b91c1c',
  },
  cellTextAi: {
    fontWeight: '700',
    color: '#7c3aed',
  },
  cellTextHintVal: {
    fontWeight: '800',
    color: '#6b21a8',
  },
  keypad: {
    width: '100%',
    marginTop: 14,
    padding: 10,
    backgroundColor: '#faf5ff',
    borderRadius: 12,
  },
  keypadTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#581c87',
    marginBottom: 8,
  },
  keypadRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  keyBtn: {
    width: 30,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBtnClear: {
    backgroundColor: '#9ca3af',
  },
  keyText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    width: '100%',
  },
  actionHalfPrimary: {
    flex: 1,
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionHalfPrimaryText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12.5,
  },
  actionHalfSecondary: {
    flex: 1,
    backgroundColor: '#f3e8ff',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#7c3aed',
  },
  actionHalfSecondaryText: {
    color: '#581c87',
    fontWeight: '700',
    fontSize: 12.5,
  },
  solveFullBtn: {
    width: '100%',
    marginTop: 8,
    backgroundColor: '#581c87',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  solveFullBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  hintCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 18,
    borderRadius: 18,
    borderLeftWidth: 6,
    borderLeftColor: '#7c3aed',
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  hintHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  speechBtn: {
    backgroundColor: '#7c3aed',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  speechBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  verdictBadge: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
  },
  verdictRight: {
    backgroundColor: '#f0fdf4',
    borderColor: '#22c55e',
  },
  verdictWrong: {
    backgroundColor: '#fef2f2',
    borderColor: '#ef4444',
  },
  verdictText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
  },
  hintStepsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
    marginTop: 4,
  },
  stepPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
  },
  stepPillActive: {
    backgroundColor: '#581c87',
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#581c87',
  },
  stepPillTextActive: {
    color: '#ffffff',
  },
  hintLine: {
    fontSize: 14,
    color: '#1e293b',
    marginBottom: 6,
  },
  bold: {
    fontWeight: '700',
    color: '#581c87',
  },
  hintValueBadge: {
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#7c3aed',
    color: '#ffffff',
    fontWeight: '700',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 14,
  },
  hintExplanation: {
    marginTop: 10,
    fontSize: 14,
    color: '#334155',
    lineHeight: 22,
  },
  historyContainerCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  syncHistoryBtn: {
    backgroundColor: '#ede9fe',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c4b5fd',
  },
  syncHistoryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#581c87',
  },
  emptyHistoryText: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 19,
  },
  historyEntryCard: {
    backgroundColor: '#faf5ff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  historyEntrySelected: {
    borderColor: '#7c3aed',
    borderWidth: 2,
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  historyStatusBadge: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#3b0764',
  },
  historyNote: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 6,
  },
  historyDetailBox: {
    marginTop: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#e9d5ff',
    alignItems: 'center',
  },
  historyDetailSummary: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 10,
    textAlign: 'center',
  },
  webcamBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    padding: 18,
  },
  webcamCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  webcamTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#581c87',
    textAlign: 'center',
  },
  webcamVideoBox: {
    width: 320,
    maxWidth: '100%',
    height: 320,
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#111827',
    position: 'relative',
  },
  webcamGuideOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  webcamGuideFrame: {
    width: '100%',
    height: '100%',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.9)',
  },
  webcamGuideRow: {
    flex: 1,
    flexDirection: 'row',
  },
  webcamGuideCell: {
    flex: 1,
    borderWidth: 0.4,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  webcamGuideRightThick: {
    borderRightWidth: 1.8,
    borderRightColor: 'rgba(255, 255, 255, 0.9)',
  },
  webcamGuideBottomThick: {
    borderBottomWidth: 1.8,
    borderBottomColor: 'rgba(255, 255, 255, 0.9)',
  },
  webcamErrorText: {
    fontSize: 13,
    color: '#991b1b',
    fontWeight: '600',
    lineHeight: 19,
  },
  webcamActions: {
    flexDirection: 'row',
    gap: 10,
  },
  webcamCaptureBtn: {
    flex: 1,
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  webcamCaptureText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13.5,
  },
  webcamCloseBtn: {
    backgroundColor: '#f3e8ff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  webcamCloseText: {
    color: '#581c87',
    fontWeight: '700',
    fontSize: 13.5,
  },
});