import { Hono } from "hono"
import { and, desc, eq, or } from "drizzle-orm"
import { createDb } from "../db"
import * as schema from "../db/schema"
import { requirePatient, type PatientEnv } from "../middleware/require-patient"
import { resolvePatient, type PatientRow } from "../patient-record"

/**
 * Patient portal API.
 *
 * A signed-in `user` can only read the record linked to their own account.
 * Records created at the front desk start unlinked; the first portal visit
 * links the most recent unclaimed record with the same mobile number.
 *
 * Clinical notes are owned by the patient and are returned as stored. Staff
 * routes remain the only place that can create or edit them.
 */

type UserRow = typeof schema.user.$inferSelect
type VisitRow = typeof schema.patientVisits.$inferSelect

const portal = new Hono<PatientEnv>()
portal.use("*", requirePatient)

type VisitDetails = Record<string, unknown>

function parseDetails(value: string): VisitDetails {
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as VisitDetails)
      : {}
  } catch {
    return {}
  }
}

function serializePatient(patient: PatientRow) {
  return {
    pid: patient.pid,
    fullName: patient.fullName,
    mobile: patient.mobile,
    address: patient.address,
    ageYears: patient.ageYears,
    gender: patient.gender,
    createdAt: patient.createdAt,
  }
}

const PLACEHOLDER_NAME = /^Patient \d{4}$/

function serializeProfile(user: UserRow, patient: PatientRow | null) {
  const name = patient?.fullName ?? user.name
  return {
    // OTP sign-up creates a temporary "Patient 1234" name. Do not show it as
    // the real name in onboarding.
    fullName: PLACEHOLDER_NAME.test(name) ? "" : name,
    ageYears: patient?.ageYears ?? user.ageYears ?? null,
    address: patient?.address ?? user.address ?? null,
    gender: patient?.gender ?? user.gender ?? null,
    onboarded:
      user.onboardedAt != null ||
      Boolean(
        patient &&
          patient.fullName.trim().length > 0 &&
          patient.ageYears != null &&
          patient.address?.trim(),
      ),
  }
}

function serializeAppointment(row: typeof schema.appointments.$inferSelect) {
  return {
    id: row.id,
    patientPid: row.patientPid,
    patientName: row.patientName,
    clinic: row.clinic,
    queueNumber: row.queueNumber,
    scheduledAt: row.scheduledAt,
    status: row.status,
    paymentStatus: row.paymentStatus,
  }
}

function presentVisit(visit: VisitRow) {
  return {
    id: visit.id,
    visitDate: visit.visitDate,
    details: parseDetails(visit.details),
    createdAt: visit.createdAt,
  }
}

const DURATION_UNIT_DAYS: Record<string, number> = {
  day: 1,
  days: 1,
  week: 7,
  weeks: 7,
  month: 30,
  months: 30,
  year: 365,
  years: 365,
}

function durationInDays(duration: unknown): number | null {
  if (typeof duration !== "string") return null
  const match = duration.trim().match(/^(\d+)\s*([a-z]+)$/i)
  if (!match) return null
  const amount = Number(match[1])
  const unit = DURATION_UNIT_DAYS[match[2]!.toLowerCase()]
  return unit && Number.isFinite(amount) ? amount * unit : null
}

/** A prescription is active until its course length elapses from the visit date. */
function isCourseActive(visitDate: string, duration: unknown): boolean {
  const days = durationInDays(duration)
  if (!days) return false
  const start = new Date(`${visitDate}T00:00:00+05:30`).getTime()
  if (!Number.isFinite(start)) return false
  return Date.now() < start + days * 24 * 60 * 60 * 1000
}

