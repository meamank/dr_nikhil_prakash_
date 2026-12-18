import { useEffect, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { apiBase, apiGet, apiPost, apiPut } from "@/lib/api"
import {
  useMedicineCatalogue,
  type CatalogueMedicine,
} from "../hooks/useMedicineCatalogue"
import { mergeExtractionIntoVisit } from "../lib/apply-extraction"
import type { VisitValues } from "./VisitForm"

type Confidence = "high" | "medium" | "low"

type WorkingMedication = {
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
  confidence: Confidence
  review_reason: string | null
  matched_display_name: string | null
  top_suggestions: { label: string; score: number }[]
}

type WorkingVitals = {
  bp_systolic: number | null
  bp_diastolic: number | null
  pulse_bpm: number | null
  spo2_percent: number | null
  temp_f: number | null
  weight_kg: number | null
  rbs_mg_dl: number | null
  confidence: Confidence
}

export type WorkingExtraction = {
  visit_date: { iso_date: string | null; raw_text: string | null; confidence: Confidence }
  patient: { name: string | null; age_years: number | null; sex: string | null; confidence: Confidence }
  vitals: WorkingVitals
  clinical_notes: {
    chief_complaints: string[]
    history: string[]
    diagnosis: string[]
    confidence: Confidence
  }
  medications: WorkingMedication[]
  investigations: {
    test_name: string
    result_value: string | null
    confidence: Confidence
  }[]
  advice: string[]
  follow_up: { after_days: number | null; raw_text: string | null; confidence: Confidence }
}

type ScanPayload = {
  id: string
  status: string
  extraction: unknown
  extractionWarnings: unknown
  imageUrl: string
}

const CONFIDENCE_VALUES: Confidence[] = ["high", "medium", "low"]

function isConfidence(value: unknown): value is Confidence {
  return value === "high" || value === "medium" || value === "low"
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function stringsOrEmpty(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : []
}

export type NewPatientDetails = {
  fullName: string
  mobile: string
  address: string
  ageYears: number
  gender: "male" | "female" | "other"
}

function normalizeGender(
  value: string | null
): "" | "male" | "female" | "other" {
  const normalized = (value ?? "").trim().toLowerCase()
  if (["male", "m", "man", "boy"].includes(normalized)) return "male"
  if (["female", "f", "woman", "girl"].includes(normalized)) return "female"
  if (
    ["other", "o", "transgender", "trans", "nonbinary", "non-binary"].includes(
      normalized
    )
  ) {
    return "other"
  }
  return ""
}

function normalizeIndianMobile(value: string): string {
  const digits = value.replace(/\D/g, "")
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1)
  return digits
}

/** Tolerant parse of the stored extraction into an editable working copy. */
function asWorkingExtraction(value: unknown): WorkingExtraction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const root = value as Record<string, unknown>
  if (!Array.isArray(root.medications)) return null
  const pickConf = (obj: unknown): Confidence => {
    if (!obj || typeof obj !== "object") return "low"
    const conf = (obj as Record<string, unknown>).confidence
    return isConfidence(conf) ? conf : "low"
  }
  const vitals = (root.vitals ?? {}) as Record<string, unknown>
  const patient = (root.patient ?? {}) as Record<string, unknown>
  const visitDate = (root.visit_date ?? {}) as Record<string, unknown>
  const notes = (root.clinical_notes ?? {}) as Record<string, unknown>
  const followUp = (root.follow_up ?? {}) as Record<string, unknown>
  return {
    visit_date: {
      iso_date: textOrNull(visitDate.iso_date),
      raw_text: textOrNull(visitDate.raw_text),
      confidence: pickConf(root.visit_date),
    },
    patient: {
      name: textOrNull(patient.name),
      age_years: numberOrNull(patient.age_years),
      sex: textOrNull(patient.sex),
      confidence: pickConf(root.patient),
    },
    vitals: {
      bp_systolic: numberOrNull(vitals.bp_systolic),
      bp_diastolic: numberOrNull(vitals.bp_diastolic),
      pulse_bpm: numberOrNull(vitals.pulse_bpm),
      spo2_percent: numberOrNull(vitals.spo2_percent),
      temp_f: numberOrNull(vitals.temp_f),
      weight_kg: numberOrNull(vitals.weight_kg),
      rbs_mg_dl: numberOrNull(vitals.rbs_mg_dl),
      confidence: pickConf(root.vitals),
    },
    clinical_notes: {
      chief_complaints: stringsOrEmpty(notes.chief_complaints),
      history: stringsOrEmpty(notes.history),
      diagnosis: stringsOrEmpty(notes.diagnosis),
      confidence: pickConf(root.clinical_notes),
    },
    medications: (root.medications as unknown[]).map((item) => {
      const med = (item ?? {}) as Record<string, unknown>
      const matched = textOrNull(med.matched_display_name)?.trim()
      const brand = textOrNull(med.brand_or_generic_name)
      return {
        raw_line: textOrNull(med.raw_line),
        dosage_form: textOrNull(med.dosage_form),
        // Pre-select the normalized match; raw_line keeps the original.
        brand_or_generic_name: matched || brand,
        strength: textOrNull(med.strength),
        dose_per_intake: textOrNull(med.dose_per_intake),
        frequency_code: textOrNull(med.frequency_code),
        schedule_pattern: textOrNull(med.schedule_pattern),
        meal_relation: textOrNull(med.meal_relation),
        duration_days: numberOrNull(med.duration_days),
        duration_raw: textOrNull(med.duration_raw),
        special_instructions: textOrNull(med.special_instructions),
        confidence: isConfidence(med.confidence) ? med.confidence : "low",
        review_reason: textOrNull(med.review_reason),
        matched_display_name: matched || null,
        top_suggestions: Array.isArray(med.top_suggestions)
          ? (med.top_suggestions as unknown[])
              .filter(
                (s): s is { label: string; score: number } =>
                  !!s &&
                  typeof s === "object" &&
                  typeof (s as { label?: unknown }).label === "string" &&
                  typeof (s as { score?: unknown }).score === "number"
              )
              .slice(0, 3)
          : [],
      }
    }),
    investigations: Array.isArray(root.investigations)
      ? (root.investigations as unknown[]).map((item) => {
          const row = (item ?? {}) as Record<string, unknown>
          return {
            test_name:
              typeof row.test_name === "string" ? row.test_name : "",
            result_value:
              typeof row.result_value === "string" ? row.result_value : null,
            confidence: isConfidence(row.confidence) ? row.confidence : "low",
          }
        })
      : [],
    advice: stringsOrEmpty(root.advice),
    follow_up: {
      after_days: numberOrNull(followUp.after_days),
      raw_text: textOrNull(followUp.raw_text),
      confidence: pickConf(root.follow_up),
    },
  }
}

