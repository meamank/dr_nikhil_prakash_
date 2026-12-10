import { createMiddleware } from "hono/factory"
import { createAuth, type Auth, type Env } from "../auth"

type PatientSession = NonNullable<
  Awaited<ReturnType<Auth["api"]["getSession"]>>
>

export type PatientVariables = { patientSession: PatientSession }
export type PatientEnv = { Bindings: Env; Variables: PatientVariables }

/**
 * Patient portal guard. Only self-registered `user` accounts may read their
 * own clinic record; staff/admin accounts must use the staff API instead.
 */
export const requirePatient = createMiddleware<PatientEnv>(async (c, next) => {
  c.header("Cache-Control", "no-store")
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: "Sign in required" }, 401)
  if (session.user.role !== "user") {
    return c.json({ error: "Patient access required" }, 403)
  }
  c.set("patientSession", session)
  await next()
})
