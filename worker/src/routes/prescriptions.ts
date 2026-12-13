import { Hono } from "hono"
import { and, desc, eq } from "drizzle-orm"
import { createDb } from "../db"
import * as schema from "../db/schema"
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

// POST /api/v1/prescriptions/extract — multipart { image: File, patientPid: string }.
// Stores the original in R2 and creates a draft row (status "uploaded").
// Phase 2 appends the VLM extraction to this same row.
scans.post("/extract", async (c) => {
  if (!c.env.RX_UPLOADS) {
    return bad(
      c,
      "Photo storage is not configured (missing RX_UPLOADS R2 binding)",
      503,
    )
  }
  const form = await c.req.formData().catch(() => null)
  if (!form) return bad(c, "Send a multipart form with image + patientPid")

  const pid = String(form.get("patientPid") ?? "")
    .trim()
    .toUpperCase()
  if (!pid) return bad(c, "Missing patientPid")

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
  const [patient] = await db
    .select({ pid: schema.patients.pid })
    .from(schema.patients)
    .where(eq(schema.patients.pid, pid))
    .limit(1)
  if (!patient) return bad(c, "Patient not found", 404)

  const { user } = c.get("staffSession")
  const id = crypto.randomUUID()
  const ext = image.type === "image/png" ? "png" : "jpg"
  const r2Key = `rx-scans/${pid}/${id}.${ext}`
  await c.env.RX_UPLOADS.put(r2Key, await image.arrayBuffer(), {
    httpMetadata: { contentType: image.type || "image/jpeg" },
  })
  await db.insert(schema.prescriptionScans).values({
    id,
    patientPid: pid,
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
  return c.json({ scan: presentScan(scan) }, 201)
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
