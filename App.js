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
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';

const createEmptyGrid = () => Array.from({ length: 9 }, () => Array(9).fill(0));
const cloneGrid = (grid) => grid.map((row) => [...row]);

const SAMPLE_SUDOKU_GRID = [
  [5, 3, 0, 0, 7, 0, 0, 0, 0],
  [6, 0, 0, 1, 9, 5, 0, 0, 0],
  [0, 9, 8, 0, 0, 0, 0, 6, 0],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 0, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [0, 6, 0, 0, 0, 0, 2, 8, 0],
  [0, 0, 0, 4, 1, 9, 0, 0, 5],
  [0, 0, 0, 0, 8, 0, 0, 7, 9],
];

// Catena di fallback richiesta: Gemini 3.5 -> 3.6 -> 3.8
const MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
];
const MODEL_TIMEOUT_MS = 12000;
const LOCAL_HISTORY_STORAGE_KEY = 'ai_sudoku_vision_permanent_history_v1';

// URL server opzionale per APK/Expo Go (sul web usa automaticamente window.location.origin)
const REMOTE_SERVER_URL = '';

function getServerBaseUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return REMOTE_SERVER_URL.trim().replace(/\/+$/, '');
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
  const cleaned = rawText.replace(/```json|```/gi, '').trim();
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

