import { formatClinicalText } from "@repo/shared"
import { useState, type ReactNode } from "react"
import { Check } from "lucide-react"
import { Combobox } from "@/components/Combobox"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatClinicalInput } from "@/lib/clinical-input"
import { IbsAssessmentForm } from "./assessments/IbsAssessmentForm"
import { LabReportsInput, type LabReport } from "./LabReportsInput"
import { MedicinesInput, type Medicine } from "./MedicinesInput"
import { T2dmAssessmentForm } from "./assessments/T2dmAssessmentForm"
import { DiabetesIntakeForm } from "./assessments/DiabetesIntakeForm"
import {
  diabetesBarrierOptions,
  diabetesConditionOptions,
  diabetesPrimaryReasonOptions,
  emptyDiabetesIntake,
  emptyIbsAssessment,
  emptyT2dmAssessment,
  type DiabetesIntake,
  type IbsAssessment,
  type T2dmAssessment,
} from "./visit-form.types"

const soundOptions = ["Normal", "Wheeze", "Rhonci", "Creps", "Other"] as const

const clinicalOptionFields = [
  {
    key: "chiefComplaint",
    label: "Chief complaint",
    endpoint: "/api/chief-complaints",
    placeholder: "Type or select complaints",
    optionsKey: "complaints",
    optionKey: "complaint",
  },
  {
    key: "previousMedicalHistory",
    label: "Previous Medical History",
    endpoint: "/api/clinical-options/previous-medical-history",
    placeholder: "Type or select medical history",
    optionsKey: "options",
    optionKey: "option",
  },
] as const

const diagnosisField = {
  endpoint: "/api/clinical-options/diagnosis",
  optionsKey: "options",
  optionKey: "option",
} as const

const ibsCheckboxLabels: { key: keyof IbsAssessment; label: string }[] = [
  { key: "romePainWeekly", label: "Abdominal pain ≥1 day/week" },
  { key: "romeDefecationRelated", label: "Pain related to defecation" },
  { key: "romeStoolChange", label: "Change in stool frequency or form" },
  { key: "romeDurationSixMonths", label: "Symptoms for ≥6 months" },
  { key: "redFlagWeightLoss", label: "Unintentional weight loss" },
  { key: "redFlagBleeding", label: "GI bleeding" },
  { key: "redFlagIronDeficiencyAnemia", label: "Iron deficiency anemia" },
  { key: "redFlagFever", label: "Fever" },
  { key: "redFlagNocturnalSymptoms", label: "Nocturnal symptoms" },
  { key: "redFlagOnsetAfter50", label: "Onset after age 50" },
  { key: "redFlagFamilyHistory", label: "Family history of CRC / IBD" },
  { key: "missedWork", label: "Missed work" },
  { key: "avoidsTravelOrSocial", label: "Avoids travel or social activities" },
  { key: "toiletAnxiety", label: "Toilet anxiety" },
  { key: "dominatesDailyThinking", label: "Dominates daily thinking" },
  { key: "anxietySymptoms", label: "Current anxiety symptoms" },
  { key: "lowMoodOrDepression", label: "Low mood or depression" },
]

const bristolLabels: Record<
  Exclude<IbsAssessment["bristolStoolType"], "">,
  string
> = {
  "1": "Bristol 1: Separate hard lumps",
  "2": "Bristol 2: Sausage-shaped but lumpy",
  "3": "Bristol 3: Sausage with cracks",
  "4": "Bristol 4: Smooth, soft sausage or snake",
  "5": "Bristol 5: Soft blobs with clear-cut edges",
  "6": "Bristol 6: Mushy pieces with rugged edges",
  "7": "Bristol 7: Watery, no solid pieces",
}

export function t2dmSummary(value: T2dmAssessment): string[] {
  const entries: string[] = []
  if (value.symptomsDuration)
    entries.push(`Duration of symptoms: ${value.symptomsDuration}`)
  const checkedLabels: Array<
    [Exclude<keyof T2dmAssessment, "symptomsDuration">, string]
  > = [
    ["polyuria", "Polyuria"],
    ["polydipsia", "Polydipsia"],
    ["polyphagia", "Polyphagia"],
    ["unexplainedWeightLoss", "Weight loss"],
    ["blurredVision", "Blurred vision"],
    ["fatigueOrLethargy", "Fatigue / lethargy"],
    ["age35OrOlder", "Age ≥35 years"],
    ["overweightOrObese", "Overweight or obese"],
    ["highRiskEthnicity", "High-risk race/ethnicity"],
    ["firstDegreeRelative", "First-degree relative with diabetes"],
    ["historyOfCvd", "History of CVD"],
    ["hypertension", "Hypertension"],
    ["historyOfGdm", "History of GDM"],
    ["pcos", "PCOS"],
    ["physicalInactivity", "Physical inactivity"],
    ["fruityBreathOdor", "Fruity breath odor"],
    ["kussmaulRespirations", "Kussmaul respirations"],
    ["intractableNauseaVomiting", "Intractable nausea/vomiting"],
    ["alteredMentalStatus", "Altered mental status"],
    ["neuropathicSymptoms", "Neuropathic symptoms"],
    ["footComplications", "Foot complications"],
    ["visionChangesOrFloaters", "Vision changes / floaters"],
    ["exertionalChestPainOrSob", "Exertional chest pain / SOB"],
  ]
  entries.push(
    ...checkedLabels.filter(([key]) => value[key]).map(([, label]) => label)
  )
  return entries
}

