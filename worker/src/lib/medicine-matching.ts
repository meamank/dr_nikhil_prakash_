import type { PrescriptionExtraction } from "./prescription-extraction"

// ---------------------------------------------------------------------------
// Pipeline 3: medicine fuzzy-matching + deterministic guardrails.
//
// Stack note: this project runs on Cloudflare Workers + D1 (SQLite), so
// there is no pg_trgm or medicines_master table. Instead:
//   - Trigram similarity is implemented here (Dice coefficient, the same
//     formula pg_trgm's similarity() uses) and matched against the clinic's
//     own learned medicine vocabulary (clinical_options/medicines_prescribed)
//     — the drugs this doctor actually prescribes, which is the highest-value
//     master for verification. Phase 4 adds client-side matching against the
//     full 246k-entry catalogue (with generic composition) for correction.
// ---------------------------------------------------------------------------

export const MATCH_PRESELECT_SCORE = 0.8
export const MATCH_UNMATCHED_BELOW = 0.65

export type MedicineSuggestion = { label: string; score: number }

type ExtractionMedication =
  PrescriptionExtraction["medications"][number]

export type MatchedMedication = ExtractionMedication & {
  matched_medicine_id: string | null
  matched_display_name: string | null
  /** Null server-side; Phase 4 fills it from the client catalogue. */
  generic_composition: string | null
  match_score: number | null
  top_suggestions: MedicineSuggestion[]
}

export type EnrichedExtraction = Omit<
  PrescriptionExtraction,
  "medications"
> & { medications: MatchedMedication[] }

/** Lowercase alphanumeric token stream, e.g. "Tab. Glimisave-M2" → "tab glimisave m2". */
export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
}

function trigramsOf(normalized: string): Map<string, number> {
  const counts = new Map<string, number>()
  const padded = `  ${normalized}  `
  for (let i = 0; i + 3 <= padded.length; i += 1) {
    const gram = padded.slice(i, i + 3)
    counts.set(gram, (counts.get(gram) ?? 0) + 1)
  }
  return counts
}

/**
 * Dice coefficient over character trigrams (pg_trgm similarity): 1 for
 * identical strings, ~0 for unrelated ones, tolerant to 1-2 character
 * handwriting wobbles.
 */
export function trigramSimilarity(a: string, b: string): number {
  const left = normalizeName(a)
  const right = normalizeName(b)
  if (!left || !right) return 0
  if (left === right) return 1
  const leftCounts = trigramsOf(left)
  const rightCounts = trigramsOf(right)
  let shared = 0
  let leftTotal = 0
  let rightTotal = 0
  for (const count of leftCounts.values()) leftTotal += count
  for (const [gram, count] of rightCounts) {
    rightTotal += count
    shared += Math.min(count, leftCounts.get(gram) ?? 0)
  }
  if (leftTotal + rightTotal === 0) return 0
  return (2 * shared) / (leftTotal + rightTotal)
}

/** Normalized strength tokens, e.g. "Metformin 500 mg" → ["500mg"]. */
export function extractStrengthTokens(value: string): string[] {
  const matches = value
    .toLowerCase()
    .match(/\d+(?:\.\d+)?\s*(?:mg|g|mcg|µg|ml|iu|units?)\b/g)
  if (!matches) return []
  return [...new Set(matches.map((token) => token.replace(/\s+/g, "")))]
}

/**
 * Strength gate for pre-selection: confirmed when the extracted strength
 * appears among the candidate's tokens, or when either side carries no
 * strength info (nothing to contradict). A present-but-different strength
 * blocks pre-selection.
 */
export function strengthMatches(
  extractedStrength: string | null,
  candidateLabel: string
): boolean {
  if (!extractedStrength || !extractedStrength.trim()) return true
  const wanted = extractStrengthTokens(extractedStrength)
  if (wanted.length === 0) return true
  const candidateTokens = extractStrengthTokens(candidateLabel)
  if (candidateTokens.length === 0) return false
  return wanted.some((token) => candidateTokens.includes(token))
}

function appendReason(existing: string | null, addition: string): string {
  return existing ? `${existing} · ${addition}` : addition
}

