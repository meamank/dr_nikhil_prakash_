import { and, desc, eq, isNull } from "drizzle-orm"
import { normalizePhone } from "@repo/shared"
import type { Db } from "./db"
import * as schema from "./db/schema"

export type PatientRow = typeof schema.patients.$inferSelect

export function normalizeMobile(value: string | null | undefined): string | null {
  if (!value) return null
  const normalized = normalizePhone(value)
  return normalized && /^[6-9]\d{9}$/.test(normalized) ? normalized : null
}

/**
 * The web signup/OTP flow falls back to `<mobile>@phone.local` when no email
 * is supplied. Accept either source so linking works for every signup path.
 */
function mobileForUser(
  phoneNumber: string | null | undefined,
  email: string | null | undefined,
): string | null {
  const fromPhone = normalizeMobile(phoneNumber)
  if (fromPhone) return fromPhone
  const normalizedEmail = email?.trim().toLowerCase()
  if (normalizedEmail?.endsWith("@phone.local")) {
    return normalizeMobile(normalizedEmail.slice(0, -"@phone.local".length))
  }
  return null
}

/**
 * Find the patient record owned by this account. If there is no link yet,
 * claim the only unclaimed record matching the account's mobile number. We
 * never move a record that already has an owner, and shared mobiles stay
 * unlinked until the clinic resolves them.
 */
export async function resolvePatient(
  db: Db,
  userId: string,
  phoneNumber: string | null | undefined,
  email: string | null | undefined,
): Promise<PatientRow | null> {
  const [owned] = await db
    .select()
    .from(schema.patients)
    .where(eq(schema.patients.userId, userId))
    .limit(1)
  if (owned) return owned

  const mobile = mobileForUser(phoneNumber, email)
  if (!mobile) return null

  const candidates = await db
    .select()
    .from(schema.patients)
    .where(
      and(eq(schema.patients.mobile, mobile), isNull(schema.patients.userId)),
    )
    .orderBy(desc(schema.patients.createdAt))
    .limit(2)
  // Shared family phones are common. Claim only when the mobile identifies a
  // single unclaimed record; otherwise the portal stays unlinked rather than
  // exposing another patient's history.
  if (candidates.length !== 1) return null
  const candidate = candidates[0]!

  await db
    .update(schema.patients)
    .set({ userId, isFirstLogin: false })
    .where(
      and(
        eq(schema.patients.pid, candidate.pid),
        isNull(schema.patients.userId),
      ),
    )

  const [linked] = await db
    .select()
    .from(schema.patients)
    .where(eq(schema.patients.pid, candidate.pid))
    .limit(1)
  return linked?.userId === userId ? linked : null
}