export function ibsSummary(value: IbsAssessment): string[] {
  const entries = ibsCheckboxLabels
    .filter(({ key }) => value[key] === true)
    .map(({ label }) => label)
  if (value.bristolStoolType)
    entries.push(bristolLabels[value.bristolStoolType])
  if (value.subtype) entries.push(`Subtype: ${value.subtype}`)
  const scores: Array<[string, number]> = [
    ["Pain severity", value.painSeverity],
    ["Pain frequency", value.painFrequency],
    ["Bloating", value.bloating],
    ["Bowel dissatisfaction", value.bowelDissatisfaction],
    ["Life interference", value.lifeInterference],
  ]
  scores.forEach(([label, score]) => {
    if (score) entries.push(`${label}: ${score}/100`)
  })
  return entries
}

export function diabetesIntakeSummary(value: DiabetesIntake): string[] {
  const entries: string[] = []
  if (value.visitType) entries.push(`Visit: ${value.visitType}`)
  if (value.diagnosisYear || value.durationYears) {
    const parts = [
      value.diagnosisYear ? `diagnosed ${value.diagnosisYear}` : "",
      value.durationYears ? `${value.durationYears}y duration` : "",
      value.diagnosedAs ? value.diagnosedAs : "",
    ].filter(Boolean)
    if (parts.length) entries.push(`Diabetes: ${parts.join(", ")}`)
  } else if (value.diagnosedAs) {
    entries.push(`Diagnosed as: ${value.diagnosedAs}`)
  }
  const history: string[] = []
  if (value.familyHistory)
    history.push(`Family history: ${value.familyHistory}`)
  if (value.previousHospitalisation)
    history.push(`Prev. hospitalisation: ${value.previousHospitalisation}`)
  if (value.historyDkaHhs) history.push(`DKA/HHS: ${value.historyDkaHhs}`)
  entries.push(...history)
  if (value.primaryReasons.length) {
    const labels = value.primaryReasons.map(
      (reason) =>
        diabetesPrimaryReasonOptions.find((option) => option.value === reason)
          ?.label ?? reason
    )
    entries.push(
      `Reason: ${labels.join("; ")}${value.primaryReasonOther ? ` — ${value.primaryReasonOther}` : ""}`
    )
  }
  const vitals: string[] = []
  if (value.heightCm) vitals.push(`Ht ${value.heightCm}cm`)
  if (value.waistCm) vitals.push(`Waist ${value.waistCm}cm`)
  if (value.pulseBpm) vitals.push(`Pulse ${value.pulseBpm}/min`)
  if (value.capillaryGlucose)
    vitals.push(
      `CBG ${value.capillaryGlucose}mg/dL${value.glucoseTiming ? ` (${value.glucoseTiming})` : ""}`
    )
  if (vitals.length) entries.push(vitals.join(" · "))
  const symptomLabels: Array<[keyof DiabetesIntake, string]> = [
    ["symPolyuria", "Polyuria"],
    ["symPolydipsia", "Polydipsia"],
    ["symIncreasedAppetite", "Increased appetite"],
    ["symWeightLoss", "Weight loss"],
    ["symFatigue", "Fatigue"],
    ["symBlurredVision", "Blurred vision"],
    ["symTinglingNumbnessFeet", "Tingling/numbness feet"],
    ["symBurningFeet", "Burning feet"],
    ["symRecurrentInfections", "Recurrent infections"],
    ["symErectileDysfunction", "Erectile dysfunction"],
    ["symChestPain", "Chest pain"],
    ["symExertionalBreathlessness", "Exertional breathlessness"],
    ["symPedalOedema", "Pedal oedema"],
    ["symFootWound", "Foot wound"],
    ["symNoActiveSymptoms", "No active symptoms"],
  ]
  const symptoms = symptomLabels
    .filter(([key]) => value[key] === true)
    .map(([, label]) => label)
  if (value.otherSymptoms) symptoms.push(value.otherSymptoms)
  if (symptoms.length) entries.push(`Symptoms: ${symptoms.join(", ")}`)
  if (value.onInsulin === "Yes") {
    const insulin = [
      value.insulinType,
      value.insulinUnits ? `${value.insulinUnits}U` : "",
      value.insulinTiming,
    ]
      .filter(Boolean)
      .join(" ")
    entries.push(`Insulin: ${insulin || "Yes"}`)
  } else if (value.onInsulin === "No") {
    entries.push("Insulin: No")
  }
  if (value.adherence) entries.push(`Adherence: ${value.adherence}`)
  if (value.homeMonitoring)
    entries.push(
      `Monitoring: ${value.homeMonitoring}${value.recentFasting ? `, F ${value.recentFasting}` : ""}${value.recentPp ? `, PP ${value.recentPp}` : ""}`
    )
  if (value.hypo30d === "Yes")
    entries.push(
      `Hypo (30d): Yes${value.hypoEpisodes ? ` x${value.hypoEpisodes}` : ""}${value.nocturnalHypo ? `, nocturnal ${value.nocturnalHypo}` : ""}`
    )
  else if (value.hypo30d) entries.push(`Hypo (30d): ${value.hypo30d}`)
  if (value.conditions.length) {
    const labels = value.conditions.map(
      (condition) =>
        diabetesConditionOptions.find((option) => option.value === condition)
          ?.label ?? condition
    )
    entries.push(
      `Comorbidities: ${labels.join(", ")}${value.otherCondition ? ` (${value.otherCondition})` : ""}`
    )
  }
  if (value.pregnancyNote)
    entries.push(`Pregnancy note: ${value.pregnancyNote}`)
  const complications: Array<[keyof DiabetesIntake, string]> = [
    ["compRetinopathy", "Retinopathy"],
    ["compNephropathy", "Nephropathy"],
    ["compPeripheralNeuropathy", "Peripheral neuropathy"],
    ["compAutonomicNeuropathy", "Autonomic neuropathy"],
    ["compCad", "CAD"],
    ["compHeartFailure", "Heart failure"],
    ["compPad", "PAD"],
    ["compFootDisease", "Foot disease"],
  ]
  const present = complications
    .filter(([key]) => value[key] === "Present")
    .map(([, label]) => label)
  if (present.length) entries.push(`Complications present: ${present.join(", ")}`)
  const lifestyle: string[] = []
  if (value.diet) lifestyle.push(value.diet)
  if (value.staple) lifestyle.push(`Staple: ${value.staple}`)
  if (value.activityMinPerDay)
    lifestyle.push(`Activity ${value.activityMinPerDay} min/d`)
  if (value.tobacco) lifestyle.push(`Tobacco: ${value.tobacco}`)
  if (value.alcohol) lifestyle.push(`Alcohol: ${value.alcohol}`)
  if (lifestyle.length) entries.push(`Lifestyle: ${lifestyle.join(", ")}`)
  if (value.barriers.length) {
    const labels = value.barriers.map(
      (barrier) =>
        diabetesBarrierOptions.find((option) => option.value === barrier)
          ?.label ?? barrier
    )
    entries.push(`Barriers: ${labels.join(", ")}`)
  }
  if (value.primaryGoal) entries.push(`Goal: ${value.primaryGoal}`)
  return entries
}

