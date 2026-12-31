import { supabase } from './supabase';

export const MAX_SERVER_PLAYERS = 100;

export async function getGlobalServerCapacity() {
  if (!supabase) return { activePlayers: 0, maxCapacity: MAX_SERVER_PLAYERS, estWaitSec: 30 };
  const [{ count }, { data: activeRooms }] = await Promise.all([
    supabase.from('room_players').select('*', { count: 'exact', head: true }).eq('disconnected', false),
    supabase.from('rooms').select('round, rounds, draw_time, phase').neq('phase', 'game_over').limit(25),
  ]);

  const activePlayers = count || 0;
  let minRemaining = 90;
  if (activeRooms && activeRooms.length > 0) {
    for (const r of activeRooms) {
      const remRounds = Math.max(0, (r.rounds || 3) - (r.round || 1));
      const est = Math.round((r.draw_time || 60) * 0.5) + remRounds * (r.draw_time || 60);
      if (est < minRemaining) minRemaining = est;
    }
  }
  return {
    activePlayers,
    maxCapacity: MAX_SERVER_PLAYERS,
    estWaitSec: Math.max(10, Math.min(300, minRemaining)),
  };
}

export async function fetchLiveRooms() {
  if (!supabase) return [];
  const { data: rooms, error } = await supabase
    .from('rooms')
    .select('code, name, is_private, max_players, mode_id, round, rounds, phase, updated_at')
    .neq('phase', 'game_over')
    .order('updated_at', { ascending: false })
    .limit(200);

  if (error || !rooms) return [];

  const codes = rooms.map((r) => r.code);
  let counts = {};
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

  return rooms.map((r) => ({
    code: r.is_private ? null : r.code,
    id: r.is_private ? `priv-${r.code}` : r.code,
    name: r.name,
    isPrivate: r.is_private,
    playerCount: counts[r.code] || 0,
    maxPlayers: r.max_players,
    modeId: r.mode_id,
    round: r.round,
    totalRounds: r.rounds,
    phase: r.phase,
  }));
}

export function subscribeRoomsList(onUpdate) {
  if (!supabase) return () => {};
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

export async function createSupabaseRoom({ isPrivate, code, roomName, profile, config, playerId }) {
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
    phase: isPrivate ? 'lobby' : 'round_intro',
    round: 1,
    drawer_id: playerId,
  };

  const { error: roomErr } = await supabase.from('rooms').insert(roomRow);
  if (roomErr) return { error: roomErr.message };

  const { error: playerErr } = await supabase.from('room_players').insert({
    room_code: code,
    player_id: playerId,
    name: profile.name || 'Player',
    avatar: {
      color: profile.color,
      eyes: profile.eyes,
      mouth: profile.mouth,
      hat: profile.hat,
    },
    score: 0,
    is_owner: true,
    disconnected: false,
  });

  if (playerErr) return { error: playerErr.message };
  return { room: roomRow };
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

  const { data: room, error: roomErr } = await supabase
    .from('rooms')
    .select('*')
    .eq('code', clean)
    .maybeSingle();

  if (roomErr || !room) {
    return { error: `Wrong or unknown room code "${clean}"!` };
  }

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

  // Upsert preserves existing score if rejoining!
  const { error: upsertErr } = await supabase.from('room_players').upsert(
    {
      room_code: clean,
      player_id: playerId,
      name: profile.name || 'Player',
      avatar: {
        color: profile.color,
        eyes: profile.eyes,
        mouth: profile.mouth,
        hat: profile.hat,
      },
      score: existingMe ? existingMe.score : 0,
      is_owner: existingMe ? existingMe.is_owner : room.owner_id === playerId,
      disconnected: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'room_code,player_id' }
  );

  if (upsertErr) return { error: upsertErr.message };
  return { room, restoredScore: existingMe ? existingMe.score : 0 };
}

export async function findOpenPublicRoom() {
  if (!supabase) return null;
  const list = await fetchLiveRooms();
  return list.find((r) => !r.isPrivate && r.playerCount < r.maxPlayers) || null;
}

export async function leaveSupabaseRoom({ roomCode, playerId }) {
  if (!supabase || !roomCode || !playerId) return;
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
    // Shut & clear empty room from DB so zero dead rooms remain
    await supabase.from('rooms').delete().eq('code', roomCode);
  }
}

export async function recordLeaderboardEntry({ playerId, name, avatar, score, roundsPlayed }) {
  if (!supabase || !score || score <= 0) return;
  await supabase.from('leaderboard_entries').insert({
    player_id: playerId,
    name: (name || 'Player').slice(0, 16),
    avatar: avatar || {},
    high_score: score,
    rounds_played: Math.max(1, Number(roundsPlayed) || 1),
  });
}

export async function fetchLeaderboard(period = 'daily') {
  if (!supabase) return null;
  const now = Date.now();
  const msMap = {
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
    monthly: 30 * 24 * 60 * 60 * 1000,
  };
  const since = new Date(now - (msMap[period] || msMap.daily)).toISOString();
  const { data, error } = await supabase
    .from('leaderboard_entries')
    .select('player_id, name, avatar, high_score, rounds_played, played_at')
    .gte('played_at', since)
    .order('high_score', { ascending: false })
    .limit(100);

  if (error || !data) return null;

  // Aggregate by player_id/name: keep highest score and sum rounds_played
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
}
