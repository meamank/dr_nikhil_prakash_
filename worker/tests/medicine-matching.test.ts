import { expect, test } from "bun:test"
import {
  applySanityChecks,
  enrichExtraction,
  extractStrengthTokens,
  matchMedications,
  strengthMatches,
  trigramSimilarity,
  type EnrichedExtraction,
} from "../src/lib/medicine-matching"
import type { PrescriptionExtraction } from "../src/lib/prescription-extraction"

function med(overrides: Record<string, unknown> = {}) {
  return {
    raw_line: "Tab. Metformin 500mg 1-0-1 x 30d",
    dosage_form: "tablet",
    brand_or_generic_name: "Metformin 500mg",
    strength: "500mg",
    dose_per_intake: "1 tab",
    frequency_code: "BD",
    schedule_pattern: "1-0-1",
    meal_relation: null,
    duration_days: 30,
    duration_raw: "x 30d",
    special_instructions: null,
    confidence: "high" as const,
    review_reason: null,
    ...overrides,
  }
}

function extractionWith(meds: ReturnType<typeof med>[]): PrescriptionExtraction {
  return {
    image_quality: { is_usable: true, issues: [] },
    visit_date: { iso_date: null, raw_text: null, confidence: "low" },
    patient: { name: null, age_years: null, sex: null, confidence: "low" },
    vitals: {
      bp_systolic: 120,
      bp_diastolic: 80,
      pulse_bpm: null,
      spo2_percent: null,
      temp_f: null,
      weight_kg: null,
      rbs_mg_dl: null,
      confidence: "high",
    },
    clinical_notes: {
      chief_complaints: [],
      history: [],
      diagnosis: [],
      confidence: "low",
    },
    medications: meds,
    investigations: [],
    advice: [],
    follow_up: { after_days: null, raw_text: null, confidence: "low" },
    extraction_warnings: [],
  }
}

const MASTER = ["Metformin 500 mg", "Glimisave M2", "Telmisartan 40 mg"]

test("trigram similarity is 1 for identical, 0 for unrelated", () => {
  expect(trigramSimilarity("Metformin", "Metformin")).toBe(1)
  expect(trigramSimilarity("Metformin", "Metformin")).toBe(1)
  expect(trigramSimilarity("abc", "xyz")).toBe(0)
  expect(trigramSimilarity("", "Metformin")).toBe(0)
})

test("trigram similarity tolerates handwriting wobble, ignores case", () => {
  expect(trigramSimilarity("Metformin", "metformin")).toBe(1)
  const typo = trigramSimilarity("Metformin", "Metforman")
  expect(typo).toBeGreaterThan(0.6)
  expect(typo).toBeLessThan(1)
  expect(trigramSimilarity("Metformin 500mg", "Paracetamol 650mg")).toBeLessThan(
    0.65
  )
})

test("strength tokens parse mg/g/ml variants", () => {
  expect(extractStrengthTokens("Metformin 500 mg")).toEqual(["500mg"])
  expect(extractStrengthTokens("B12 1500mcg + Calcium 500mg")).toEqual([
    "1500mcg",
    "500mg",
  ])
  expect(extractStrengthTokens("No strength here")).toEqual([])
})

test("strength gate: same strength passes, different blocks, missing passes", () => {
  expect(strengthMatches("500mg", "Metformin 500 mg")).toBe(true)
  expect(strengthMatches("500mg", "Metformin 850 mg")).toBe(false)
  expect(strengthMatches(null, "Metformin 850 mg")).toBe(true)
  expect(strengthMatches("500mg", "Metformin")).toBe(false)
})

test("exact master hit is pre-selected with score 1", () => {
  const [matched] = matchMedications(
    [med({ brand_or_generic_name: "Metformin 500 mg", strength: "500 mg" })],
    MASTER
  )
  expect(matched?.matched_display_name).toBe("Metformin 500 mg")
  expect(matched?.match_score).toBe(1)
  expect(matched?.confidence).toBe("high")
  expect(matched?.top_suggestions.length).toBeGreaterThan(0)
})