function medicinesFromVisit(visit: VisitRow) {
  const details = parseDetails(visit.details)
  const medicines = Array.isArray(details.medicinesPrescribed)
    ? details.medicinesPrescribed
    : []
  const diagnosis = Array.isArray(details.diagnosis) ? details.diagnosis : []
  return medicines.flatMap((medicine) => {
    if (!medicine || typeof medicine !== "object") return []
    const record = medicine as Record<string, unknown>
    const name = typeof record.name === "string" ? record.name : ""
    if (!name.trim()) return []
    return [
      {
        name,
        frequency: typeof record.frequency === "string" ? record.frequency : "",
        duration: typeof record.duration === "string" ? record.duration : "",
        notes: typeof record.notes === "string" ? record.notes : "",
        visitDate: visit.visitDate,
        diagnosis,
        active: isCourseActive(visit.visitDate, record.duration),
      },
    ]
  })
}

function reportsFromVisit(visit: VisitRow) {
  const details = parseDetails(visit.details)
  const reports = Array.isArray(details.labReports) ? details.labReports : []
  return reports.flatMap((report) => {
    if (!report || typeof report !== "object") return []
    const record = report as Record<string, unknown>
    return [
      {
        test: typeof record.test === "string" ? record.test : "",
        result: typeof record.result === "string" ? record.result : "",
        reportDate:
          typeof record.reportDate === "string" ? record.reportDate : "",
        visitDate: visit.visitDate,
      },
    ]
  })
}

// GET /api/portal/me — account + linked clinic record + onboarding profile.
portal.get("/me", async (c) => {
  const { user: sessionUser } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const [user] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.id, sessionUser.id))
    .limit(1)
  if (!user) return c.json({ error: "Account not found" }, 404)

  const patient = await resolvePatient(
    db,
    user.id,
    user.phoneNumber,
    user.email,
  )
  const profile = serializeProfile(user, patient)

  return c.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email ?? null,
      phoneNumber: user.phoneNumber ?? null,
      username: user.username ?? null,
    },
    patient: patient ? serializePatient(patient) : null,
    linked: Boolean(patient),
    profile,
    onboarded: profile.onboarded,
  })
})

// PATCH /api/portal/profile — first-time onboarding (also usable later).
portal.patch("/profile", async (c) => {
  const { user: sessionUser } = c.get("patientSession")
  const body = await c.req
    .json<{
      fullName?: string
      ageYears?: number
      address?: string
      gender?: "male" | "female" | "other" | null
    }>()
    .catch(() => null)
  if (!body) return c.json({ error: "Invalid body" }, 400)

  const fullName = body.fullName?.trim() ?? ""
  if (fullName.length < 2 || fullName.length > 100) {
    return c.json({ error: "Enter the patient's full name" }, 400)
  }

  const ageYears = Math.trunc(body.ageYears ?? NaN)
  if (!Number.isFinite(ageYears) || ageYears < 0 || ageYears > 130) {
    return c.json({ error: "Enter a valid age" }, 400)
  }

  const address = body.address?.trim() ?? ""
  if (address.length < 3 || address.length > 300) {
    return c.json({ error: "Enter your address" }, 400)
  }

  if (
    body.gender !== undefined &&
    body.gender !== null &&
    !["male", "female", "other"].includes(body.gender)
  ) {
    return c.json({ error: "Invalid gender" }, 400)
  }

  const db = createDb(c.env.DB)
  const [user] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.id, sessionUser.id))
    .limit(1)
  if (!user) return c.json({ error: "Account not found" }, 404)

  const patient = await resolvePatient(
    db,
    user.id,
    user.phoneNumber,
    user.email,
  )
  const gender = body.gender ?? user.gender ?? patient?.gender ?? null

  await db
    .update(schema.user)
    .set({
      name: fullName,
      ageYears,
      address,
      gender,
      isFirstLogin: false,
      onboardedAt: new Date(),
    })
    .where(eq(schema.user.id, user.id))

  if (patient) {
    await db
      .update(schema.patients)
      .set({
        fullName,
        ageYears,
        address,
        gender,
        isFirstLogin: false,
      })
      .where(eq(schema.patients.pid, patient.pid))
  }

  const [updatedUser] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.id, user.id))
    .limit(1)
  const [updatedPatient] = patient
    ? await db
        .select()
        .from(schema.patients)
        .where(eq(schema.patients.pid, patient.pid))
        .limit(1)
    : [null]

  if (!updatedUser) return c.json({ error: "Account not found" }, 404)
  const profile = serializeProfile(updatedUser, updatedPatient ?? null)
  return c.json({ profile, onboarded: true })
})