function inferredDiagnoses(value: {
  t2dmAssessment: T2dmAssessment | null
  ibsAssessment: IbsAssessment | null
  diabetesIntake: DiabetesIntake | null
}): string[] {
  const diabetesLabel =
    value.diabetesIntake?.diagnosedAs === "T1DM"
      ? "T1DM"
      : value.diabetesIntake?.diagnosedAs === "T2DM"
        ? "T2DM"
        : value.diabetesIntake &&
            hasDiabetesIntakeAnswers(value.diabetesIntake)
          ? "Diabetes"
          : null
  return [
    value.t2dmAssessment && hasT2dmAnswers(value.t2dmAssessment)
      ? "T2DM"
      : null,
    diabetesLabel,
    value.ibsAssessment && hasIbsAnswers(value.ibsAssessment) ? "IBS" : null,
  ].filter((diagnosis): diagnosis is string => diagnosis !== null)
}

function displayDiagnoses(value: {
  diagnosis: string[]
  t2dmAssessment: T2dmAssessment | null
  ibsAssessment: IbsAssessment | null
  diabetesIntake: DiabetesIntake | null
}): string[] {
  return value.diagnosis.length > 0 ? value.diagnosis : inferredDiagnoses(value)
}

export type VisitData = {
  id: string
  label: string
  visitDate: string
  bloodPressure: string
  weight: string
  chestHeartSound: (typeof soundOptions)[number]
  otherChestHeartSound: string
  chiefComplaint: string[]
  previousMedicalHistory: string[]
  diagnosis: string[]
  labReports: LabReport[]
  medicinesPrescribed: Medicine[]
  remarks: string
  t2dmAssessment: T2dmAssessment | null
  ibsAssessment: IbsAssessment | null
  diabetesIntake: DiabetesIntake | null
  status: "draft" | "saved"
}

export type VisitValues = Omit<VisitData, "id" | "label" | "status">

function displayDate(date: string): string {
  const [year, month, day] = date.split("-")
  return year && month && day ? `${day}-${month}-${year}` : date
}

