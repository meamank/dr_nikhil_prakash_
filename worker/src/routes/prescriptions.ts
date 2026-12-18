import { Hono } from "hono"
import { formatClinicalText } from "@repo/shared"
import { and, desc, eq } from "drizzle-orm"
import { createDb } from "../db"
import * as schema from "../db/schema"
import {
  decideScanStatus,
  DEFAULT_VISION_MODEL,
  extractPrescription,
} from "../lib/prescription-extraction"
import { enrichExtraction } from "../lib/medicine-matching"
import { requireStaff, type StaffEnv } from "../middleware/require-staff"

// Prescription photo → VLM extraction pipeline (staff only).
// Phase 1: capture upload + draft persistence. The VLM pass (Phase 2) runs
// inside POST /extract once GEMINI_API_KEY is configured; until then rows
// rest at status "uploaded" and the dashboard shows them as queued.

const scans = new Hono<StaffEnv>()
scans.use("*", requireStaff)

const MAX_IMAGE_BYTES = 8_000_000

function bad(
  c: { json: (b: unknown, s?: number) => Response },
  msg: string,
  status = 400,
) {
  return c.json({ error: msg }, status)
}

function presentScan(scan: typeof schema.prescriptionScans.$inferSelect) {
  let extraction: unknown = null
  if (scan.extraction) {
    try {
      extraction = JSON.parse(scan.extraction)
    } catch {
      // A corrupt extraction blob must not break the scan record itself.
    }
  }
  let extractionWarnings: unknown = []
  try {
    extractionWarnings = JSON.parse(scan.extractionWarnings)
  } catch {
    // Fall through with the default.
  }
  return {
    ...scan,
    extraction,
    extractionWarnings,
    imageUrl: `/api/v1/prescriptions/${scan.id}/image`,
  }
}

type ScanRow = typeof schema.prescriptionScans.$inferSelect

function isRetryable(error: unknown): boolean {
  return (
    error instanceof Error &&
    "retryable" in error &&
    (error as { retryable?: unknown }).retryable !== false
  )
}

/**
 * Run the VLM pass and persist its verdict. Model transport/parse failures
 * throw a retryable 502 (row stays "uploaded"); a model verdict of unusable
 * is stored as "retake_required" with the reported issues.
 */
async function runExtractionPass(
  db: ReturnType<typeof createDb>,
  scan: ScanRow,
  imageBytes: Uint8Array,
  contentType: string,
  apiKey: string,
  model: string
): Promise<{ scan: ScanRow; issues: string[] }> {
  const result = await extractPrescription({
    imageBytes,
    contentType,
    apiKey,
    model,
  })
  if (!result.ok) {
    const err = new Error(result.error) as Error & {
      retryable?: boolean
      upstream?: string
    }
    err.retryable = result.retryable
    err.upstream = result.upstream
    throw err
  }
  // Pipeline 3: fuzzy-match medicines + sanity checks before persisting.
  // The master is the clinic's own learned medicine vocabulary.
  const masterRows = await db
    .select({ label: schema.clinicalOptions.label })
    .from(schema.clinicalOptions)
    .where(eq(schema.clinicalOptions.category, "medicines_prescribed"))
  const enriched = enrichExtraction(
    result.extraction,
    masterRows.map((row) => row.label)
  )
  const { status, issues } = decideScanStatus(enriched)
  const extractionJson = JSON.stringify(enriched)
  const warningsJson = JSON.stringify(enriched.extraction_warnings)
  await db
    .update(schema.prescriptionScans)
    .set({
      status,
      extraction: extractionJson,
      extractionWarnings: warningsJson,
      updatedAt: new Date(),
    })
    .where(eq(schema.prescriptionScans.id, scan.id))
  const [updated] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, scan.id))
    .limit(1)
  if (!updated) throw new Error("Scan disappeared mid-extraction")
  return { scan: updated, issues }
}

// GET /api/v1/prescriptions?patientPid=PID000001 — scans for a patient, newest first.
scans.get("/", async (c) => {
  const pid = (c.req.query("patientPid") ?? "").trim().toUpperCase()
  if (!pid) return bad(c, "Missing patientPid")

  const db = createDb(c.env.DB)
  const rows = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.patientPid, pid))
    .orderBy(
      desc(schema.prescriptionScans.createdAt),
      desc(schema.prescriptionScans.id),
    )
  return c.json({ scans: rows.map(presentScan) })
})

