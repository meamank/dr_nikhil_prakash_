import { expect, test } from "bun:test"
import {
  decideScanStatus,
  ExtractionSchema,
  type PrescriptionExtraction,
} from "../src/lib/prescription-extraction"

function validExtraction(): PrescriptionExtraction {
  return {
    image_quality: { is_usable: true, issues: [] },
    visit_date: { iso_date: "2026-12-10", raw_text: "10/12/26", confidence: "high" },
    patient: { name: "Ramesh Kumar", age_years: 54, sex: "male", confidence: "medium" },
    vitals: {
      bp_systolic: 140,
      bp_diastolic: 90,
      pulse_bpm: 88,
      spo2_percent: null,
      temp_f: null,
      weight_kg: 72,
      rbs_mg_dl: 210,
      confidence: "medium",
    },
    clinical_notes: {
      chief_complaints: ["Polyuria", "Fatigue"],
      history: ["K/C/O T2DM 6 yrs"],
      diagnosis: ["T2DM uncontrolled"],
      confidence: "medium",
    },
    medications: [
      {
        raw_line: "Tab. Glimisave M2 1-0-1 x 30d",
        dosage_form: "tablet",
        brand_or_generic_name: "Glimisave M2",
        strength: null,
        dose_per_intake: "1 tab",
        frequency_code: "BD",
        schedule_pattern: "1-0-1",
        meal_relation: null,
        duration_days: 30,
        duration_raw: "x 30d",
        special_instructions: null,
        confidence: "high",
        review_reason: null,
      },
      {
        raw_line: "Tab. ???mycin 1-0-0",
        dosage_form: "tablet",
        brand_or_generic_name: null,
        strength: null,
        dose_per_intake: "1 tab",
        frequency_code: "OD",
        schedule_pattern: "1-0-0",
        meal_relation: null,
        duration_days: null,
        duration_raw: null,
        special_instructions: null,
        confidence: "low",
        review_reason: "Illegible — verify from photo",
      },
    ],
    investigations: [
      { test_name: "HbA1c", result_value: "8.2%", confidence: "high" },
      { test_name: "CBC", result_value: null, confidence: "medium" },
    ],
    advice: ["Low sugar diet"],
    follow_up: { after_days: 14, raw_text: "F/U 2 wks", confidence: "high" },
    extraction_warnings: [],
  }
}

test("accepts a complete valid extraction payload", () => {
  expect(ExtractionSchema.safeParse(validExtraction()).success).toBe(true)
})

test("rejects an unknown confidence value", () => {
  const payload = validExtraction() as unknown as Record<string, unknown>
  payload.follow_up = { after_days: 14, raw_text: "F/U", confidence: "sure" }
  expect(ExtractionSchema.safeParse(payload).success).toBe(false)
})

test("rejects a payload missing a required top-level key", () => {
  const { vitals: _dropped, ...partial } = validExtraction()
  expect(ExtractionSchema.safeParse(partial).success).toBe(false)
})

test("usable image maps to draft_extracted with no issues", () => {
  expect(decideScanStatus(validExtraction())).toEqual({
    status: "draft_extracted",
    issues: [],
  })
})

test("unusable image maps to retake_required with the reported issues", () => {
  const payload = validExtraction()
  payload.image_quality = {
    is_usable: false,
    issues: ["blurry", "glare_or_shadow"],
  }
  expect(decideScanStatus(payload)).toEqual({
    status: "retake_required",
    issues: ["blurry", "glare_or_shadow"],
  })
})