test("spacing/case variant with matching strength is pre-selected", () => {
  const [matched] = matchMedications(
    [med({ brand_or_generic_name: "metformin 500mg", strength: "500mg" })],
    MASTER
  )
  expect(matched?.matched_display_name).toBe("Metformin 500 mg")
  expect(matched?.match_score ?? 0).toBeGreaterThanOrEqual(0.8)
})

test("single-character typo lands in the suggest band, keeps confidence", () => {
  const [matched] = matchMedications(
    [med({ brand_or_generic_name: "Metforman 500mg", strength: "500mg" })],
    MASTER
  )
  expect(matched?.matched_display_name).toBeNull()
  expect(matched?.top_suggestions[0]?.label).toBe("Metformin 500 mg")
  expect(matched?.confidence).toBe("high")
})

test("unknown drug is downgraded with an explicit reason", () => {
  const [matched] = matchMedications(
    [med({ brand_or_generic_name: "Xyzqwepine", strength: null })],
    MASTER
  )
  expect(matched?.matched_display_name).toBeNull()
  expect(matched?.confidence).toBe("low")
  expect(matched?.review_reason).toContain("Unmatched medicine in master DB")
})

test("strength mismatch blocks pre-selection and flags the row", () => {
  const [matched] = matchMedications(
    [med({ brand_or_generic_name: "Metformin 500 mg", strength: "850 mg" })],
    MASTER
  )
  expect(matched?.matched_display_name).toBeNull()
  expect(matched?.confidence).toBe("low")
  expect(matched?.review_reason).toContain("strength mismatch")
})

test("illegible (null) names keep model verdict, empty master skips all", () => {
  const [kept] = matchMedications(
    [
      med({
        brand_or_generic_name: null,
        confidence: "low",
        review_reason: "Illegible — verify from photo",
      }),
    ],
    MASTER
  )
  expect(kept?.review_reason).toBe("Illegible — verify from photo")

  const [skipped] = matchMedications([med()], [])
  expect(skipped?.matched_display_name).toBeNull()
  expect(skipped?.confidence).toBe("high")
})

test("sanity checks flag inverted BP, spo2, temp", () => {
  const enriched = enrichExtraction(extractionWith([med()]), MASTER)
  expect(enriched.vitals.confidence).toBe("high")

  const bad = extractionWith([med()])
  bad.vitals.bp_systolic = 80
  bad.vitals.bp_diastolic = 120
  bad.vitals.spo2_percent = 104
  bad.vitals.temp_f = 90
  const flagged = enrichExtraction(bad, MASTER)
  expect(flagged.vitals.confidence).toBe("low")
  expect(
    flagged.extraction_warnings.some((w) => w.includes("inverted"))
  ).toBe(true)
  expect(flagged.extraction_warnings.some((w) => w.includes("SpO2"))).toBe(
    true
  )
  expect(
    flagged.extraction_warnings.some((w) => w.includes("Temperature"))
  ).toBe(true)
})

test("sanity checks flag long duration and missing frequency", () => {
  const flagged = enrichExtraction(
    extractionWith([
      med({ duration_days: 365 }),
      med({
        brand_or_generic_name: "Paracetamol",
        frequency_code: null,
        schedule_pattern: null,
      }),
    ]),
    MASTER
  )
  expect(flagged.medications[0]?.confidence).toBe("low")
  expect(flagged.medications[0]?.review_reason).toContain("too long")
  expect(flagged.medications[1]?.confidence).toBe("low")
  expect(flagged.medications[1]?.review_reason).toContain("Missing frequency")
})

test("enrichment notes an empty master and never mutates its input", () => {
  const input = extractionWith([med()])
  const snapshot = JSON.stringify(input)
  const enriched: EnrichedExtraction = enrichExtraction(input, [])
  expect(JSON.stringify(input)).toBe(snapshot)
  expect(enriched.extraction_warnings).toContain(
    "Medicine master is empty — matching skipped"
  )
})
