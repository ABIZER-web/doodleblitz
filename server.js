import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { pickRandomWords, levenshtein } from './src/data/words.js';
import { GAME_MODES } from './src/data/gameModes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const MAX_SERVER_PLAYERS = 100;
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('DoodleBlitz WebSocket Server Running');
    return;
  }
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws' });

const rooms = new Map(); // code -> room
const waitingQueue = []; // [{ ws, action, payload }]

function getActivePlayerCount() {
  let count = 0;
  for (const r of rooms.values()) {
    for (const p of r.players) {
      if (!p.disconnected) count++;
    }
  }
  return count;
}

function estimateWaitSeconds() {
  let minRemaining = 90;
  for (const r of rooms.values()) {
    const remRounds = Math.max(0, (r.config.rounds || 3) - (r.round || 1));
    const curTurnLeft = r.phase === 'drawing' ? (r.timeLeft || 30) : 15;
    const est = curTurnLeft + remRounds * (r.config.drawTime || 60);
    if (est < minRemaining) minRemaining = est;
  }
  return Math.max(10, Math.min(300, Math.round(minRemaining)));
}

function notifyQueue() {
  const activePlayers = getActivePlayerCount();
  const baseWait = estimateWaitSeconds();
  for (let i = waitingQueue.length - 1; i >= 0; i--) {
    const item = waitingQueue[i];
    if (!item.ws || item.ws.readyState !== 1) {
      waitingQueue.splice(i, 1);
      continue;
    }
    if (activePlayers < MAX_SERVER_PLAYERS) {
      waitingQueue.splice(i, 1);
      item.ws.send(JSON.stringify({ type: 'queue_ready', payload: item.payload }));
    } else {
      item.ws.send(JSON.stringify({
        type: 'server_full',
        activePlayers,
        maxCapacity: MAX_SERVER_PLAYERS,
        queuePosition: i + 1,
        estWaitSec: Math.max(10, baseWait + i * 15),
      }));
    }
  }
}

setInterval(() => {
  if (waitingQueue.length > 0) notifyQueue();
  const now = Date.now();
  let changed = false;
  for (const r of Array.from(rooms.values())) {
    if (!r.createdAt) r.createdAt = now;
    const activeHumans = r.players.filter((p) => !p.isBot && !p.disconnected).length;
    if (activeHumans === 0) {
      if (!r.emptySince) r.emptySince = now;
      if (now - r.emptySince >= 60 * 1000) {
        if (r.tickTimer) clearInterval(r.tickTimer);
        if (r.chooseTimer) clearTimeout(r.chooseTimer);
        rooms.delete(r.code);
        changed = true;
        continue;
      }
    } else {
      r.emptySince = null;
    }

    if ((r.phase === 'lobby' || r.phase === 'waiting') && now - (r.createdAt || now) >= 10 * 60 * 1000) {
      broadcast(r, { type: 'room_closed', reason: 'Room closed automatically (not started within 10 minutes).' });
      if (r.tickTimer) clearInterval(r.tickTimer);
      if (r.chooseTimer) clearTimeout(r.chooseTimer);
      rooms.delete(r.code);
      changed = true;
    }
  }
  if (changed) broadcastRoomsList();
}, 2000);

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? genCode() : code;
}

function cleanCode(raw) {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
}

function getRoomsSummary() {
  const list = [];
  for (const r of rooms.values()) {
    list.push({
      code: r.isPrivate ? null : r.code,
      id: r.isPrivate ? `priv-${r.code}` : r.code,
      name: r.roomName || (r.isPrivate ? 'Private Room' : `Public Room #${r.code}`),
      isPrivate: r.isPrivate,
      playerCount: r.players.length,
      maxPlayers: r.config.maxPlayers || 10,
      modeId: r.config.modeId,
      round: r.round,
      totalRounds: r.config.rounds,
      phase: r.phase,
    });
  }
  return list;
}

function broadcastRoomsList() {
  const msg = JSON.stringify({ type: 'rooms_list', rooms: getRoomsSummary() });
  for (const client of wss.clients) {
    if (client.readyState === 1 && !client.roomCode) {
      client.send(msg);
    }
  }
}

