import { z } from "zod"

// ---------------------------------------------------------------------------
// Prescription VLM extraction (Pipeline 2 — Gemini 2.5 Flash).
//
// The model transcribes Indian OPD prescriptions into strict JSON. Two hard
// rules keep staff trust high:
//   1. Never guess an illegible drug name — emit null + a review_reason.
//   2. Literal transcription (raw_line / raw_text) is always kept separate
//      from normalized fields, so staff can audit every normalization.
// ---------------------------------------------------------------------------

export const CONFIDENCES = ["high", "medium", "low"] as const

/** Pinned stable Flash model (2.5-flash was retired for new API users). */
export const DEFAULT_VISION_MODEL = "gemini-3.5-flash-lite"

const confidence = z.enum(CONFIDENCES)

export const ExtractionSchema = z.object({
  image_quality: z.object({
    is_usable: z.boolean(),
    issues: z.array(
      z.enum([
        "blurry",
        "glare_or_shadow",
        "cropped_rx",
        "heavy_skew",
        "low_resolution",
        "not_a_prescription",
      ])
    ),
  }),
  visit_date: z.object({
    iso_date: z.string().nullable(),
    raw_text: z.string().nullable(),
    confidence,
  }),
  patient: z.object({
    name: z.string().nullable(),
    age_years: z.number().nullable(),
    sex: z.string().nullable(),
    confidence,
  }),
  vitals: z.object({
    bp_systolic: z.number().nullable(),
    bp_diastolic: z.number().nullable(),
    pulse_bpm: z.number().nullable(),
    spo2_percent: z.number().nullable(),
    temp_f: z.number().nullable(),
    weight_kg: z.number().nullable(),
    rbs_mg_dl: z.number().nullable(),
    confidence,
  }),
  clinical_notes: z.object({
    chief_complaints: z.array(z.string()),
    history: z.array(z.string()),
    diagnosis: z.array(z.string()),
    confidence,
  }),
  medications: z.array(
    z.object({
      raw_line: z.string().nullable(),
      dosage_form: z.string().nullable(),
      brand_or_generic_name: z.string().nullable(),
      strength: z.string().nullable(),
      dose_per_intake: z.string().nullable(),
      frequency_code: z.string().nullable(),
      schedule_pattern: z.string().nullable(),
      meal_relation: z.string().nullable(),
      duration_days: z.number().nullable(),
      duration_raw: z.string().nullable(),
      special_instructions: z.string().nullable(),
      confidence,
      review_reason: z.string().nullable(),
    })
  ),
  investigations: z.array(
    z.object({
      test_name: z.string(),
      result_value: z.string().nullable(),
      confidence,
    })
  ),
  advice: z.array(z.string()),
  follow_up: z.object({
    after_days: z.number().nullable(),
    raw_text: z.string().nullable(),
    confidence,
  }),
  extraction_warnings: z.array(z.string()),
})

export type PrescriptionExtraction = z.infer<typeof ExtractionSchema>

export function decideScanStatus(extraction: PrescriptionExtraction): {
  status: "draft_extracted" | "retake_required"
  issues: string[]
} {
  if (extraction.image_quality.is_usable) {
    return { status: "draft_extracted", issues: [] }
  }
  return {
    status: "retake_required",
    issues: extraction.image_quality.issues,
  }
}

// --- Gemini response_schema mirror (subset of JSON Schema) -----------------

const confidenceSchema = { type: "string", enum: ["high", "medium", "low"] }
const textOrNull = (description: string) => ({
  type: "string",
  nullable: true,
  description,
})
const numberOrNull = (description: string) => ({
  type: "number",
  nullable: true,
  description,
})

