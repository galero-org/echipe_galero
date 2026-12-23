/// <reference types="astro/client" />

import type { AuthenticatedUserWithProfile } from "./lib/auth/session";

declare global {
  namespace App {
    interface Locals {
      user: AuthenticatedUserWithProfile | null;

      profile: AuthenticatedUserWithProfile["profile"] | null;
    }
  }

  interface ImportMetaEnv {
    readonly PUBLIC_SUPABASE_URL: string;
    readonly PUBLIC_SUPABASE_ANON_KEY: string;
    readonly PUBLIC_SUPABASE_REDIRECT: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}