function broadcast(room, payload, excludeId = null) {
  const msg = JSON.stringify(payload);
  for (const p of room.players) {
    if (!p.isBot && p.ws && p.ws.readyState === 1 && p.id !== excludeId) {
      p.ws.send(msg);
    }
  }
}

function sendTo(player, payload) {
  if (player?.ws && player.ws.readyState === 1) {
    player.ws.send(JSON.stringify(payload));
  }
}

function addChat(room, text, type = 'chat', sender = null) {
  const msg = { id: `${Date.now()}-${Math.random()}`, text, type, sender };
  room.messages.push(msg);
  if (room.messages.length > 80) room.messages.shift();
  broadcast(room, { type: 'chat', message: msg });
}

function publicPlayers(room) {
  return room.players.map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    eyes: p.eyes,
    mouth: p.mouth,
    hat: p.hat,
    score: p.score,
    isBot: p.isBot,
    disconnected: Boolean(p.disconnected),
    isOwner: p.id === room.ownerId,
    kickVotes: room.kickVotes.get(p.id)?.size || 0,
  }));
}

function syncRoomState(room) {
  const drawer = room.players[room.drawerIndex] || null;
  const payloadBase = {
    type: 'room_state',
    code: room.code,
    isPrivate: room.isPrivate,
    isMatchmaking: Boolean(room.isMatchmaking),
    ownerId: room.ownerId,
    config: room.config,
    players: publicPlayers(room),
    round: room.round,
    drawerId: drawer?.id || null,
    phase: room.phase,
    timeLeft: room.timeLeft,
    hintsUsed: room.hintsUsed,
    revealedIndices: Array.from(room.revealedIndices),
    guessedIds: Array.from(room.guessedIds),
    turnPoints: room.turnPoints,
    wordLengthMask: room.currentWord
      ? room.currentWord.replace(/[a-zA-Z0-9]/g, '_')
      : '',
  };

  for (const p of room.players) {
    if (p.isBot || !p.ws) continue;
    const isDrawer = drawer?.id === p.id;
    sendTo(p, {
      ...payloadBase,
      yourId: p.id,
      word: isDrawer || room.phase === 'turn_end' ? room.currentWord : payloadBase.wordLengthMask,
      wordChoices: isDrawer && room.phase === 'choosing' ? room.wordChoices : [],
    });
  }
}

function clearTimers(room) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
  if (room.phaseTimer) {
    clearTimeout(room.phaseTimer);
    room.phaseTimer = null;
  }
}

function startRoundIntro(room) {
  clearTimers(room);
  room.phase = 'round_intro';
  room.currentWord = '';
  room.canvasOps = [];
  broadcast(room, { type: 'canvas_clear' });
  syncRoomState(room);

  room.phaseTimer = setTimeout(() => {
    beginTurnSelection(room);
  }, 1500);
}

function beginTurnSelection(room) {
  clearTimers(room);
  if (room.players.length === 0) return;
  if (room.drawerIndex >= room.players.length) room.drawerIndex = 0;

  room.phase = 'choosing';
  room.currentWord = '';
  room.revealedIndices = new Set();
  room.hintsUsed = 0;
  room.guessedIds = new Set();
  room.turnPoints = {};
  room.canvasOps = [];
  broadcast(room, { type: 'canvas_clear' });

  const choices = pickRandomWords(room.config.wordCount || 3, {
    category: room.config.category,
    customWords: room.config.customWords || [],
    customOnly: room.config.customOnly,
    exclude: room.usedWords,
  });
  room.wordChoices = choices;
  syncRoomState(room);

  // Strictly 15 seconds to choose a word; auto-pick randomly if not chosen
  let chooseSec = 15;
  broadcast(room, { type: 'choose_timer', chooseTimeLeft: chooseSec });
  room.tickTimer = setInterval(() => {
    if (room.phase !== 'choosing') {
      clearInterval(room.tickTimer);
      return;
    }
    chooseSec -= 1;
    broadcast(room, { type: 'choose_timer', chooseTimeLeft: Math.max(0, chooseSec) });
    if (chooseSec <= 0) {
      clearInterval(room.tickTimer);
      const randomPick = choices[Math.floor(Math.random() * choices.length)];
      startDrawingTurn(room, randomPick);
    }
  }, 1000);
}

