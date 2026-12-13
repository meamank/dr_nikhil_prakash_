import { Hono } from "hono"
import { cors } from "hono/cors"
import { and, desc, eq, gte } from "drizzle-orm"
import { normalizePhone } from "@repo/shared"
import { createDb } from "./db"
import * as schema from "./db/schema"
import { createAuth, getAllowedOrigins, type Env } from "./auth"
import booking from "./routes/booking"
import patients from "./routes/patients"
import prescriptions from "./routes/prescriptions"
import chiefComplaints from "./routes/chief-complaints"
import clinicalOptions from "./routes/clinical-options"
import staff from "./routes/staff"
import portal from "./routes/portal"
import whatsappWebhook from "./routes/whatsapp-webhook"
import { requireStaff, type StaffVariables } from "./middleware/require-staff"

type Variables = StaffVariables & {
  patchedRequest: Request
}

const app = new Hono<{ Bindings: Env; Variables: Variables }>()


app.use(
  "*",
  cors({
    // Reflect the request Origin only when it's in the allowlist
    // (localhost + any origins from DEV_ORIGINS, e.g. the LAN IP).
    origin: (origin, c) =>
      getAllowedOrigins(c.env).includes(origin) ? origin : undefined,
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["set-auth-token"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  }),
)


app.use("/api/auth/sign-up/*", async (c, next) => {
  if (c.req.method === "POST") {
    return c.json(
      {
        error:
          "Sign-up is disabled. Sign in with your mobile number using OTP.",
        message:
          "Sign-up is disabled. Sign in with your mobile number using OTP.",
      },
      403,
    )
  }
  await next()
})

// Patients must use the mobile OTP flow. Staff and admins keep password
// sign-in for the clinic workspace.
const STAFF_SIGN_IN_PATHS = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-in/username",
  "/api/auth/sign-in/phone-number",
])

app.use("/api/auth/sign-in/*", async (c, next) => {
  if (c.req.method !== "POST" || !STAFF_SIGN_IN_PATHS.has(c.req.path)) {
    return next()
  }

  const body = await c.req
    .json<Record<string, unknown>>()
    .catch(() => null)
  if (!body) return next()

  if (typeof body.phoneNumber === "string") {
    const phone = normalizePhone(body.phoneNumber)
    if (phone) body.phoneNumber = phone
  }

  const where =
    typeof body.email === "string"
      ? eq(schema.user.email, body.email.trim().toLowerCase())
      : typeof body.username === "string"
        ? eq(schema.user.username, body.username.trim().toLowerCase())
        : typeof body.phoneNumber === "string"
          ? eq(schema.user.phoneNumber, body.phoneNumber as string)
          : null

  // The body was consumed to look up the account; the auth handler still needs it.
  const headers = new Headers(c.req.raw.headers)
  headers.set("Content-Type", "application/json")
  headers.delete("Content-Length")
  c.set(
    "patchedRequest",
    new Request(c.req.url, {
      method: c.req.method,
      body: JSON.stringify(body),
      headers,
    }),
  )

  if (!where) return next()

  const db = createDb(c.env.DB)
  const [account] = await db
    .select({ role: schema.user.role })
    .from(schema.user)
    .where(where)
    .limit(1)

  if (account?.role === "user") {
    return c.json(
      {
        error: "Patients sign in with a mobile OTP.",
        message: "Patients sign in with a mobile OTP.",
      },
      403,
    )
  }

  await next()
})


const PHONE_OTP_PATHS = new Set([
  "/api/auth/phone-number/send-otp",
  "/api/auth/phone-number/verify",
])

// Normalize mobile numbers before Better Auth stores the verification key, and
// throttle public OTP sends so the SMS wallet cannot be drained.
app.use("/api/auth/phone-number/*", async (c, next) => {
  if (c.req.method !== "POST" || !PHONE_OTP_PATHS.has(c.req.path)) {
    return next()
  }

  const body = await c.req
    .json<Record<string, unknown>>()
    .catch(() => null)
  if (!body || typeof body.phoneNumber !== "string") {
    return c.json(
      {
        error: "Enter a valid mobile number",
        message: "Enter a valid mobile number",
      },
      400,
    )
  }

  const phone = normalizePhone(body.phoneNumber)
  if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
    return c.json(
      {
        error: "Enter a valid 10-digit mobile number",
        message: "Enter a valid 10-digit mobile number",
      },
      400,
    )
  }
  body.phoneNumber = phone

  if (c.req.path === "/api/auth/phone-number/send-otp") {
    const db = createDb(c.env.DB)
    const rows = await db
      .select({ createdAt: schema.verification.createdAt })
      .from(schema.verification)
      .where(
        and(
          eq(schema.verification.identifier, phone),
          gte(
            schema.verification.createdAt,
            new Date(Date.now() - 10 * 60 * 1000),
          ),
        ),
      )
      .orderBy(desc(schema.verification.createdAt))
      .limit(5)

    const latest = rows[0]
    if (latest) {
      const elapsed = Date.now() - latest.createdAt.getTime()
      if (elapsed < 60_000) {
        const retryAfter = Math.ceil((60_000 - elapsed) / 1000)
        c.header("Retry-After", String(retryAfter))
        return c.json(
          {
            error: `Please wait ${retryAfter} seconds before requesting another OTP.`,
            message: `Please wait ${retryAfter} seconds before requesting another OTP.`,
          },
          429,
        )
      }
    }
    if (rows.length >= 5) {
      c.header("Retry-After", "600")
      return c.json(
        {
          error: "Too many OTP requests. Please try again later.",
          message: "Too many OTP requests. Please try again later.",
        },
        429,
      )
    }
  }

  const headers = new Headers(c.req.raw.headers)
  headers.set("Content-Type", "application/json")
  headers.delete("Content-Length")
  c.set(
    "patchedRequest",
    new Request(c.req.url, {
      method: c.req.method,
      body: JSON.stringify(body),
      headers,
    }),
  )
  await next()
})

app.all("/api/auth/*", (c) => {
  c.header("Cache-Control", "no-store")
  const auth = createAuth(c.env)
  const req = c.get("patchedRequest") ?? c.req.raw
  return auth.handler(req)
})


// Health check

app.get("/api/health", (c) => c.json({ ok: true }))

// Android startup/session restoration. Return only the fields the app needs,
// never the database session token. Uses the same accounts and sessions as web.
app.get("/api/session", requireStaff, (c) => {
  const { user, session } = c.get("staffSession")
  return c.json({
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      isFirstLogin: user.isFirstLogin,
    },
    session: { expiresAt: session.expiresAt.toISOString() },
  })
})


// Domain routes

app.route("/api/booking", booking)
app.route("/api/patients", patients)
app.route("/api/v1/prescriptions", prescriptions)
app.route("/api/chief-complaints", chiefComplaints)
app.route("/api/clinical-options", clinicalOptions)
app.route("/api/staff", staff)
app.route("/api/portal", portal)
app.route("/api/whatsapp", whatsappWebhook)

export default app
