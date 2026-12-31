import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Crown,
  Dices,
  Download,
  Play,
  Settings,
  Users,
  Send,
  Trophy,
  RotateCcw,
  Maximize2,
  Minimize2,
  Flag,
  LogIn,
  Lock,
  Unlock,
  RefreshCw,
  WifiOff,
  Wifi,
  Search,
  Medal,
  Flame,
  Calendar,
} from 'lucide-react';
import { Logo } from './components/Logo';
import { Avatar } from './components/Avatar';
import { AnimatedTimer } from './components/AnimatedTimer';
import { WordHintBar } from './components/WordHintBar';
import { DrawingPad } from './components/DrawingPad';
import { BackWarningModal, SettingsModal, DEFAULT_HOTKEYS } from './components/Modals';
import { LoadingScreen } from './components/LoadingScreen';
import { HomeInfoSection } from './components/HomeInfoSection';
import {
  AVATAR_COLORS,
  AVATAR_EYES,
  AVATAR_HATS,
  AVATAR_MOUTHS,
  GAME_MODES,
} from './data/gameModes';
import {
  CATEGORY_NAMES,
  CATEGORY_LABELS,
  levenshtein,
  pickRandomWords,
} from './data/words';
import { getBotDrawingSteps } from './utils/botDrawings';
import { sound } from './utils/sound';
import { supabase, hasSupabase } from './lib/supabase';
import {
  subscribeRoomsList,
  createSupabaseRoom,
  joinSupabaseRoom,
  findOpenPublicRoom,
  updateSupabaseRoomMeta,
  leaveSupabaseRoom,
  getGlobalServerCapacity,
  isTablesAvailable,
  recordLeaderboardEntry,
  fetchLeaderboard,
} from './lib/supabaseRoom';

const BOT_RANDOM_GUESSES = [
  'apple', 'house', 'dog', 'cat', 'car', 'tree', 'sun', 'star', 'book', 'phone',
  'pizza', 'cake', 'bird', 'fish', 'hat', 'shoe', 'ball', 'clock', 'flower', 'moon',
  'guitar', 'rocket', 'heart', 'boat', 'cheese', 'cloud', 'smile', 'robot', 'crown',
];

const SESSION_KEY = 'doodleblitz_session';

function loadSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(data) {
  try {
    if (data) localStorage.setItem(SESSION_KEY, JSON.stringify(data));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

const HERO_PRESETS = [
  { id: 'hero-1', name: 'Fox', color: '#fb923c', eyes: 'wink', mouth: 'grin', hat: 'cap' },
  { id: 'hero-2', name: 'Cat', color: '#c084fc', eyes: 'star', mouth: 'cat', hat: 'bow' },
  { id: 'hero-3', name: 'Wizard', color: '#38bdf8', eyes: 'cool', mouth: 'mustache', hat: 'halo' },
  { id: 'hero-4', name: 'Panda', color: '#4ade80', eyes: 'happy', mouth: 'tongue', hat: 'beanie' },
  { id: 'hero-5', name: 'Volt', color: '#3b82f6', eyes: 'angry', mouth: 'smirk', hat: 'crown' },
  { id: 'hero-6', name: 'Blaze', color: '#ef4444', eyes: 'wide', mouth: 'cat', hat: 'beanie' },
  { id: 'hero-7', name: 'Sunny', color: '#facc15', eyes: 'dizzy', mouth: 'oh', hat: 'crown' },
  { id: 'hero-8', name: 'Berry', color: '#ec4899', eyes: 'happy', mouth: 'tongue', hat: 'antenna' },
];

const PREMADE_ROOM_NAMES = [
  'Neon Sketch Arena',
  'Blitz Party Lounge',
  'Midnight Doodle Club',
  'Turbo Ink Studio',
  'Chaos Canvas',
  'Pixel Masters Hall',
  'Speed Draw Hub',
  'Rainbow Sketchers',
];

const ROOMS_PER_PAGE = 10;
const LB_KEY = 'doodleblitz_leaderboard';

function saveLocalLeaderboard(entry) {
  try {
    const raw = localStorage.getItem(LB_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.push({ ...entry, playedAt: Date.now() });
    localStorage.setItem(LB_KEY, JSON.stringify(list.slice(-100)));
  } catch {
    // ignore
  }
}

function getLocalLeaderboard(period) {
  const msMap = {
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
    monthly: 30 * 24 * 60 * 60 * 1000,
  };
  const cutoff = Date.now() - (msMap[period] || msMap.daily);
  let stored = [];
  try {
    const raw = localStorage.getItem(LB_KEY);
    stored = raw ? JSON.parse(raw) : [];
  } catch {
    stored = [];
  }
  const combined = stored.filter((e) => (e.playedAt || 0) >= cutoff);
  const byPlayer = new Map();
  for (const e of combined) {
    const key = e.name.toLowerCase();
    const cur = byPlayer.get(key);
    if (!cur) {
      byPlayer.set(key, { ...e });
    } else {
      cur.highScore = Math.max(cur.highScore, e.highScore);
      cur.roundsPlayed = (cur.roundsPlayed || 1) + (e.roundsPlayed || 1);
    }
  }
  return Array.from(byPlayer.values()).sort((a, b) => b.highScore - a.highScore).slice(0, 25);
}

function pickPremadeRoomName() {
  return PREMADE_ROOM_NAMES[Math.floor(Math.random() * PREMADE_ROOM_NAMES.length)];
}

function isLocalWsHost() {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

function makeRandomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function App() {
  // Navigation & PWA
  const [screen, setScreen] = useState('home'); // 'home' | 'lobby' | 'game'
  const [showBackWarning, setShowBackWarning] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scorePopups, setScorePopups] = useState([]);

  // Audio & Preferences
  const [volume, setVolume] = useState(0.7);
  const [muted, setMuted] = useState(false);
  const [showHintLetters, setShowHintLetters] = useState(true);
  const [hotkeys, setHotkeys] = useState(() => {
    try {
      const raw = localStorage.getItem('doodleblitz_hotkeys');
      return raw ? { ...DEFAULT_HOTKEYS, ...JSON.parse(raw) } : DEFAULT_HOTKEYS;
    } catch {
      return DEFAULT_HOTKEYS;
    }
  });

  const handleHotkeysChange = useCallback((next) => {
    setHotkeys(next);
    try {
      localStorage.setItem('doodleblitz_hotkeys', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Player Profile (cached in localStorage; empty by default so no 'Player' text to clear)
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('doodleblitz_name') || '';
    } catch {
      return '';
    }
  });
  const handleNameChange = useCallback((val) => {
    setPlayerName(val);
    try {
      localStorage.setItem('doodleblitz_name', val);
    } catch {
      // ignore
    }
  }, []);
  const [avatar, setAvatar] = useState({
    color: AVATAR_COLORS[0],
    eyes: 'happy',
    mouth: 'smile',
    hat: 'none',
  });

  // Room Config & Codes
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomCode, setRoomCode] = useState(() => makeRandomCode());
  const [customRoomCode, setCustomRoomCode] = useState(() => makeRandomCode());
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [isMatchmaking, setIsMatchmaking] = useState(false);
  const [myOnlineId, setMyOnlineId] = useState('you');
  const [onlineOwnerId, setOnlineOwnerId] = useState('you');
  const [onlineDrawerId, setOnlineDrawerId] = useState(null);
  const [roomError, setRoomError] = useState('');

  const [config, setConfig] = useState({
    botCount: 3,
    maxPlayers: 10,
    modeId: 'classic',
    drawTime: 80,
    rounds: 3,
    wordCount: 3,
    maxHints: 2,
    category: 'All Categories',
    customWordsText: '',
    customOnly: false,
  });

  // Active Game State
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(1);
  const [drawerIndex, setDrawerIndex] = useState(0);
  const [phase, setPhase] = useState('round_intro'); // 'lobby' | 'waiting' | 'round_intro' | 'choosing' | 'drawing' | 'turn_end' | 'game_over'
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const [wordChoices, setWordChoices] = useState([]);
  const [currentWord, setCurrentWord] = useState('');
  const actualWordRef = useRef('');
  const [timeLeft, setTimeLeft] = useState(80);
  const [chooseTimeLeft, setChooseTimeLeft] = useState(15);
  const [revealedIndices, setRevealedIndices] = useState(() => new Set());
  const [hintsUsed, setHintsUsed] = useState(0);
  const [guessedIds, setGuessedIds] = useState(() => new Set());
  const [turnPoints, setTurnPoints] = useState({});
  const [messages, setMessages] = useState([]);
  const [guessInput, setGuessInput] = useState('');
  const [ratingGiven, setRatingGiven] = useState(null);
  const [myKickVotes, setMyKickVotes] = useState(() => new Set());
  const [localKickCounts, setLocalKickCounts] = useState({});
  const [liveRooms, setLiveRooms] = useState([]);
  const [roomTab, setRoomTab] = useState('all'); // 'all' | 'public' | 'private'
  const [roomSearch, setRoomSearch] = useState('');
  const [roomPage, setRoomPage] = useState(1);
  const [customRoomName, setCustomRoomName] = useState(() => pickPremadeRoomName());
  const [homeTab, setHomeTab] = useState('home'); // 'home' | 'rooms' | 'leaderboards'
  const [lbPeriod, setLbPeriod] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [lbEntries, setLbEntries] = useState(() => getLocalLeaderboard('daily'));
  const [lockedPromptRoom, setLockedPromptRoom] = useState(null);
  const [lockedCodeInput, setLockedCodeInput] = useState('');
  const [lobbyIsPrivate, setLobbyIsPrivate] = useState(true);
  const [networkState, setNetworkState] = useState(navigator.onLine ? 'online' : 'offline'); // 'online' | 'reconnecting' | 'offline'
  const [reconnectCountdown, setReconnectCountdown] = useState(0);
  const [savedSession, setSavedSession] = useState(() => loadSavedSession());
  const [loadingText, setLoadingText] = useState('LOADING DOODLES...');
  const [lobbyError, setLobbyError] = useState('');
  const [queueState, setQueueState] = useState(null); // { activePlayers, maxCapacity, queuePosition, estWaitSec, retryFn }
  const [joinApprovalState, setJoinApprovalState] = useState(null); // null | 'pending'
  const [pendingJoinRequests, setPendingJoinRequests] = useState([]);

  // Poll capacity & tick countdown while in Supabase waiting queue
  useEffect(() => {
    if (!queueState) return;
    const tick = setInterval(() => {
      setQueueState((q) => (q ? { ...q, estWaitSec: Math.max(1, q.estWaitSec - 1) } : null));
    }, 1000);

    let poll;
    if (hasSupabase && queueState.retryFn) {
      poll = setInterval(async () => {
        const cap = await getGlobalServerCapacity();
        if (cap.activePlayers < cap.maxCapacity) {
          const retry = queueState.retryFn;
          setQueueState(null);
          retry();
        } else {
          setQueueState((q) => (q ? { ...q, activePlayers: cap.activePlayers, estWaitSec: cap.estWaitSec } : null));
        }
      }, 3000);
    }
    return () => {
      clearInterval(tick);
      if (poll) clearInterval(poll);
    };
  }, [queueState]);

  // Brief initial PWA/web splash animation (0% -> 100%)
  useEffect(() => {
    const t = setTimeout(() => {
      setLoadingText((curr) => (curr === 'LOADING DOODLES...' ? '' : curr));
    }, 2150);
    return () => clearTimeout(t);
  }, []);
  const reconnectAttemptRef = useRef(0);
  const intentionalLeaveRef = useRef(false);

  const canvasRef = useRef(null);
  const wsRef = useRef(null);
  const sbChannelRef = useRef(null);
  const usedWordsRef = useRef(new Set());
  const chatEndRef = useRef(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  const pushPopup = useCallback((text) => {
    const popId = `${Date.now()}-${Math.random()}`;
    setScorePopups((prev) => [...prev, { id: popId, text }]);
    setTimeout(() => {
      setScorePopups((prev) => prev.filter((item) => item.id !== popId));
    }, 1500);
  }, []);

  // PWA install prompt & Fullscreen listener
  useEffect(() => {
    const handler = (e) => {
      setInstallPrompt(e);
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    };
    window.addEventListener('beforeinstallprompt', handler);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    const doc = document;
    const el = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    }
  }, []);

  // Sound sync
  useEffect(() => {
    sound.setVolume(volume);
    sound.setMuted(muted);
  }, [volume, muted]);

  // Back-navigation guard
  useEffect(() => {
    const onPopState = () => {
      if (screenRef.current !== 'home') {
        window.history.pushState({ doodleblitz: screenRef.current }, '');
        setShowBackWarning(true);
      }
    };
    const onBeforeUnload = (e) => {
      if (screenRef.current === 'game') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  const navigateTo = useCallback((nextScreen) => {
    if (nextScreen !== 'home' && screenRef.current === 'home') {
      window.history.pushState({ doodleblitz: nextScreen }, '');
    }
    setScreen(nextScreen);
  }, []);

  const getPersistentPlayerId = useCallback(() => {
    try {
      const tabId = sessionStorage.getItem('doodleblitz_tab_pid');
      if (tabId) return tabId;
      const newId = `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('doodleblitz_tab_pid', newId);
      return newId;
    } catch {
      return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
  }, []);

  const broadcastSb = useCallback((event, payload) => {
    if (sbChannelRef.current) {
      sbChannelRef.current.send({ type: 'broadcast', event, payload });
    }
  }, []);

  const closeSbChannel = useCallback((markDisconnected = false, codeToLeave = null) => {
    if (markDisconnected && supabase && codeToLeave) {
      const pid = getPersistentPlayerId();
      supabase
        .from('room_players')
        .update({ disconnected: true, updated_at: new Date().toISOString() })
        .eq('room_code', codeToLeave)
        .eq('player_id', pid)
        .then(() => {});
    }
    if (sbChannelRef.current && supabase) {
      supabase.removeChannel(sbChannelRef.current);
      sbChannelRef.current = null;
    }
  }, [getPersistentPlayerId]);

  const closeWs = useCallback((sendLeave = false) => {
    intentionalLeaveRef.current = true;
    if (sendLeave && hasSupabase && roomCode) {
      leaveSupabaseRoom({ roomCode, playerId: getPersistentPlayerId() });
    }
    closeSbChannel(false, roomCode);
    if (wsRef.current) {
      if (sendLeave && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify({ type: 'leave_room' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsOnline(false);
  }, [closeSbChannel, roomCode, getPersistentPlayerId]);

  const confirmLeaveToHome = () => {
    closeWs(true);
    setShowBackWarning(false);
    setScreen('home');
    window.history.replaceState({}, '', '/');
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const addMessage = useCallback((text, type = 'chat', sender = null) => {
    setMessages((prev) => [
      ...prev.slice(-80),
      { id: `${Date.now()}-${Math.random()}`, text, type, sender },
    ]);
  }, []);

  const getProfilePayload = useCallback(() => ({
    name: playerName.trim() || 'Player',
    ...avatar,
    category: config.category,
  }), [playerName, avatar, config.category]);

  // Connect to WebSocket server with fallback (only on local/LAN dev hosts)
  const connectWsAndSend = useCallback((initialPayload, onFallback) => {
    closeWs(false);
    if (!isLocalWsHost()) {
      onFallback?.();
      return;
    }
    intentionalLeaveRef.current = false;
    setRoomError('');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let settled = false;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        ws.close();
        onFallback?.();
      }
    }, 2500);

    ws.onopen = () => {
      settled = true;
      clearTimeout(timeout);
      reconnectAttemptRef.current = 0;
      setNetworkState('online');
      setReconnectCountdown(0);
      setIsOnline(true);
      ws.send(JSON.stringify(initialPayload));
    };

    ws.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        onFallback?.();
      }
    };

    ws.onmessage = (evt) => {
      let data;
      try {
        data = JSON.parse(evt.data);
      } catch {
        return;
      }

      if (data.type === 'rooms_list') {
        setLiveRooms(data.rooms || []);
        return;
      }

      if (data.type === 'server_full') {
        setLoadingText('');
        setQueueState((prev) => ({
          activePlayers: data.activePlayers,
          maxCapacity: data.maxCapacity || 100,
          queuePosition: data.queuePosition || 1,
          estWaitSec: data.estWaitSec || 30,
          retryFn: prev?.retryFn || null,
        }));
        return;
      }

      if (data.type === 'queue_ready') {
        setQueueState(null);
        if (data.payload && ws.readyState === 1) {
          ws.send(JSON.stringify(data.payload));
        }
        return;
      }

      if (data.type === 'error') {
        setRoomError(data.message);
        pushPopup(data.message);
        return;
      }

      if (data.type === 'kicked') {
        saveSession(null);
        setSavedSession(null);
        closeWs(false);
        setScreen('home');
        window.history.replaceState({}, '', '/');
        pushPopup(data.message || 'You were kicked from the room.');
        return;
      }

      if (data.type === 'room_state') {
        setRoomCode(data.code);
        setIsMatchmaking(Boolean(data.isMatchmaking));
        setMyOnlineId(data.yourId);
        setOnlineOwnerId(data.ownerId);
        setOnlineDrawerId(data.drawerId);
        setPlayers(data.players.map((p) => ({ ...p, isYou: p.id === data.yourId })));
        const me = data.players.find((p) => p.id === data.yourId);
        const sess = { roomCode: data.code, playerId: data.yourId, score: me?.score || 0, name: me?.name || playerName };
        saveSession(sess);
        setSavedSession(sess);
        if (window.location.pathname !== `/room/${data.code}`) {
          window.history.replaceState({ doodleblitz: data.phase === 'lobby' ? 'lobby' : 'game' }, '', `/room/${data.code}`);
        }
        setRound(data.round);
        setPhase(data.phase);
        setTimeLeft(data.timeLeft);
        setCurrentWord(data.word || '');
        setWordChoices(data.wordChoices || []);
        setRevealedIndices(new Set(data.revealedIndices || []));
        setHintsUsed(data.hintsUsed || 0);
        setGuessedIds(new Set(data.guessedIds || []));
        setTurnPoints(data.turnPoints || {});
        if (data.config) {
          setConfig((prev) => ({ ...prev, ...data.config }));
        }
        if (data.phase === 'lobby') {
          navigateTo('lobby');
        } else {
          navigateTo('game');
        }
        if (data.phase === 'game_over') {
          sound.victory();
          confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
        }
        return;
      }

      if (data.type === 'timer') {
        setTimeLeft(data.timeLeft);
        if (data.timeLeft > 0 && data.timeLeft <= 10) sound.tick(true);
        return;
      }

      if (data.type === 'choose_timer') {
        setChooseTimeLeft(Math.min(15, Math.max(0, data.chooseTimeLeft)));
        if (data.chooseTimeLeft > 0 && data.chooseTimeLeft <= 5) sound.tick(true);
        return;
      }

      if (data.type === 'hint_reveal') {
        setRevealedIndices(new Set(data.revealedIndices || []));
        setHintsUsed(data.hintsUsed || 0);
        sound.hint();
        return;
      }

      if (data.type === 'chat') {
        setMessages((prev) => [...prev.slice(-80), data.message]);
        if (data.message.type === 'correct') sound.correct();
        if (data.message.type === 'close') sound.close();
        return;
      }

      if (data.type === 'score_popup') {
        pushPopup(data.text);
        return;
      }

      if (data.type === 'draw_stroke') {
        canvasRef.current?.drawStroke(data.pts, data.color, data.size);
        return;
      }

      if (data.type === 'fill_at') {
        canvasRef.current?.fillAt(data.x, data.y, data.color);
        return;
      }

      if (data.type === 'canvas_clear') {
        canvasRef.current?.clear();
        return;
      }

      if (data.type === 'canvas_replay' && Array.isArray(data.ops)) {
        canvasRef.current?.clear();
        data.ops.forEach((op) => {
          if (op.type === 'draw_stroke') canvasRef.current?.drawStroke(op.pts, op.color, op.size);
          else if (op.type === 'fill_at') canvasRef.current?.fillAt(op.x, op.y, op.color);
        });
      }
    };

    ws.onclose = () => {
      setIsOnline(false);
      if (!intentionalLeaveRef.current && screenRef.current !== 'home') {
        setNetworkState(navigator.onLine ? 'reconnecting' : 'offline');
      }
    };
  }, [closeWs, navigateTo, pushPopup, playerName]);

  // Load Leaderboards when Leaderboards tab or period changes
  useEffect(() => {
    if (screen !== 'home' || homeTab !== 'leaderboards') return;
    let active = true;
    setLbEntries(getLocalLeaderboard(lbPeriod));
    if (hasSupabase) {
      fetchLeaderboard(lbPeriod).then((rows) => {
        if (active && rows && rows.length > 0) {
          setLbEntries(rows);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [screen, homeTab, lbPeriod]);

  // Save match score to Leaderboards when game ends
  useEffect(() => {
    if (screen !== 'game' || phase !== 'game_over') return;
    const you = players.find((p) => p.isYou);
    if (!you || you.score <= 0) return;
    const entry = {
      id: you.id,
      name: you.name,
      avatar: { color: you.color, eyes: you.eyes, mouth: you.mouth, hat: you.hat },
      highScore: you.score,
      roundsPlayed: config.rounds,
    };
    saveLocalLeaderboard(entry);
    if (hasSupabase) {
      recordLeaderboardEntry({
        playerId: you.id,
        name: you.name,
        avatar: entry.avatar,
        score: you.score,
        roundsPlayed: config.rounds,
      });
    }
  }, [screen, phase, players, config.rounds]);

  // Browser online/offline + heartbeat + auto-reconnect countdown
  useEffect(() => {
    const onOnline = () => {
      setNetworkState((prev) => (prev === 'offline' ? 'reconnecting' : 'online'));
    };
    const onOffline = () => {
      setNetworkState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const heartbeat = setInterval(() => {
      if (wsRef.current?.readyState === 1) {
        wsRef.current.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      }
    }, 5000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(heartbeat);
    };
  }, []);

  useEffect(() => {
    if (screen === 'home' || isOnline || intentionalLeaveRef.current) return;
    if (networkState === 'offline') return;

    const attempt = reconnectAttemptRef.current;
    // 1-minute (60s) total reconnection window (~10 attempts)
    if (attempt >= 10) {
      setNetworkState('offline');
      return;
    }

    const delaySec = Math.min(6, 2 + attempt);
    setReconnectCountdown(delaySec);

    const tick = setInterval(() => {
      setReconnectCountdown((c) => {
        if (c <= 1) {
          clearInterval(tick);
          reconnectAttemptRef.current += 1;
          const sess = loadSavedSession();
          if (sess?.roomCode) {
            connectWsAndSend(
              {
                type: 'rejoin_room',
                code: sess.roomCode,
                prevPlayerId: sess.playerId,
                profile: getProfilePayload(),
              },
              () => setNetworkState('reconnecting')
            );
          }
          return 0;
        }
        return c - 1;
      });
    }, 1000);

    return () => clearInterval(tick);
  }, [screen, isOnline, networkState, connectWsAndSend, getProfilePayload]);

  // Subscribe to Supabase Realtime channel for a room
  const connectSupabaseRoom = useCallback((roomRow, myId) => {
    if (!supabase) return;
    closeSbChannel(false);
    intentionalLeaveRef.current = false;
    setIsOnline(true);
    setNetworkState('online');
    setRoomCode(roomRow.code);
    setLobbyIsPrivate(Boolean(roomRow.is_private));
    if (roomRow.name) setCustomRoomName(roomRow.name);
    setMyOnlineId(myId);
    setOnlineOwnerId(roomRow.owner_id);
    setOnlineDrawerId(roomRow.drawer_id || roomRow.owner_id);
    setRound(roomRow.round || 1);
    setPhase(roomRow.phase || 'lobby');
    setConfig((prev) => ({
      ...prev,
      modeId: roomRow.mode_id || prev.modeId,
      drawTime: roomRow.draw_time || prev.drawTime,
      rounds: roomRow.rounds || prev.rounds,
      maxHints: roomRow.max_hints ?? prev.maxHints,
      maxPlayers: roomRow.max_players || prev.maxPlayers,
      category: roomRow.category || prev.category,
    }));

    const sess = { roomCode: roomRow.code, playerId: myId, score: 0, name: playerName };
    saveSession(sess);
    setSavedSession(sess);
    window.history.replaceState({}, '', `/room/${roomRow.code}`);

    const loadPlayers = async () => {
      if (!isTablesAvailable()) return;
      try {
        const { data: rows, error } = await supabase
          .from('room_players')
          .select('*')
          .eq('room_code', roomRow.code)
          .order('score', { ascending: false });
        if (!error && rows && rows.length > 0) {
          setPlayers(
            rows.map((r) => ({
              id: r.player_id,
              name: r.name,
              color: r.avatar?.color || '#2dd4bf',
              eyes: r.avatar?.eyes || 'happy',
              mouth: r.avatar?.mouth || 'smile',
              hat: r.avatar?.hat || 'none',
              score: r.score,
              isOwner: r.is_owner,
              disconnected: r.disconnected,
              kickVotes: (r.kick_votes || []).length,
              isYou: r.player_id === myId,
              isBot: false,
            }))
          );
          if (roomRow.phase === 'waiting' && rows.filter((r) => !r.disconnected).length >= 2 && roomRow.owner_id === myId) {
            supabase.from('rooms').update({ phase: 'round_intro' }).eq('code', roomRow.code).then(() => {});
            broadcastSb('game_sync', { phase: 'round_intro', round: 1, drawerId: myId });
            setPhase('round_intro');
          }
          return;
        }
      } catch {
        // Fallback to Presence players below
      }
    };
    loadPlayers();

    const ch = supabase.channel(`room:${roomRow.code}`, {
      config: { broadcast: { self: false }, presence: { key: myId } },
    });

    const isHostJoining = roomRow.owner_id === myId;
    const needsApproval = Boolean(roomRow.is_private && !isHostJoining);
    setPendingJoinRequests([]);
    setJoinApprovalState(needsApproval ? 'pending' : null);
    let maxCapCheckDone = false;

    const trackSelf = async () => {
      await ch.track({
        id: myId,
        name: playerName.trim() || 'Player',
        color: avatar.color,
        eyes: avatar.eyes,
        mouth: avatar.mouth,
        hat: avatar.hat,
        score: 0,
        isOwner: isHostJoining,
        isPrivate: Boolean(roomRow.is_private),
        maxPlayers: roomRow.max_players || 30,
      });
    };

    ch.on('presence', { event: 'sync' }, () => {
      const pState = ch.presenceState();
      const list = [];
      Object.values(pState).forEach((entries) => {
        entries.forEach((e) => {
          if (e?.id) list.push({ ...e, isYou: e.id === myId, isBot: false });
        });
      });
      if (list.length > 0) {
        const ownerEntry = list.find((p) => p.isOwner) || list[0];
        if (ownerEntry) {
          setOnlineOwnerId(ownerEntry.id);
          if (ownerEntry.maxPlayers) {
            setConfig((prev) => ({ ...prev, maxPlayers: ownerEntry.maxPlayers }));
          }
          const cap = ownerEntry.maxPlayers || roomRow.max_players || 30;
          if (!isHostJoining && !maxCapCheckDone && list.length > cap && list.slice(cap).some((p) => p.id === myId)) {
            maxCapCheckDone = true;
            closeSbChannel(false);
            setJoinApprovalState(null);
            setScreen('home');
            window.history.replaceState({}, '', '/');
            setRoomError(`Room is full (${cap}/${cap} players)!`);
            pushPopup(`Room is full (${cap}/${cap} players)!`);
            return;
          }
        }
        updateSupabaseRoomMeta(roomRow.code, { playerCount: list.length });
        setPlayers((prev) => {
          const scoreMap = new Map(prev.map((p) => [p.id, p.score || 0]));
          return list
            .map((p) => ({ ...p, score: Math.max(p.score || 0, scoreMap.get(p.id) || 0) }))
            .sort((a, b) => b.score - a.score);
        });
      }
    })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players', filter: `room_code=eq.${roomRow.code}` }, loadPlayers)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `code=eq.${roomRow.code}` }, ({ new: nr }) => {
        if (!nr) return;
        setRound(nr.round);
        setPhase(nr.phase);
        setOnlineOwnerId(nr.owner_id);
        setOnlineDrawerId(nr.drawer_id);
        if (nr.phase !== 'lobby') navigateTo('game');
      })
      .on('broadcast', { event: 'draw_stroke' }, ({ payload }) => {
        canvasRef.current?.drawStroke(payload.pts, payload.color, payload.size);
      })
      .on('broadcast', { event: 'fill_at' }, ({ payload }) => {
        canvasRef.current?.fillAt(payload.x, payload.y, payload.color);
      })
      .on('broadcast', { event: 'clear_canvas' }, () => {
        canvasRef.current?.clear();
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        setMessages((prev) => [...prev.slice(-80), payload]);
        if (payload.type === 'correct') sound.correct();
        if (payload.type === 'close') sound.close();
      })
      .on('broadcast', { event: 'game_sync' }, ({ payload }) => {
        if (payload.phase) setPhase(payload.phase);
        if (payload.round) setRound(payload.round);
        if (payload.drawerId) setOnlineDrawerId(payload.drawerId);
        if (payload.config) setConfig((prev) => ({ ...prev, ...payload.config }));
        if (payload.timeLeft !== undefined) setTimeLeft(payload.timeLeft);
        if (payload.chooseTimeLeft !== undefined) setChooseTimeLeft(payload.chooseTimeLeft);
        if (payload.word !== undefined) {
          actualWordRef.current = payload.word || '';
          // Guessers see masked word unless it's turn_end or they are the drawer
          if (payload.drawerId === myId || payload.phase === 'turn_end') {
            setCurrentWord(payload.word);
          } else {
            setCurrentWord(payload.word ? payload.word.replace(/[a-zA-Z0-9]/g, '_') : '');
          }
        }
        if (payload.wordChoices && payload.drawerId === myId) setWordChoices(payload.wordChoices);
        if (payload.revealedIndices) setRevealedIndices(new Set(payload.revealedIndices));
        if (payload.hintsUsed !== undefined) setHintsUsed(payload.hintsUsed);
        if (payload.guessedIds) setGuessedIds(new Set(payload.guessedIds));
        if (payload.turnPoints) setTurnPoints(payload.turnPoints);
        if (payload.scores) {
          setPlayers((prev) =>
            prev
              .map((p) => (payload.scores[p.id] !== undefined ? { ...p, score: payload.scores[p.id] } : p))
              .sort((a, b) => (b.score || 0) - (a.score || 0))
          );
        }
        if (payload.clearCanvas) canvasRef.current?.clear();
      })
      .on('broadcast', { event: 'word_picked' }, ({ payload }) => {
        // Non-owner drawer picked a word -> owner/everyone starts drawing phase
        actualWordRef.current = payload.word || '';
        setCurrentWord(payload.drawerId === myId ? payload.word : payload.word.replace(/[a-zA-Z0-9]/g, '_'));
        setTimeLeft(config.drawTime);
        setRevealedIndices(new Set());
        setHintsUsed(0);
        setGuessedIds(new Set());
        setTurnPoints({});
        setPhase('drawing');
      })
      .on('broadcast', { event: 'player_scored' }, ({ payload }) => {
        if (payload.playerId) {
          setGuessedIds((prev) => new Set(prev).add(payload.playerId));
          setPlayers((prev) =>
            prev
              .map((p) => (p.id === payload.playerId ? { ...p, score: Math.max(p.score || 0, payload.score || 0) } : p))
              .sort((a, b) => (b.score || 0) - (a.score || 0))
          );
          if (payload.pts) {
            setTurnPoints((prev) => ({ ...prev, [payload.playerId]: (prev[payload.playerId] || 0) + payload.pts }));
          }
        }
      })
      .on('broadcast', { event: 'score_popup' }, ({ payload }) => {
        pushPopup(payload.text);
      })
      .on('broadcast', { event: 'kicked' }, ({ payload }) => {
        if (payload.targetId === myId) {
          saveSession(null);
          setSavedSession(null);
          closeSbChannel(false);
          setScreen('home');
          window.history.replaceState({}, '', '/');
          pushPopup('You were kicked from the room by majority vote.');
        }
      })
      .on('broadcast', { event: 'room_closed' }, ({ payload }) => {
        saveSession(null);
        setSavedSession(null);
        closeSbChannel(false);
        setScreen('home');
        window.history.replaceState({}, '', '/');
        pushPopup(payload?.reason || 'Room closed due to inactivity.');
      })
      .on('broadcast', { event: 'join_request' }, ({ payload }) => {
        if (!isHostJoining || !payload?.id) return;
        setPendingJoinRequests((prev) =>
          prev.some((r) => r.id === payload.id) ? prev : [...prev, payload]
        );
        pushPopup(`${payload.name || 'Player'} wants to join your private room!`);
      })
      .on('broadcast', { event: 'join_decision' }, async ({ payload }) => {
        if (payload?.targetId !== myId) return;
        if (payload.approved) {
          setJoinApprovalState(null);
          await trackSelf();
          pushPopup('Host approved your request! Welcome to the room.');
        } else {
          setJoinApprovalState(null);
          saveSession(null);
          setSavedSession(null);
          closeSbChannel(false);
          setScreen('home');
          window.history.replaceState({}, '', '/');
          setRoomError(payload.reason || 'Access denied by the private room host.');
          pushPopup(payload.reason || 'Access denied by the host.');
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          if (needsApproval) {
            await ch.send({
              type: 'broadcast',
              event: 'join_request',
              payload: {
                id: myId,
                name: playerName.trim() || 'Player',
                color: avatar.color,
                eyes: avatar.eyes,
                mouth: avatar.mouth,
                hat: avatar.hat,
              },
            });
          } else {
            await trackSelf();
          }
        }
      });

    sbChannelRef.current = ch;
    if (roomRow.phase === 'lobby' && !isHostJoining) {
      setPhase('waiting');
      navigateTo('game');
    } else {
      navigateTo(roomRow.phase === 'lobby' ? 'lobby' : 'game');
    }
  }, [closeSbChannel, navigateTo, playerName, pushPopup]);

  // Fetch live rooms list when on Home screen (Supabase or local WebSocket)
  useEffect(() => {
    if (screen !== 'home') return;
    if (hasSupabase) {
      return subscribeRoomsList(setLiveRooms);
    }
    if (!isLocalWsHost()) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'rooms_list') setLiveRooms(data.rooms || []);
        } catch {
          // ignore
        }
      };
    } catch {
      // offline
    }
    return () => {
      if (ws && ws.readyState <= 1) ws.close();
    };
  }, [screen]);

  // Direct route /room/CODE or ?room=CODE auto-join on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pathMatch = window.location.pathname.match(/^\/room\/([A-Za-z0-9_-]+)/);
    const urlRoom = pathMatch?.[1] || params.get('room');
    const urlName = params.get('name');
    if (urlRoom) {
      const clean = urlRoom.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
      if (clean) {
        setJoinCodeInput(clean);
        if (urlName) setCustomRoomName(urlName);
        if (hasSupabase) {
          const pid = getPersistentPlayerId();
          setLoadingText(`Joining ${urlName || `Room #${clean}`}...`);
          joinSupabaseRoom({ code: clean, profile: getProfilePayload(), playerId: pid }).then((res) => {
            setLoadingText('');
            if (res.serverFull) {
              setQueueState({ ...res, queuePosition: 1, retryFn: () => window.location.reload() });
              return;
            }
            if (res.error) {
              setRoomError(res.error);
              pushPopup(res.error);
              return;
            }
            if (res.room) {
              if (urlName && !res.room.name) res.room.name = urlName;
              connectSupabaseRoom(res.room, pid);
            }
          });
          return;
        }
        const sess = loadSavedSession();
        connectWsAndSend(
          {
            type: 'rejoin_room',
            code: clean,
            prevPlayerId: sess?.roomCode === clean ? sess.playerId : undefined,
            profile: getProfilePayload(),
          },
          () => setRoomError('Server offline — use Play! for solo/bot mode.')
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const randomizeAvatar = () => {
    setAvatar({
      color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      eyes: AVATAR_EYES[Math.floor(Math.random() * AVATAR_EYES.length)].id,
      mouth: AVATAR_MOUTHS[Math.floor(Math.random() * AVATAR_MOUTHS.length)].id,
      hat: AVATAR_HATS[Math.floor(Math.random() * AVATAR_HATS.length)].id,
    });
  };

  const cycleAvatarPart = (part, list, dir) => {
    setAvatar((prev) => {
      const ids = list.map((item) => (typeof item === 'string' ? item : item.id));
      const idx = ids.indexOf(prev[part]);
      const nextIdx = (idx + dir + ids.length) % ids.length;
      return { ...prev, [part]: ids[nextIdx] };
    });
  };

  const applyModePreset = (modeId) => {
    const mode = GAME_MODES[modeId];
    if (!mode) return;
    setConfig((prev) => ({
      ...prev,
      modeId,
      drawTime: mode.defaultDrawTime,
      maxHints: mode.defaultHints,
    }));
  };

  // Real-player-only solo/waiting fallback (no fake bots)
  const startLocalBotMatch = useCallback(() => {
    setIsOnline(false);
    const cleanName = playerName.trim() || 'Player';
    const you = {
      id: 'you',
      name: cleanName,
      ...avatar,
      score: 0,
      isBot: false,
      isYou: true,
      isOwner: true,
    };
    const code = (customRoomCode || makeRandomCode()).toUpperCase();
    setRoomCode(code);
    setMyOnlineId('you');
    setOnlineOwnerId('you');
    usedWordsRef.current = new Set();
    setPlayers([you]);
    setRound(1);
    setDrawerIndex(0);
    setMyKickVotes(new Set());
    setLocalKickCounts({});
    setMessages([
      { id: 'sys-1', text: `${cleanName} opened Room ${code}. Waiting for real players to join...`, type: 'owner' },
    ]);
    setCurrentWord('');
    setRevealedIndices(new Set());
    setHintsUsed(0);
    setGuessedIds(new Set());
    setTurnPoints({});
    setRatingGiven(null);
    setPhase('waiting');
    navigateTo('game');
  }, [playerName, avatar, customRoomCode, navigateTo]);

  // Public Online Play (Random Matchmaking — no room code/copy links; online-only)
  const handlePlayPublic = async () => {
    setRoomError('');
    setIsMatchmaking(true);
    setLoadingText('Finding random online players...');
    if (hasSupabase) {
      const pid = getPersistentPlayerId();
      const profile = getProfilePayload();
      const open = await findOpenPublicRoom();
      if (open?.code) {
        const res = await joinSupabaseRoom({ code: open.code, profile, playerId: pid });
        if (res.serverFull) {
          setLoadingText('');
          setQueueState({ ...res, queuePosition: 1, retryFn: handlePlayPublic });
          return;
        }
        if (res.room) {
          connectSupabaseRoom(res.room, pid);
          setLoadingText('');
          return;
        }
      }
      const code = makeRandomCode();
      const res = await createSupabaseRoom({
        isPrivate: false,
        code,
        roomName: 'Public Matchmaking',
        profile,
        config: { ...config, maxPlayers: 30 },
        playerId: pid,
        initialPhase: 'waiting',
      });
      if (res.serverFull) {
        setLoadingText('');
        setQueueState({ ...res, queuePosition: 1, retryFn: handlePlayPublic });
        return;
      }
      if (res.room) {
        connectSupabaseRoom(res.room, pid);
        setLoadingText('');
        return;
      }
    }
    connectWsAndSend(
      {
        type: 'join_public',
        profile: getProfilePayload(),
        config: { modeId: config.modeId, category: config.category, maxPlayers: 30 },
      },
      () => {
        setLoadingText('');
        setIsMatchmaking(false);
        const err = 'Online server unavailable — please check your connection.';
        setRoomError(err);
        pushPopup(err);
      }
    );
    setTimeout(() => setLoadingText(''), 1500);
  };

  // Create Public or Private Room (with shareable code & invite link)
  const handleOpenPrivateLobby = async (isPriv = true) => {
    setLobbyIsPrivate(isPriv);
    setIsMatchmaking(false);
    setLobbyError('');
    setRoomError('');
    const code = makeRandomCode();
    const defaultName = pickPremadeRoomName();
    setCustomRoomCode(code);
    setCustomRoomName(defaultName);
    setRoomCode(code);
    setLoadingText(isPriv ? 'Creating Private Room...' : 'Opening Public Room...');
    if (hasSupabase) {
      const pid = getPersistentPlayerId();
      const res = await createSupabaseRoom({
        isPrivate: isPriv,
        code,
        roomName: defaultName,
        profile: getProfilePayload(),
        config,
        playerId: pid,
      });
      if (res.serverFull) {
        setLoadingText('');
        setQueueState({ ...res, queuePosition: 1, retryFn: () => handleOpenPrivateLobby(isPriv) });
        return;
      }
      if (res.room) {
        connectSupabaseRoom(res.room, pid);
        setLoadingText('');
        return;
      }
    }
    connectWsAndSend(
      {
        type: 'create_room',
        isPrivate: isPriv,
        customCode: code,
        roomName: defaultName,
        profile: getProfilePayload(),
        config: {
          ...config,
          customWords: config.customWordsText.split(',').map((w) => w.trim()).filter(Boolean),
        },
      },
      () => {
        setLoadingText('');
        const err = 'Online server unavailable — please check your connection.';
        setRoomError(err);
        pushPopup(err);
      }
    );
    setTimeout(() => setLoadingText(''), 1500);
  };

  // Join by Room Code (or from Rooms tab)
  const handleJoinByCode = async (e, overrideCode = null, targetRoomId = null) => {
    e?.preventDefault();
    const code = (overrideCode ?? joinCodeInput).trim().toUpperCase();
    if (!code) return;
    setLoadingText(`Entering Room #${code}...`);
    if (hasSupabase) {
      const pid = getPersistentPlayerId();
      const res = await joinSupabaseRoom({ code, targetRoomId, profile: getProfilePayload(), playerId: pid });
      setLoadingText('');
      if (res.serverFull) {
        setQueueState({ ...res, queuePosition: 1, retryFn: () => handleJoinByCode(null, code, targetRoomId) });
        return;
      }
      if (res.error) {
        setRoomError(res.error);
        pushPopup(res.error);
        return;
      }
      if (res.room) {
        connectSupabaseRoom(res.room, pid);
        return;
      }
    }
    const sess = loadSavedSession();
    connectWsAndSend(
      {
        type: 'rejoin_room',
        code,
        targetRoomId,
        prevPlayerId: sess?.roomCode === code ? sess.playerId : undefined,
        profile: getProfilePayload(),
      },
      () => {
        setLoadingText('');
        setRoomError('Could not connect to multiplayer server.');
      }
    );
    setTimeout(() => setLoadingText(''), 1200);
  };

  const handleRejoinSavedRoom = () => {
    if (!savedSession?.roomCode) return;
    connectWsAndSend(
      {
        type: 'rejoin_room',
        code: savedSession.roomCode,
        prevPlayerId: savedSession.playerId,
        profile: getProfilePayload(),
      },
      () => setRoomError('Could not reconnect to that room.')
    );
  };

  const handleRoomCardClick = (r) => {
    if (r.isPrivate) {
      setRoomError('');
      setLockedCodeInput('');
      setLockedPromptRoom(r);
    } else {
      handleJoinByCode(null, r.code, null);
    }
  };

  const handleStartFromLobby = async () => {
    if (players.length < 2) {
      setLobbyError('You need at least 2 real players to start the game!');
      pushPopup('Need at least 2 real players to start!');
      return;
    }
    setLobbyError('');
    setLoadingText('Starting match...');
    setTimeout(() => setLoadingText(''), 900);

    if (hasSupabase && sbChannelRef.current && supabase) {
      const finalName = (customRoomName || '').trim() || (lobbyIsPrivate ? `Private Room #${roomCode}` : `Public Room #${roomCode}`);
      await updateSupabaseRoomMeta(roomCode, {
        name: finalName,
        maxPlayers: config.maxPlayers,
        modeId: config.modeId,
        totalRounds: config.rounds,
        phase: 'round_intro',
      });
      broadcastSb('game_sync', {
        phase: 'round_intro',
        round: 1,
        drawerId: myOnlineId,
        config: {
          modeId: config.modeId,
          drawTime: config.drawTime,
          rounds: config.rounds,
          wordCount: config.wordCount,
          maxHints: config.maxHints,
          maxPlayers: config.maxPlayers,
          category: config.category,
          customWordsText: config.customWordsText,
          customOnly: config.customOnly,
        },
      });
      setPhase('round_intro');
      navigateTo('game');
      return;
    }
    if (isOnline && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({
        type: 'start_private',
        roomName: customRoomName,
        config: {
          ...config,
          customWords: config.customWordsText.split(',').map((w) => w.trim()).filter(Boolean),
        },
      }));
    } else {
      startLocalBotMatch();
    }
  };

  const currentDrawer = isOnline
    ? players.find((p) => p.id === onlineDrawerId) || players[drawerIndex] || null
    : players[drawerIndex] || null;
  const isUserDrawing = Boolean(currentDrawer?.isYou);
  const isSupabaseHost = Boolean(hasSupabase && sbChannelRef.current && (!wsRef.current || wsRef.current.readyState !== 1));
  const isRoomHost = !isOnline || (isSupabaseHost && myOnlineId === onlineOwnerId);

  // Local AI-bot engine effects (only run when !isOnline)
  const beginTurnWordSelection = useCallback(() => {
    canvasRef.current?.clear();
    setCurrentWord('');
    setRevealedIndices(new Set());
    setHintsUsed(0);
    setGuessedIds(new Set());
    setTurnPoints({});
    setRatingGiven(null);

    const customWords = config.customWordsText.split(',').map((w) => w.trim()).filter(Boolean);
    const choices = pickRandomWords(config.wordCount, {
      category: config.category,
      customWords,
      customOnly: config.customOnly,
      exclude: usedWordsRef.current,
    });
    setWordChoices(choices);
    setChooseTimeLeft(15);
    setPhase('choosing');
  }, [config]);

  const startDrawingWithWord = useCallback((word) => {
    if (wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'pick_word', word }));
      return;
    }
    usedWordsRef.current.add(word);
    actualWordRef.current = word;
    setCurrentWord(word);
    setTimeLeft(config.drawTime);
    setRevealedIndices(new Set());
    setHintsUsed(0);
    setGuessedIds(new Set());
    setTurnPoints({});
    setPhase('drawing');
    if (isSupabaseHost) {
      broadcastSb('word_picked', { word, drawerId: myOnlineId });
      const msg = { id: `${Date.now()}`, text: `${currentDrawer?.name || 'Player'} is drawing now!`, type: 'drawing' };
      addMessage(msg.text, 'drawing');
      broadcastSb('chat', msg);
    } else if (currentDrawer) {
      addMessage(`${currentDrawer.name} is drawing now!`, 'drawing');
    }
  }, [config.drawTime, currentDrawer, addMessage, isSupabaseHost, broadcastSb, myOnlineId]);

  // Auto-close unstarted room (lobby or waiting) after 10 minutes
  useEffect(() => {
    if (!isSupabaseHost || !isRoomHost) return;
    if (screen !== 'lobby' && (screen !== 'game' || phase !== 'waiting')) return;
    const t = setTimeout(() => {
      const reason = 'Room closed automatically (not started within 10 minutes).';
      broadcastSb('room_closed', { reason });
      if (roomCode && myOnlineId) {
        leaveSupabaseRoom({ roomCode, playerId: myOnlineId });
      }
      saveSession(null);
      setSavedSession(null);
      closeSbChannel(false);
      setScreen('home');
      window.history.replaceState({}, '', '/');
      pushPopup(reason);
    }, 10 * 60 * 1000);
    return () => clearTimeout(t);
  }, [isSupabaseHost, isRoomHost, screen, phase, roomCode, myOnlineId, broadcastSb, closeSbChannel, pushPopup]);

  // Auto-start game when >= 2 players join a waiting Supabase matchmaking room
  useEffect(() => {
    if (!isSupabaseHost || !isRoomHost || screen !== 'game' || phase !== 'waiting') return;
    if (players.length < 2) return;
    const t = setTimeout(() => {
      const dId = players[0]?.id || myOnlineId;
      setOnlineDrawerId(dId);
      setRound(1);
      setPhase('round_intro');
      broadcastSb('game_sync', { phase: 'round_intro', round: 1, drawerId: dId });
    }, 250);
    return () => clearTimeout(t);
  }, [isSupabaseHost, isRoomHost, screen, phase, players, myOnlineId, broadcastSb]);

  useEffect(() => {
    if (wsRef.current?.readyState === 1 || screen !== 'game' || phase !== 'round_intro') return;
    if (!isRoomHost) return;
    const t = setTimeout(() => {
      canvasRef.current?.clear();
      setCurrentWord('');
      setRevealedIndices(new Set());
      setHintsUsed(0);
      setGuessedIds(new Set());
      setTurnPoints({});
      setRatingGiven(null);
      const customWords = config.customWordsText.split(',').map((w) => w.trim()).filter(Boolean);
      const choices = pickRandomWords(config.wordCount, {
        category: config.category,
        customWords,
        customOnly: config.customOnly,
        exclude: usedWordsRef.current,
      });
      setWordChoices(choices);
      setChooseTimeLeft(15);
      setPhase('choosing');
      if (isSupabaseHost) {
        const dId = players[drawerIndex]?.id || myOnlineId;
        setOnlineDrawerId(dId);
        broadcastSb('game_sync', {
          phase: 'choosing',
          round,
          drawerId: dId,
          wordChoices: choices,
          chooseTimeLeft: 15,
          clearCanvas: true,
        });
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [screen, phase, isRoomHost, isSupabaseHost, config, players, drawerIndex, round, myOnlineId, broadcastSb]);

  // Strict 15-second word selection countdown timer (auto-picks randomly at 0)
  useEffect(() => {
    if (screen !== 'game' || phase !== 'choosing') return;
    if (wsRef.current?.readyState === 1) return; // Server drives choose_timer when using local WS
    if (chooseTimeLeft <= 0) {
      if (isUserDrawing && wordChoices.length > 0) {
        const randomPick = wordChoices[Math.floor(Math.random() * wordChoices.length)];
        startDrawingWithWord(randomPick);
      }
      return;
    }
    const t = setTimeout(() => {
      const next = Math.min(15, chooseTimeLeft - 1);
      setChooseTimeLeft(next);
      if (isUserDrawing && next > 0 && next <= 5) sound.tick(true);
    }, 1000);
    return () => clearTimeout(t);
  }, [screen, phase, chooseTimeLeft, isUserDrawing, wordChoices, startDrawingWithWord]);

  useEffect(() => {
    if (isOnline || screen !== 'game' || phase !== 'choosing') return;
    if (!currentDrawer?.isBot || wordChoices.length === 0) return;
    const t = setTimeout(() => {
      const pick = wordChoices[Math.floor(Math.random() * wordChoices.length)];
      startDrawingWithWord(pick);
    }, 1300);
    return () => clearTimeout(t);
  }, [isOnline, screen, phase, currentDrawer, wordChoices, startDrawingWithWord]);

  useEffect(() => {
    if (screen !== 'game' || phase !== 'drawing' || !currentDrawer?.isBot || !currentWord) return;
    const steps = getBotDrawingSteps(currentWord);
    let idx = 0;
    const interval = setInterval(() => {
      if (idx >= steps.length) {
        clearInterval(interval);
        return;
      }
      const step = steps[idx];
      if (step.type === 'fill') canvasRef.current?.fillAt(step.x, step.y, step.color);
      else canvasRef.current?.drawStroke(step.pts, step.color, step.size);
      idx++;
    }, 650);
    return () => clearInterval(interval);
  }, [screen, phase, currentDrawer, currentWord]);

  const finishTurn = useCallback(() => {
    if (phase !== 'drawing') return;
    const revealedWord = actualWordRef.current || currentWord;
    sound.roundEnd();
    setCurrentWord(revealedWord);
    setPhase('turn_end');
    addMessage(`The word was '${revealedWord}'`, 'reveal');
  }, [phase, currentWord, addMessage]);

  useEffect(() => {
    if (wsRef.current?.readyState === 1 || screen !== 'game' || phase !== 'drawing') return;
    if (!isRoomHost) return;
    const realWord = actualWordRef.current || currentWord;
    if (timeLeft <= 0) {
      finishTurn();
      if (isSupabaseHost) {
        broadcastSb('game_sync', { phase: 'turn_end', word: realWord, turnPoints });
      }
      return;
    }

    const t = setTimeout(() => {
      const next = timeLeft - 1;
      setTimeLeft(next);
      if (next > 0 && next <= 10) sound.tick(true);

      let nextRev = revealedIndices;
      let nextHints = hintsUsed;
      if (config.maxHints > 0 && realWord) {
        const elapsed = config.drawTime - next;
        const interval = Math.floor(config.drawTime / (config.maxHints + 1));
        const expectedHints = Math.min(config.maxHints, Math.floor(elapsed / Math.max(8, interval)));
        if (expectedHints > hintsUsed) {
          const unrevealed = [];
          for (let i = 0; i < realWord.length; i++) {
            const ch = realWord[i];
            if (ch !== ' ' && ch !== '-' && !revealedIndices.has(i)) unrevealed.push(i);
          }
          if (unrevealed.length > 1) {
            const pickIdx = unrevealed[Math.floor(Math.random() * unrevealed.length)];
            nextRev = new Set(revealedIndices).add(pickIdx);
            nextHints = hintsUsed + 1;
            setRevealedIndices(nextRev);
            setHintsUsed(nextHints);
            sound.hint();
          }
        }
      }
      if (isSupabaseHost) {
        broadcastSb('game_sync', {
          timeLeft: next,
          revealedIndices: Array.from(nextRev),
          hintsUsed: nextHints,
        });
      }
    }, 1000);

    return () => clearTimeout(t);
  }, [screen, phase, isRoomHost, isSupabaseHost, timeLeft, config.drawTime, config.maxHints, currentWord, hintsUsed, revealedIndices, finishTurn, broadcastSb, turnPoints]);

  const handlePlayerCorrectGuess = useCallback((playerId) => {
    if (guessedIds.has(playerId) || phase !== 'drawing') return;
    const player = players.find((p) => p.id === playerId);
    if (!player || player.id === currentDrawer?.id) return;

    const mult = GAME_MODES[config.modeId]?.scoreMultiplier || 1;
    const guessPts = Math.round((80 + (timeLeft / Math.max(1, config.drawTime)) * 220) * mult);
    const drawerBonus = Math.round(45 * mult);

    sound.correct();
    const nextGuessed = new Set(guessedIds);
    nextGuessed.add(playerId);
    setGuessedIds(nextGuessed);

    setTurnPoints((prev) => ({
      ...prev,
      [playerId]: (prev[playerId] || 0) + guessPts,
      ...(currentDrawer ? { [currentDrawer.id]: (prev[currentDrawer.id] || 0) + drawerBonus } : {}),
    }));

    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id === playerId) return { ...p, score: p.score + guessPts };
        if (currentDrawer && p.id === currentDrawer.id) return { ...p, score: p.score + drawerBonus };
        return p;
      })
    );

    addMessage(`${player.name} guessed the word!`, 'correct');
    pushPopup(`${player.name} +${guessPts}`);

    if (nextGuessed.size >= Math.max(1, players.length - 1)) {
      setTimeout(() => finishTurn(), 650);
    }
  }, [guessedIds, phase, players, currentDrawer, config.modeId, config.drawTime, timeLeft, addMessage, finishTurn, pushPopup]);

  useEffect(() => {
    if (isOnline || screen !== 'game' || phase !== 'drawing' || !isUserDrawing || !currentWord) return;
    const bots = players.filter((p) => p.isBot);
    if (bots.length === 0) return;

    const interval = setInterval(() => {
      const unguessedBots = bots.filter((b) => !guessedIds.has(b.id));
      if (unguessedBots.length === 0) return;
      const bot = unguessedBots[Math.floor(Math.random() * unguessedBots.length)];
      const elapsedRatio = (config.drawTime - timeLeft) / Math.max(1, config.drawTime);
      const solveChance = elapsedRatio > 0.72 ? 0.55 : elapsedRatio > 0.45 ? 0.3 : 0.12;

      if (Math.random() < solveChance) {
        handlePlayerCorrectGuess(bot.id);
      } else {
        const fake = BOT_RANDOM_GUESSES[Math.floor(Math.random() * BOT_RANDOM_GUESSES.length)];
        if (fake !== currentWord) addMessage(fake, 'chat', bot.name);
      }
    }, 3200);

    return () => clearInterval(interval);
  });

  // Handle drawer leaving or room dropping below 2 players mid-turn:
  // Reveal word, award no scores for the aborted turn, and pass turn to next player (or wait if < 2 players)
  useEffect(() => {
    if (!isSupabaseHost || !isRoomHost || screen !== 'game') return;
    if (phase !== 'round_intro' && phase !== 'choosing' && phase !== 'drawing') return;
    if (players.length === 0) return;

    const drawerStillHere = onlineDrawerId && players.some((p) => p.id === onlineDrawerId);
    if (players.length < 2 || !drawerStillHere) {
      const revealed = actualWordRef.current || currentWord || '';
      const revertedScores = {};
      setPlayers((prev) => {
        const next = prev.map((p) => {
          const s = Math.max(0, (p.score || 0) - (turnPoints[p.id] || 0));
          revertedScores[p.id] = s;
          return { ...p, score: s };
        });
        return next.sort((a, b) => b.score - a.score);
      });
      setTurnPoints({});
      setCurrentWord(revealed);
      actualWordRef.current = '';

      if (players.length < 2) {
        const msg = {
          id: `${Date.now()}`,
          text: revealed
            ? `Player left! The word was "${revealed}". Waiting for players...`
            : 'Player left! Waiting for another player to join...',
          type: 'system',
        };
        addMessage(msg.text, 'system');
        broadcastSb('chat', msg);
        setPhase('waiting');
        broadcastSb('game_sync', { phase: 'waiting', word: revealed, turnPoints: {}, scores: revertedScores });
      } else {
        const msg = {
          id: `${Date.now()}`,
          text: revealed
            ? `Drawer left the room! The word was "${revealed}". Next player's turn!`
            : `Drawer left the room! Moving to next player...`,
          type: 'system',
        };
        addMessage(msg.text, 'system');
        broadcastSb('chat', msg);
        setPhase('turn_end');
        broadcastSb('game_sync', { phase: 'turn_end', word: revealed, turnPoints: {}, scores: revertedScores });
      }
    }
  }, [isSupabaseHost, isRoomHost, screen, phase, players, onlineDrawerId, currentWord, turnPoints, addMessage, broadcastSb]);

  useEffect(() => {
    if (wsRef.current?.readyState === 1 || screen !== 'game' || phase !== 'turn_end') return;
    if (!isRoomHost) return;
    const t = setTimeout(() => {
      const drawerStillHere = onlineDrawerId && players.some((p) => p.id === onlineDrawerId);
      const nextDrawer = isSupabaseHost && !drawerStillHere ? drawerIndex : drawerIndex + 1;
      if (nextDrawer < players.length) {
        setDrawerIndex(nextDrawer);
        canvasRef.current?.clear();
        setCurrentWord('');
        setRevealedIndices(new Set());
        setHintsUsed(0);
        setGuessedIds(new Set());
        setTurnPoints({});
        const customWords = config.customWordsText.split(',').map((w) => w.trim()).filter(Boolean);
        const choices = pickRandomWords(config.wordCount, {
          category: config.category,
          customWords,
          customOnly: config.customOnly,
          exclude: usedWordsRef.current,
        });
        setWordChoices(choices);
        setChooseTimeLeft(15);
        setPhase('choosing');
        if (isSupabaseHost) {
          const dId = players[nextDrawer]?.id;
          setOnlineDrawerId(dId);
          broadcastSb('game_sync', {
            phase: 'choosing',
            round,
            drawerId: dId,
            wordChoices: choices,
            chooseTimeLeft: 15,
            clearCanvas: true,
          });
        }
      } else if (round < config.rounds) {
        const nextR = round + 1;
        setRound(nextR);
        setDrawerIndex(0);
        setPhase('round_intro');
        if (isSupabaseHost) {
          const dId = players[0]?.id;
          setOnlineDrawerId(dId);
          broadcastSb('game_sync', { phase: 'round_intro', round: nextR, drawerId: dId, clearCanvas: true });
        }
      } else {
        setPhase('game_over');
        sound.victory();
        confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
        if (isSupabaseHost) {
          broadcastSb('game_sync', { phase: 'game_over' });
        }
      }
    }, 3200);
    return () => clearTimeout(t);
  }, [screen, phase, isRoomHost, isSupabaseHost, drawerIndex, players, round, config, broadcastSb]);

  // End turn early in Supabase Realtime mode when all non-drawer players have guessed the word
  useEffect(() => {
    if (!isSupabaseHost || !isRoomHost || screen !== 'game' || phase !== 'drawing') return;
    if (players.length < 2) return;
    const guessersCount = players.length - 1;
    if (guessedIds.size >= guessersCount) {
      const t = setTimeout(() => {
        const realWord = actualWordRef.current || currentWord;
        finishTurn();
        broadcastSb('game_sync', { phase: 'turn_end', word: realWord, turnPoints });
      }, 600);
      return () => clearTimeout(t);
    }
  }, [isSupabaseHost, isRoomHost, screen, phase, players.length, guessedIds.size, currentWord, turnPoints, finishTurn, broadcastSb]);

  const handleGuessSubmit = async (e) => {
    e.preventDefault();
    if (isUserDrawing && (phase === 'choosing' || phase === 'drawing')) return;
    const raw = guessInput.trim();
    if (!raw) return;
    setGuessInput('');

    if (hasSupabase && sbChannelRef.current) {
      const you = players.find((p) => p.isYou);
      if (phase === 'drawing' && !isUserDrawing && !guessedIds.has(myOnlineId) && (actualWordRef.current || currentWord)) {
        const cleanGuess = raw.toLowerCase();
        const target = (actualWordRef.current || currentWord).toLowerCase();
        if (cleanGuess === target) {
          const mult = GAME_MODES[config.modeId]?.scoreMultiplier || 1;
          const pts = Math.round((80 + (timeLeft / Math.max(1, config.drawTime)) * 220) * mult);
          const newScore = (you?.score || 0) + pts;
          setGuessedIds((prev) => new Set(prev).add(myOnlineId));
          setTurnPoints((prev) => ({ ...prev, [myOnlineId]: (prev[myOnlineId] || 0) + pts }));
          setPlayers((prev) =>
            prev
              .map((p) => (p.id === myOnlineId ? { ...p, score: newScore } : p))
              .sort((a, b) => (b.score || 0) - (a.score || 0))
          );
          if (isTablesAvailable()) {
            await supabase
              .from('room_players')
              .update({ score: newScore, updated_at: new Date().toISOString() })
              .eq('room_code', roomCode)
              .eq('player_id', myOnlineId);
          }
          broadcastSb('player_scored', { playerId: myOnlineId, score: newScore, pts });
          const msg = { id: `${Date.now()}`, text: `${you?.name || 'Player'} guessed the word!`, type: 'correct' };
          addMessage(msg.text, 'correct');
          broadcastSb('chat', msg);
          broadcastSb('score_popup', { text: `${you?.name || 'Player'} +${pts}` });
          pushPopup(`${you?.name || 'Player'} +${pts}`);
          sound.correct();
          return;
        }
        if (target.length >= 4 && levenshtein(cleanGuess, target) <= 2) {
          const msg = { id: `${Date.now()}`, text: `'${raw}' is close!`, type: 'close' };
          addMessage(msg.text, 'close');
          broadcastSb('chat', msg);
          sound.close();
          return;
        }
      }
      const chatMsg = { id: `${Date.now()}`, text: raw, type: 'chat', sender: you?.name || playerName };
      addMessage(raw, 'chat', you?.name || playerName);
      broadcastSb('chat', chatMsg);
      return;
    }

    if (isOnline && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'guess', text: raw }));
      return;
    }

    const you = players.find((p) => p.isYou);
    if (!you) return;

    if (phase === 'drawing' && !isUserDrawing && !guessedIds.has('you')) {
      const cleanGuess = raw.toLowerCase();
      const target = currentWord.toLowerCase();
      if (cleanGuess === target) {
        handlePlayerCorrectGuess('you');
        return;
      }
      if (target.length >= 4 && levenshtein(cleanGuess, target) <= 2) {
        addMessage(raw, 'chat', you.name);
        addMessage(`'${raw}' is close!`, 'close');
        sound.close();
        return;
      }
    }
    addMessage(raw, 'chat', you.name);
  };

  const handleRate = (dir) => {
    if (ratingGiven) return;
    setRatingGiven(dir);
    if (isOnline && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'rate', dir }));
      return;
    }
    addMessage(
      dir === 'up' ? `${playerName || 'Player'} liked the drawing!` : `${playerName || 'Player'} disliked the drawing!`,
      dir === 'up' ? 'correct' : 'warn'
    );
  };

  // Approve or Deny Private Room Join Request (Host only)
  const handleJoinDecision = useCallback((req, approved) => {
    setPendingJoinRequests((prev) => prev.filter((r) => r.id !== req.id));
    if (approved && players.length >= config.maxPlayers) {
      pushPopup(`Room is full (${config.maxPlayers}/${config.maxPlayers})!`);
      broadcastSb('join_decision', {
        targetId: req.id,
        approved: false,
        reason: `Room is full (${config.maxPlayers}/${config.maxPlayers} players)!`,
      });
      return;
    }
    broadcastSb('join_decision', { targetId: req.id, approved });
  }, [players.length, config.maxPlayers, broadcastSb, pushPopup]);

  // Copy Invite Link (used by button AND clicking on (You) in players list)
  const copyRoomInviteLink = useCallback(() => {
    const code = roomCode || customRoomCode || 'LOBBY';
    const url = lobbyIsPrivate
      ? `${window.location.origin}/room/${code}`
      : `${window.location.origin}/room/${code}?name=${encodeURIComponent((customRoomName || 'Public Room').trim())}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    pushPopup(lobbyIsPrivate ? `Link copied! Code: ${code}` : `Share link copied for "${customRoomName || 'Public Room'}"!`);
    setTimeout(() => setCopiedInvite(false), 2000);
  }, [roomCode, customRoomCode, customRoomName, lobbyIsPrivate, pushPopup]);

  // Report / Vote-Kick Player (Majority Vote)
  const handleVoteKick = (target) => {
    if (!target || target.isYou) return;
    if (isOnline && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'vote_kick', targetId: target.id }));
      setMyKickVotes((prev) => new Set(prev).add(target.id));
      return;
    }

    // Offline / Bot mode majority vote
    if (myKickVotes.has(target.id)) return;
    const nextVotes = new Set(myKickVotes).add(target.id);
    setMyKickVotes(nextVotes);

    const majority = Math.floor(players.length / 2) + 1;
    const currentCount = (localKickCounts[target.id] || 0) + 1;
    addMessage(`You voted to kick ${target.name} (${currentCount}/${majority} votes)`, 'warn');

    // Bots also weigh in after a short delay to reach majority if <= 3 players or random vote
    setTimeout(() => {
      const botSupport = Math.max(1, majority - 1);
      const totalVotes = currentCount + botSupport;
      if (totalVotes >= majority) {
        addMessage(`${target.name} was kicked by majority vote!`, 'warn');
        pushPopup(`${target.name} kicked!`);
        setPlayers((prev) => {
          const idx = prev.findIndex((p) => p.id === target.id);
          const nextList = prev.filter((p) => p.id !== target.id);
          if (idx !== -1 && idx === drawerIndex && phase === 'drawing') {
            setTimeout(() => finishTurn(), 300);
          }
          return nextList;
        });
      } else {
        setLocalKickCounts((prev) => ({ ...prev, [target.id]: totalVotes }));
      }
    }, 650);
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return liveRooms.filter((r) => {
      if (roomTab === 'public' && r.isPrivate) return false;
      if (roomTab === 'private' && !r.isPrivate) return false;
      if (q && !r.name.toLowerCase().includes(q) && !(r.code && r.code.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [liveRooms, roomTab, roomSearch]);

  const totalRoomPages = Math.max(1, Math.ceil(filteredRooms.length / ROOMS_PER_PAGE));
  const safeRoomPage = Math.min(roomPage, totalRoomPages);
  const pagedRooms = useMemo(() => {
    const start = (safeRoomPage - 1) * ROOMS_PER_PAGE;
    return filteredRooms.slice(start, start + ROOMS_PER_PAGE);
  }, [filteredRooms, safeRoomPage]);

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => b.score - a.score);
  }, [players]);

  const rankMap = useMemo(() => {
    const map = {};
    sortedPlayers.forEach((p, i) => {
      map[p.id] = i + 1;
    });
    return map;
  }, [sortedPlayers]);

  const renderOverlay = () => {
    if (joinApprovalState === 'pending') {
      return (
        <div className="db-overlay-card db-anim-pop">
          <span className="db-turn-badge">🔒 Private Room Access</span>
          <h3 className="db-overlay-title">Waiting for Host Approval...</h3>
          <p className="db-modal-desc" style={{ color: '#cbd5e1', marginBottom: 8 }}>
            The room host has been notified. You will enter the waiting room once approved.
          </p>
          <button
            type="button"
            className="db-btn"
            style={{ background: '#334155', color: '#fff' }}
            onClick={() => {
              setJoinApprovalState(null);
              closeSbChannel(false);
              setScreen('home');
              window.history.replaceState({}, '', '/');
            }}
          >
            Cancel
          </button>
        </div>
      );
    }
    if (phase === 'waiting') {
      return (
        <div className="db-overlay-card db-anim-pop">
          <span className="db-turn-badge">⏳ Waiting Room ({players.length}/{config.maxPlayers})</span>
          <h3 className="db-overlay-title">
            {isMatchmaking
              ? 'Matching Online Players...'
              : lobbyIsPrivate
                ? `Private Room • Code: ${roomCode}`
                : customRoomName || 'Public Room'}
          </h3>
          <p className="db-modal-desc" style={{ color: '#cbd5e1', marginBottom: 4 }}>
            {isMatchmaking
              ? 'Match starts automatically as soon as at least 2 real players join!'
              : players.length < 2
                ? 'Waiting for at least 2 players to join...'
                : 'Waiting for the host to click Start!'}
          </p>
          {!isMatchmaking && (
            <button type="button" className="db-btn db-btn-blue" onClick={copyRoomInviteLink}>
              {copiedInvite ? <Check size={16} /> : <Copy size={16} />}
              {copiedInvite ? 'Copied Share Link!' : 'Copy Share Link'}
            </button>
          )}
        </div>
      );
    }
    if (phase === 'round_intro') {
      return (
        <div className="db-overlay-card db-anim-pop">
          <div className="db-round-banner">Round {round}</div>
          <div className="db-round-sub">of {config.rounds} • {GAME_MODES[config.modeId]?.name}</div>
        </div>
      );
    }
    if (phase === 'choosing') {
      if (isUserDrawing) {
        return (
          <div className="db-overlay-card db-anim-pop">
            <span className="db-turn-badge">⚡ Your Turn to Draw</span>
            <h3 className="db-overlay-title">Choose a word</h3>
            <div className="db-choose-timer-wrap">
              <span className={`db-choose-timer-text ${chooseTimeLeft <= 5 ? 'urgent' : ''}`}>
                Pick in {chooseTimeLeft}s
              </span>
              <div className="db-choose-timer-track">
                <div
                  className="db-choose-timer-fill"
                  style={{ width: `${(chooseTimeLeft / 15) * 100}%` }}
                />
              </div>
            </div>
            <div className="db-word-choices">
              {wordChoices.map((w) => (
                <button key={w} type="button" className="db-word-pill" onClick={() => startDrawingWithWord(w)}>
                  {w}
                </button>
              ))}
            </div>
            <span className="db-choose-hint">Pick a word before the timer runs out!</span>
          </div>
        );
      }
      return (
        <div className="db-overlay-card db-anim-pop">
          {currentDrawer && (
            <div className="db-waiting-avatar">
              <Avatar {...currentDrawer} size={70} />
            </div>
          )}
          <h3 className="db-overlay-title">{currentDrawer?.name || 'Someone'} is choosing a word!</h3>
          <span className="db-choose-timer-text">{chooseTimeLeft}s</span>
        </div>
      );
    }
    if (phase === 'turn_end') {
      return (
        <div className="db-overlay-card db-anim-pop">
          <div className="db-reveal-label">The word was</div>
          <div className="db-reveal-word">{currentWord}</div>
          <div className="db-turn-scores">
            {[...players]
              .sort((a, b) => (turnPoints[b.id] || 0) - (turnPoints[a.id] || 0))
              .map((p) => {
                const pts = turnPoints[p.id] || 0;
                return (
                  <div key={p.id} className="db-turn-score-row">
                    <span>{p.name}</span>
                    <span className={pts > 0 ? 'db-pts-pos' : 'db-pts-zero'}>+{pts}</span>
                  </div>
                );
              })}
          </div>
        </div>
      );
    }
    if (phase === 'game_over') {
      const winner = sortedPlayers[0];
      const first = sortedPlayers[0];
      const second = sortedPlayers[1];
      const third = sortedPlayers[2];
      const podiumSlots = [
        second ? { p: second, rank: 2, label: 'Silver', cls: 'podium-2' } : null,
        first ? { p: first, rank: 1, label: 'Gold', cls: 'podium-1' } : null,
        third ? { p: third, rank: 3, label: 'Bronze', cls: 'podium-3' } : null,
      ].filter(Boolean);

      return (
        <div className="db-overlay-card db-overlay-podium db-anim-pop">
          <Trophy size={34} className="db-trophy-icon" />
          <h3 className="db-overlay-title">{winner?.name} wins the Crown!</h3>

          <div className="db-olympic-podium">
            {podiumSlots.map(({ p, rank, label, cls }) => (
              <div key={p.id} className={`db-podium-col ${cls}`}>
                <Avatar {...p} size={rank === 1 ? 52 : 42} isCrown={rank === 1} />
                <div className="db-podium-name">{p.name}{p.isYou ? ' (You)' : ''}</div>
                <div className="db-podium-score">{p.score.toLocaleString()} pts</div>
                <div className="db-podium-pedestal">
                  <span className="db-medal-pill">{label}</span>
                  <span className="db-pedestal-num">{rank}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="db-podium-actions">
            <button type="button" className="db-btn db-btn-green" onClick={handleStartFromLobby}>
              <RotateCcw size={16} /> Play Again
            </button>
            <button type="button" className="db-btn db-btn-blue" onClick={() => navigateTo('lobby')}>
              Room Settings
            </button>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="db-app">
      <div className="db-bg-orbs" aria-hidden="true">
        <span className="db-orb db-orb-1" />
        <span className="db-orb db-orb-2" />
        <span className="db-orb db-orb-3" />
      </div>

      <div className="db-score-popups" aria-hidden="true">
        {scorePopups.map((pop) => (
          <div key={pop.id} className="db-score-popup">{pop.text}</div>
        ))}
      </div>

      {/* ANIMATED 4-PHASE ROOM LOADING OVERLAY */}
      {loadingText && <LoadingScreen text={loadingText} />}

      {/* SERVER CAPACITY / RATE-LIMIT WAITING QUEUE OVERLAY */}
      {queueState && (
        <div className="db-modal-backdrop" role="dialog" aria-modal="true">
          <div className="db-modal db-queue-modal">
            <div className="db-queue-badge">
              🚦 Server Full ({queueState.activePlayers}/{queueState.maxCapacity} Players)
            </div>
            <h2 className="db-modal-title">Waiting for a Spot...</h2>
            <p className="db-modal-desc">
              Over {queueState.maxCapacity} players are currently playing. You will enter automatically as soon as someone leaves!
            </p>
            <div className="db-queue-stats">
              <div className="db-queue-stat">
                <span>Active Players</span>
                <strong>{queueState.activePlayers} / {queueState.maxCapacity}</strong>
              </div>
              <div className="db-queue-stat">
                <span>Queue Position</span>
                <strong>#{queueState.queuePosition || 1}</strong>
              </div>
              <div className="db-queue-stat">
                <span>Est. Wait Time</span>
                <strong>~{queueState.estWaitSec}s</strong>
              </div>
            </div>
            <div className="db-loading-bar-track" style={{ marginBottom: 16 }}>
              <div
                className="db-loading-bar-fill"
                style={{ width: `${Math.min(100, (queueState.activePlayers / queueState.maxCapacity) * 100)}%` }}
              />
            </div>
            <button
              type="button"
              className="db-btn db-btn-red"
              style={{ width: '100%' }}
              onClick={() => {
                if (wsRef.current?.readyState === 1) {
                  wsRef.current.send(JSON.stringify({ type: 'leave_queue' }));
                }
                setQueueState(null);
              }}
            >
              Leave Queue
            </button>
          </div>
        </div>
      )}

      {/* NETWORK / RECONNECTING BANNER */}
      {screen !== 'home' && !isOnline && (networkState === 'offline' || networkState === 'reconnecting') && (
        <div className="db-net-banner" role="status">
          <WifiOff size={16} />
          <span>
            {networkState === 'offline'
              ? 'Network offline — waiting for connection...'
              : `Connection lost — Reconnecting in ${reconnectCountdown}s...`}
          </span>
          <button
            type="button"
            className="db-btn-sm"
            onClick={() => {
              reconnectAttemptRef.current = 0;
              setNetworkState('reconnecting');
              handleRejoinSavedRoom();
            }}
          >
            <RefreshCw size={13} /> Retry Now
          </button>
        </div>
      )}

      {/* HOME SCREEN (Full-screen Sliding Tabs: Home | Live Rooms | Leaderboards) */}
      {screen === 'home' && (
        <main className="db-home db-home-full">
          <div className="db-home-top-bar">
            <div className="db-sliding-nav" role="tablist" aria-label="Main navigation">
              <span
                className="db-sliding-pill"
                style={{
                  transform: `translateX(${homeTab === 'home' ? 0 : homeTab === 'rooms' ? 100 : 200}%)`,
                }}
              />
              <button
                type="button"
                role="tab"
                aria-selected={homeTab === 'home'}
                className={homeTab === 'home' ? 'active' : ''}
                onClick={() => setHomeTab('home')}
              >
                Home
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={homeTab === 'rooms'}
                className={homeTab === 'rooms' ? 'active' : ''}
                onClick={() => setHomeTab('rooms')}
              >
                Rooms ({liveRooms.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={homeTab === 'leaderboards'}
                className={homeTab === 'leaderboards' ? 'active' : ''}
                onClick={() => setHomeTab('leaderboards')}
              >
                Leaderboards
              </button>
            </div>

            <div className="db-home-top-actions" style={{ width: 'auto' }}>
              <button type="button" className="db-icon-btn" onClick={toggleFullscreen} title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button type="button" className="db-icon-btn" onClick={() => setShowSettings(true)} title="Settings">
                <Settings size={18} />
              </button>
            </div>
          </div>

          <div className="db-tab-viewport">
            <div
              className="db-tab-track"
              style={{
                transform: `translateX(-${homeTab === 'home' ? 0 : homeTab === 'rooms' ? 33.3333 : 66.6667}%)`,
              }}
            >
              {/* SLIDE 1: HOME */}
              <div className="db-tab-slide">
                <header className="db-home-hero">
                  <Logo size="lg" />
                  <p className="db-home-tagline">
                    Draw Fast. Guess Faster.
                  </p>
                  <div className="db-hero-avatars">
                    {HERO_PRESETS.map((b) => {
                      const isSelected =
                        avatar.color === b.color &&
                        avatar.eyes === b.eyes &&
                        avatar.mouth === b.mouth &&
                        avatar.hat === b.hat;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className={`db-hero-avatar-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => setAvatar({ color: b.color, eyes: b.eyes, mouth: b.mouth, hat: b.hat })}
                          title={`Use ${b.name} avatar`}
                        >
                          <Avatar {...b} size={36} />
                        </button>
                      );
                    })}
                  </div>
                </header>

                <section className="db-card db-home-card">
                  {savedSession?.roomCode && (
                    <div className="db-rejoin-banner">
                      <div>
                        <strong>Previous Room #{savedSession.roomCode}</strong>
                        <span>Score preserved: {savedSession.score || 0} pts</span>
                      </div>
                      <button type="button" className="db-btn db-btn-green" onClick={handleRejoinSavedRoom}>
                        <Wifi size={16} /> Rejoin Room
                      </button>
                    </div>
                  )}
                  <div className="db-input-row">
                    <input
                      type="text"
                      className="db-input"
                      placeholder="Enter your name..."
                      maxLength={16}
                      value={playerName}
                      onChange={(e) => handleNameChange(e.target.value)}
                    />
                    <select
                      className="db-select"
                      value={config.category}
                      onChange={(e) => setConfig((c) => ({ ...c, category: e.target.value }))}
                    >
                      {CATEGORY_NAMES.map((cat) => (
                        <option key={cat} value={cat}>{CATEGORY_LABELS[cat] || cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className="db-customizer">
                    <div className="db-customizer-arrows">
                      <button type="button" onClick={() => cycleAvatarPart('hat', AVATAR_HATS, -1)} title="Previous crown / hat"><ChevronLeft size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('eyes', AVATAR_EYES, -1)} title="Previous eyes"><ChevronLeft size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('mouth', AVATAR_MOUTHS, -1)} title="Previous mouth"><ChevronLeft size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('color', AVATAR_COLORS, -1)} title="Previous color"><ChevronLeft size={18} /></button>
                    </div>
                    <div className="db-customizer-preview">
                      <Avatar {...avatar} size={86} />
                      <button type="button" className="db-dice-btn" onClick={randomizeAvatar} title="Randomize your Avatar!">
                        <Dices size={18} />
                        <span className="db-dice-tooltip">Randomize your Avatar!</span>
                      </button>
                    </div>
                    <div className="db-customizer-arrows">
                      <button type="button" onClick={() => cycleAvatarPart('hat', AVATAR_HATS, 1)} title="Next crown / hat"><ChevronRight size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('eyes', AVATAR_EYES, 1)} title="Next eyes"><ChevronRight size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('mouth', AVATAR_MOUTHS, 1)} title="Next mouth"><ChevronRight size={18} /></button>
                      <button type="button" onClick={() => cycleAvatarPart('color', AVATAR_COLORS, 1)} title="Next color"><ChevronRight size={18} /></button>
                    </div>
                  </div>

                  <div className="db-home-actions">
                    <button type="button" className="db-btn db-btn-green db-btn-xl" onClick={handlePlayPublic}>
                      <Play size={20} fill="currentColor" /> Play! (Public Online)
                    </button>
                    <div className="db-split-actions">
                      <button type="button" className="db-btn db-btn-blue" onClick={() => handleOpenPrivateLobby(false)}>
                        <Unlock size={17} /> Host Public Room
                      </button>
                      <button type="button" className="db-btn db-btn-blue" onClick={() => handleOpenPrivateLobby(true)}>
                        <Lock size={17} /> Create Private Room
                      </button>
                    </div>

                    <form className="db-join-row" onSubmit={(e) => handleJoinByCode(e)}>
                      <input
                        type="text"
                        className="db-input"
                        placeholder="Enter Room Code..."
                        maxLength={12}
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      />
                      <button type="submit" className="db-btn db-btn-amber">
                        <LogIn size={18} /> Join
                      </button>
                    </form>
                    {roomError && <div className="db-msg-warn" style={{ textAlign: 'center', fontSize: '0.85rem' }}>{roomError}</div>}

                    {installPrompt && (
                      <button type="button" className="db-btn db-btn-amber" onClick={handleInstallPwa}>
                        <Download size={18} /> Install PWA App
                      </button>
                    )}
                  </div>
                </section>

                <HomeInfoSection />
              </div>

              {/* SLIDE 2: LIVE ROOMS BROWSER */}
              <div className="db-tab-slide">
                <section className="db-card db-rooms-card">
                  <div className="db-rooms-header">
                    <h3 className="db-rooms-title">Live Rooms ({filteredRooms.length})</h3>
                    <div className="db-rooms-tabs">
                      <button type="button" className={roomTab === 'all' ? 'active' : ''} onClick={() => { setRoomTab('all'); setRoomPage(1); }}>All</button>
                      <button type="button" className={roomTab === 'public' ? 'active' : ''} onClick={() => { setRoomTab('public'); setRoomPage(1); }}>Public 🔓</button>
                      <button type="button" className={roomTab === 'private' ? 'active' : ''} onClick={() => { setRoomTab('private'); setRoomPage(1); }}>Private 🔒</button>
                    </div>
                  </div>

                  <div className="db-rooms-search-wrap">
                    <Search size={15} className="db-rooms-search-icon" />
                    <input
                      type="text"
                      className="db-rooms-search-input"
                      placeholder="Search public or private room name..."
                      value={roomSearch}
                      onChange={(e) => {
                        setRoomSearch(e.target.value);
                        setRoomPage(1);
                      }}
                    />
                  </div>

                  <div className="db-rooms-list">
                    {pagedRooms.map((r) => (
                      <div key={r.id} className="db-room-item">
                        <div className="db-room-item-info">
                          <span className={`db-lock-badge ${r.isPrivate ? 'locked' : 'unlocked'}`}>
                            {r.isPrivate ? <Lock size={13} /> : <Unlock size={13} />}
                          </span>
                          <div>
                            <div className="db-room-item-name">{r.name}</div>
                            <div className="db-room-item-meta">
                              {r.playerCount}/{r.maxPlayers} players • {GAME_MODES[r.modeId]?.name || 'Classic'} • Round {r.round}/{r.totalRounds}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`db-btn-sm ${r.isPrivate ? 'db-btn-lock' : 'db-btn-unlock'}`}
                          onClick={() => handleRoomCardClick(r)}
                        >
                          {r.isPrivate ? 'Enter Code' : 'Join'}
                        </button>
                      </div>
                    ))}
                    {pagedRooms.length === 0 && (
                      <div className="db-rooms-empty">
                        {roomSearch
                          ? `No rooms matching "${roomSearch}".`
                          : <>No active rooms yet — go to <strong>Home</strong> and click <strong>Play!</strong> or <strong>Host Room</strong>!</>}
                      </div>
                    )}
                  </div>

                  {totalRoomPages > 1 && (
                    <div className="db-rooms-pagination">
                      <button
                        type="button"
                        className="db-btn-sm"
                        disabled={safeRoomPage <= 1}
                        onClick={() => setRoomPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft size={14} /> Previous
                      </button>
                      <span className="db-page-indicator">
                        Page {safeRoomPage} of {totalRoomPages}
                      </span>
                      <button
                        type="button"
                        className="db-btn-sm"
                        disabled={safeRoomPage >= totalRoomPages}
                        onClick={() => setRoomPage((p) => Math.min(totalRoomPages, p + 1))}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </section>
              </div>

              {/* SLIDE 3: LEADERBOARDS (DAILY / WEEKLY / MONTHLY) */}
              <div className="db-tab-slide">
                <section className="db-card db-lb-card">
                  <div className="db-rooms-header">
                    <h3 className="db-rooms-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Trophy size={20} style={{ color: '#fde047' }} /> Top Leaderboards
                    </h3>
                    <div className="db-rooms-tabs">
                      <button type="button" className={lbPeriod === 'daily' ? 'active' : ''} onClick={() => setLbPeriod('daily')}>
                        <Flame size={12} /> Daily
                      </button>
                      <button type="button" className={lbPeriod === 'weekly' ? 'active' : ''} onClick={() => setLbPeriod('weekly')}>
                        <Medal size={12} /> Weekly
                      </button>
                      <button type="button" className={lbPeriod === 'monthly' ? 'active' : ''} onClick={() => setLbPeriod('monthly')}>
                        <Calendar size={12} /> Monthly
                      </button>
                    </div>
                  </div>

                  <div className="db-lb-list">
                    {lbEntries.map((entry, idx) => {
                      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                      return (
                        <div key={`${entry.id}-${idx}`} className={`db-lb-row ${idx < 3 ? `top-${idx + 1}` : ''}`}>
                          <span className="db-lb-rank">{medal}</span>
                          <Avatar {...(entry.avatar || {})} size={38} isCrown={idx === 0} />
                          <div className="db-lb-info">
                            <div className="db-lb-name">{entry.name}</div>
                            <div className="db-lb-rounds">{entry.roundsPlayed} rounds played</div>
                          </div>
                          <div className="db-lb-score">{entry.highScore.toLocaleString()} pts</div>
                        </div>
                      );
                    })}
                    {lbEntries.length === 0 && (
                      <div className="db-rooms-empty">
                        No scores recorded for this period yet — play a match to claim #1!
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* PRIVATE ROOM LOBBY */}
      {screen === 'lobby' && (
        <main className="db-lobby">
          <header className="db-topbar">
            <button type="button" className="db-icon-btn" onClick={() => setShowBackWarning(true)} title="Back">
              <ArrowLeft size={20} />
            </button>
            <Logo size="sm" />
            <div className="db-topbar-right">
              <button type="button" className="db-icon-btn" onClick={toggleFullscreen} title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}>
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button type="button" className="db-icon-btn" onClick={() => setShowSettings(true)} title="Settings">
                <Settings size={20} />
              </button>
            </div>
          </header>

          <section className="db-card db-lobby-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 className="db-section-title" style={{ margin: 0 }}>
                  {lobbyIsPrivate ? 'Private Room Settings' : 'Public Room Settings'}
                </h2>
                <div className="db-waiting-friends">
                  <span className="db-pulse-dot" />
                  {players.length > 1
                    ? `${players.length} players ready in room`
                    : 'Waiting for your friends to join...'}
                </div>
              </div>
              {lobbyIsPrivate ? (
                <button type="button" className="db-room-pill" onClick={copyRoomInviteLink}>
                  {copiedInvite ? <Check size={14} /> : <Copy size={14} />}
                  Code: {roomCode}
                </button>
              ) : (
                <span className="db-room-pill">
                  <Unlock size={14} /> Public Room • Name Only
                </span>
              )}
            </div>

            <div className="db-modes-grid">
              {Object.values(GAME_MODES).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`db-mode-card ${config.modeId === m.id ? 'active' : ''}`}
                  onClick={() => applyModePreset(m.id)}
                >
                  <div className="db-mode-head">
                    <strong>{m.name}</strong>
                    <span className="db-mode-badge" style={{ backgroundColor: m.color }}>{m.badge}</span>
                  </div>
                  <p>{m.description}</p>
                </button>
              ))}
            </div>

            <div className="db-lobby-grid">
              <label className="db-field">
                <span>Room Name (Custom / Pre-made)</span>
                <div className="db-room-name-wrap">
                  <input
                    type="text"
                    className="db-input"
                    maxLength={28}
                    placeholder="Enter room name..."
                    value={customRoomName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomRoomName(val);
                      if (hasSupabase && roomCode) {
                        updateSupabaseRoomMeta(roomCode, { name: val.trim() || (lobbyIsPrivate ? `Private Room #${roomCode}` : `Public Room #${roomCode}`) });
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="db-premade-dice"
                    onClick={() => {
                      const nextName = pickPremadeRoomName();
                      setCustomRoomName(nextName);
                      if (hasSupabase && roomCode) {
                        updateSupabaseRoomMeta(roomCode, { name: nextName });
                      }
                    }}
                    title="Pick a pre-made room name"
                  >
                    <Dices size={16} />
                  </button>
                </div>
              </label>

              <label className="db-field">
                <span>Max Players (2 - 30)</span>
                <select
                  value={config.maxPlayers}
                  onChange={(e) => setConfig((c) => ({ ...c, maxPlayers: Number(e.target.value) }))}
                >
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30].map((n) => (
                    <option key={n} value={n}>{n} Players</option>
                  ))}
                </select>
              </label>

              {lobbyIsPrivate && (
                <label className="db-field">
                  <span>Private Room Code</span>
                  <input
                    type="text"
                    className="db-input"
                    maxLength={12}
                    value={customRoomCode}
                    onChange={(e) => {
                      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                      setCustomRoomCode(v);
                      if (!isOnline) setRoomCode(v || makeRandomCode());
                    }}
                  />
                </label>
              )}

              <label className="db-field">
                <span>Drawtime (seconds)</span>
                <select
                  value={config.drawTime}
                  onChange={(e) => setConfig((c) => ({ ...c, drawTime: Number(e.target.value) }))}
                >
                  {[15, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 180, 210, 240].map((s) => (
                    <option key={s} value={s}>{s}s</option>
                  ))}
                </select>
              </label>

              <label className="db-field">
                <span>Rounds</span>
                <select
                  value={config.rounds}
                  onChange={(e) => setConfig((c) => ({ ...c, rounds: Number(e.target.value) }))}
                >
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => (
                    <option key={r} value={r}>{r} Rounds</option>
                  ))}
                </select>
              </label>

              <label className="db-field">
                <span>Word Count</span>
                <select
                  value={config.wordCount}
                  onChange={(e) => setConfig((c) => ({ ...c, wordCount: Number(e.target.value) }))}
                >
                  {[1, 2, 3, 4, 5].map((w) => (
                    <option key={w} value={w}>{w} Word{w > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </label>

              <label className="db-field">
                <span>Hints Revealed</span>
                <select
                  value={config.maxHints}
                  onChange={(e) => setConfig((c) => ({ ...c, maxHints: Number(e.target.value) }))}
                >
                  {[0, 1, 2, 3, 4, 5].map((h) => (
                    <option key={h} value={h}>{h === 0 ? '0 (No Hints)' : `${h} Hint${h > 1 ? 's' : ''}`}</option>
                  ))}
                </select>
              </label>

              <label className="db-field">
                <span>Word Category</span>
                <select
                  value={config.category}
                  onChange={(e) => setConfig((c) => ({ ...c, category: e.target.value }))}
                >
                  {CATEGORY_NAMES.map((cat) => (
                    <option key={cat} value={cat}>{CATEGORY_LABELS[cat] || cat}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="db-custom-words-box">
              <div className="db-custom-words-head">
                <span>Custom Words (comma-separated)</span>
                <label className="db-checkbox-label">
                  <input
                    type="checkbox"
                    checked={config.customOnly}
                    onChange={(e) => setConfig((c) => ({ ...c, customOnly: e.target.checked }))}
                  />
                  Use custom words only
                </label>
              </div>
              <textarea
                rows={2}
                placeholder="e.g. biryani, cricket, lightsaber, chai..."
                value={config.customWordsText}
                onChange={(e) => setConfig((c) => ({ ...c, customWordsText: e.target.value }))}
              />
            </div>

            <div className="db-waiting-panel" style={{ marginTop: 14, padding: 14, borderRadius: 14, background: 'rgba(15, 23, 42, 0.55)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <strong style={{ fontSize: '0.92rem', color: '#e2e8f0' }}>
                  Waiting Room • Players Joined ({players.length}/{config.maxPlayers})
                </strong>
                <span style={{ fontSize: '0.78rem', color: players.length >= 2 ? '#4ade80' : '#fbbf24', fontWeight: 700 }}>
                  {players.length >= 2 ? 'Ready to start!' : 'Need at least 2 players'}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {players.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 10,
                      background: 'rgba(30, 41, 59, 0.85)',
                      border: p.isYou ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.18)',
                    }}
                  >
                    <Avatar avatar={p} size={26} />
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f8fafc' }}>
                      {p.name}
                      {p.isYou ? ' (You)' : ''}
                    </span>
                    {p.isOwner && <Crown size={13} color="#fbbf24" />}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  readOnly
                  className="db-input"
                  style={{ flex: 1, minWidth: 200, fontSize: '0.8rem', opacity: 0.9 }}
                  value={
                    lobbyIsPrivate
                      ? `${window.location.origin}/room/${roomCode}`
                      : `${window.location.origin}/room/${roomCode}?name=${encodeURIComponent((customRoomName || 'Public Room').trim())}`
                  }
                  onClick={(e) => e.target.select()}
                />
                <button type="button" className="db-btn db-btn-blue" onClick={copyRoomInviteLink}>
                  {copiedInvite ? <Check size={16} /> : <Copy size={16} />}
                  {copiedInvite ? 'Copied!' : 'Copy Share Link'}
                </button>
              </div>

              {lobbyIsPrivate && pendingJoinRequests.length > 0 && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(148,163,184,0.2)' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fbbf24', marginBottom: 8 }}>
                    Join Requests Waiting for Approval ({pendingJoinRequests.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {pendingJoinRequests.map((req) => (
                      <div
                        key={req.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '8px 12px',
                          borderRadius: 10,
                          background: 'rgba(15, 23, 42, 0.75)',
                          border: '1px solid rgba(251, 191, 36, 0.35)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Avatar avatar={req} size={28} />
                          <strong style={{ color: '#f8fafc', fontSize: '0.88rem' }}>{req.name}</strong>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="db-btn db-btn-green"
                            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                            onClick={() => handleJoinDecision(req, true)}
                          >
                            Allow
                          </button>
                          <button
                            type="button"
                            className="db-btn"
                            style={{ padding: '6px 12px', fontSize: '0.8rem', background: '#ef4444', color: '#fff' }}
                            onClick={() => handleJoinDecision(req, false)}
                          >
                            Deny
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {lobbyError && (
              <div className="db-lobby-error">
                {lobbyError}
              </div>
            )}

            <div className="db-lobby-footer">
              <button type="button" className="db-btn db-btn-blue" onClick={copyRoomInviteLink}>
                {copiedInvite ? <Check size={17} /> : <Copy size={17} />}
                {copiedInvite ? 'Copied Link!' : 'Copy Share Link'}
              </button>
              <button
                type="button"
                className="db-btn db-btn-green db-btn-lg"
                disabled={players.length < 2}
                style={players.length < 2 ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                onClick={handleStartFromLobby}
                title={players.length < 2 ? 'Waiting for at least 2 players to join' : 'Start Game'}
              >
                <Play size={18} fill="currentColor" />
                {players.length < 2 ? 'Waiting for 2+ Players...' : 'Start!'}
              </button>
            </div>
          </section>
        </main>
      )}

      {/* GAME SCREEN: Board on Top, Players (Left) + Chat (Right) Below */}
      {screen === 'game' && (
        <div className={`db-game ${isUserDrawing && (phase === 'choosing' || phase === 'drawing') ? 'is-drawer-active' : ''}`}>
          <header className="db-game-header">
            <div className="db-header-left">
              <button type="button" className="db-icon-btn-light" onClick={() => setShowBackWarning(true)} title="Leave Game">
                <ArrowLeft size={18} />
              </button>
              <AnimatedTimer
                timeLeft={phase === 'choosing' ? chooseTimeLeft : timeLeft}
                totalTime={phase === 'choosing' ? 15 : config.drawTime}
              />
              <div className="db-round-meta">
                <span className="db-round-text">Round {round}/{config.rounds}</span>
                <span className="db-mode-mini">{GAME_MODES[config.modeId]?.name}</span>
              </div>
            </div>

            <WordHintBar
              word={currentWord}
              isDrawer={isUserDrawing}
              revealedIndices={revealedIndices}
              maxHints={config.maxHints}
              hintsUsed={hintsUsed}
              showHintLetters={showHintLetters}
              onToggleHintLetters={() => setShowHintLetters((v) => !v)}
              phase={phase}
            />

            <div className="db-header-right">
              <button type="button" className="db-icon-btn-light" onClick={() => setShowSettings(true)} title="Settings">
                <Settings size={20} />
              </button>
            </div>
          </header>

          <div className="db-game-body">
            {/* BOARD ON TOP */}
            <div className="db-canvas-col">
              <DrawingPad
                ref={canvasRef}
                canDraw={phase === 'drawing' && isUserDrawing}
                showRating={phase === 'drawing'}
                ratingGiven={ratingGiven}
                onRate={handleRate}
                overlay={renderOverlay()}
                hotkeys={hotkeys}
                onStroke={(pts, color, size) => {
                  if (hasSupabase && sbChannelRef.current) {
                    broadcastSb('draw_stroke', { pts, color, size });
                  } else if (isOnline && wsRef.current?.readyState === 1) {
                    wsRef.current.send(JSON.stringify({ type: 'draw_stroke', pts, color, size }));
                  }
                }}
                onFill={(x, y, color) => {
                  if (hasSupabase && sbChannelRef.current) {
                    broadcastSb('fill_at', { x, y, color });
                  } else if (isOnline && wsRef.current?.readyState === 1) {
                    wsRef.current.send(JSON.stringify({ type: 'fill_at', x, y, color }));
                  }
                }}
                onClearCanvas={() => {
                  if (hasSupabase && sbChannelRef.current) {
                    broadcastSb('clear_canvas', {});
                  } else if (isOnline && wsRef.current?.readyState === 1) {
                    wsRef.current.send(JSON.stringify({ type: 'clear_canvas' }));
                  }
                }}
              />
            </div>

            {/* BELOW BOARD: LEFT = PLAYERS, RIGHT = CHAT */}
            <div className="db-bottom-panels">
              <aside className="db-players-panel">
                {sortedPlayers.map((p, idx) => {
                  const isDrawing = currentDrawer?.id === p.id && (phase === 'drawing' || phase === 'choosing');
                  const hasGuessed = guessedIds.has(p.id);
                  const isOwner = p.isOwner || p.id === onlineOwnerId;
                  const votes = isOnline ? (p.kickVotes || 0) : (localKickCounts[p.id] || 0);
                  const majority = Math.floor(players.length / 2) + 1;

                  return (
                    <div
                      key={p.id}
                      className={`db-player-row ${hasGuessed ? 'guessed' : ''} ${p.isYou && !isMatchmaking ? 'is-you' : ''} ${isDrawing ? 'is-drawing' : ''}`}
                      onClick={p.isYou && !isMatchmaking ? copyRoomInviteLink : undefined}
                      title={p.isYou && !isMatchmaking ? 'Click to copy room invite link!' : undefined}
                    >
                      <span className="db-player-rank">#{idx + 1}</span>
                      <Avatar
                        {...p}
                        size={34}
                        isCrown={isOwner || (idx === 0 && p.score > 0)}
                        isDrawing={isDrawing}
                      />
                      <div className="db-player-info">
                        <div className="db-player-name">
                          {p.name} {p.isYou && <span className="db-you-tag">{isMatchmaking ? '(You)' : '(You • Tap to Copy)'}</span>}
                          {isDrawing && phase === 'choosing' && <span className="db-you-tag"> (Choosing)</span>}
                          {p.disconnected && <span className="db-dc-tag"> (Reconnecting...)</span>}
                        </div>
                        <div className="db-player-pts">{p.score} points</div>
                      </div>
                      {!p.isYou && players.length > 2 && (
                        <button
                          type="button"
                          className="db-kick-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleVoteKick(p);
                          }}
                          disabled={myKickVotes.has(p.id)}
                          title="Vote to kick player (majority vote)"
                        >
                          <Flag size={11} />
                          {votes > 0 ? `${votes}/${majority}` : 'Kick'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </aside>

              <section className="db-chat-panel">
                <div className="db-chat-feed">
                  {messages.map((m) => (
                    <div key={m.id} className={`db-msg db-msg-${m.type}`}>
                      {m.sender ? (
                        <>
                          <strong>{m.sender}:</strong> {m.text}
                        </>
                      ) : (
                        m.text
                      )}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {!(isUserDrawing && (phase === 'choosing' || phase === 'drawing')) && (
                  <form className="db-guess-form" onSubmit={handleGuessSubmit}>
                    <input
                      type="text"
                      className="db-guess-input"
                      placeholder={
                        guessedIds.has(myOnlineId)
                          ? 'You guessed it! Chat here...'
                          : 'Type your guess here...'
                      }
                      value={guessInput}
                      onChange={(e) => setGuessInput(e.target.value)}
                    />
                    <button type="submit" className="db-guess-send" aria-label="Send">
                      <Send size={16} />
                    </button>
                  </form>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <BackWarningModal
        isOpen={showBackWarning}
        contextLabel={screen === 'game' ? 'the match' : 'the room'}
        onStay={() => setShowBackWarning(false)}
        onLeave={confirmLeaveToHome}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        volume={volume}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        showHintLetters={showHintLetters}
        onToggleHintLetters={() => setShowHintLetters((v) => !v)}
        hotkeys={hotkeys}
        onChangeHotkeys={handleHotkeysChange}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        roomCode={screen === 'game' || screen === 'lobby' ? roomCode : ''}
        roomName={customRoomName}
        isPrivate={lobbyIsPrivate}
        isMatchmaking={isMatchmaking}
        onCopyInviteLink={copyRoomInviteLink}
        copiedInvite={copiedInvite}
      />

      {/* LOCKED PRIVATE ROOM CODE MODAL */}
      {lockedPromptRoom && (
        <div className="db-modal-backdrop" role="dialog" aria-modal="true">
          <div className="db-modal db-modal-warn">
            <div className="db-warn-icon" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
              <Lock size={28} />
            </div>
            <h2 className="db-modal-title">Private Room Locked</h2>
            <p className="db-modal-desc">
              Enter the unique room code for <strong>{lockedPromptRoom.name}</strong> to join.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoinByCode(e, lockedCodeInput, lockedPromptRoom.id);
                setLockedPromptRoom(null);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <input
                type="text"
                className="db-input"
                placeholder="ENTER CODE..."
                autoFocus
                maxLength={12}
                value={lockedCodeInput}
                onChange={(e) => setLockedCodeInput(e.target.value.toUpperCase())}
                style={{ textAlign: 'center', letterSpacing: 2 }}
              />
              <div className="db-modal-actions">
                <button type="button" className="db-btn db-btn-red" onClick={() => setLockedPromptRoom(null)}>
                  Cancel
                </button>
                <button type="submit" className="db-btn db-btn-green">
                  Unlock &amp; Join
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
