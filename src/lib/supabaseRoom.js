import { supabase } from './supabase';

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