// GET /api/portal/appointments — every booking tied to this patient or account.
portal.get("/appointments", async (c) => {
  const { user } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const patient = await resolvePatient(db, user.id, user.phoneNumber, user.email)

  const ownership = patient
    ? or(
        eq(schema.appointments.patientPid, patient.pid),
        eq(schema.appointments.paymentPatientPid, patient.pid),
        eq(schema.appointments.bookedBy, user.id),
      )
    : eq(schema.appointments.bookedBy, user.id)

  const rows = await db
    .select()
    .from(schema.appointments)
    .where(ownership)
    .orderBy(desc(schema.appointments.scheduledAt))
    .limit(100)

  return c.json({ appointments: rows.map(serializeAppointment) })
})

// GET /api/portal/visits — clinical visits, newest first.
portal.get("/visits", async (c) => {
  const { user } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const patient = await resolvePatient(db, user.id, user.phoneNumber, user.email)
  if (!patient) return c.json({ visits: [] })

  const rows = await db
    .select()
    .from(schema.patientVisits)
    .where(eq(schema.patientVisits.patientPid, patient.pid))
    .orderBy(
      desc(schema.patientVisits.visitDate),
      desc(schema.patientVisits.createdAt),
    )

  return c.json({ visits: rows.map(presentVisit) })
})

// GET /api/portal/visits/:visitId — one visit owned by the signed-in patient.
portal.get("/visits/:visitId", async (c) => {
  const { user } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const patient = await resolvePatient(db, user.id, user.phoneNumber, user.email)
  if (!patient) return c.json({ error: "Visit not found" }, 404)

  const [visit] = await db
    .select()
    .from(schema.patientVisits)
    .where(
      and(
        eq(schema.patientVisits.id, c.req.param("visitId")),
        eq(schema.patientVisits.patientPid, patient.pid),
      ),
    )
    .limit(1)
  if (!visit) return c.json({ error: "Visit not found" }, 404)
  return c.json({ visit: presentVisit(visit) })
})

// GET /api/portal/medicines — flattened prescriptions with course status.
portal.get("/medicines", async (c) => {
  const { user } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const patient = await resolvePatient(db, user.id, user.phoneNumber, user.email)
  if (!patient) return c.json({ medicines: [] })

  const visits = await db
    .select()
    .from(schema.patientVisits)
    .where(eq(schema.patientVisits.patientPid, patient.pid))
    .orderBy(
      desc(schema.patientVisits.visitDate),
      desc(schema.patientVisits.createdAt),
    )

  return c.json({
    medicines: visits.flatMap(medicinesFromVisit),
  })
})

// GET /api/portal/reports — lab reports recorded during visits.
portal.get("/reports", async (c) => {
  const { user } = c.get("patientSession")
  const db = createDb(c.env.DB)
  const patient = await resolvePatient(db, user.id, user.phoneNumber, user.email)
  if (!patient) return c.json({ reports: [] })

  const visits = await db
    .select()
    .from(schema.patientVisits)
    .where(eq(schema.patientVisits.patientPid, patient.pid))
    .orderBy(
      desc(schema.patientVisits.visitDate),
      desc(schema.patientVisits.createdAt),
    )

  return c.json({
    reports: visits.flatMap(reportsFromVisit).sort((a, b) =>
      b.reportDate.localeCompare(a.reportDate),
    ),
  })
})

export default portal
