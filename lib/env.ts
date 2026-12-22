import { z } from 'zod';

const envSchema = z.object({
  MONGODB_URI: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  NEXTAUTH_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  DEMO_MODE: z.enum(['true', 'false']).optional().default('false'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_MEMBER_PASSWORD: z.string().optional(),
});

export const env = envSchema.parse(process.env);

const MIN_JWT_SECRET_LENGTH = 32;
const DEV_ONLY_FALLBACK_JWT_SECRET = 'dev-only-insecure-societypulse-jwt-secret-change-me';

let devWarningLogged = false;
let prodEnvChecked = false;

/**
 * Logs names (never values) of missing required production environment variables.
 */
export function logMissingProductionEnv(): string[] {
  const missing: string[] = [];
  if (process.env.NODE_ENV !== 'production') return missing;

  if (!process.env.MONGODB_URI?.trim()) missing.push('MONGODB_URI');
  if (!process.env.NEXTAUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET.trim().length < MIN_JWT_SECRET_LENGTH) {
    missing.push('NEXTAUTH_SECRET (min 32 chars)');
  }
  if (!process.env.CRON_SECRET?.trim()) missing.push('CRON_SECRET');

  if (missing.length > 0 && !prodEnvChecked) {
    prodEnvChecked = true;
    console.error(
      `[SocietyPulse Config] Missing or invalid required production environment variable(s): ${missing.join(', ')}`
    );
  }
  return missing;
}

/**
 * Resolves the JWT signing/verification secret.
 * - Production: fails closed (throws) if NEXTAUTH_SECRET is unset or shorter than 32 characters.
 * - Development / test: allows a dev-only fallback with a one-time console warning.
 */
export function getJwtSecret(): string {
  logMissingProductionEnv();
  const raw = process.env.NEXTAUTH_SECRET?.trim();

  if (raw && raw.length >= MIN_JWT_SECRET_LENGTH) {
    return raw;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'NEXTAUTH_SECRET must be set to a random string of at least 32 characters in production.'
    );
  }

  if (raw && raw.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error('NEXTAUTH_SECRET must be at least 32 characters long.');
  }

  if (!devWarningLogged) {
    devWarningLogged = true;
    console.warn(
      '[SocietyPulse Auth] NEXTAUTH_SECRET is not set; using a development-only fallback secret. Never use this in production.'
    );
  }

  return DEV_ONLY_FALLBACK_JWT_SECRET;
}