function startDrawingTurn(room, word) {
  clearTimers(room);
  room.usedWords.add(word);
  room.currentWord = word;
  room.phase = 'drawing';
  room.timeLeft = room.config.drawTime;
  room.revealedIndices = new Set();
  room.hintsUsed = 0;
  room.guessedIds = new Set();
  room.turnPoints = {};

  const drawer = room.players[room.drawerIndex];
  if (drawer) {
    addChat(room, `${drawer.name} is drawing now!`, 'drawing');
  }
  syncRoomState(room);

  room.tickTimer = setInterval(() => {
    if (room.phase !== 'drawing') return;
    room.timeLeft -= 1;

    // Progressive hints
    const maxHints = room.config.maxHints || 0;
    if (maxHints > 0 && room.currentWord) {
      const elapsed = room.config.drawTime - room.timeLeft;
      const interval = Math.floor(room.config.drawTime / (maxHints + 1));
      const expected = Math.min(maxHints, Math.floor(elapsed / Math.max(8, interval)));
      if (expected > room.hintsUsed) {
        const unrevealed = [];
        for (let i = 0; i < room.currentWord.length; i++) {
          const ch = room.currentWord[i];
          if (ch !== ' ' && ch !== '-' && !room.revealedIndices.has(i)) unrevealed.push(i);
        }
        if (unrevealed.length > 1) {
          const idx = unrevealed[Math.floor(Math.random() * unrevealed.length)];
          room.revealedIndices.add(idx);
          room.hintsUsed += 1;
          broadcast(room, {
            type: 'hint_reveal',
            revealedIndices: Array.from(room.revealedIndices),
            hintsUsed: room.hintsUsed,
          });
        }
      }
    }

    broadcast(room, { type: 'timer', timeLeft: room.timeLeft });

    if (room.timeLeft <= 0) {
      finishTurn(room);
    }
  }, 1000);
}

function finishTurn(room) {
  clearTimers(room);
  room.phase = 'turn_end';
  addChat(room, `The word was '${room.currentWord}'`, 'reveal');
  syncRoomState(room);

  room.phaseTimer = setTimeout(() => {
    room.drawerIndex += 1;
    if (room.drawerIndex < room.players.length) {
      beginTurnSelection(room);
    } else if (room.round < room.config.rounds) {
      room.round += 1;
      room.drawerIndex = 0;
      startRoundIntro(room);
    } else {
      room.phase = 'game_over';
      syncRoomState(room);
    }
  }, 3200);
}

function createRoom({ isPrivate, customCode, roomName, config, ownerPlayer }) {
  let code = cleanCode(customCode);
  if (!code || rooms.has(code)) {
    code = genCode();
  }
  const mode = GAME_MODES[config?.modeId] || GAME_MODES.classic;
  const maxPlayers = Math.min(30, Math.max(2, Number(config?.maxPlayers) || 10));
  const room = {
    code,
    roomName: (roomName || '').trim().slice(0, 24),
    isPrivate: Boolean(isPrivate),
    ownerId: ownerPlayer.id,
    config: {
      modeId: mode.id,
      drawTime: config?.drawTime || mode.defaultDrawTime,
      rounds: config?.rounds || 3,
      wordCount: config?.wordCount || 3,
      maxHints: config?.maxHints ?? mode.defaultHints,
      category: config?.category || 'All Categories',
      customWords: config?.customWords || [],
      customOnly: Boolean(config?.customOnly),
      maxPlayers,
    },
    players: [ownerPlayer],
    round: 1,
    drawerIndex: 0,
    phase: isPrivate ? 'lobby' : 'round_intro',
    wordChoices: [],
    currentWord: '',
    timeLeft: config?.drawTime || mode.defaultDrawTime,
    revealedIndices: new Set(),
    hintsUsed: 0,
    guessedIds: new Set(),
    turnPoints: {},
    usedWords: new Set(),
    messages: [],
    canvasOps: [],
    kickVotes: new Map(),
    savedScores: new Map(), // playerId or name -> preserved score
    tickTimer: null,
    phaseTimer: null,
  };
  rooms.set(code, room);
  return room;
}

