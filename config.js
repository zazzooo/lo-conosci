// Valori pubblici per design: la sicurezza sta nelle regole RLS del database.
// NON mettere qui la secret / service_role key né la password del DB.
export const SUPABASE_URL = 'https://wilyvklccwarbbmituxy.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_ut8zkvRuP5UB8Z17XTSMwA_tpk-pGyu';

// Cloudflare Turnstile (captcha invisibile). Vuota = captcha disattivato.
// È la "site key" pubblica: la secret key va SOLO su Supabase.
export const TURNSTILE_SITE_KEY = '0x4AAAAAAHCyHTts798CygYb';