const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    image_quality: {
      type: "object",
      properties: {
        is_usable: {
          type: "boolean",
          description:
            "False when the photo cannot be transcribed reliably for clinical use.",
        },
        issues: {
          type: "array",
          items: {
            type: "string",
            enum: [
              "blurry",
              "glare_or_shadow",
              "cropped_rx",
              "heavy_skew",
              "low_resolution",
              "not_a_prescription",
            ],
          },
        },
      },
      required: ["is_usable", "issues"],
    },
    visit_date: {
      type: "object",
      properties: {
        iso_date: textOrNull("Visit date as YYYY-MM-DD."),
        raw_text: textOrNull("Date exactly as written on the prescription."),
        confidence: confidenceSchema,
      },
      required: ["iso_date", "raw_text", "confidence"],
    },
    patient: {
      type: "object",
      properties: {
        name: textOrNull("Patient name as written."),
        age_years: numberOrNull("Age in years."),
        sex: textOrNull("male, female, or as written."),
        confidence: confidenceSchema,
      },
      required: ["name", "age_years", "sex", "confidence"],
    },
    vitals: {
      type: "object",
      properties: {
        bp_systolic: numberOrNull("Systolic BP, e.g. 120 from 120/80."),
        bp_diastolic: numberOrNull("Diastolic BP."),
        pulse_bpm: numberOrNull("Pulse rate per minute."),
        spo2_percent: numberOrNull("SpO2 percent."),
        temp_f: numberOrNull("Temperature in Fahrenheit, as written."),
        weight_kg: numberOrNull("Weight in kilograms."),
        rbs_mg_dl: numberOrNull("Random blood sugar mg/dL."),
        confidence: confidenceSchema,
      },
      required: [
        "bp_systolic",
        "bp_diastolic",
        "pulse_bpm",
        "spo2_percent",
        "temp_f",
        "weight_kg",
        "rbs_mg_dl",
        "confidence",
      ],
    },
    clinical_notes: {
      type: "object",
      properties: {
        chief_complaints: {
          type: "array",
          items: { type: "string" },
          description: "Presenting complaints (C/O).",
        },
        history: {
          type: "array",
          items: { type: "string" },
          description: "Past history incl. K/C/O entries.",
        },
        diagnosis: {
          type: "array",
          items: { type: "string" },
          description: "Provisional or final diagnosis.",
        },
        confidence: confidenceSchema,
      },
      required: ["chief_complaints", "history", "diagnosis", "confidence"],
    },
    medications: {
      type: "array",
      items: {
        type: "object",
        properties: {
          raw_line: textOrNull(
            "The full medication line transcribed verbatim, abbreviations intact."
          ),
          dosage_form: textOrNull("tablet, capsule, syrup, injection, etc."),
          brand_or_generic_name: textOrNull(
            "Drug name exactly as written. Null when illegible — never guess."
          ),
          strength: textOrNull("e.g. 500mg, 5ml."),
          dose_per_intake: textOrNull("e.g. 1 tab, 10ml."),
          frequency_code: textOrNull("OD, BD, TDS, QID, HS, SOS, weekly, etc."),
          schedule_pattern: textOrNull("e.g. 1-0-1, 1-1-1."),
          meal_relation: textOrNull(
            "before_food, after_food, empty_stomach, with_food, or null."
          ),
          duration_days: numberOrNull("Duration converted to days."),
          duration_raw: textOrNull("Duration exactly as written, e.g. x 5d."),
          special_instructions: textOrNull(
            "Anything else on that line, e.g. stat dose, taper."
          ),
          confidence: confidenceSchema,
          review_reason: textOrNull(
            "Why staff must double-check this row, or null."
          ),
        },
        required: [
          "raw_line",
          "dosage_form",
          "brand_or_generic_name",
          "strength",
          "dose_per_intake",
          "frequency_code",
          "schedule_pattern",
          "meal_relation",
          "duration_days",
          "duration_raw",
          "special_instructions",
          "confidence",
          "review_reason",
        ],
      },
    },
    investigations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          test_name: { type: "string" },
          result_value: {
            type: "string",
            nullable: true,
            description:
              "Value written next to the test, e.g. 8.2 from HbA1c 8.2%. Null when the test is only advised without a value.",
          },
          confidence: confidenceSchema,
        },
        required: ["test_name", "result_value", "confidence"],
      },
    },
    advice: {
      type: "array",
      items: { type: "string" },
      description: "General advice lines (diet, rest, precautions).",
    },
    follow_up: {
      type: "object",
      properties: {
        after_days: numberOrNull("Follow-up interval converted to days."),
        raw_text: textOrNull("Follow-up exactly as written, e.g. F/U 2 wks."),
        confidence: confidenceSchema,
      },
      required: ["after_days", "raw_text", "confidence"],
    },
    extraction_warnings: {
      type: "array",
      items: { type: "string" },
      description:
        "Anything uncertain: struck-through corrections, illegible spans, cropped edges.",
    },
  },
  required: [
    "image_quality",
    "visit_date",
    "patient",
    "vitals",
    "clinical_notes",
    "medications",
    "investigations",
    "advice",
    "follow_up",
    "extraction_warnings",
  ],
}