function handleSocketDisconnect(ws) {
  const roomCode = ws.roomCode;
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;

  const player = room.players.find((p) => p.id === ws.playerId);
  if (!player) return;

  // Save score so rejoining preserves exact score & rank
  room.savedScores.set(player.id, player.score);
  room.savedScores.set(`name:${player.name.toLowerCase()}`, player.score);

  player.disconnected = true;
  player.ws = null;
  ws.roomCode = null;
  addChat(room, `${player.name} lost connection (1 min to rejoin)...`, 'warn');
  syncRoomState(room);

  // Grace period: 1 minute (60s) before removing from active roster
  player.graceTimer = setTimeout(() => {
    if (!player.disconnected) return;
    const idx = room.players.findIndex((p) => p.id === player.id);
    if (idx !== -1) {
      room.players.splice(idx, 1);
      room.kickVotes.delete(player.id);
      const humans = room.players.filter((p) => !p.isBot && !p.disconnected);
      if (humans.length === 0) {
        clearTimers(room);
        room.canvasOps = [];
        room.messages = [];
        room.savedScores.clear();
        rooms.delete(room.code);
        broadcastRoomsList();
        return;
      }
      if (room.ownerId === player.id) {
        room.ownerId = humans[0].id;
        addChat(room, `${humans[0].name} is now the room owner!`, 'owner');
      }
      addChat(room, `${player.name} timed out (1 min) from the room.`, 'warn');
      if (room.phase === 'drawing' && idx === room.drawerIndex) {
        if (room.drawerIndex >= room.players.length) room.drawerIndex = 0;
        finishTurn(room);
      } else {
        if (idx < room.drawerIndex) room.drawerIndex = Math.max(0, room.drawerIndex - 1);
        syncRoomState(room);
      }
      broadcastRoomsList();
    }
  }, 60000);
}

function removePlayerFromRoom(ws, reason = 'left') {
  const roomCode = ws.roomCode;
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;

  const idx = room.players.findIndex((p) => p.id === ws.playerId);
  if (idx === -1) return;
  const [removed] = room.players.splice(idx, 1);
  ws.roomCode = null;
  room.kickVotes.delete(removed.id);
  if (reason !== 'kicked') {
    room.savedScores.set(removed.id, removed.score);
    room.savedScores.set(`name:${removed.name.toLowerCase()}`, removed.score);
  }

  // Clean up empty rooms (no active human players left) -> zero server load
  const humans = room.players.filter((p) => !p.isBot && !p.disconnected);
  if (humans.length === 0) {
    clearTimers(room);
    room.canvasOps = [];
    room.messages = [];
    room.savedScores.clear();
    rooms.delete(room.code);
    broadcastRoomsList();
    notifyQueue();
    return;
  }

  if (room.ownerId === removed.id) {
    room.ownerId = humans[0].id;
    addChat(room, `${humans[0].name} is now the room owner!`, 'owner');
  }

  addChat(
    room,
    reason === 'kicked'
      ? `${removed.name} was kicked by majority vote!`
      : `${removed.name} left the room.`,
    'warn'
  );

  if (room.phase === 'drawing' && idx === room.drawerIndex) {
    if (room.drawerIndex >= room.players.length) room.drawerIndex = 0;
    finishTurn(room);
  } else {
    if (idx < room.drawerIndex) room.drawerIndex = Math.max(0, room.drawerIndex - 1);
    syncRoomState(room);
  }
  broadcastRoomsList();
  notifyQueue();
}

