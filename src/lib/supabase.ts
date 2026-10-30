import { createClient } from '@supabase/supabase-js';

// Connection keys are read from the environment and validated eagerly so a
// broken deployment fails with an actionable message instead of an opaque
// client crash. Values are trimmed: a stray space or newline pasted into
// .env would otherwise surface as a confusing 401 deep inside the app.
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

function requireConfig(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `Supabase configuration error: ${name} is missing. ` +
      `Add it to the .env file (see .env.example) and rebuild the app.`,
    );
  }
  return value;
}

requireConfig(supabaseUrl, 'VITE_SUPABASE_URL');
requireConfig(supabaseAnonKey, 'VITE_SUPABASE_ANON_KEY');

if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/.test(supabaseUrl!)) {
  throw new Error(
    `Supabase configuration error: VITE_SUPABASE_URL must look like ` +
    `https://<project-ref>.supabase.co — received "${supabaseUrl}".`,
  );
}

export const supabase = createClient(supabaseUrl!, supabaseAnonKey!);