// POST /api/v1/prescriptions/extract — multipart { image: File, patientPid?: string }.
// Stores the original in R2, creates a draft row, then runs the VLM pass
// (Pipeline 2) plus matching/guardrails (Pipeline 3) inline when configured.
// patientPid may be omitted for the new-patient flow: the scan stays
// unassigned until verification creates the patient record.
scans.post("/extract", async (c) => {
  if (!c.env.RX_UPLOADS) {
    return bad(
      c,
      "Photo storage is not configured (missing RX_UPLOADS R2 binding)",
      503,
    )
  }
  const form = await c.req.formData().catch(() => null)
  if (!form) return bad(c, "Send a multipart form with an image")

  const patientPidParam = String(form.get("patientPid") ?? "")
    .trim()
    .toUpperCase()

  const image = form.get("image")
  if (!(image instanceof File)) return bad(c, "Attach a photo as image")
  if (!image.type.startsWith("image/")) {
    return bad(c, "Only image uploads are accepted")
  }
  if (image.size <= 0) return bad(c, "The photo is empty")
  if (image.size > MAX_IMAGE_BYTES) {
    return bad(c, "Photo is too large (max 8 MB after compression)")
  }

  const db = createDb(c.env.DB)
  if (patientPidParam) {
    const [patient] = await db
      .select({ pid: schema.patients.pid })
      .from(schema.patients)
      .where(eq(schema.patients.pid, patientPidParam))
      .limit(1)
    if (!patient) return bad(c, "Patient not found", 404)
  }

  const { user } = c.get("staffSession")
  const id = crypto.randomUUID()
  const ext = image.type === "image/png" ? "png" : "jpg"
  const r2Key = `rx-scans/${patientPidParam || "unassigned"}/${id}.${ext}`
  await c.env.RX_UPLOADS.put(r2Key, await image.arrayBuffer(), {
    httpMetadata: { contentType: image.type || "image/jpeg" },
  })
  await db.insert(schema.prescriptionScans).values({
    id,
    patientPid: patientPidParam || null,
    r2Key,
    status: "uploaded",
    uploadedBy: user.id,
  })
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, id))
    .limit(1)
  if (!scan) return bad(c, "Scan could not be created", 500)

  // Phase 2: run the VLM pass inline when a key is configured. Without a key
  // the row rests at "uploaded" and the dashboard shows it as queued.
  const apiKey = c.env.GEMINI_API_KEY
  if (!apiKey) {
    return c.json(
      { scan: presentScan(scan), retake: null, extractionPending: true },
      201
    )
  }
  try {
    const bytes = new Uint8Array(await image.arrayBuffer())
    const { scan: extracted, issues } = await runExtractionPass(
      db,
      scan,
      bytes,
      image.type,
      apiKey,
      c.env.GEMINI_VISION_MODEL ?? DEFAULT_VISION_MODEL
    )
    return c.json(
      {
        scan: presentScan(extracted),
        retake:
          extracted.status === "retake_required"
            ? { required: true, issues }
            : null,
        extractionPending: false,
      },
      201
    )
  } catch (e) {
    return c.json(
      {
        error: e instanceof Error ? e.message : "Text extraction failed",
        retryable: isRetryable(e),
        upstream:
          e instanceof Error && "upstream" in e
            ? String((e as { upstream?: unknown }).upstream ?? "").slice(0, 500)
            : undefined,
        scan: presentScan(scan),
      },
      502
    )
  }
})

// POST /api/v1/prescriptions/:id/retry — re-run extraction on the stored
// photo (after a transport failure, timeout, or a retake-worthy verdict that
// staff disputes). Only non-final rows qualify.
scans.post("/:id/retry", async (c) => {
  const apiKey = c.env.GEMINI_API_KEY
  if (!apiKey) return bad(c, "Vision extraction is not configured", 503)
  if (!c.env.RX_UPLOADS) {
    return bad(c, "Photo storage is not configured", 503)
  }
  const db = createDb(c.env.DB)
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, c.req.param("id")))
    .limit(1)
  if (!scan) return bad(c, "Scan not found", 404)
  if (scan.status !== "uploaded" && scan.status !== "retake_required") {
    return bad(c, `Scan is already ${scan.status}`, 409)
  }
  const object = await c.env.RX_UPLOADS.get(scan.r2Key)
  if (!object) return bad(c, "Photo missing from storage", 404)
  const bytes = new Uint8Array(await object.arrayBuffer())
  try {
    const { scan: extracted, issues } = await runExtractionPass(
      db,
      scan,
      bytes,
      object.httpMetadata?.contentType ?? "image/jpeg",
      apiKey,
      c.env.GEMINI_VISION_MODEL ?? DEFAULT_VISION_MODEL
    )
    return c.json({
      scan: presentScan(extracted),
      retake:
        extracted.status === "retake_required"
          ? { required: true, issues }
          : null,
      extractionPending: false,
    })
  } catch (e) {
    return c.json(
      {
        error: e instanceof Error ? e.message : "Text extraction failed",
        retryable: true,
        upstream:
          e instanceof Error && "upstream" in e
            ? String((e as { upstream?: unknown }).upstream ?? "").slice(0, 500)
            : undefined,
        scan: presentScan(scan),
      },
      502
    )
  }
})

