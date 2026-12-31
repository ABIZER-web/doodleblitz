import { supabase } from './supabase';

export const MAX_SERVER_PLAYERS = 100;

// Cached check so we don't spam 404 REST requests if SQL schema hasn't been run yet
function getCachedTablesMissing() {
  try {
    const ts = Number(localStorage.getItem('doodleblitz_sb_tables_missing_ts') || '0');
    return ts > 0 && Date.now() - ts < 60 * 60 * 1000;
  } catch {
    return false;
  }
}
let tablesAvailable = getCachedTablesMissing() ? false : null; // null = unknown, true = ready, false = use Realtime Presence only
let probePromise = null;

export function isTablesAvailable() {
  return tablesAvailable !== false;
}

function handleTableError(error) {
  if (!error) return false;
  if (
    error.code === 'PGRST205' ||
    error.status === 404 ||
    (error.message && error.message.includes('Could not find the table'))
  ) {
    tablesAvailable = false;
    try {
      localStorage.setItem('doodleblitz_sb_tables_missing_ts', String(Date.now()));
    } catch {
      // ignore
    }
    return true;
  }
  return false;
}

async function ensureTablesChecked() {
  if (!supabase) return false;
  if (tablesAvailable !== null) return tablesAvailable;
  if (!probePromise) {
    probePromise = supabase
      .from('rooms')
      .select('code', { count: 'exact', head: true })
      .then(({ error }) => {
        if (error) {
          tablesAvailable = false;
          try {
            localStorage.setItem('doodleblitz_sb_tables_missing_ts', String(Date.now()));
          } catch {
            // ignore
          }
          return false;
        }
        tablesAvailable = true;
        return true;
      })
      .catch(() => false);
  }
  return probePromise;
}

// In-memory Realtime Presence registry fallback when SQL tables aren't provisioned yet
let presenceChannel = null;
let presenceSubscribed = false;
let pendingTrackSummary = null;
const localPresenceRooms = new Map(); // code -> room summary

function ensurePresenceRegistry(onUpdate) {
  if (!supabase) return () => {};
  if (!presenceChannel) {
    presenceChannel = supabase.channel('doodleblitz-global-rooms', {
      config: { presence: { key: `client-${Math.random().toString(36).slice(2, 8)}` } },
    });
    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        localPresenceRooms.clear();
        Object.values(state).forEach((entries) => {
          entries.forEach((entry) => {
            const key = entry?.realCode || entry?.code;
            if (key) {
              localPresenceRooms.set(key, entry);
            }
          });
        });
        if (onUpdate) onUpdate(Array.from(localPresenceRooms.values()));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          presenceSubscribed = true;
          if (pendingTrackSummary) {
            presenceChannel.track(pendingTrackSummary);
          }
        }
      });
  }
  return () => {};
}

export async function getGlobalServerCapacity() {
  if (!supabase) return { activePlayers: 0, maxCapacity: MAX_SERVER_PLAYERS, estWaitSec: 30 };
  if (await ensureTablesChecked()) {
    try {
      const { count, error } = await supabase
        .from('room_players')
        .select('*', { count: 'exact', head: true })
        .eq('disconnected', false);

      if (error) {
        handleTableError(error);
      } else if (typeof count === 'number') {
        tablesAvailable = true;
        const { data: activeRooms } = await supabase
          .from('rooms')
          .select('round, rounds, draw_time, phase')
          .neq('phase', 'game_over')
          .limit(25);
        let minRemaining = 90;
        if (activeRooms && activeRooms.length > 0) {
          for (const r of activeRooms) {
            const remRounds = Math.max(0, (r.rounds || 3) - (r.round || 1));
            const est = Math.round((r.draw_time || 60) * 0.5) + remRounds * (r.draw_time || 60);
            if (est < minRemaining) minRemaining = est;
          }
        }
        return {
          activePlayers: count,
          maxCapacity: MAX_SERVER_PLAYERS,
          estWaitSec: Math.max(10, Math.min(300, minRemaining)),
        };
      }
    } catch {
      // Fallback to presence count
    }
  }

  let total = 0;
  for (const r of localPresenceRooms.values()) {
    total += r.playerCount || 1;
  }
  return { activePlayers: total, maxCapacity: MAX_SERVER_PLAYERS, estWaitSec: 30 };
}

