import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { publicEnv } from "@/lib/env";
import type { Database } from "./types";

/**
 * Supabase client for server components and server actions. It uses the
 * signed-in user's session cookies, never the service-role key, so Row Level
 * Security applies to every query (CLAUDE.md rule 2).
 */
export async function createClient() {
  // Read cookies first: this marks the page as per-request, so it is never prerendered.
  const cookieStore = await cookies();
  const env = publicEnv();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server components cannot set cookies; session refresh is
            // handled by the request proxy added with auth in M1.
          }
        },
      },
    },
  );
}