// PUT /api/v1/prescriptions/:id/verify — persist the staff-verified
// extraction (Phase 4) and mark the scan verified. The body is the working
// copy from the verification UI (enriched shape incl. match metadata).
scans.put("/:id/verify", async (c) => {
  const db = createDb(c.env.DB)
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, c.req.param("id")))
    .limit(1)
  if (!scan) return bad(c, "Scan not found", 404)
  const body = (await c.req.json().catch(() => null)) as {
    extraction?: unknown
    patientPid?: unknown
  } | null
  const extraction = body?.extraction
  if (
    !extraction ||
    typeof extraction !== "object" ||
    Array.isArray(extraction) ||
    !Array.isArray((extraction as { medications?: unknown }).medications)
  ) {
    return bad(c, "A verified extraction with a medications array is required")
  }
  // A scan captured in the new-patient flow starts unassigned; verification
  // supplies the freshly created patient's PID so the photo attaches to them.
  const requestedPid =
    typeof body?.patientPid === "string"
      ? body.patientPid.trim().toUpperCase()
      : ""
  let targetPid = scan.patientPid
  if (!targetPid) {
    if (!requestedPid) {
      return bad(c, "Scan is not linked to a patient — provide patientPid")
    }
    const [patient] = await db
      .select({ pid: schema.patients.pid })
      .from(schema.patients)
      .where(eq(schema.patients.pid, requestedPid))
      .limit(1)
    if (!patient) return bad(c, "Patient not found", 404)
    targetPid = requestedPid
  } else if (requestedPid && requestedPid !== targetPid) {
    return bad(c, "Scan is already linked to a different patient", 409)
  }
  const serialized = JSON.stringify(extraction)
  if (serialized.length > 100_000) return bad(c, "Verified extraction is too large")
  await db
    .update(schema.prescriptionScans)
    .set({
      status: "verified",
      patientPid: targetPid,
      extraction: serialized,
      updatedAt: new Date(),
    })
    .where(eq(schema.prescriptionScans.id, scan.id))
  // Learning loop: the staff-approved medicine names join the clinic's own
  // vocabulary, so the Phase 3 matcher recognizes them on future scans —
  // the same correction never needs making twice.
  const learnedNames = new Set<string>()
  for (const item of (extraction as { medications: unknown[] }).medications) {
    const row = (item ?? {}) as Record<string, unknown>
    const approved = [row.brand_or_generic_name, row.matched_display_name]
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .find((value) => value.length > 0)
    if (
      !approved ||
      approved.length > 200 ||
      approved.toLowerCase() === "unknown medicine"
    ) {
      continue
    }
    learnedNames.add(
      formatClinicalText(approved.replace(/\s+/g, " "))
    )
  }
  for (const label of learnedNames) {
    await db
      .insert(schema.clinicalOptions)
      .values({
        category: "medicines_prescribed",
        label,
        normalizedLabel: label.toLowerCase(),
      })
      .onConflictDoNothing()
  }
  const [updated] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, scan.id))
    .limit(1)
  if (!updated) return bad(c, "Scan disappeared mid-verify", 500)
  return c.json({ scan: presentScan(updated), learned: learnedNames.size })
})

// GET /api/v1/prescriptions/debug — staff-only config check for the
// extraction pipeline. Reports WHETHER a key is set (never the key itself)
// so a 502 can be triaged to "bad/missing key" vs "upstream/timeout".
scans.get("/debug", async (c) => {
  const key = c.env.GEMINI_API_KEY ?? ""
  return c.json({
    keyConfigured: key.length > 0,
    // First 4 chars only — enough to confirm WHICH key is live.
    keyHint: key.length > 0 ? `${key.slice(0, 4)}…` : null,
    r2Bound: !!c.env.RX_UPLOADS,
    model: c.env.GEMINI_VISION_MODEL ?? DEFAULT_VISION_MODEL,
  })
})

// GET /api/v1/prescriptions/:id — one scan row (metadata + extraction, no bytes).
scans.get("/:id", async (c) => {
  const db = createDb(c.env.DB)
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, c.req.param("id")))
    .limit(1)
  if (!scan) return bad(c, "Scan not found", 404)
  return c.json({ scan: presentScan(scan) })
})

// GET /api/v1/prescriptions/:id/image — stream the original photo (staff only,
// so the bucket stays private; the dashboard previews through this URL).
scans.get("/:id/image", async (c) => {
  if (!c.env.RX_UPLOADS) {
    return bad(c, "Photo storage is not configured", 503)
  }
  const db = createDb(c.env.DB)
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, c.req.param("id")))
    .limit(1)
  if (!scan) return bad(c, "Scan not found", 404)
  const object = await c.env.RX_UPLOADS.get(scan.r2Key)
  if (!object) return bad(c, "Photo missing from storage", 404)
  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set("etag", object.httpEtag)
  headers.set("Cache-Control", "private, max-age=3600")
  return new Response(object.body, { headers })
})

// DELETE /api/v1/prescriptions/:id — discard a scan (retake affordance).
scans.delete("/:id", async (c) => {
  const db = createDb(c.env.DB)
  const [scan] = await db
    .select()
    .from(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, c.req.param("id")))
    .limit(1)
  if (!scan) return bad(c, "Scan not found", 404)
  await db
    .delete(schema.prescriptionScans)
    .where(eq(schema.prescriptionScans.id, scan.id))
  if (c.env.RX_UPLOADS) {
    await c.env.RX_UPLOADS.delete(scan.r2Key).catch(() => null)
  }
  return c.json({ ok: true, id: scan.id })
})

export default scans
