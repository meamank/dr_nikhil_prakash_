import type { Medicine } from "../components/MedicinesInput"
import type { VisitValues } from "../components/VisitForm"

/**
 * Applies a staff-verified extraction into a visit draft (Phase 4 approve).
 * Conservative by design: vitals only fill blanks, list entries are
 * appended with case-insensitive dedupe, and nothing staff typed is ever
 * overwritten or removed.
 */

export type VerifyMedication = {
  raw_line: string | null
  dosage_form: string | null
  brand_or_generic_name: string | null
  strength: string | null
  dose_per_intake: string | null
  frequency_code: string | null
  schedule_pattern: string | null
  meal_relation: string | null
  duration_days: number | null
  duration_raw: string | null
  special_instructions: string | null
  matched_display_name: string | null
}

export type VerifyExtraction = {
  visit_date: { iso_date: string | null }
  vitals: {
    bp_systolic: number | null
    bp_diastolic: number | null
    weight_kg: number | null
  }
  clinical_notes: {
    chief_complaints: string[]
    history: string[]
    diagnosis: string[]
  }
  medications: VerifyMedication[]
  investigations: { test_name: string; result_value: string | null }[]
  advice: string[]
  follow_up: { after_days: number | null; raw_text: string | null }
}

/** Fresh visit payload for a given date — shared by manual/auto/saved flows. */
export function emptyVisitValues(visitDate: string): VisitValues {
  return {
    visitDate,
    bloodPressure: "",
    weight: "",
    chestHeartSound: "Normal",
    otherChestHeartSound: "",
    chiefComplaint: [],
    previousMedicalHistory: [],
    diagnosis: [],
    labReports: [],
    medicinesPrescribed: [],
    remarks: "",
    t2dmAssessment: null,
    ibsAssessment: null,
    diabetesIntake: null,
    scanId: null,
  }
}

const VISIT_FREQUENCIES = ["OD", "BD", "TDS", "BBF", "SOS"] as const

/** Standard dose patterns per frequency — anything listed here adds no
 * information beyond the frequency abbreviation itself. */
const STANDARD_SCHEDULES: Record<string, string[]> = {
  OD: ["1-0-0", "0-1-0", "0-0-1"],
  BD: ["1-0-1"],
  TDS: ["1-1-1"],
  HS: ["0-0-1"],
}

/** Plain tablet/capsule counts ("1 tab") carry no dosing information. */
function isPlainTabletCount(dose: string | null): boolean {
  return !!dose && /^\d+\s*(tabs?|tablets?|caps?(ules)?)$/i.test(dose.trim())
}

/** Derive frequency from a standard pattern when the code is missing. */
function frequencyFromSchedule(
  schedule: string | null
): Medicine["frequency"] | null {
  const squashed = (schedule ?? "").trim().replace(/\s+/g, "")
  if (["1-0-0", "0-1-0", "0-0-1"].includes(squashed)) return "OD"
  if (squashed === "1-0-1") return "BD"
  if (squashed === "1-1-1") return "TDS"
  return null
}

function isRedundantSchedule(
  schedule: string | null,
  frequency: string
): boolean {
  if (!schedule || !schedule.trim()) return true
  const squashed = schedule.trim().replace(/\s+/g, "")
  return (STANDARD_SCHEDULES[frequency] ?? []).includes(squashed)
}

function cleanLines(values: (string | null | undefined)[]): string[] {
  return values
    .map((value) => (value ?? "").trim())
    .filter((value) => value.length > 0)
}

function appendMissing(current: string[], incoming: string[]): string[] {
  const seen = new Set(current.map((item) => item.trim().toLowerCase()))
  const next = [...current]
  for (const item of cleanLines(incoming)) {
    if (!seen.has(item.toLowerCase())) {
      seen.add(item.toLowerCase())
      next.push(item)
    }
  }
  return next
}

function composeMedName(med: VerifyMedication): string {
  if (med.matched_display_name?.trim()) return med.matched_display_name.trim()
  const brand = (med.brand_or_generic_name ?? "").trim()
  const strength = (med.strength ?? "").trim()
  if (brand && strength) {
    const squashed = (value: string) =>
      value.toLowerCase().replace(/\s+/g, "")
    return squashed(brand).includes(squashed(strength))
      ? brand
      : `${brand} ${strength}`
  }
  return brand || (med.raw_line ?? "").trim() || "Unknown medicine"
}