function todayIST(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
}

function confFieldClass(conf: Confidence): string {
  if (conf === "low") return "border-red-400 bg-red-50 dark:bg-red-950/40"
  if (conf === "medium")
    return "border-amber-400 bg-amber-50 dark:bg-amber-950/40"
  return ""
}

function flagAttrs(conf: Confidence): { "data-review-flag"?: string } {
  return conf === "high" ? {} : { "data-review-flag": "true" }
}

function FlagNote({
  confidence,
  reason,
  raw,
}: {
  confidence: Confidence
  reason?: string | null
  raw?: string | null
}) {
  if (confidence === "high") return null
  const tone =
    confidence === "low"
      ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
      : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
  return (
    <p
      className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${tone}`}
      title={raw ?? undefined}
    >
      {confidence === "low" ? "Low" : "Medium"}
      {reason ? ` — ${reason}` : ""}
      {raw ? " · hover for original line" : ""}
    </p>
  )
}

function ConfSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: Confidence
  onChange: (value: Confidence) => void
}) {
  return (
    <NativeSelect
      id={id}
      size="sm"
      className="w-auto shrink-0"
      aria-label="Field confidence"
      value={value}
      onChange={(event) => {
        const next = event.target.value
        if (isConfidence(next)) onChange(next)
      }}
    >
      {CONFIDENCE_VALUES.map((option) => (
        <NativeSelectOption key={option} value={option}>
          {option}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

function LabeledInput({
  id,
  label,
  confidence,
  ...props
}: React.ComponentProps<typeof Input> & {
  id: string
  label: string
  confidence: Confidence
}) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        {...props}
        {...flagAttrs(confidence)}
        className={`${props.className ?? ""} ${confFieldClass(confidence)}`}
      />
    </div>
  )
}

function numInput(
  value: number | null,
  set: (next: number | null) => void
): {
  value: string
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  inputMode: "decimal"
} {
  return {
    value: value == null ? "" : String(value),
    onChange: (event) => {
      const text = event.target.value.trim()
      if (text === "") return set(null)
      const parsed = Number(text)
      set(Number.isFinite(parsed) ? parsed : null)
    },
    inputMode: "decimal",
  }
}

/** Medicine name field with scan suggestions + catalogue autocomplete. */
function MedNameInput({
  id,
  value,
  suggestions,
  confidence,
  onChange,
}: {
  id: string
  value: string
  suggestions: { label: string; score: number }[]
  confidence: Confidence
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const catalogue = useMedicineCatalogue(value)
  const scanOptions = suggestions.slice(0, 3)
  const catalogueOptions = catalogue.suggestions.slice(0, 6)
  const showList =
    open && (scanOptions.length > 0 || catalogueOptions.length > 0)

  function pick(next: string) {
    onChange(next)
    setOpen(false)
  }

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        {...flagAttrs(confidence)}
        className={confFieldClass(confidence)}
        placeholder="Medicine name"
      />
      {showList && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {scanOptions.map((option) => (
            <li key={`scan-${option.label}`}>
              <button
                type="button"
                className="flex w-full items-start justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(option.label)}
              >
                <span className="font-medium">{option.label}</span>
                <span className="shrink-0 text-muted-foreground">
                  scan {Math.round(option.score * 100)}%
                </span>
              </button>
            </li>
          ))}
          {catalogueOptions.map((record: CatalogueMedicine) => (
            <li key={`cat-${record.id}`}>
              <button
                type="button"
                className="block w-full px-2.5 py-1.5 text-left hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(record.name)}
              >
                <span className="block text-xs font-medium">{record.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {[record.composition1, record.composition2]
                    .filter(Boolean)
                    .join(" + ")}
                  {record.manufacturer ? ` · ${record.manufacturer}` : ""}
                </span>
              </button>
            </li>
          ))}
          {catalogue.loading && (
            <li className="px-2.5 py-1.5 text-xs text-muted-foreground">
              Searching catalogue…
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function VerifyForm({
  scan,
  baseValues,
  newPatientMode = false,
  onApproved,
  onNewPatientApproved,
  onClose,
}: {
  scan: ScanPayload & { extraction: WorkingExtraction }
  baseValues?: VisitValues
  newPatientMode?: boolean
  onApproved?: (values: VisitValues) => void
  onNewPatientApproved?: (
    details: NewPatientDetails,
    extraction: WorkingExtraction
  ) => Promise<void>
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [working, setWorking] = useState<WorkingExtraction>(scan.extraction)
  const [mobile, setMobile] = useState("")
  const [address, setAddress] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [retrying, setRetrying] = useState(false)

  // Jump to the first flagged field so review starts where it matters.
  useEffect(() => {
    rootRef.current
      ?.querySelector<HTMLElement>('[data-review-flag="true"]')
      ?.focus()
  }, [])

  function focusNextFlagged() {
    const items = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>(
        '[data-review-flag="true"]'
      ) ?? []
    ).filter((el) => !el.hasAttribute("disabled"))
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    const next = items[(current + 1) % items.length]
    if (next) next.focus()
  }

  async function approve() {
    if (saving) return
    if (newPatientMode) {
      const fullName = (working.patient.name ?? "").trim()
      const age = working.patient.age_years
      const gender = normalizeGender(working.patient.sex)
      const normalizedMobile = normalizeIndianMobile(mobile)
      if (fullName.length < 2) {
        setSaveError("Enter the patient's full name (picked from the prescription).")
        return
      }
      if (age == null || !Number.isFinite(age) || age < 0 || age > 130) {
        setSaveError("Enter a valid age for the patient.")
        return
      }
      if (!gender) {
        setSaveError("Select the patient's sex.")
        return
      }
      if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
        setSaveError("Enter a valid 10-digit mobile number for the patient.")
        return
      }
      if (working.vitals.weight_kg == null || working.vitals.weight_kg <= 0) {
        setSaveError(
          "Enter the patient's weight (kg) — required to save the visit."
        )
        return
      }
      if (!onNewPatientApproved) return
      setSaving(true)
      setSaveError(null)
      try {
        const finalizedWorking: WorkingExtraction = {
          ...working,
          patient: {
            ...working.patient,
            name: fullName,
            age_years: Math.trunc(age),
            sex: gender,
          },
        }
        await onNewPatientApproved(
          {
            fullName,
            mobile: normalizedMobile,
            address: address.trim(),
            ageYears: Math.trunc(age),
            gender,
          },
          finalizedWorking
        )
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "Save failed")
      } finally {
        setSaving(false)
      }
      return
    }
    if (!baseValues || !onApproved) return
    setSaving(true)
    setSaveError(null)
    try {
      await apiPut(`/api/v1/prescriptions/${encodeURIComponent(scan.id)}/verify`, {
        extraction: working,
      })
      await queryClient.invalidateQueries({ queryKey: ["rx-scan"] })
      onApproved(mergeExtractionIntoVisit(baseValues, working, todayIST()))
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  async function retryExtraction() {
    setRetrying(true)
    try {
      await apiPost(
        `/api/v1/prescriptions/${encodeURIComponent(scan.id)}/retry`
      )
      await queryClient.invalidateQueries({ queryKey: ["rx-scan", scan.id] })
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Re-read failed")
    } finally {
      setRetrying(false)
    }
  }

  function handleKeys(event: React.KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault()
      void approve()
    } else if (event.altKey && (event.key === "n" || event.key === "N")) {
      event.preventDefault()
      focusNextFlagged()
    } else if (event.key === "F2") {
      event.preventDefault()
      focusNextFlagged()
    }
  }

  function patchVitals(patch: Partial<WorkingVitals>) {
    setWorking((prev) => ({ ...prev, vitals: { ...prev.vitals, ...patch } }))
  }

  function patchPatient(
    patch: Partial<WorkingExtraction["patient"]>
  ) {
    setWorking((prev) => ({ ...prev, patient: { ...prev.patient, ...patch } }))
  }

  function patchNotes(
    patch: Partial<WorkingExtraction["clinical_notes"]>
  ) {
    setWorking((prev) => ({
      ...prev,
      clinical_notes: { ...prev.clinical_notes, ...patch },
    }))
  }

  function updateMed(index: number, patch: Partial<WorkingMedication>) {
    setWorking((prev) => ({
      ...prev,
      medications: prev.medications.map((med, i) =>
        i === index ? { ...med, ...patch } : med
      ),
    }))
  }

  function removeMed(index: number) {
    setWorking((prev) => ({
      ...prev,
      medications: prev.medications.filter((_, i) => i !== index),
    }))
  }

  function addMed() {
    setWorking((prev) => ({
      ...prev,
      medications: [
        ...prev.medications,
        {
          raw_line: null,
          dosage_form: "tablet",
          brand_or_generic_name: "",
          strength: "",
          dose_per_intake: "",
          frequency_code: "OD",
          schedule_pattern: "",
          meal_relation: "",
          duration_days: null,
          duration_raw: "",
          special_instructions: "",
          confidence: "high" as Confidence,
          review_reason: "Added by staff",
          matched_display_name: null,
          top_suggestions: [],
        },
      ],
    }))
  }

  return (
    <div ref={rootRef} onKeyDown={handleKeys} className="grid gap-4">
      <section className="grid gap-2 rounded-lg border p-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">
            {newPatientMode ? "New patient & vitals" : "Patient & vitals"}
          </h3>
          <span className="ml-auto text-right text-xs text-muted-foreground">
            {newPatientMode
              ? "Name, age and sex are picked from the prescription — add a mobile number to create the patient record."
              : "Patient details are reference-only; the visit keeps the PID record."}
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <LabeledInput
            id="vf-name"
            label={newPatientMode ? "Patient full name" : "Patient name (as written)"}
            confidence={working.patient.confidence}
            value={working.patient.name ?? ""}
            onChange={(event) =>
              patchPatient({ name: event.target.value || null })
            }
          />
          <LabeledInput
            id="vf-age"
            label="Age (years)"
            confidence={working.patient.confidence}
            {...numInput(working.patient.age_years, (age_years) =>
              patchPatient({ age_years })
            )}
          />
          {newPatientMode && (
            <>
              <div className="grid gap-1">
                <Label htmlFor="vf-sex" className="text-xs">
                  Sex
                </Label>
                <NativeSelect
                  id="vf-sex"
                  className="w-full"
                  value={normalizeGender(working.patient.sex)}
                  onChange={(event) =>
                    patchPatient({ sex: event.target.value || null })
                  }
                  {...flagAttrs(working.patient.confidence)}
                >
                  <NativeSelectOption value="">Select</NativeSelectOption>
                  <NativeSelectOption value="male">Male</NativeSelectOption>
                  <NativeSelectOption value="female">
                    Female
                  </NativeSelectOption>
                  <NativeSelectOption value="other">Other</NativeSelectOption>
                </NativeSelect>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="vf-mobile" className="text-xs">
                  Mobile (required)
                </Label>
                <Input
                  id="vf-mobile"
                  inputMode="numeric"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                  placeholder="10-digit mobile"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="vf-address" className="text-xs">
                  Address
                </Label>
                <Input
                  id="vf-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Optional"
                />
              </div>
            </>
          )}
          <LabeledInput
            id="vf-bp"
            label="BP (sys/dia)"
            confidence={working.vitals.confidence}
            value={[
              working.vitals.bp_systolic ?? "",
              working.vitals.bp_diastolic ?? "",
            ].join("/")}
            onChange={(event) => {
              const [sys, dia] = event.target.value.split("/")
              const num = (text: string | undefined) => {
                const parsed = Number((text ?? "").trim())
                return text?.trim() && Number.isFinite(parsed) ? parsed : null
              }
              patchVitals({ bp_systolic: num(sys), bp_diastolic: num(dia) })
            }}
            placeholder="120/80"
          />
          <LabeledInput
            id="vf-weight"
            label="Weight (kg)"
            confidence={working.vitals.confidence}
            {...numInput(working.vitals.weight_kg, (weight_kg) =>
              patchVitals({ weight_kg })
            )}
          />
          <LabeledInput
            id="vf-pulse"
            label="Pulse (bpm)"
            confidence={working.vitals.confidence}
            {...numInput(working.vitals.pulse_bpm, (pulse_bpm) =>
              patchVitals({ pulse_bpm })
            )}
          />
          <LabeledInput
            id="vf-rbs"
            label="RBS (mg/dL)"
            confidence={working.vitals.confidence}
            {...numInput(working.vitals.rbs_mg_dl, (rbs_mg_dl) =>
              patchVitals({ rbs_mg_dl })
            )}
          />
        </div>
        <FlagNote confidence={working.vitals.confidence} />
        {newPatientMode && working.patient.confidence !== "high" && (
          <FlagNote
            confidence={working.patient.confidence}
            reason="Review patient details picked from the prescription"
          />
        )}
      </section>

      <section className="grid gap-2 rounded-lg border p-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Clinical notes</h3>
          <div className="ml-auto">
            <ConfSelect
              id="vf-notes-conf"
              value={working.clinical_notes.confidence}
              onChange={(confidence) => patchNotes({ confidence })}
            />
          </div>
        </div>
        {(
          [
            ["chief_complaints", "Chief complaints"],
            ["history", "History"],
            ["diagnosis", "Diagnosis"],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="grid gap-1">
            <Label htmlFor={`vf-${key}`} className="text-xs">
              {label} (one per line)
            </Label>
            <Textarea
              id={`vf-${key}`}
              rows={2}
              value={working.clinical_notes[key].join("\n")}
              onChange={(event) =>
                patchNotes({
                  [key]: event.target.value
                    .split("\n")
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              }
              {...flagAttrs(working.clinical_notes.confidence)}
              className={confFieldClass(working.clinical_notes.confidence)}
            />
          </div>
        ))}
      </section>

      <section className="grid gap-2 rounded-lg border p-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">
            Medications ({working.medications.length})
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={addMed}
          >
            + Add row
          </Button>
        </div>
        {working.medications.map((med, index) => (
          <div
            key={index}
            className={`grid gap-2 rounded-lg border p-2 ${med.confidence === "low" ? "border-red-300" : med.confidence === "medium" ? "border-amber-300" : ""}`}
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tabular-nums">
                #{index + 1}
              </span>
              <FlagNote
                confidence={med.confidence}
                reason={med.review_reason}
                raw={med.raw_line}
              />
              <div className="ml-auto flex items-center gap-1.5">
                <ConfSelect
                  id={`vf-med-conf-${index}`}
                  value={med.confidence}
                  onChange={(confidence) => updateMed(index, { confidence })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeMed(index)}
                >
                  Remove
                </Button>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-1 sm:col-span-2">
                <Label htmlFor={`vf-med-name-${index}`} className="text-xs">
                  Medicine name
                </Label>
                <MedNameInput
                  id={`vf-med-name-${index}`}
                  value={med.brand_or_generic_name ?? ""}
                  suggestions={med.top_suggestions}
                  confidence={med.confidence}
                  onChange={(brand_or_generic_name) =>
                    updateMed(index, { brand_or_generic_name })
                  }
                />
                {med.matched_display_name &&
                  med.matched_display_name !==
                    (med.brand_or_generic_name ?? "") && (
                    <p className="text-[11px] text-muted-foreground">
                      Scan matched: {med.matched_display_name}
                    </p>
                  )}
              </div>
              <LabeledInput
                id={`vf-med-strength-${index}`}
                label="Strength"
                confidence="high"
                value={med.strength ?? ""}
                onChange={(event) =>
                  updateMed(index, {
                    strength: event.target.value || null,
                  })
                }
                placeholder="500mg"
              />
              <LabeledInput
                id={`vf-med-freq-${index}`}
                label="Frequency (OD/BD/TDS/HS/SOS)"
                confidence={med.frequency_code ? "high" : med.confidence}
                value={med.frequency_code ?? ""}
                onChange={(event) =>
                  updateMed(index, {
                    frequency_code: event.target.value.trim().toUpperCase() || null,
                  })
                }
                placeholder="BD"
              />
              <LabeledInput
                id={`vf-med-sched-${index}`}
                label="Schedule (1-0-1)"
                confidence="high"
                value={med.schedule_pattern ?? ""}
                onChange={(event) =>
                  updateMed(index, {
                    schedule_pattern: event.target.value || null,
                  })
                }
              />
              <LabeledInput
                id={`vf-med-dur-${index}`}
                label="Duration (days)"
                confidence={med.duration_days != null ? "high" : med.confidence}
                {...numInput(med.duration_days, (duration_days) =>
                  updateMed(index, { duration_days })
                )}
              />
            </div>
            {med.raw_line && (
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">
                  Original line
                </summary>
                <p className="mt-1 rounded bg-muted px-2 py-1 font-mono">
                  {med.raw_line}
                </p>
              </details>
            )}
          </div>
        ))}
        {working.medications.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No medications extracted. Add rows manually if the photo shows any.
          </p>
        )}
      </section>

      <section className="grid gap-2 rounded-lg border p-3">
        <h3 className="text-sm font-semibold">Investigations & advice</h3>
        <div className="grid gap-2">
          {working.investigations.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                value={row.test_name}
                aria-label={`Test ${index + 1}`}
                onChange={(event) =>
                  setWorking((prev) => ({
                    ...prev,
                    investigations: prev.investigations.map((item, i) =>
                      i === index
                        ? { ...item, test_name: event.target.value }
                        : item
                    ),
                  }))
                }
                {...flagAttrs(row.confidence)}
                className={`flex-1 ${confFieldClass(row.confidence)}`}
                placeholder="Test name"
              />
              <Input
                value={row.result_value ?? ""}
                aria-label={`Result ${index + 1}`}
                onChange={(event) =>
                  setWorking((prev) => ({
                    ...prev,
                    investigations: prev.investigations.map((item, i) =>
                      i === index
                        ? {
                            ...item,
                            result_value: event.target.value || null,
                          }
                        : item
                    ),
                  }))
                }
                className="w-28 shrink-0"
                placeholder="Value"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setWorking((prev) => ({
                    ...prev,
                    investigations: prev.investigations.filter(
                      (_, i) => i !== index
                    ),
                  }))
                }
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() =>
              setWorking((prev) => ({
                ...prev,
                investigations: [
                  ...prev.investigations,
                  {
                    test_name: "",
                    result_value: null,
                    confidence: "high" as Confidence,
                  },
                ],
              }))
            }
          >
            + Add test
          </Button>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="vf-advice" className="text-xs">
            Advice (one per line)
          </Label>
          <Textarea
            id="vf-advice"
            rows={2}
            value={working.advice.join("\n")}
            onChange={(event) =>
              setWorking((prev) => ({
                ...prev,
                advice: event.target.value
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean),
              }))
            }
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <LabeledInput
            id="vf-followup"
            label="Follow-up after (days)"
            confidence={working.follow_up.confidence}
            {...numInput(working.follow_up.after_days, (after_days) =>
              setWorking((prev) => ({
                ...prev,
                follow_up: { ...prev.follow_up, after_days },
              }))
            )}
          />
          <LabeledInput
            id="vf-followup-raw"
            label="Follow-up as written"
            confidence={working.follow_up.confidence}
            value={working.follow_up.raw_text ?? ""}
            onChange={(event) =>
              setWorking((prev) => ({
                ...prev,
                follow_up: {
                  ...prev.follow_up,
                  raw_text: event.target.value || null,
                },
              }))
            }
            placeholder="F/U 2 wks"
          />
        </div>
      </section>

      {saveError && (
        <p role="alert" className="text-sm text-destructive">
          {saveError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryExtraction()}
          disabled={retrying}
        >
          {retrying ? "Re-reading…" : "Re-read photo"}
        </Button>
        <span className="text-xs text-muted-foreground">
          Alt+N jumps to the next flagged field · Ctrl+Enter approves
        </span>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="button" onClick={() => void approve()} disabled={saving}>
            {saving
              ? "Saving…"
              : newPatientMode
                ? "Approve & add patient + visit"
                : "Approve & save visit"}
          </Button>
        </div>
      </div>
    </div>
  )
}

function countFlagged(working: WorkingExtraction): number {
  let count = 0
  if (working.patient.confidence !== "high") count += 1
  if (working.vitals.confidence !== "high") count += 1
  if (working.clinical_notes.confidence !== "high") count += 1
  if (working.follow_up.confidence !== "high") count += 1
  for (const med of working.medications) {
    if (med.confidence !== "high") count += 1
  }
  for (const row of working.investigations) {
    if (row.confidence !== "high") count += 1
  }
  return count
}

/**
 * Full-screen verification workspace (Pipeline 4): photo on one side,
 * editable extraction on the other (stacked on mobile). Mounts only while
 * open; approve persists the verified copy and merges it into the draft.
 */
export function RxVerifyPanel({
  scanId,
  visitId,
  baseValues,
  onClose,
  onApproved,
  onNewPatientApproved,
}: {
  scanId: string
  // Existing-patient flow: the draft visit receiving the merged extraction.
  visitId?: string
  // The visit form's live values at review time — the merge base, so nothing
  // staff already typed is lost.
  baseValues?: VisitValues
  onClose: () => void
  onApproved?: (visitId: string, values: VisitValues) => void
  // New-patient flow: verification creates the patient + visit itself.
  onNewPatientApproved?: (
    details: NewPatientDetails,
    extraction: WorkingExtraction
  ) => Promise<void>
}) {
  const newPatientMode = Boolean(onNewPatientApproved)
  const scanQuery = useQuery({
    queryKey: ["rx-scan", scanId],
    queryFn: () =>
      apiGet<{ scan: ScanPayload }>(
        `/api/v1/prescriptions/${encodeURIComponent(scanId)}`
      ),
    staleTime: 10_000,
    refetchOnWindowFocus: false,
  })
  const scan = scanQuery.data?.scan
  const extraction = scan ? asWorkingExtraction(scan.extraction) : null
  const queryClient = useQueryClient()
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)

  async function retryNow() {
    if (!scan || retrying) return
    setRetrying(true)
    setRetryError(null)
    try {
      await apiPost(
        `/api/v1/prescriptions/${encodeURIComponent(scan.id)}/retry`
      )
      await queryClient.invalidateQueries({ queryKey: ["rx-scan", scan.id] })
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : "Re-read failed")
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 p-3">
          <div>
            <h2 className="text-base font-semibold">
              {newPatientMode
                ? "Verify prescription — new patient"
                : "Verify prescription"}
            </h2>
            {extraction && (
              <p className="text-xs text-muted-foreground">
                {countFlagged(extraction) === 0
                  ? "All fields read cleanly — quick glance, then approve."
                  : `${countFlagged(extraction)} field${countFlagged(extraction) === 1 ? "" : "s"} need${countFlagged(extraction) === 1 ? "s" : ""} review.`}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            className="ml-auto"
            onClick={onClose}
          >
            Close
          </Button>
          {scan && (
            <a
              href={`${apiBase()}${scan.imageUrl}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4"
            >
              View original photo
            </a>
          )}
        </div>
      </div>
      <div className="mx-auto grid max-w-4xl gap-4 p-3 sm:p-4">
        <div>
          {scan?.status === "retake_required" && (
            <p role="alert" className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              The photo was flagged as unusable — retaking is recommended over
              fixing these fields by hand.
            </p>
          )}
          <h3 className="mb-2 text-sm font-semibold">Extracted fields</h3>
          {scanQuery.isLoading && (
            <p className="text-sm text-muted-foreground">Loading extraction…</p>
          )}
          {scanQuery.isError && (
            <p role="alert" className="text-sm text-destructive">
              Could not load the extraction.
            </p>
          )}
          {scan && !extraction && !scanQuery.isLoading && (
            <div className="grid gap-2">
              <p role="alert" className="text-sm text-destructive">
                No readable extraction on this scan yet.
              </p>
              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                onClick={() => void retryNow()}
                disabled={retrying}
              >
                {retrying ? "Re-reading…" : "Re-read photo"}
              </Button>
              {retryError && (
                <p role="alert" className="text-sm text-destructive">
                  {retryError}
                </p>
              )}
            </div>
          )}
          {scan && extraction && (
            <VerifyForm
              key={`${scan.id}-${scan.status}`}
              scan={{ ...scan, extraction }}
              baseValues={baseValues}
              newPatientMode={newPatientMode}
              onApproved={
                visitId && onApproved
                  ? (values) => onApproved(visitId, values)
                  : undefined
              }
              onNewPatientApproved={onNewPatientApproved}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </div>
  )
}
