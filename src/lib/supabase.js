import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://rqdpdtanproienmvjrrz.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_Gdna3rC0_HphGnQI5h0GFQ_yOk_V9RH';

export const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        realtime: {
          params: {
            eventsPerSecond: 20,
          },
        },
      })
    : null;

export const hasSupabase = Boolean(supabase);
