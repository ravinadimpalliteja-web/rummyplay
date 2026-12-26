import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

/**
 * The browser client uses only the Supabase publishable key.
 * Never put a secret/service-role key in VITE_* variables or browser code.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

/*
 * The Supabase library is about a quarter of the app's start-up code, so it loads just after Home first appears
 * (loadSupabase, first called by startAccount when the app mounts) instead of before. On a budget phone that is
 * roughly 0.2 s sooner to the first screen.
 *
 *  - `supabase` is the client once it has loaded, null before (and always null when accounts aren't set up).
 *    Read it only in code that runs after the account is ready (which waits for the load), or use:
 *  - `await loadSupabase()` in async code: the client, or null when accounts aren't set up.
 *  - `whenSupabase(fn)` for sync code that subscribes to it (fn runs once it has loaded).
 *  - `useSupabase()` in components that show something different with and without it.
 *  - `isSupabaseConfigured` to know at once whether accounts exist at all (never "not loaded yet").
 */
export let supabase: SupabaseClient | null = null;

let loading: Promise<SupabaseClient | null> | null = null;
const waiting = new Set<() => void>();
export function loadSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null);
  if (!loading) {
    loading = import("@supabase/supabase-js").then(({ createClient }) => {
      supabase = createClient(supabaseUrl!, supabasePublishableKey!, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
      waiting.forEach(f => f());
      waiting.clear();
      return supabase;
    }).catch((e: unknown) => {
      loading = null;                       // a failed load (very rare: the file is in the app) can be tried again
      throw e;
    });
  }
  return loading;
}

/** Runs fn with the client once it has loaded (at once if it already has). Returns a function that cancels. */
export function whenSupabase(fn: (c: SupabaseClient) => void): () => void {
  if (supabase) { fn(supabase); return () => undefined; }
  if (!isSupabaseConfigured) return () => undefined;
  let live = true;
  const go = () => { if (live && supabase) fn(supabase); };
  waiting.add(go);
  void loadSupabase().catch(() => undefined);
  return () => { live = false; waiting.delete(go); };
}

const onLoaded = (f: () => void) => whenSupabase(() => f());
/** The client in a component: redraws once it has loaded. */
export const useSupabase = () => useSyncExternalStore(onLoaded, () => supabase, () => supabase);