export async function fetchLiveRooms() {
  if (!supabase) return [];
  if (await ensureTablesChecked()) {
    try {
      const { data: rooms, error } = await supabase
        .from('rooms')
        .select('code, name, is_private, max_players, mode_id, round, rounds, phase, updated_at')
        .neq('phase', 'game_over')
        .order('updated_at', { ascending: false })
        .limit(200);

      if (error) {
        handleTableError(error);
      } else if (rooms) {
        tablesAvailable = true;
        const codes = rooms.map((r) => r.code);
        const counts = {};
        if (codes.length > 0) {
          const { data: players } = await supabase
            .from('room_players')
            .select('room_code')
            .in('room_code', codes)
            .eq('disconnected', false);
          if (players) {
            players.forEach((p) => {
              counts[p.room_code] = (counts[p.room_code] || 0) + 1;
            });
          }
        }
        const nowMs = Date.now();
        const validRooms = [];
        for (const r of rooms) {
          const pCount = counts[r.code] || 0;
          const ageMs = nowMs - new Date(r.updated_at).getTime();
          const isUnstartedExpired = (r.phase === 'lobby' || r.phase === 'waiting') && ageMs > 10 * 60 * 1000;
          const isEmptyExpired = pCount === 0 && ageMs > 60 * 1000;
          if (isUnstartedExpired || isEmptyExpired) {
            supabase.from('rooms').delete().eq('code', r.code).then(() => {});
            continue;
          }
          validRooms.push({
            code: r.is_private ? null : r.code,
            id: r.is_private ? `priv-${r.code}` : r.code,
            name: r.name,
            isPrivate: r.is_private,
            playerCount: pCount,
            maxPlayers: r.max_players,
            modeId: r.mode_id,
            round: r.round,
            totalRounds: r.rounds,
            phase: r.phase,
          });
        }
        return validRooms;
      }
    } catch {
      // Fallback to Realtime Presence rooms
    }
  }
  const nowMs = Date.now();
  return Array.from(localPresenceRooms.values()).filter((r) => {
    const ageMs = nowMs - (r.createdAt || nowMs);
    if ((r.phase === 'lobby' || r.phase === 'waiting') && ageMs > 10 * 60 * 1000) return false;
    if ((r.playerCount || 0) === 0 && ageMs > 60 * 1000) return false;
    return true;
  });
}

export function subscribeRoomsList(onUpdate) {
  if (!supabase) return () => {};
  ensurePresenceRegistry(onUpdate);
  const refresh = async () => {
    const list = await fetchLiveRooms();
    onUpdate(list);
  };
  refresh();

  const ch = supabase
    .channel('public-rooms-browser')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players' }, refresh)
    .subscribe();

  return () => {
    supabase.removeChannel(ch);
  };
}

export async function createSupabaseRoom({ isPrivate, code, roomName, profile, config, playerId, initialPhase }) {
  if (!supabase) return { error: 'Supabase not configured' };

  const cap = await getGlobalServerCapacity();
  if (cap.activePlayers >= MAX_SERVER_PLAYERS) {
    return { serverFull: true, ...cap };
  }

  const roomRow = {
    code,
    name: (roomName || '').trim() || (isPrivate ? `Private Room #${code}` : `Public Room #${code}`),
    is_private: Boolean(isPrivate),
    owner_id: playerId,
    max_players: Math.min(30, Math.max(2, Number(config.maxPlayers) || 10)),
    mode_id: config.modeId || 'classic',
    draw_time: config.drawTime || 80,
    rounds: config.rounds || 3,
    max_hints: config.maxHints ?? 2,
    category: config.category || 'All Categories',
    phase: initialPhase || 'lobby',
    round: 1,
    drawer_id: playerId,
  };

  if (await ensureTablesChecked()) {
    try {
      const { error: roomErr } = await supabase.from('rooms').insert(roomRow);
      if (roomErr) {
        handleTableError(roomErr);
      } else {
        tablesAvailable = true;
        await supabase.from('room_players').insert({
          room_code: code,
          player_id: playerId,
          name: profile.name || 'Player',
          avatar: { color: profile.color, eyes: profile.eyes, mouth: profile.mouth, hat: profile.hat },
          score: 0,
          is_owner: true,
          disconnected: false,
        });
        return { room: roomRow };
      }
    } catch {
      // Fallback to Realtime Presence room
    }
  }

  // Realtime Presence fallback (works even if SQL tables aren't created yet)
  ensurePresenceRegistry();
  const summary = {
    code: isPrivate ? null : code,
    realCode: code,
    id: isPrivate ? `priv-${code}` : code,
    name: roomRow.name,
    isPrivate: Boolean(isPrivate),
    ownerId: playerId,
    playerCount: 1,
    maxPlayers: roomRow.max_players,
    modeId: roomRow.mode_id,
    drawTime: roomRow.draw_time,
    maxHints: roomRow.max_hints,
    category: roomRow.category,
    round: 1,
    totalRounds: roomRow.rounds,
    phase: roomRow.phase,
    createdAt: Date.now(),
  };
  localPresenceRooms.set(code, summary);
  pendingTrackSummary = summary;
  if (presenceSubscribed) {
    presenceChannel?.track(summary);
  }
  return { room: roomRow, realtimeOnly: true };
}