function VisitItemsTable({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null

  return (
    <section className="grid gap-2">
      <h3 className="font-heading text-xs font-semibold tracking-wide text-primary uppercase">
        {title}
      </h3>
      <Table containerClassName="subtle-scrollbar">
        <TableBody>
          <TableRow>
            <TableCell className="whitespace-normal">
              <ul className="grid gap-0.5">
                {items.map((item, index) => (
                  <li
                    key={`${item}-${index}`}
                    className="text-xs wrap-break-word"
                  >
                    · {formatClinicalText(item)}
                  </li>
                ))}
              </ul>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </section>
  )
}

function VisitVitalsTable({ visit }: { visit: VisitData }) {
  const vitals = [
    ["BP", visit.bloodPressure],
    ["Weight", visit.weight ? `${visit.weight} Kg` : ""],
    [
      "Chest/Heart Sound",
      visit.chestHeartSound === "Other"
        ? visit.otherChestHeartSound || "OTHER"
        : formatClinicalText(visit.chestHeartSound),
    ],
  ].filter(([, value]) => value.trim())

  if (vitals.length === 0) return null

  return (
    <section className="grid gap-2">
      <h3 className="font-heading text-xs font-semibold tracking-wide text-primary uppercase">
        Vitals
      </h3>
      <Table containerClassName="subtle-scrollbar">
        <TableBody>
          {vitals.map(([label, value]) => (
            <TableRow key={label}>
              <TableCell className="w-24 min-w-24 text-xs font-semibold wrap-break-word whitespace-normal">
                {label}
              </TableCell>
              <TableCell className="w-24 min-w-24 text-xs wrap-break-word whitespace-normal">
                {value}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}

function VisitTestReportsTable({ visit }: { visit: VisitData }) {
  const dates = [
    ...new Set(visit.labReports.map((report) => report.reportDate)),
  ].sort((a, b) => b.localeCompare(a))
  const tests = Array.from(
    new Map(
      visit.labReports.map((report) => [
        report.test.trim().toLocaleLowerCase(),
        report.test,
      ])
    ).entries()
  )

  if (!visit.labReports.length) return null

  return (
    <section className="grid gap-2">
      <h3 className="font-heading text-xs font-semibold tracking-wide text-primary uppercase">
        Test reports
      </h3>
      <Table containerClassName="subtle-scrollbar">
        <TableHeader>
          <TableRow>
            <TableHead className="w-24 min-w-24" />
            {dates.map((date) => (
              <TableHead
                key={date}
                className="w-24 min-w-24 text-xs font-semibold tabular-nums"
              >
                {displayDate(date)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {tests.map(([testKey, testName]) => (
            <TableRow key={testKey}>
              <TableCell className="w-24 min-w-24 text-xs font-semibold wrap-break-word whitespace-normal">
                {formatClinicalText(testName)}
              </TableCell>
              {dates.map((date) => {
                const results = visit.labReports
                  .filter(
                    (report) =>
                      report.reportDate === date &&
                      report.test.trim().toLocaleLowerCase() === testKey
                  )
                  .map((report) => formatClinicalText(report.result))
                return (
                  <TableCell
                    key={date}
                    className="w-24 min-w-24 text-xs wrap-break-word whitespace-pre-line"
                  >
                    {results.join("\n")}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}

function VisitMedicinesTable({ visit }: { visit: VisitData }) {
  if (!visit.medicinesPrescribed.length) return null

  return (
    <section className="grid gap-2">
      <Table containerClassName="subtle-scrollbar">
        <TableBody>
          {visit.medicinesPrescribed.map((medicine, index) => (
            <TableRow key={`${medicine.name}-${index}`}>
              <TableCell className="min-w-40 text-xs font-semibold wrap-break-word whitespace-normal">
                {formatClinicalText(medicine.name)}
                {medicine.notes && (
                  <p className="mt-0.5 font-mono text-xs font-normal wrap-break-word text-muted-foreground">
                    Notes: {formatClinicalText(medicine.notes)}
                  </p>
                )}
              </TableCell>
              <TableCell className="w-20 min-w-20 text-xs">
                {medicine.frequency}
              </TableCell>
              <TableCell className="w-20 min-w-20 text-xs">
                {medicine.duration}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}

function getVisitValues(visit: VisitData): VisitValues {
  return {
    visitDate: visit.visitDate,
    bloodPressure: formatClinicalText(visit.bloodPressure),
    weight: visit.weight,
    chestHeartSound: visit.chestHeartSound,
    otherChestHeartSound: formatClinicalText(visit.otherChestHeartSound),
    chiefComplaint: visit.chiefComplaint.map(formatClinicalText),
    previousMedicalHistory:
      visit.previousMedicalHistory.map(formatClinicalText),
    diagnosis: visit.diagnosis.map(formatClinicalText),
    labReports: visit.labReports.map((report) => ({
      test: formatClinicalText(report.test),
      result: formatClinicalText(report.result),
      reportDate: report.reportDate,
    })),
    medicinesPrescribed: visit.medicinesPrescribed.map((medicine) => ({
      name: formatClinicalText(medicine.name),
      ...(medicine.catalogueId ? { catalogueId: medicine.catalogueId } : {}),
      frequency: medicine.frequency,
      duration: formatClinicalText(medicine.duration),
      notes: formatClinicalText(medicine.notes),
    })),
    remarks: formatClinicalText(visit.remarks),
    t2dmAssessment: visit.t2dmAssessment ? { ...visit.t2dmAssessment } : null,
    ibsAssessment: visit.ibsAssessment ? { ...visit.ibsAssessment } : null,
    diabetesIntake: visit.diabetesIntake ? { ...visit.diabetesIntake } : null,
  }
}

function hasT2dmAnswers(value: T2dmAssessment): boolean {
  return (
    value.symptomsDuration !== "" ||
    Object.values(value).some((field) => field === true)
  )
}

function hasIbsAnswers(value: IbsAssessment): boolean {
  return (
    Object.values(value).some((field) => field === true) ||
    value.bristolStoolType !== "" ||
    value.subtype !== "" ||
    value.painSeverity !== 0 ||
    value.painFrequency !== 0 ||
    value.bloating !== 0 ||
    value.bowelDissatisfaction !== 0 ||
    value.lifeInterference !== 0
  )
}

function hasDiabetesIntakeAnswers(value: DiabetesIntake): boolean {
  return (
    value.primaryReasons.length > 0 ||
    value.conditions.length > 0 ||
    value.barriers.length > 0 ||
    (Object.keys(value) as Array<keyof DiabetesIntake>).some((key) => {
      const field = value[key]
      if (Array.isArray(field)) return field.length > 0
      if (typeof field === "boolean") return field === true
      if (typeof field === "string") return field.trim() !== ""
      return false
    })
  )
}

function VisitSection({
  id,
  step,
  title,
  done,
  children,
}: {
  id: string
  step: string
  title: string
  done: boolean
  children: ReactNode
}) {
  return (
    <section
      id={id}
      aria-label={`${step}. ${title}`}
      className="grid scroll-mt-24 gap-3 rounded-lg border p-3 sm:p-4"
    >
      <div className="flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums">
          {step}
        </span>
        <h3 className="text-sm font-semibold">{title}</h3>
        {done && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Check className="size-3.5 text-green-600" />
            Filled
          </span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">{children}</div>
    </section>
  )
}

export function VisitForm({
  visit,
  lastSavedVisit,
  prefilledFrom,
  onSave,
  onCancel,
}: {
  visit: VisitData
  // Most recent saved visit: powers "repeat last prescription".
  lastSavedVisit?: VisitData | null
  // Label of the visit this draft was pre-filled from, if any.
  prefilledFrom?: string
  onSave: (values: VisitValues) => void | Promise<void>
  onCancel: () => void
}) {
  const [pendingOptionCount, setPendingOptionCount] = useState(0)
  const [confirmRemoveT2dm, setConfirmRemoveT2dm] = useState(false)
  const [confirmRemoveIbs, setConfirmRemoveIbs] = useState(false)
  const [confirmRemoveDiabetes, setConfirmRemoveDiabetes] = useState(false)
  const [pendingAssessment, setPendingAssessment] = useState<
    "t2dm" | "ibs" | "diabetes" | null
  >(null)
  const [isEditing, setIsEditing] = useState(visit.status === "draft")
  const [draft, setDraft] = useState<VisitValues>(() => getVisitValues(visit))
  const [savingVisit, setSavingVisit] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const handlePendingChange = (pending: boolean) =>
    setPendingOptionCount((count) => Math.max(0, count + (pending ? 1 : -1)))

  function updateT2dmAssessment(patch: Partial<T2dmAssessment>) {
    setDraft((prev) => ({
      ...prev,
      t2dmAssessment: prev.t2dmAssessment
        ? { ...prev.t2dmAssessment, ...patch }
        : null,
    }))
  }

  function updateIbsAssessment(patch: Partial<IbsAssessment>) {
    setDraft((prev) => ({
      ...prev,
      ibsAssessment: prev.ibsAssessment
        ? { ...prev.ibsAssessment, ...patch }
        : null,
    }))
  }

  function updateDiabetesIntake(patch: Partial<DiabetesIntake>) {
    setDraft((prev) => ({
      ...prev,
      diabetesIntake: prev.diabetesIntake
        ? { ...prev.diabetesIntake, ...patch }
        : null,
    }))
  }

  function addAssessment(next: "t2dm" | "ibs" | "diabetes") {
    const existingHasAnswers =
      (draft.t2dmAssessment && hasT2dmAnswers(draft.t2dmAssessment)) ||
      (draft.ibsAssessment && hasIbsAnswers(draft.ibsAssessment)) ||
      (draft.diabetesIntake &&
        hasDiabetesIntakeAnswers(draft.diabetesIntake))
    const hasOtherForm =
      (next === "t2dm" && (draft.ibsAssessment || draft.diabetesIntake)) ||
      (next === "ibs" && (draft.t2dmAssessment || draft.diabetesIntake)) ||
      (next === "diabetes" && (draft.t2dmAssessment || draft.ibsAssessment))
    if (hasOtherForm) {
      if (existingHasAnswers) {
        setPendingAssessment(next)
      } else {
        replaceAssessment(next)
      }
      return
    }
    if (draft.diabetesIntake || draft.t2dmAssessment || draft.ibsAssessment) {
      return
    }
    if (next === "t2dm") {
      setDraft((prev) => ({ ...prev, t2dmAssessment: emptyT2dmAssessment() }))
    } else if (next === "ibs") {
      setDraft((prev) => ({ ...prev, ibsAssessment: emptyIbsAssessment() }))
    } else {
      setDraft((prev) => ({ ...prev, diabetesIntake: emptyDiabetesIntake() }))
    }
  }

  function replaceAssessment(next: "t2dm" | "ibs" | "diabetes") {
    setDraft((prev) => ({
      ...prev,
      t2dmAssessment: next === "t2dm" ? emptyT2dmAssessment() : null,
      ibsAssessment: next === "ibs" ? emptyIbsAssessment() : null,
      diabetesIntake: next === "diabetes" ? emptyDiabetesIntake() : null,
    }))
    setPendingAssessment(null)
  }

  async function handleSave() {
    const weight = draft.weight.trim()
    if (
      !/^\d+(?:\.\d+)?$/.test(weight) ||
      !Number.isFinite(Number(weight)) ||
      Number(weight) <= 0
    ) {
      setSaveError("Enter a valid weight greater than 0 in kilograms.")
      document.getElementById(`${visit.id}-weight`)?.focus()
      return
    }
    const assessmentDiagnoses = inferredDiagnoses(draft)
    const valuesToSave = {
      ...draft,
      weight,
      diagnosis:
        draft.diagnosis.length === 0 && assessmentDiagnoses.length > 0
          ? assessmentDiagnoses
          : draft.diagnosis,
    }
    setSavingVisit(true)
    setSaveError(null)
    try {
      await onSave(valuesToSave)
      setIsEditing(false)
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Couldn’t save visit."
      )
    } finally {
      setSavingVisit(false)
    }
  }

  function handleCancel() {
    if (visit.status === "draft") {
      onCancel()
      return
    }
    setDraft(getVisitValues(visit))
    setIsEditing(false)
  }

  const hasAssessmentAnswers = Boolean(
    (draft.t2dmAssessment && hasT2dmAnswers(draft.t2dmAssessment)) ||
      (draft.ibsAssessment && hasIbsAnswers(draft.ibsAssessment)) ||
      (draft.diabetesIntake && hasDiabetesIntakeAnswers(draft.diabetesIntake))
  )
  const formSections = [
    {
      id: `${visit.id}-sec-vitals`,
      step: "1",
      title: "Vitals",
      done: !!(draft.weight.trim() || draft.bloodPressure.trim()),
    },
    {
      id: `${visit.id}-sec-complaints`,
      step: "2",
      title: "Complaints & history",
      done:
        draft.chiefComplaint.length > 0 ||
        draft.previousMedicalHistory.length > 0 ||
        draft.diagnosis.length > 0,
    },
    {
      id: `${visit.id}-sec-labs`,
      step: "3",
      title: "Lab reports",
      done: draft.labReports.length > 0,
    },
    {
      id: `${visit.id}-sec-meds`,
      step: "4",
      title: "Medicines",
      done: draft.medicinesPrescribed.length > 0,
    },
    {
      id: `${visit.id}-sec-assessment`,
      step: "5",
      title: "Assessment",
      done: hasAssessmentAnswers,
    },
    {
      id: `${visit.id}-sec-notes`,
      step: "6",
      title: "Notes",
      done: draft.remarks.trim().length > 0,
    },
  ]

  if (!isEditing) {
    return (
      <div className="grid gap-4">
        <Card className="gap-0 overflow-hidden py-0">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase">
                Visit date
              </p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                {displayDate(visit.visitDate)}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsEditing(true)}
            >
              Edit
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent
            className={`grid gap-8 py-6 ${visit.medicinesPrescribed.length > 0 ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" : ""}`}
          >
            <div className="grid content-start gap-6">
              <VisitItemsTable
                title="Previous medical history"
                items={visit.previousMedicalHistory}
              />
              <VisitItemsTable
                title="Chief complaints"
                items={visit.chiefComplaint}
              />
              <VisitVitalsTable visit={visit} />
              <VisitTestReportsTable visit={visit} />
              <VisitItemsTable
                title="Diagnosis"
                items={displayDiagnoses(visit)}
              />
              <VisitItemsTable
                title="Clinical remarks"
                items={visit.remarks.trim() ? [visit.remarks] : []}
              />
              {visit.t2dmAssessment &&
                t2dmSummary(visit.t2dmAssessment).length > 0 && (
                  <VisitItemsTable
                    title="T2DM assessment"
                    items={t2dmSummary(visit.t2dmAssessment)}
                  />
                )}
              {visit.diabetesIntake &&
                diabetesIntakeSummary(visit.diabetesIntake).length > 0 && (
                  <VisitItemsTable
                    title="Diabetes intake"
                    items={diabetesIntakeSummary(visit.diabetesIntake)}
                  />
                )}
              {visit.ibsAssessment &&
                ibsSummary(visit.ibsAssessment).length > 0 && (
                  <VisitItemsTable
                    title="IBS assessment"
                    items={ibsSummary(visit.ibsAssessment)}
                  />
                )}
            </div>

            {visit.medicinesPrescribed.length > 0 && (
              <section className="grid content-start gap-3 lg:border-l lg:pl-8">
                <h3 className="font-heading text-sm font-semibold tracking-wide text-primary uppercase">
                  Prescribed medicines
                </h3>
                <VisitMedicinesTable visit={visit} />
              </section>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <Card>
      <CardContent>
        {prefilledFrom && visit.status === "draft" && (
          <p className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
            Pre-filled from the {prefilledFrom} visit — review each section
            and save. Lab reports start blank because reports belong to their
            own date.
          </p>
        )}
        <nav
          aria-label="Visit sections"
          className="sticky top-2 z-10 mb-4 flex flex-wrap gap-1.5 rounded-lg border bg-background/95 p-2 backdrop-blur"
        >
          {formSections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <span className="grid size-5 place-items-center rounded-full bg-muted text-[11px] font-semibold tabular-nums">
                {section.step}
              </span>
              {section.title}
              {section.done && <Check className="size-3.5 text-green-600" />}
            </a>
          ))}
        </nav>
        <div className="grid gap-4">
          <VisitSection
            id={`${visit.id}-sec-vitals`}
            step="1"
            title="Vitals"
            done={!!(draft.weight.trim() || draft.bloodPressure.trim())}
          >
          <div className="grid gap-2">
            <Label htmlFor={`${visit.id}-date`}>Visit date</Label>
            <Input
              id={`${visit.id}-date`}
              type="date"
              value={draft.visitDate}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, visitDate: event.target.value }))
              }
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${visit.id}-weight`}>Weight</Label>
            <InputGroup>
              <InputGroupInput
                id={`${visit.id}-weight`}
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]+)?"
                placeholder="70"
                value={draft.weight}
                autoFocus
                required
                aria-required="true"
                aria-describedby={`${visit.id}-weight-unit`}
                onChange={(event) => {
                  const weight = event.currentTarget.value.replace(",", ".")
                  if (/^\d*(?:\.\d*)?$/.test(weight)) {
                    setDraft((prev) => ({ ...prev, weight }))
                  }
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText id={`${visit.id}-weight-unit`}>Kg</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${visit.id}-bp`}>Blood pressure</Label>
            <Input
              id={`${visit.id}-bp`}
              placeholder="120/80"
              value={draft.bloodPressure}
              onChange={(event) => {
                const value = formatClinicalInput(event.currentTarget)
                setDraft((prev) => ({
                  ...prev,
                  bloodPressure:
                    /^\d{3}$/.test(value) &&
                    value.length > prev.bloodPressure.length
                      ? `${value}/`
                      : value,
                }))
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${visit.id}-chest-heart-sound`}>
              Chest/Heart Sound
            </Label>
            <NativeSelect
              id={`${visit.id}-chest-heart-sound`}
              className="w-full"
              value={draft.chestHeartSound}
              onChange={(event) => {
                const sound = soundOptions.find(
                  (option) => option === event.target.value
                )
                if (sound)
                  setDraft((prev) => ({ ...prev, chestHeartSound: sound }))
              }}
            >
              {soundOptions.map((sound) => (
                <NativeSelectOption key={sound} value={sound}>
                  {formatClinicalText(sound)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {draft.chestHeartSound === "Other" && (
            <div className="grid gap-2">
              <Label htmlFor={`${visit.id}-other-sound`}>
                Other chest/heart sound
              </Label>
              <Input
                id={`${visit.id}-other-sound`}
                placeholder="Describe the chest/heart sound"
                value={draft.otherChestHeartSound}
                onChange={(event) => {
                  const otherChestHeartSound = formatClinicalInput(
                    event.currentTarget
                  )
                  setDraft((prev) => ({ ...prev, otherChestHeartSound }))
                }}
              />
            </div>
          )}
          </VisitSection>
          <VisitSection
            id={`${visit.id}-sec-complaints`}
            step="2"
            title="Complaints & history"
            done={
              draft.chiefComplaint.length > 0 ||
              draft.previousMedicalHistory.length > 0 ||
              draft.diagnosis.length > 0
            }
          >
          {clinicalOptionFields.map(
            ({ key, label, endpoint, placeholder, optionsKey, optionKey }) => (
              <div key={key} className="grid gap-2">
                <Combobox
                  id={`${visit.id}-${key}`}
                  label={label}
                  value={draft[key]}
                  onChange={(options) =>
                    setDraft((prev) => ({ ...prev, [key]: options }))
                  }
                  onPendingChange={handlePendingChange}
                  endpoint={endpoint}
                  placeholder={placeholder}
                  optionsKey={optionsKey}
                  optionKey={optionKey}
                />
              </div>
            )
          )}
          </VisitSection>
          <VisitSection
            id={`${visit.id}-sec-labs`}
            step="3"
            title="Lab reports"
            done={draft.labReports.length > 0}
          >
          <LabReportsInput
            id={`${visit.id}-lab-reports`}
            value={draft.labReports}
            onChange={(labReports) =>
              setDraft((prev) => ({ ...prev, labReports }))
            }
            onPendingChange={handlePendingChange}
          />
          </VisitSection>
          <VisitSection
            id={`${visit.id}-sec-meds`}
            step="4"
            title="Medicines"
            done={draft.medicinesPrescribed.length > 0}
          >
          <MedicinesInput
            id={`${visit.id}-medicines`}
            value={draft.medicinesPrescribed}
            repeatSource={lastSavedVisit?.medicinesPrescribed ?? null}
            onChange={(medicinesPrescribed) =>
              setDraft((prev) => ({ ...prev, medicinesPrescribed }))
            }
            onPendingChange={handlePendingChange}
          />
          </VisitSection>
          <VisitSection
            id={`${visit.id}-sec-assessment`}
            step="5"
            title="Assessment"
            done={hasAssessmentAnswers}
          >
          <div className="grid gap-2">
            <Combobox
              id={`${visit.id}-diagnosis`}
              label="Diagnosis"
              value={draft.diagnosis}
              onChange={(diagnosis) =>
                setDraft((prev) => ({ ...prev, diagnosis }))
              }
              onPendingChange={handlePendingChange}
              endpoint={diagnosisField.endpoint}
              placeholder="No diagnosis"
              optionsKey={diagnosisField.optionsKey}
              optionKey={diagnosisField.optionKey}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${visit.id}-assessment-form`}>
              Add disease assessment
            </Label>
            <NativeSelect
              id={`${visit.id}-assessment-form`}
              value=""
              onChange={(event) => {
                const value = event.currentTarget.value
                if (
                  value === "t2dm" ||
                  value === "ibs" ||
                  value === "diabetes"
                )
                  addAssessment(value)
              }}
            >
              <NativeSelectOption value="">Select a form</NativeSelectOption>
              <NativeSelectOption
                value="diabetes"
                disabled={!!draft.diabetesIntake}
              >
                Diabetes intake
              </NativeSelectOption>
              <NativeSelectOption
                value="t2dm"
                disabled={!!draft.t2dmAssessment}
              >
                T2DM assessment
              </NativeSelectOption>
              <NativeSelectOption value="ibs" disabled={!!draft.ibsAssessment}>
                IBS assessment
              </NativeSelectOption>
            </NativeSelect>
          </div>
          {draft.t2dmAssessment && (
            <T2dmAssessmentForm
              id={`${visit.id}-t2dm`}
              value={draft.t2dmAssessment}
              onChange={updateT2dmAssessment}
              onRemove={() => {
                if (
                  draft.t2dmAssessment &&
                  hasT2dmAnswers(draft.t2dmAssessment)
                ) {
                  setConfirmRemoveT2dm(true)
                } else {
                  setDraft((prev) => ({ ...prev, t2dmAssessment: null }))
                }
              }}
            />
          )}
          {draft.diabetesIntake && (
            <DiabetesIntakeForm
              id={`${visit.id}-diabetes`}
              value={draft.diabetesIntake}
              weightKg={draft.weight}
              onChange={updateDiabetesIntake}
              onRemove={() => {
                if (
                  draft.diabetesIntake &&
                  hasDiabetesIntakeAnswers(draft.diabetesIntake)
                ) {
                  setConfirmRemoveDiabetes(true)
                } else {
                  setDraft((prev) => ({ ...prev, diabetesIntake: null }))
                }
              }}
            />
          )}
          {draft.ibsAssessment && (
            <IbsAssessmentForm
              id={`${visit.id}-ibs`}
              value={draft.ibsAssessment}
              onChange={updateIbsAssessment}
              onRemove={() => {
                if (draft.ibsAssessment && hasIbsAnswers(draft.ibsAssessment)) {
                  setConfirmRemoveIbs(true)
                } else {
                  setDraft((prev) => ({ ...prev, ibsAssessment: null }))
                }
              }}
            />
          )}
          </VisitSection>
          <VisitSection
            id={`${visit.id}-sec-notes`}
            step="6"
            title="Notes"
            done={draft.remarks.trim().length > 0}
          >
          <div className="grid gap-2 sm:col-span-3">
            <Label htmlFor={`${visit.id}-remarks`}>Remarks</Label>
            <Textarea
              id={`${visit.id}-remarks`}
              rows={3}
              placeholder="Add clinical notes for this visit"
              value={draft.remarks}
              onChange={(event) => {
                const remarks = formatClinicalInput(event.currentTarget)
                setDraft((prev) => ({ ...prev, remarks }))
              }}
            />
          </div>
          </VisitSection>
        </div>
        {saveError && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {saveError}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={pendingOptionCount > 0 || savingVisit}
          >
            {savingVisit
              ? "Saving…"
              : visit.status === "draft"
                ? "Save visit"
                : "Save changes"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleCancel}
            disabled={pendingOptionCount > 0 || savingVisit}
          >
            Cancel
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={confirmRemoveT2dm}
        onOpenChange={setConfirmRemoveT2dm}
        title="Remove T2DM assessment?"
        description="The answers entered in this assessment will be discarded."
        confirmLabel="Remove assessment"
        onConfirm={() => {
          setDraft((prev) => ({ ...prev, t2dmAssessment: null }))
          setConfirmRemoveT2dm(false)
        }}
      />
      <ConfirmDialog
        open={confirmRemoveDiabetes}
        onOpenChange={setConfirmRemoveDiabetes}
        title="Remove diabetes intake?"
        description="The answers entered in this assessment will be discarded."
        confirmLabel="Remove assessment"
        onConfirm={() => {
          setDraft((prev) => ({ ...prev, diabetesIntake: null }))
          setConfirmRemoveDiabetes(false)
        }}
      />
      <ConfirmDialog
        open={confirmRemoveIbs}
        onOpenChange={setConfirmRemoveIbs}
        title="Remove IBS assessment?"
        description="The answers entered in this assessment will be discarded."
        confirmLabel="Remove assessment"
        onConfirm={() => {
          setDraft((prev) => ({ ...prev, ibsAssessment: null }))
          setConfirmRemoveIbs(false)
        }}
      />
      <ConfirmDialog
        open={pendingAssessment !== null}
        onOpenChange={(open) => !open && setPendingAssessment(null)}
        title="Replace disease assessment?"
        description="The answers entered in the current assessment will be discarded."
        confirmLabel="Replace assessment"
        onConfirm={() => {
          if (pendingAssessment) replaceAssessment(pendingAssessment)
        }}
      />
    </Card>
  )
}