function mealText(relation: string | null): string {
  const key = (relation ?? "").trim().toLowerCase()
  if (key === "after_food") return "After food"
  if (key === "before_food") return "Before food"
  if (key === "empty_stomach") return "Empty stomach"
  if (key === "with_food") return "With food"
  return (relation ?? "").trim()
}

function toVisitMedicine(med: VerifyMedication): Medicine {
  const code = (med.frequency_code ?? "").trim().toUpperCase()
  const schedule = (med.schedule_pattern ?? "").trim()
  // Prefer the explicit code; fall back to the schedule pattern (1-0-1 → BD)
  // before defaulting — never silently downgrade a real schedule to OD.
  const frequency =
    (VISIT_FREQUENCIES as readonly string[]).includes(code)
      ? (code as Medicine["frequency"])
      : (frequencyFromSchedule(schedule) ?? "OD")
  // Notes keep only what the frequency column doesn't already say: exotic
  // schedules, non-tablet doses, meal relation, special instructions.
  const notes = cleanLines([
    !isPlainTabletCount(med.dose_per_intake) ? med.dose_per_intake : null,
    frequency === "OD" && code && code !== "OD" ? `Freq ${code}` : null,
    !isRedundantSchedule(schedule || null, frequency) ? schedule : null,
    mealText(med.meal_relation),
    med.special_instructions,
  ]).join(" · ")
  return {
    name: composeMedName(med),
    frequency,
    duration:
      med.duration_days != null
        ? `${med.duration_days} days`
        : (med.duration_raw ?? "").trim(),
    notes,
  }
}

function reportDateFor(
  isoDate: string | null,
  today: string
): string {
  return isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : today
}

export function mergeExtractionIntoVisit(
  draft: VisitValues,
  extraction: VerifyExtraction,
  today: string
): VisitValues {
  const next: VisitValues = {
    ...draft,
    chiefComplaint: appendMissing(
      draft.chiefComplaint,
      extraction.clinical_notes.chief_complaints
    ),
    previousMedicalHistory: appendMissing(
      draft.previousMedicalHistory,
      extraction.clinical_notes.history
    ),
    diagnosis: appendMissing(
      draft.diagnosis,
      extraction.clinical_notes.diagnosis
    ),
    labReports: [...draft.labReports],
    medicinesPrescribed: [...draft.medicinesPrescribed],
    remarks: draft.remarks,
  }

  const { bp_systolic, bp_diastolic, weight_kg } = extraction.vitals
  if (
    !next.bloodPressure.trim() &&
    bp_systolic != null &&
    bp_diastolic != null
  ) {
    next.bloodPressure = `${bp_systolic}/${bp_diastolic}`
  }
  if (!next.weight.trim() && weight_kg != null) {
    next.weight = String(weight_kg)
  }

  const knownMeds = new Set(
    next.medicinesPrescribed.map((item) => item.name.trim().toLowerCase())
  )
  for (const med of extraction.medications) {
    const row = toVisitMedicine(med)
    if (!knownMeds.has(row.name.trim().toLowerCase())) {
      knownMeds.add(row.name.trim().toLowerCase())
      next.medicinesPrescribed.push(row)
    }
  }

  for (const investigation of extraction.investigations) {
    const test = (investigation.test_name ?? "").trim()
    if (!test) continue
    next.labReports.push({
      test,
      result: (investigation.result_value ?? "").trim(),
      reportDate: reportDateFor(extraction.visit_date.iso_date, today),
    })
  }

  const noteParts = cleanLines([
    ...extraction.advice,
    extraction.follow_up.after_days != null
      ? `Review after ${extraction.follow_up.after_days} days${extraction.follow_up.raw_text?.trim() ? ` (${extraction.follow_up.raw_text.trim()})` : ""}`
      : extraction.follow_up.raw_text?.trim() || null,
  ])
  if (noteParts.length > 0) {
    const addition = noteParts.join(" · ")
    next.remarks = next.remarks.trim()
      ? `${next.remarks.trim()} · ${addition}`
      : addition
  }
  return next
}