export async function joinSupabaseRoom({ code, targetRoomId, profile, playerId }) {
  if (!supabase) return { error: 'Supabase not configured' };
  const clean = (code || '').trim().toUpperCase();

  if (targetRoomId && targetRoomId.startsWith('priv-')) {
    const expected = targetRoomId.slice(5);
    if (clean !== expected) {
      return { error: 'Wrong room code! Access denied.' };
    }
  }

  if (await ensureTablesChecked()) {
    try {
      const { data: room, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', clean)
        .maybeSingle();

      if (roomErr) {
        handleTableError(roomErr);
      } else if (room) {
        tablesAvailable = true;
        const { data: existingPlayers } = await supabase
          .from('room_players')
          .select('*')
          .eq('room_code', clean);

        const existingMe = (existingPlayers || []).find((p) => p.player_id === playerId);
        const activeCount = (existingPlayers || []).filter((p) => !p.disconnected).length;

        if (!existingMe) {
          const cap = await getGlobalServerCapacity();
          if (cap.activePlayers >= MAX_SERVER_PLAYERS) {
            return { serverFull: true, ...cap };
          }
        }
        if (!existingMe && activeCount >= room.max_players) {
          return { error: `Room "${clean}" is full!` };
        }

        await supabase.from('room_players').upsert(
          {
            room_code: clean,
            player_id: playerId,
            name: profile.name || 'Player',
            avatar: { color: profile.color, eyes: profile.eyes, mouth: profile.mouth, hat: profile.hat },
            score: existingMe ? existingMe.score : 0,
            is_owner: existingMe ? existingMe.is_owner : room.owner_id === playerId,
            disconnected: false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'room_code,player_id' }
        );
        return { room, restoredScore: existingMe ? existingMe.score : 0 };
      }
    } catch {
      // Fallback to Realtime Presence room
    }
  }

  // Realtime Presence fallback
  ensurePresenceRegistry();
  if (!localPresenceRooms.has(clean) && !presenceSubscribed) {
    await new Promise((r) => setTimeout(r, 800));
  }
  const rawLower = (code || '').trim().toLowerCase();
  let pRoom = localPresenceRooms.get(clean);
  if (!pRoom && rawLower) {
    for (const r of localPresenceRooms.values()) {
      if (!r.isPrivate && r.name && r.name.trim().toLowerCase() === rawLower) {
        pRoom = r;
        break;
      }
    }
  }
  if (pRoom) {
    const resolvedCode = pRoom.realCode || pRoom.code || clean;
    return {
      room: {
        code: resolvedCode,
        name: pRoom.name,
        is_private: pRoom.isPrivate,
        owner_id: pRoom.ownerId || null,
        max_players: pRoom.maxPlayers,
        mode_id: pRoom.modeId,
        draw_time: pRoom.drawTime || 80,
        rounds: pRoom.totalRounds || 3,
        max_hints: pRoom.maxHints ?? 2,
        category: pRoom.category || 'All Categories',
        phase: pRoom.phase || 'waiting',
        round: pRoom.round || 1,
      },
      realtimeOnly: true,
    };
  }

  // Allow direct URL /room/CODE join over Supabase Realtime even if global registry hasn't synced yet
  if (clean.length >= 4 && !targetRoomId) {
    return {
      room: {
        code: clean,
        name: `Room #${clean}`,
        is_private: false,
        owner_id: null,
        max_players: 30,
        mode_id: 'classic',
        draw_time: 80,
        rounds: 3,
        max_hints: 2,
        category: 'All Categories',
        phase: 'waiting',
        round: 1,
      },
      realtimeOnly: true,
    };
  }

  return { error: `Wrong or unknown room code "${clean}"!` };
}

export async function updateSupabaseRoomMeta(code, patch) {
  if (!supabase || !code) return;
  const existing = localPresenceRooms.get(code);
  if (existing) {
    const updated = { ...existing, ...patch };
    localPresenceRooms.set(code, updated);
    pendingTrackSummary = updated;
    if (presenceSubscribed) {
      presenceChannel?.track(updated);
    }
  }
  if (tablesAvailable !== false) {
    try {
      await supabase
        .from('rooms')
        .update({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.maxPlayers !== undefined ? { max_players: patch.maxPlayers } : {}),
          ...(patch.modeId !== undefined ? { mode_id: patch.modeId } : {}),
          ...(patch.totalRounds !== undefined ? { rounds: patch.totalRounds } : {}),
          ...(patch.phase !== undefined ? { phase: patch.phase } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('code', code);
    } catch {
      // ignore
    }
  }
}

export async function findOpenPublicRoom() {
  if (!supabase) return null;
  const list = await fetchLiveRooms();
  return list.find((r) => !r.isPrivate && r.playerCount < r.maxPlayers) || null;
}

export async function leaveSupabaseRoom({ roomCode, playerId }) {
  if (!supabase || !roomCode || !playerId) return;
  if (tablesAvailable !== false) {
    try {
      await supabase
        .from('room_players')
        .delete()
        .eq('room_code', roomCode)
        .eq('player_id', playerId);

      const { data: remaining } = await supabase
        .from('room_players')
        .select('player_id')
        .eq('room_code', roomCode)
        .eq('disconnected', false);

      if (!remaining || remaining.length === 0) {
        await supabase.from('rooms').delete().eq('code', roomCode);
      }
    } catch {
      // ignore
    }
  }
  localPresenceRooms.delete(roomCode);
  presenceChannel?.untrack();
}

export async function recordLeaderboardEntry({ playerId, name, avatar, score, roundsPlayed }) {
  if (!supabase || !score || score <= 0 || tablesAvailable === false) return;
  try {
    const { error } = await supabase.from('leaderboard_entries').insert({
      player_id: playerId,
      name: (name || 'Player').slice(0, 16),
      avatar: avatar || {},
      high_score: score,
      rounds_played: Math.max(1, Number(roundsPlayed) || 1),
    });
    if (error) handleTableError(error);
  } catch {
    // ignore
  }
}

export async function fetchLeaderboard(period = 'daily') {
  if (!supabase || tablesAvailable === false) return null;
  const now = Date.now();
  const msMap = {
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
    monthly: 30 * 24 * 60 * 60 * 1000,
  };
  const since = new Date(now - (msMap[period] || msMap.daily)).toISOString();
  try {
    const { data, error } = await supabase
      .from('leaderboard_entries')
      .select('player_id, name, avatar, high_score, rounds_played, played_at')
      .gte('played_at', since)
      .order('high_score', { ascending: false })
      .limit(100);

    if (error) {
      handleTableError(error);
      return null;
    }
    if (!data) return null;

    const byPlayer = new Map();
    for (const row of data) {
      const key = `${row.player_id}:${row.name.toLowerCase()}`;
      const existing = byPlayer.get(key);
      if (!existing) {
        byPlayer.set(key, {
          id: row.player_id,
          name: row.name,
          avatar: row.avatar || {},
          highScore: row.high_score,
          roundsPlayed: row.rounds_played || 1,
        });
      } else {
        existing.highScore = Math.max(existing.highScore, row.high_score);
        existing.roundsPlayed += row.rounds_played || 1;
      }
    }

    return Array.from(byPlayer.values())
      .sort((a, b) => b.highScore - a.highScore)
      .slice(0, 25);
  } catch {
    return null;
  }
}