const SYSTEM_INSTRUCTION = `You transcribe handwritten Indian OPD prescriptions into strict JSON. Patient safety depends on literal accuracy: transcribe what is written, never what you expect.

HARD RULES
- Never invent or guess an illegible drug name, dose, or value. If a drug name cannot be read with confidence, set brand_or_generic_name to null, confidence to "low", and review_reason to "Illegible — verify from photo".
- Keep raw_line / raw_text as the literal line with original abbreviations. Normalized fields hold the decoded meaning.
- Ignore crossed-out / struck-through text for clinical fields, but if a correction is written above or beside the strike-through, extract the correction and log the original strike-through in extraction_warnings.
- If the image is not a prescription, or is too blurry / cropped / shadowed to transcribe safely, set image_quality.is_usable to false with the matching issues. Do not fabricate clinical content for a bad image.
- Dates on Indian prescriptions are usually DD/MM/YYYY — convert carefully to YYYY-MM-DD.
- Vitals: split "120/80" into bp_systolic 120 and bp_diastolic 80. Temperature is written in Fahrenheit. Weight may appear as "Wt 62" (kg).
- Advised tests often carry values ("HbA1c 8.2%", "Hb 9.1", "Sugar 210"): capture the value in result_value exactly as written; use null when the test is only advised with no value next to it.

INDIAN CLINICAL SHORTHAND (decode into normalized fields, keep raw verbatim)
- C/O = complains of (chief_complaints) · H/O = history of (history) · K/C/O = known case of (history) · O/E = on examination · Adv = advised (investigations/advice) · F/U, R/V = follow-up/review.
- Tab. = tablet · Cap. = capsule · Syp. = syrup · Inj. = injection · Drops, MDI/inhaler, ointment as written.
- OD = once daily · BD = twice daily · TDS = thrice daily · QID = four times · HS = at bedtime · SOS = when needed · weekly/biweekly as written.
- 1-0-1 / 1-1-1 / 0-1-0 = morning-afternoon-night schedule_pattern.
- AC = before food, PC = after food. Hindi/Hinglish meal notes: "khane ke baad / khana khane ke baad" = after_food; "khali pet / khane se pehle" = before_food / empty_stomach.
- Durations: "x 5d" = 5 days; "x 1/52" = 7 days; "x 2/52" = 14 days; "x 1/12" = 30 days; "x 2/12" = 60 days; "till review" stays in duration_raw with duration_days null.
- F/U "2 wks" = after_days 14; "1 month" = 30.

CONFIDENCE
- high: clearly legible print-like handwriting. medium: readable but hurried/ambiguous characters. low: partially illegible, cropped, or struck-through context. Anything low must carry a review_reason.`

export type ExtractionResult =
  | { ok: true; extraction: PrescriptionExtraction }
  | { ok: false; error: string; retryable: boolean; upstream?: string }

function bytesToBase64(bytes: Uint8Array): string {
  // Chunked conversion — avoids call-stack blowout on large images.
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  // btoa exists in Workers, browsers, Bun and Node — universal here.
  return btoa(binary)
}

/**
 * Run the VLM pass over prescription photo bytes. Transport/parse/model
 * failures are retryable (row stays "uploaded"); a model verdict of
 * unusable is NOT an error — the caller applies the retake gate.
 */
export async function extractPrescription(input: {
  imageBytes: Uint8Array
  contentType: string
  apiKey: string
  model?: string
  timeoutMs?: number
}): Promise<ExtractionResult> {
  const timeout = input.timeoutMs ?? 120_000
  const model = input.model || DEFAULT_VISION_MODEL
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": input.apiKey,
        },
        signal: AbortSignal.timeout(timeout),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    mimeType: input.contentType || "image/jpeg",
                    data: bytesToBase64(input.imageBytes),
                  },
                },
                {
                  text: "Transcribe this prescription into the required JSON. If it is not a usable prescription photo, say so via image_quality.",
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: EXTRACTION_JSON_SCHEMA,
            temperature: 0,
          },
        }),
      }
    )
    if (!res.ok) {
      // Read the upstream body for logs: Google names the real cause
      // (bad key, disabled API, rate limit, safety block). Cap length and
      // never log the key — it travels in a header, not the body.
      const rawBody = await res.text().catch(() => "")
      const upstream = rawBody.slice(0, 500)
      console.error(
        `rx-extract upstream ${res.status}: ${upstream || "(empty body)"}`
      )
      const lowered = upstream.toLowerCase()
      if (
        res.status === 401 ||
        res.status === 403 ||
        lowered.includes("api key") ||
        lowered.includes("api_key") ||
        lowered.includes("api not enabled") ||
        lowered.includes("permission_denied")
      ) {
        return {
          ok: false,
          error:
            "Google rejected the API key (or the Generative Language API is not enabled for it)",
          retryable: false,
          upstream,
        }
      }
      if (res.status === 404) {
        return {
          ok: false,
          error: "Vision model not found — check the model name",
          retryable: false,
          upstream,
        }
      }
      if (res.status === 429) {
        return {
          ok: false,
          error: "Vision model rate limit hit — press retry",
          retryable: true,
          upstream,
        }
      }
      if (res.status >= 500) {
        return {
          ok: false,
          error: `Vision model server error (${res.status}) — press retry`,
          retryable: true,
          upstream,
        }
      }
      return {
        ok: false,
        error: `Vision model rejected the request (${res.status}) — check worker logs`,
        retryable: false,
        upstream,
      }
    }
    const body = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      promptFeedback?: { blockReason?: string }
    } | null
    const text = body?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim()
    if (!text) {
      const blocked = body?.promptFeedback?.blockReason
      return {
        ok: false,
        error: blocked
          ? `Vision model refused the image (${blocked})`
          : "Vision model returned no text",
        retryable: !blocked,
      }
    }
    const parsed: unknown = JSON.parse(
      text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
    )
    const validated = ExtractionSchema.safeParse(parsed)
    if (!validated.success) {
      return {
        ok: false,
        error: "Vision model output failed schema validation",
        retryable: true,
      }
    }
    return { ok: true, extraction: validated.data }
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError"
    return {
      ok: false,
      error: timedOut
        ? "Vision model timed out — press retry"
        : e instanceof Error
          ? e.message
          : "Vision model request failed",
      retryable: true,
    }
  }
}