function isValid9x9Grid(candidate) {
  return (
    Array.isArray(candidate) &&
    candidate.length === 9 &&
    candidate.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 9 &&
        row.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 9)
    )
  );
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
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) {
        for (const num of shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
          if (getValidCandidates(grid, r, c).includes(num)) {
            grid[r][c] = num;
            if (fillBoardRandomly(grid)) return true;
            grid[r][c] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
}

function generateRandomSudokuBoard(cluesCount = 34) {
  const solution = createEmptyGrid();
  fillBoardRandomly(solution);
  const puzzle = cloneGrid(solution);
  const positions = shuffleArray(
    Array.from({ length: 81 }, (_, idx) => [Math.floor(idx / 9), idx % 9])
  );
  const toRemove = Math.max(18, Math.min(54, 81 - cluesCount));
  for (let i = 0; i < toRemove; i++) {
    const [r, c] = positions[i];
    puzzle[r][c] = 0;
  }
  return { puzzle, solution };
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
      if (rawText) {
        return {
          text: rawText,
          payload: data,
          modelUsed: data?.model || modelName,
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

function readPermanentHistory() {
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

function writePermanentHistory(items) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_HISTORY_STORAGE_KEY, JSON.stringify(items));
    }
  } catch (_) {}
  global.__SUDOKU_PERMANENT_HISTORY__ = items;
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
      3000
    );
  } catch (_) {}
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

export default function App() {
  const [activeSection, setActiveSection] = useState('play'); // 'play' | 'history'
  const [selectedMode, setSelectedMode] = useState('move'); // 'move' | 'solve'

  // 'edit' | 'cell' | 'block'
  const [gridInteraction, setGridInteraction] = useState('edit');
  const [chosenBlock, setChosenBlock] = useState({ br: 0, bc: 0 });

  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [sessionId, setSessionId] = useState(() => `sudoku-${Date.now()}`);
  const [initialGrid, setInitialGrid] = useState(() => cloneGrid(SAMPLE_SUDOKU_GRID));
  const [solutionGrid, setSolutionGrid] = useState(() => solveSudokuBacktracking(SAMPLE_SUDOKU_GRID));
  const [grid, setGrid] = useState(() => cloneGrid(SAMPLE_SUDOKU_GRID));
  const [hasGrid, setHasGrid] = useState(false);
  const [selectedCell, setSelectedCell] = useState(null);
  const [lastEditedCell, setLastEditedCell] = useState(null);

  const [moveHint, setMoveHint] = useState(null);
  const [hintLevel, setHintLevel] = useState(1);

  const [solvedGrid, setSolvedGrid] = useState(null);

  const [showOverlay, setShowOverlay] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [history, setHistory] = useState(() => readPermanentHistory());
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);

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

  useEffect(() => {
    writePermanentHistory(history);
  }, [history]);

  useEffect(() => {
    if (!hasGrid) return;
    const stats = calculateAttemptStats(grid, initialGrid, solutionGrid);
    if (stats.totalFilledByUser === 0 && !stats.isCompleted) return;

    const record = {
      id: sessionId,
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
      const others = prev.filter((item) => item.id !== sessionId);
      const updated = [record, ...others].slice(0, 80);
      writePermanentHistory(updated);
      return updated;
    });
  }, [hasGrid, grid, initialGrid, solutionGrid, sessionId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const flushHistoryNow = () => {
      const latest = readPermanentHistory();
      writePermanentHistory(latest);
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
      const others = prev.filter((item) => item.id !== sessionId);
      const next = [record, ...others].slice(0, 80);
      writePermanentHistory(next);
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
          facingMode: 'environment',
          width: { ideal: 640 },
          height: { ideal: 640 },
          aspectRatio: { ideal: 1 },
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
    const srcWidth = videoEl.videoWidth || 640;
    const srcHeight = videoEl.videoHeight || 480;

    if (!srcWidth || !srcHeight) {
      setWebcamError('Webcam non ancora pronta. Attendi un istante e riprova.');
      return;
    }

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
    if (errorMsg) return { emoji: '🤔', label: 'Controlliamo insieme' };
    if (loading) return { emoji: '🧠', label: 'Analizzo la foto...' };
    if (solvedGrid) return { emoji: '🎉', label: 'Sudoku completato!' };
    if (moveHint?.isRight === true) return { emoji: '✅', label: 'Mossa giusta!' };
    if (moveHint?.isRight === false) return { emoji: '❌', label: 'Mossa sbagliata' };
    if (moveHint) return { emoji: '💡', label: 'Mossa trovata!' };
    return { emoji: '🦉', label: 'Pronto ad aiutarti' };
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

  const loadSampleSudoku = (modeToRun = selectedMode) => {
    Speech.stop?.();
    setIsSpeaking(false);
    persistCurrentToHistory(grid, 'Salvato prima del Sudoku di prova');
    const sample = cloneGrid(SAMPLE_SUDOKU_GRID);
    const sol = solveSudokuBacktracking(sample);
    setSessionId(`sudoku-${Date.now()}`);
    setInitialGrid(sample);
    setSolutionGrid(sol);
    setGrid(cloneGrid(sample));
    setHasGrid(true);
    setImage(null);
    setSelectedCell(null);
    setLastEditedCell(null);
    setSolvedGrid(null);
    setErrorMsg('');
    if (modeToRun === 'move') {
      const localMove = verifyOrSuggestMoveLocal(sample, 'edit');
      setMoveHint(localMove.hint || null);
      setHintLevel(1);
    } else {
      setMoveHint(null);
      setSolvedGrid(sol);
    }
  };

  const generateRandomSudokuAction = (modeToRun = selectedMode) => {
    Speech.stop?.();
    setIsSpeaking(false);
    persistCurrentToHistory(grid, 'Salvato prima di un nuovo Sudoku');
    const generated = generateRandomSudokuBoard(34);
    setSessionId(`sudoku-${Date.now()}`);
    setInitialGrid(cloneGrid(generated.puzzle));
    setSolutionGrid(cloneGrid(generated.solution));
    setGrid(cloneGrid(generated.puzzle));
    setHasGrid(true);
    setImage(null);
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

  // Analizza la foto sul server AI (/api/gemini) e restituisce ESATTAMENTE ciò che ha chiesto l'utente ('move' oppure 'solve')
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

    try {
      const requestedTaskDescription =
        modeToRun === 'solve'
          ? 'Estrai la griglia 9x9 dalla foto (0 per le celle vuote) E risolvila completamente. Rispondi SOLO con JSON: {"grid":[[...9x9...]],"solvedGrid":[[...9x9...]]}.'
          : 'Estrai la griglia 9x9 dalla foto (0 per le celle vuote) E suggerisci la prossima mossa valida. Rispondi SOLO con JSON: {"grid":[[...9x9...]],"hint":{"row":0,"col":0,"valore":1,"spiegazione":"..."}}.';

      const outcome = await callAiServerChain({
        prompt: requestedTaskDescription,
        imageBase64: base64Data,
        mode: modeToRun,
        onModelAttempt: (modelName) => {
          setLoadingLabel(`Server AI (${modelName}): elaboro la foto per "${modeToRun === 'solve' ? 'Risolvi Sudoku' : 'Verifica Mossa Corretta'}"...`);
        },
      });

      const parsed = parseJsonLoose(outcome.text);
      const rawGrid = parsed?.grid || parsed?.puzzle || outcome.payload?.grid;

      if (!isValid9x9Grid(rawGrid)) {
        throw new Error(
          `Il server AI (${outcome.modelUsed}) non ha riconosciuto una griglia Sudoku 9x9 valida dalla foto.`
        );
      }

      const cleanGrid = rawGrid.map((r) => [...r]);
      const computedSolution = isValid9x9Grid(parsed?.solvedGrid)
        ? parsed.solvedGrid.map((r) => [...r])
        : solveSudokuBacktracking(cleanGrid);

      persistCurrentToHistory(grid, 'Salvato prima di una nuova foto');
      setSessionId(`sudoku-${Date.now()}`);
      setInitialGrid(cloneGrid(cleanGrid));
      setSolutionGrid(computedSolution);
      setGrid(cloneGrid(cleanGrid));
      setHasGrid(true);

      if (modeToRun === 'solve') {
        const finalSolved = computedSolution || solveSudokuBacktracking(cleanGrid);
        if (!finalSolved) {
          setErrorMsg(
            `Griglia estratta dalla foto tramite ${outcome.modelUsed}, ma non risulta risolvibile. Controlla eventuali cifre errate.`
          );
        } else {
          setSolvedGrid(finalSolved);
          persistCurrentToHistory(finalSolved, `Risolto da foto (${outcome.modelUsed})`);
        }
      } else {
        const aiHint = parsed?.hint || outcome.payload?.hint;
        if (
          aiHint &&
          typeof aiHint.row === 'number' &&
          typeof aiHint.col === 'number' &&
          typeof aiHint.valore === 'number'
        ) {
          setMoveHint({
            row: aiHint.row,
            col: aiHint.col,
            valore: aiHint.valore,
            spiegazione:
              aiHint.spiegazione ||
              `Mossa suggerita da ${outcome.modelUsed} per la griglia nella foto: inserisci ${aiHint.valore} in Riga ${aiHint.row + 1}, Colonna ${aiHint.col + 1}.`,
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

  const resetAll = () => {
    persistCurrentToHistory(grid, 'Salvato prima del reset');
    Speech.stop?.();
    setIsSpeaking(false);
    setImage(null);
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
  const hasOverlayNumbers = Boolean(solvedGrid) || (Boolean(moveHint) && hintLevel >= 3);
  const hasActiveHint = Boolean(moveHint) && !solvedGrid;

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
    { interactive = true, allowHintHighlight = true } = {}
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
                  ]}
                >
                  {displayNumber}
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
                  Foto → Server AI (3.5 → 3.6 → 3.8) • Cronologia Permanente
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
                🧩 Gioca & Tutor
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
              }}
            >
              <Text
                style={[
                  styles.sectionSwitchText,
                  activeSection === 'history' && styles.sectionSwitchTextActive,
                ]}
              >
                📊 Cronologia ({history.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeSection === 'play' ? (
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

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.demoButtonHalf}
                    onPress={() => loadSampleSudoku(selectedMode)}
                  >
                    <Text style={styles.demoButtonText}>🧪 Sudoku di Prova</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.randomButtonHalf}
                    onPress={() => generateRandomSudokuAction(selectedMode)}
                  >
                    <Text style={styles.randomButtonText}>🎲 Sudoku Random</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {image && (
                <View style={styles.imageCard}>
                  <View style={styles.overlayWrapper}>
                    <Image source={{ uri: image }} style={styles.previewImage} />

                    {showOverlay && hasGrid && hasOverlayNumbers && (
                      <View style={styles.overlayGrid}>
                        {Array.from({ length: 9 }).map((_, rIdx) => (
                          <View key={rIdx} style={styles.overlayRow}>
                            {Array.from({ length: 9 }).map((__, cIdx) => {
                              const wasEmpty = grid[rIdx][cIdx] === 0;
                              const isSingleHint =
                                hasActiveHint &&
                                hintLevel >= 3 &&
                                moveHint.row === rIdx &&
                                moveHint.col === cIdx;

                              const overlayNum = solvedGrid
                                ? wasEmpty
                                  ? solvedGrid[rIdx][cIdx]
                                  : ''
                                : isSingleHint
                                ? moveHint.valore
                                : '';

                              return (
                                <View key={cIdx} style={styles.overlayCell}>
                                  {overlayNum !== '' ? (
                                    <View style={styles.overlayBadge}>
                                      <Text style={styles.overlayNumText}>{overlayNum}</Text>
                                    </View>
                                  ) : null}
                                </View>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    )}
                  </View>

                  <View style={styles.imageActionsRow}>
                    {hasGrid && (
                      <TouchableOpacity
                        style={styles.overlayToggleBtn}
                        onPress={() => setShowOverlay((prev) => !prev)}
                      >
                        <Text style={styles.overlayToggleText}>
                          {showOverlay ? '👁️ Nascondi Overlay AR' : '👁️ Mostra Overlay AR'}
                        </Text>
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
              <Text style={styles.sectionTitle}>
                Cronologia Permanente Sudoku (Completati e Incompleti)
              </Text>
              <Text style={styles.interactionHelp}>
                I dati restano salvati anche dopo la chiusura della web app. Tocca un Sudoku per rivedere le caselle giuste in verde, quelle sbagliate in rosso e le statistiche.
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
                <Text style={styles.webcamTitle}>Scatta Foto con Webcam</Text>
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
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        display: 'block',
                        backgroundColor: '#111827',
                      }}
                    />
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
    gap: 8,
    marginBottom: 14,
  },
  sectionSwitchBtn: {
    flex: 1,
    paddingVertical: 11,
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
    fontSize: 13,
    color: '#581c87',
  },
  sectionSwitchTextActive: {
    color: '#ffffff',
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
  demoButtonHalf: {
    flex: 1,
    backgroundColor: '#ede9fe',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c4b5fd',
  },
  demoButtonText: {
    color: '#4c1d95',
    fontSize: 13,
    fontWeight: '700',
  },
  randomButtonHalf: {
    flex: 1,
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  randomButtonText: {
    color: '#ffffff',
    fontSize: 13,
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
    width: 252,
    height: 252,
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  overlayGrid: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(88, 28, 135, 0.14)',
  },
  overlayRow: {
    flex: 1,
    flexDirection: 'row',
  },
  overlayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayBadge: {
    backgroundColor: 'rgba(124, 58, 237, 0.92)',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  overlayNumText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  imageActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  overlayToggleBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#ede9fe',
  },
  overlayToggleText: {
    color: '#5b21b6',
    fontWeight: '700',
    fontSize: 12.5,
  },
  resetBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#f3e8ff',
  },
  resetBtnText: {
    color: '#581c87',
    fontWeight: '600',
    fontSize: 12.5,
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
    width: '100%',
    aspectRatio: 1,
    maxHeight: 360,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#111827',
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