wss.on('connection', (ws) => {
  ws.on('error', () => {});
  ws.playerId = `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  ws.send(JSON.stringify({ type: 'rooms_list', rooms: getRoomsSummary() }));

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (data.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: data.ts }));
      return;
    }

    if (data.type === 'list_rooms') {
      ws.send(JSON.stringify({ type: 'rooms_list', rooms: getRoomsSummary() }));
      return;
    }

    if (data.type === 'leave_queue') {
      const qi = waitingQueue.findIndex((q) => q.ws === ws);
      if (qi !== -1) waitingQueue.splice(qi, 1);
      return;
    }

    if (data.type === 'join_public') {
      removePlayerFromRoom(ws);
      if (getActivePlayerCount() >= MAX_SERVER_PLAYERS) {
        if (!waitingQueue.some((q) => q.ws === ws)) {
          waitingQueue.push({ ws, payload: data });
        }
        notifyQueue();
        return;
      }
      const profile = data.profile || {};
      const player = {
        id: ws.playerId,
        name: (profile.name || 'Player').slice(0, 16),
        color: profile.color || '#2dd4bf',
        eyes: profile.eyes || 'happy',
        mouth: profile.mouth || 'smile',
        hat: profile.hat || 'none',
        score: 0,
        isBot: false,
        ws,
      };

      // Find an open public room
      let targetRoom = null;
      for (const r of rooms.values()) {
        if (!r.isPrivate && r.players.length < (r.config.maxPlayers || 8) && r.phase !== 'game_over') {
          targetRoom = r;
          break;
        }
      }

      if (!targetRoom) {
        targetRoom = createRoom({
          isPrivate: false,
          roomName: data.roomName || 'Public Matchmaking',
          config: data.config || { modeId: 'classic', category: profile.category || 'All Categories', maxPlayers: 30 },
          ownerPlayer: player,
        });
        targetRoom.isMatchmaking = true;
        targetRoom.phase = 'waiting';
        ws.roomCode = targetRoom.code;
        addChat(targetRoom, `${player.name} joined Public Online matchmaking. Waiting for players...`, 'owner');
        syncRoomState(targetRoom);
      } else {
        targetRoom.players.push(player);
        ws.roomCode = targetRoom.code;
        addChat(targetRoom, `${player.name} joined the game!`, 'owner');
        if (targetRoom.phase === 'waiting' && targetRoom.players.length >= 2) {
          startRoundIntro(targetRoom);
        } else {
          syncRoomState(targetRoom);
          sendTo(player, { type: 'canvas_replay', ops: targetRoom.canvasOps });
        }
      }
      broadcastRoomsList();
      return;
    }

    if (data.type === 'create_room') {
      removePlayerFromRoom(ws);
      if (getActivePlayerCount() >= MAX_SERVER_PLAYERS) {
        if (!waitingQueue.some((q) => q.ws === ws)) {
          waitingQueue.push({ ws, payload: data });
        }
        notifyQueue();
        return;
      }
      const profile = data.profile || {};
      const player = {
        id: ws.playerId,
        name: (profile.name || 'Player').slice(0, 16),
        color: profile.color || '#2dd4bf',
        eyes: profile.eyes || 'happy',
        mouth: profile.mouth || 'smile',
        hat: profile.hat || 'none',
        score: 0,
        isBot: false,
        ws,
      };

      const isPrivate = data.isPrivate !== false;
      const room = createRoom({
        isPrivate,
        customCode: data.customCode,
        roomName: data.roomName,
        config: data.config,
        ownerPlayer: player,
      });
      ws.roomCode = room.code;
      addChat(
        room,
        isPrivate
          ? `Private Room ${room.code} created! Share code or link to invite friends.`
          : `Public Room #${room.code} opened for up to ${room.config.maxPlayers} players!`,
        'owner'
      );
      syncRoomState(room);
      broadcastRoomsList();
      return;
    }

    if (data.type === 'create_private') {
      removePlayerFromRoom(ws);
      const profile = data.profile || {};
      const player = {
        id: ws.playerId,
        name: (profile.name || 'Player').slice(0, 16),
        color: profile.color || '#2dd4bf',
        eyes: profile.eyes || 'happy',
        mouth: profile.mouth || 'smile',
        hat: profile.hat || 'none',
        score: 0,
        isBot: false,
        ws,
      };

      const room = createRoom({
        isPrivate: true,
        customCode: data.customCode,
        config: data.config,
        ownerPlayer: player,
      });
      ws.roomCode = room.code;
      addChat(room, `Private Room ${room.code} created! Share code or link to invite friends.`, 'owner');
      syncRoomState(room);
      return;
    }

    if (data.type === 'join_room' || data.type === 'rejoin_room') {
      removePlayerFromRoom(ws);
      const code = cleanCode(data.code);
      if (data.targetRoomId && data.targetRoomId.startsWith('priv-')) {
        const expectedCode = data.targetRoomId.slice(5);
        if (code !== expectedCode) {
          ws.send(JSON.stringify({ type: 'error', message: 'Wrong room code! Access denied.' }));
          return;
        }
      }
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: `Room "${code}" no longer exists!` }));
        return;
      }

      const profile = data.profile || {};
      const cleanName = (profile.name || 'Player').slice(0, 16);
      const prevId = data.prevPlayerId;

      // Check if player is reconnecting within grace period
      const existing = room.players.find(
        (p) => !p.isBot && ((prevId && p.id === prevId) || (p.disconnected && p.name.toLowerCase() === cleanName.toLowerCase()))
      );

      if (existing) {
        if (existing.graceTimer) {
          clearTimeout(existing.graceTimer);
          existing.graceTimer = null;
        }
        existing.disconnected = false;
        existing.ws = ws;
        ws.playerId = existing.id;
        ws.roomCode = room.code;
        addChat(room, `${existing.name} reconnected! (Score: ${existing.score})`, 'correct');
        syncRoomState(room);
        broadcastRoomsList();
        sendTo(existing, { type: 'canvas_replay', ops: room.canvasOps });
        return;
      }

      if (getActivePlayerCount() >= MAX_SERVER_PLAYERS) {
        if (!waitingQueue.some((q) => q.ws === ws)) {
          waitingQueue.push({ ws, payload: data });
        }
        notifyQueue();
        return;
      }

      if (room.players.length >= (room.config.maxPlayers || 10)) {
        ws.send(JSON.stringify({ type: 'error', message: `Room "${code}" is full!` }));
        return;
      }

      // Restore saved score if they previously left and came back
      const restoredScore =
        (prevId && room.savedScores.get(prevId)) ??
        room.savedScores.get(`name:${cleanName.toLowerCase()}`) ??
        0;

      const player = {
        id: prevId || ws.playerId,
        name: cleanName,
        color: profile.color || '#2dd4bf',
        eyes: profile.eyes || 'happy',
        mouth: profile.mouth || 'smile',
        hat: profile.hat || 'none',
        score: restoredScore,
        isBot: false,
        disconnected: false,
        ws,
      };
      ws.playerId = player.id;
      room.players.push(player);
      ws.roomCode = room.code;
      addChat(
        room,
        restoredScore > 0
          ? `${player.name} rejoined with ${restoredScore} points!`
          : `${player.name} joined the room!`,
        'owner'
      );
      syncRoomState(room);
      broadcastRoomsList();
      sendTo(player, { type: 'canvas_replay', ops: room.canvasOps });
      return;
    }

    if (data.type === 'leave_room') {
      removePlayerFromRoom(ws, 'left');
      return;
    }

    const room = rooms.get(ws.roomCode);
    if (!room) return;

    if (data.type === 'start_private' && ws.playerId === room.ownerId) {
      if (room.players.length < 2) {
        ws.send(JSON.stringify({ type: 'error', message: 'You need at least 2 real players to start the game!' }));
        return;
      }
      if (data.roomName) {
        room.roomName = String(data.roomName).trim().slice(0, 28);
      }
      if (data.config) {
        room.config = { ...room.config, ...data.config };
      }
      room.round = 1;
      room.drawerIndex = 0;
      room.players.forEach((p) => { p.score = 0; });
      startRoundIntro(room);
      return;
    }

    if (data.type === 'pick_word' && room.phase === 'choosing') {
      const drawer = room.players[room.drawerIndex];
      if (drawer?.id === ws.playerId && room.wordChoices.includes(data.word)) {
        startDrawingTurn(room, data.word);
      }
      return;
    }

    if (data.type === 'draw_stroke' && room.phase === 'drawing') {
      const drawer = room.players[room.drawerIndex];
      if (drawer?.id !== ws.playerId) return;
      room.canvasOps.push(data);
      broadcast(room, data, ws.playerId);
      return;
    }

    if (data.type === 'fill_at' && room.phase === 'drawing') {
      const drawer = room.players[room.drawerIndex];
      if (drawer?.id !== ws.playerId) return;
      room.canvasOps.push(data);
      broadcast(room, data, ws.playerId);
      return;
    }

    if (data.type === 'clear_canvas' && room.phase === 'drawing') {
      const drawer = room.players[room.drawerIndex];
      if (drawer?.id !== ws.playerId) return;
      room.canvasOps = [];
      broadcast(room, { type: 'canvas_clear' }, ws.playerId);
      return;
    }

    if (data.type === 'guess') {
      const player = room.players.find((p) => p.id === ws.playerId);
      if (!player) return;
      const rawText = (data.text || '').trim().slice(0, 80);
      if (!rawText) return;

      const drawer = room.players[room.drawerIndex];
      if (
        room.phase === 'drawing' &&
        drawer?.id !== player.id &&
        !room.guessedIds.has(player.id)
      ) {
        const cleanGuess = rawText.toLowerCase();
        const target = room.currentWord.toLowerCase();

        if (cleanGuess === target) {
          const mult = GAME_MODES[room.config.modeId]?.scoreMultiplier || 1;
          const pts = Math.round((80 + (room.timeLeft / Math.max(1, room.config.drawTime)) * 220) * mult);
          const drawerBonus = Math.round(45 * mult);

          room.guessedIds.add(player.id);
          player.score += pts;
          room.turnPoints[player.id] = (room.turnPoints[player.id] || 0) + pts;
          if (drawer) {
            drawer.score += drawerBonus;
            room.turnPoints[drawer.id] = (room.turnPoints[drawer.id] || 0) + drawerBonus;
          }

          addChat(room, `${player.name} guessed the word!`, 'correct');
          broadcast(room, { type: 'score_popup', text: `${player.name} +${pts}` });
          syncRoomState(room);

          if (room.guessedIds.size >= Math.max(1, room.players.length - 1)) {
            setTimeout(() => finishTurn(room), 600);
          }
          return;
        }

        if (target.length >= 4 && levenshtein(cleanGuess, target) <= 2) {
          addChat(room, rawText, 'chat', player.name);
          addChat(room, `'${rawText}' is close!`, 'close');
          return;
        }
      }

      addChat(room, rawText, 'chat', player.name);
      return;
    }

    if (data.type === 'rate' && room.phase === 'drawing') {
      const player = room.players.find((p) => p.id === ws.playerId);
      if (!player) return;
      addChat(
        room,
        data.dir === 'up' ? `${player.name} liked the drawing!` : `${player.name} disliked the drawing!`,
        data.dir === 'up' ? 'correct' : 'warn'
      );
      return;
    }

    if (data.type === 'vote_kick') {
      const voter = room.players.find((p) => p.id === ws.playerId);
      const target = room.players.find((p) => p.id === data.targetId);
      if (!voter || !target || voter.id === target.id) return;

      if (!room.kickVotes.has(target.id)) room.kickVotes.set(target.id, new Set());
      const votes = room.kickVotes.get(target.id);
      if (votes.has(voter.id)) return;
      votes.add(voter.id);

      const majority = Math.floor(room.players.length / 2) + 1;
      addChat(room, `${voter.name} voted to kick ${target.name} (${votes.size}/${majority} votes)`, 'warn');

      if (votes.size >= majority) {
        if (target.ws) {
          sendTo(target, { type: 'kicked', message: 'You were kicked from the room by majority vote.' });
          target.ws.roomCode = null;
        }
        const fakeWs = target.ws || { roomCode: room.code, playerId: target.id };
        fakeWs.roomCode = room.code;
        fakeWs.playerId = target.id;
        removePlayerFromRoom(fakeWs, 'kicked');
      } else {
        syncRoomState(room);
      }
    }
  });

  ws.on('close', () => {
    const qi = waitingQueue.findIndex((q) => q.ws === ws);
    if (qi !== -1) waitingQueue.splice(qi, 1);
    handleSocketDisconnect(ws);
  });
});

server.listen(PORT, () => {
  console.log(`DoodleBlitz server listening on http://localhost:${PORT}`);
});
