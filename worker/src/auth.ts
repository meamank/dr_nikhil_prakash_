import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { bearer, phoneNumber, username } from "better-auth/plugins"
import { drizzle } from "drizzle-orm/d1"
import { eq } from "drizzle-orm"
import * as schema from "./db/schema"
import { sendSmsOtp } from "./sms"

export type Env = {
  DB: D1Database
  /**
   * Secret used to sign sessions/cookies. REQUIRED in production — set with
   * `wrangler secret put BETTER_AUTH_SECRET` (generate: openssl rand -base64 32).
   * In local dev it can stay unset (better-auth falls back to an insecure dev secret).
   */
  BETTER_AUTH_SECRET?: string
  /** WhatsApp Cloud API — set via `wrangler secret put` (see whatsapp.ts) */
  WHATSAPP_TOKEN?: string
  WHATSAPP_PHONE_NUMBER_ID?: string
  WHATSAPP_OTP_TEMPLATE?: string
  WHATSAPP_BOOKING_TEMPLATE?: string
  WHATSAPP_TEMPLATE_LANGUAGE?: string
  WHATSAPP_API_VERSION?: string
  WHATSAPP_WEBHOOK_VERIFY_TOKEN?: string
  META_APP_SECRET?: string
  /**
   * APITxT OTP SMS API key (Dashboard → API Keys).
   * Set with `wrangler secret put APITXT_AUTH_KEY`.
   */
  APITXT_AUTH_KEY?: string
  /**
   * Optional APITxT SMS template ID. When omitted, the dashboard's default
   * SMS OTP template is used.
   */
  APITXT_TEMPLATE_ID?: string
  /**
   * Local development only: log the OTP to the Wrangler console instead of
   * sending an SMS. Never enable this in production.
   */
  APITXT_DEV_LOG_OTP?: string
  /**
   * R2 bucket for original prescription scan uploads (Phase 1+ of the
   * photo → VLM extraction pipeline). Create with
   * `wrangler r2 bucket create clinic-rx-scans`; until bound, scan upload
   * endpoints return a clear 503 instead of failing obscurely.
   */
  RX_UPLOADS?: R2Bucket
  /**
   * Google Gemini API key for prescription vision extraction (Phase 2).
   * The user supplies this: `wrangler secret put GEMINI_API_KEY`.
   * Kept server-side only — never exposed to the dashboard.
   */
  GEMINI_API_KEY?: string
  /**
   * Vision model for prescription extraction. Defaults to
   * gemini-3.5-flash-lite (gemini-2.5-flash was retired for new API users).
   * Override without a deploy-time code change if Google sunsets it again.
   */
  GEMINI_VISION_MODEL?: string
  /**
   * Public URL of the API in production, e.g. "https://api.drnikhilprakash.com".
   * Set in wrangler.toml [vars]; overridden in dev via .dev.vars.
   */
  BETTER_AUTH_URL?: string
  /**
   * Comma-separated list of extra origins allowed to call the API during
   * local development (e.g. "http://192.168.1.9:5173" when testing the
   * dashboard from a phone on the LAN). Set in .dev.vars.
   */
  DEV_ORIGINS?: string
}

/** Origins allowed for CORS and better-auth (dashboard :5173, web :4321). */
export function getAllowedOrigins(env?: Partial<Env>): string[] {
  const extra = (env?.DEV_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
  return [
    "http://localhost:5173",
    "http://localhost:4321",
    // Production frontends (Cloudflare Pages + custom domains)
    "https://www.drnikhilprakash.com",
    "https://drnikhilprakash.com",
    "https://portal.drnikhilprakash.com",
    ...extra,
  ]
}



export function createAuth(env: Env) {
  const db = drizzle(env.DB, { schema })

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL ?? "http://localhost:8787",
    // Workers have no process.env — the secret must be passed explicitly
    secret: env.BETTER_AUTH_SECRET,
    advanced: {
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    database: drizzleAdapter(db, {
      provider: "sqlite",
      // Map better-auth table names to our Drizzle schema
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),

   
    // Custom user fields

    user: {
      additionalFields: {
        role: {
          type: "string",
          defaultValue: "user",
          input: false, // Disallows client-supplied role on public signups
        },
        isFirstLogin: {
          type: "boolean",
          defaultValue: false,
          input: false,
        },
      },
    },


    // Email + password — enabled by default in better-auth

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },


    // Plugins

    plugins: [
      // Native clients send the signed set-auth-token value as Authorization: Bearer.
      // Existing browser session cookies continue to work.
      bearer({ requireSignature: true }),
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        phoneNumberValidator: (value) => /^[6-9]\d{9}$/.test(value),
        sendOTP: async ({ phoneNumber: phone, code }) => {
          try {
            await sendSmsOtp(env, phone, code)
          } catch (error) {
            // A failed delivery should not block an immediate retry.
            await db
              .delete(schema.verification)
              .where(eq(schema.verification.identifier, phone))
              .catch(() => undefined)
            throw error
          }
        },

        signUpOnVerification: {
          getTempEmail: (phoneNumber) =>
            `${phoneNumber.replace(/\D/g, "")}@phone.local`,
          getTempName: (phoneNumber) =>
            `Patient ${phoneNumber.replace(/\D/g, "").slice(-4)}`,
        },
      }),

      // Username + password — used for PID and staff login. Keep this aligned
      // with the staff-creation validation and the existing `user` table.
      username({
        displayUsername: false,
        minUsernameLength: 3,
        maxUsernameLength: 32,
        usernameValidator: (value) => /^[a-z0-9_]+$/i.test(value),
      }),
    ],


    // Session config

    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24,      // roll session if older than 1 day
    },



    trustedOrigins: getAllowedOrigins(env),
  })
}

export type Auth = ReturnType<typeof createAuth>