function downgrade(med: MatchedMedication, reason: string): void {
  med.confidence = "low"
  med.review_reason = appendReason(med.review_reason, reason)
}

/**
 * Match every extracted medication against the master labels. Never invents:
 * below threshold the row is downgraded with an explicit review reason, and
 * an empty master skips matching entirely (new clinics must not flag
 * everything on day one).
 */
export function matchMedications(
  medications: ExtractionMedication[],
  masterLabels: string[]
): MatchedMedication[] {
  return medications.map((med) => {
    const matched: MatchedMedication = {
      ...med,
      matched_medicine_id: null,
      matched_display_name: null,
      generic_composition: null,
      match_score: null,
      top_suggestions: [],
    }
    if (masterLabels.length === 0) return matched
    const name = med.brand_or_generic_name?.trim()
    if (!name) return matched
    const ranked = masterLabels
      .map((label) => ({ label, score: trigramSimilarity(name, label) }))
      .filter((candidate) => candidate.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, 3)
    matched.top_suggestions = ranked
    const best = ranked[0]
    if (!best) {
      downgrade(matched, "Unmatched medicine in master DB")
      return matched
    }
    matched.match_score = best.score
    if (best.score >= MATCH_PRESELECT_SCORE) {
      if (strengthMatches(med.strength, best.label)) {
        matched.matched_medicine_id = best.label.toLowerCase()
        matched.matched_display_name = best.label
      } else {
        downgrade(
          matched,
          `Possible strength mismatch vs ${best.label} — verify`
        )
      }
      return matched
    }
    if (best.score < MATCH_UNMATCHED_BELOW) {
      downgrade(matched, "Unmatched medicine in master DB")
    }
    return matched
  })
}

/**
 * Deterministic clinical sanity checks. Downgrades the enclosing confidence
 * to "low" and records a human-readable warning per violation. Pure — works
 * on a copy, returns the appended warnings.
 */
export function applySanityChecks(
  extraction: EnrichedExtraction
): EnrichedExtraction {
  const warnings: string[] = []
  const vitals = extraction.vitals
  const flagVitals = (message: string) => {
    vitals.confidence = "low"
    warnings.push(message)
  }
  const sys = vitals.bp_systolic
  const dia = vitals.bp_diastolic
  if (sys != null && dia != null && sys <= dia) {
    flagVitals(`BP ${sys}/${dia} is inverted — verify from photo`)
  }
  if (sys != null && sys > 260) {
    flagVitals(`Systolic BP ${sys} is implausibly high — verify from photo`)
  }
  const spo2 = vitals.spo2_percent
  if (spo2 != null && (spo2 > 100 || spo2 < 50)) {
    flagVitals(`SpO2 ${spo2}% is out of range — verify from photo`)
  }
  const temp = vitals.temp_f
  if (temp != null && (temp < 94 || temp > 108)) {
    flagVitals(`Temperature ${temp}°F is out of range — verify from photo`)
  }
  for (const med of extraction.medications) {
    if (med.duration_days != null && med.duration_days > 180) {
      downgrade(med, `Duration ${med.duration_days} days looks too long — verify`)
    }
    if (
      med.brand_or_generic_name &&
      !med.frequency_code &&
      !med.schedule_pattern
    ) {
      downgrade(med, "Missing frequency — verify from photo")
    }
  }
  if (warnings.length > 0) {
    extraction.extraction_warnings = [
      ...extraction.extraction_warnings,
      ...warnings,
    ]
  }
  return extraction
}

/** Full Pipeline 3: match, then sanity-check. Never throws on content. */
export function enrichExtraction(
  extraction: PrescriptionExtraction,
  masterLabels: string[]
): EnrichedExtraction {
  const copy: EnrichedExtraction = {
    ...structuredClone(extraction),
    medications: [],
  }
  copy.medications = matchMedications(extraction.medications, masterLabels)
  if (masterLabels.length === 0) {
    copy.extraction_warnings = [
      ...copy.extraction_warnings,
      "Medicine master is empty — matching skipped",
    ]
  }
  return applySanityChecks(copy)
}
