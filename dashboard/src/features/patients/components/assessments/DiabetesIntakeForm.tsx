import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import {
  diabetesBarrierOptions,
  diabetesConditionOptions,
  diabetesPrimaryReasonOptions,
  type DiabetesIntake,
} from "../visit-form.types"

const symptomFields = [
  { key: "symPolyuria", label: "Polyuria" },
  { key: "symPolydipsia", label: "Polydipsia" },
  { key: "symIncreasedAppetite", label: "Increased appetite" },
  { key: "symWeightLoss", label: "Unintentional weight loss" },
  { key: "symFatigue", label: "Fatigue" },
  { key: "symBlurredVision", label: "Blurring of vision" },
  { key: "symTinglingNumbnessFeet", label: "Tingling/numbness of feet" },
  { key: "symBurningFeet", label: "Burning sensation of feet" },
  { key: "symRecurrentInfections", label: "Recurrent genital/urinary infections" },
  { key: "symErectileDysfunction", label: "Erectile dysfunction" },
  { key: "symChestPain", label: "Chest pain" },
  { key: "symExertionalBreathlessness", label: "Exertional breathlessness" },
  { key: "symPedalOedema", label: "Pedal oedema" },
  { key: "symFootWound", label: "Foot wound" },
  { key: "symNoActiveSymptoms", label: "No active symptoms" },
] as const

const complicationFields = [
  { key: "compRetinopathy", label: "Retinopathy" },
  { key: "compNephropathy", label: "Nephropathy" },
  { key: "compPeripheralNeuropathy", label: "Peripheral neuropathy" },
  { key: "compAutonomicNeuropathy", label: "Autonomic neuropathy" },
  { key: "compCad", label: "Coronary artery disease" },
  { key: "compHeartFailure", label: "Heart failure" },
  { key: "compPad", label: "Peripheral arterial disease" },
  { key: "compFootDisease", label: "Diabetic foot disease" },
] as const

type SymptomKey = (typeof symptomFields)[number]["key"]

function toggleInList(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value]
}

function MultiCheckRow({
  id,
  label,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

function TextField({
  id,
  label,
  value,
  placeholder,
  inputMode,
  onChange,
}: {
  id: string
  label: string
  value: string
  placeholder?: string
  inputMode?: "decimal" | "numeric"
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  )
}

function CheckOptions({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: readonly string[]
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {options.map((option) => (
          <MultiCheckRow
            key={option}
            id={`${id}-${option}`}
            label={option}
            checked={value === option}
            onCheckedChange={(checked) => onChange(checked ? option : "")}
          />
        ))}
      </div>
    </div>
  )
}

function SectionHeading({
  step,
  title,
  hint,
}: {
  step: string
  title: string
  hint?: string
}) {
  return (
    <div>
      <h3 className="text-sm font-medium">
        {step}: {title}
      </h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function DiabetesIntakeForm({
  id,
  value,
  weightKg,
  onChange,
  onRemove,
}: {
  id: string
  value: DiabetesIntake
  weightKg: string
  onChange: (patch: Partial<DiabetesIntake>) => void
  onRemove: () => void
}) {
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const firstControl = document.getElementById(`${id}-diagnosisYear`)
      firstControl?.scrollIntoView({ block: "center" })
      firstControl?.focus()
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [id])

  const height = Number(value.heightCm)
  const weight = Number(weightKg)
  const bmi =
    Number.isFinite(height) &&
    Number.isFinite(weight) &&
    height > 0 &&
    weight > 0
      ? (weight / (height / 100) ** 2).toFixed(1)
      : ""

  const updateSymptom = (key: SymptomKey, checked: boolean) =>
    onChange({ [key]: checked })

  return (
    <Card className="sm:col-span-full">
      <CardHeader className="flex items-start justify-between gap-4">
        <div className="grid gap-1">
          <CardTitle>Diabetes intake — pre-consultation assessment</CardTitle>
          <p className="text-xs text-muted-foreground">
            Record known findings; leave unknown or not available blank rather
            than assuming normal. Patient profile, prescribed medicines and lab
            reports stay on the visit itself.
          </p>
        </div>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={onRemove}
        >
          Close assessment
        </Button>
      </CardHeader>
      <Separator />
      <CardContent className="grid gap-8 py-6">
        {/* 02 Diabetes history */}
        <section className="grid gap-4">
          <SectionHeading
            step="02"
            title="Diabetes history"
            hint="Primary reason supports visit triage."
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <CheckOptions
              id={`${id}-visitType`}
              label="Visit"
              value={value.visitType}
              options={["New", "Follow-up"]}
              onChange={(visitType) =>
                onChange({ visitType: visitType as DiabetesIntake["visitType"] })
              }
            />
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={`${id}-referredBy`}>Referred by</Label>
              <Input
                id={`${id}-referredBy`}
                value={value.referredBy}
                placeholder="Referring doctor or facility"
                onChange={(event) =>
                  onChange({ referredBy: event.currentTarget.value })
                }
              />
            </div>
            <TextField
              id={`${id}-diagnosisYear`}
              label="Year of diagnosis"
              value={value.diagnosisYear}
              placeholder="e.g. 2018"
              inputMode="numeric"
              onChange={(diagnosisYear) => onChange({ diagnosisYear })}
            />
            <TextField
              id={`${id}-durationYears`}
              label="Duration (years)"
              value={value.durationYears}
              placeholder="e.g. 8"
              inputMode="decimal"
              onChange={(durationYears) => onChange({ durationYears })}
            />
            <CheckOptions
              id={`${id}-diagnosedAs`}
              label="Previously diagnosed as"
              value={value.diagnosedAs}
              options={["T1DM", "T2DM", "Other", "Uncertain"]}
              onChange={(diagnosedAs) =>
                onChange({
                  diagnosedAs: diagnosedAs as DiabetesIntake["diagnosedAs"],
                })
              }
            />
            <CheckOptions
              id={`${id}-familyHistory`}
              label="Family history of diabetes"
              value={value.familyHistory}
              options={["Yes", "No", "Unknown"]}
              onChange={(familyHistory) =>
                onChange({
                  familyHistory:
                    familyHistory as DiabetesIntake["familyHistory"],
                })
              }
            />
            <CheckOptions
              id={`${id}-prevHosp`}
              label="Previous hospitalisation for diabetes"
              value={value.previousHospitalisation}
              options={["Yes", "No", "Unknown"]}
              onChange={(previousHospitalisation) =>
                onChange({
                  previousHospitalisation:
                    previousHospitalisation as DiabetesIntake["previousHospitalisation"],
                })
              }
            />
            <CheckOptions
              id={`${id}-dkaHhs`}
              label="History of DKA/HHS"
              value={value.historyDkaHhs}
              options={["Yes", "No", "Unknown"]}
              onChange={(historyDkaHhs) =>
                onChange({
                  historyDkaHhs:
                    historyDkaHhs as DiabetesIntake["historyDkaHhs"],
                })
              }
            />
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">
              Primary reason for today&apos;s consultation
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {diabetesPrimaryReasonOptions.map((option) => (
                <MultiCheckRow
                  key={option.value}
                  id={`${id}-reason-${option.value}`}
                  label={option.label}
                  checked={value.primaryReasons.includes(option.value)}
                  onCheckedChange={() =>
                    onChange({
                      primaryReasons: toggleInList(
                        value.primaryReasons,
                        option.value
                      ),
                    })
                  }
                />
              ))}
            </div>
            {value.primaryReasons.includes("other") && (
              <TextField
                id={`${id}-reasonOther`}
                label="Other reason"
                value={value.primaryReasonOther}
                placeholder="Describe the reason"
                onChange={(primaryReasonOther) =>
                  onChange({ primaryReasonOther })
                }
              />
            )}
          </div>
        </section>

        <Separator />

        {/* 03 Vitals and anthropometry extras */}
        <section className="grid gap-4">
          <SectionHeading
            step="03"
            title="Vitals and anthropometry"
            hint="Weight and BP stay on the visit. BMI auto-calculates from visit weight and height below."
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              id={`${id}-heightCm`}
              label="Height (cm)"
              value={value.heightCm}
              placeholder="e.g. 165"
              inputMode="decimal"
              onChange={(heightCm) => onChange({ heightCm })}
            />
            <TextField
              id={`${id}-prevWeight`}
              label="Previous weight (kg)"
              value={value.previousWeightKg}
              placeholder="e.g. 72"
              inputMode="decimal"
              onChange={(previousWeightKg) => onChange({ previousWeightKg })}
            />
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-bmi`}>BMI (kg/m²)</Label>
              <Input
                id={`${id}-bmi`}
                value={bmi}
                placeholder="Auto"
                disabled
                readOnly
              />
            </div>
            <TextField
              id={`${id}-waistCm`}
              label="Waist circumference (cm)"
              value={value.waistCm}
              placeholder="e.g. 96"
              inputMode="decimal"
              onChange={(waistCm) => onChange({ waistCm })}
            />
            <TextField
              id={`${id}-pulseBpm`}
              label="Pulse (bpm)"
              value={value.pulseBpm}
              placeholder="e.g. 82"
              inputMode="numeric"
              onChange={(pulseBpm) => onChange({ pulseBpm })}
            />
            <TextField
              id={`${id}-capGlucose`}
              label="Capillary glucose (mg/dL)"
              value={value.capillaryGlucose}
              placeholder="e.g. 184"
              inputMode="numeric"
              onChange={(capillaryGlucose) => onChange({ capillaryGlucose })}
            />
            <CheckOptions
              id={`${id}-glucoseTiming`}
              label="Glucose timing"
              value={value.glucoseTiming}
              options={["Fasting", "Random", "Postprandial"]}
              onChange={(glucoseTiming) =>
                onChange({
                  glucoseTiming:
                    glucoseTiming as DiabetesIntake["glucoseTiming"],
                })
              }
            />
          </div>
        </section>

        <Separator />

        {/* 04 Current symptoms */}
        <section className="grid gap-4">
          <SectionHeading step="04" title="Current symptoms" />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {symptomFields.map((field) => (
              <MultiCheckRow
                key={field.key}
                id={`${id}-${field.key}`}
                label={field.label}
                checked={value[field.key]}
                onCheckedChange={(checked) => updateSymptom(field.key, checked)}
              />
            ))}
          </div>
          <TextField
            id={`${id}-otherSymptoms`}
            label="Other symptoms"
            value={value.otherSymptoms}
            placeholder="Any other symptom"
            onChange={(otherSymptoms) => onChange({ otherSymptoms })}
          />
        </section>

        <Separator />

        {/* 05 Medication extras */}
        <section className="grid gap-4">
          <SectionHeading
            step="05"
            title="Medication extras"
            hint="Enter the drug table on the visit (Medicines). Capture insulin, adherence and allergies here."
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <CheckOptions
              id={`${id}-onInsulin`}
              label="Insulin"
              value={value.onInsulin}
              options={["Yes", "No"]}
              onChange={(onInsulin) =>
                onChange({
                  onInsulin: onInsulin as DiabetesIntake["onInsulin"],
                })
              }
            />
            <TextField
              id={`${id}-insulinType`}
              label="Insulin type"
              value={value.insulinType}
              placeholder="e.g. Glargine"
              onChange={(insulinType) => onChange({ insulinType })}
            />
            <TextField
              id={`${id}-insulinUnits`}
              label="Insulin units"
              value={value.insulinUnits}
              placeholder="e.g. 14"
              onChange={(insulinUnits) => onChange({ insulinUnits })}
            />
            <TextField
              id={`${id}-insulinTiming`}
              label="Insulin timing"
              value={value.insulinTiming}
              placeholder="e.g. Bedtime"
              onChange={(insulinTiming) => onChange({ insulinTiming })}
            />
            <CheckOptions
              id={`${id}-adherence`}
              label="Medication adherence"
              value={value.adherence}
              options={["Regular", "Irregular", "Stopped"]}
              onChange={(adherence) =>
                onChange({
                  adherence: adherence as DiabetesIntake["adherence"],
                })
              }
            />
            <TextField
              id={`${id}-missedDoses`}
              label="Missed doses in previous 7 days"
              value={value.missedDoses7d}
              placeholder="e.g. 2"
              inputMode="numeric"
              onChange={(missedDoses7d) => onChange({ missedDoses7d })}
            />
            <TextField
              id={`${id}-allergies`}
              label="Drug allergies"
              value={value.drugAllergies}
              placeholder="None known, if applicable"
              onChange={(drugAllergies) => onChange({ drugAllergies })}
            />
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={`${id}-sideEffects`}>
                Medication side effects
              </Label>
              <Input
                id={`${id}-sideEffects`}
                value={value.medicationSideEffects}
                placeholder="Describe side effects"
                onChange={(event) =>
                  onChange({ medicationSideEffects: event.currentTarget.value })
                }
              />
            </div>
            <CheckOptions
              id={`${id}-prevRx`}
              label="Previous prescription available"
              value={value.previousPrescriptionAvailable}
              options={["Yes", "No"]}
              onChange={(previousPrescriptionAvailable) =>
                onChange({
                  previousPrescriptionAvailable:
                    previousPrescriptionAvailable as DiabetesIntake["previousPrescriptionAvailable"],
                })
              }
            />
          </div>
        </section>

        <Separator />

        {/* 06 Glycaemic assessment */}
        <section className="grid gap-4">
          <SectionHeading step="06" title="Glycaemic assessment" />
          <div className="grid gap-3 sm:grid-cols-3">
            <CheckOptions
              id={`${id}-homeMonitoring`}
              label="Home glucose monitoring"
              value={value.homeMonitoring}
              options={["Regular", "Occasional", "Never"]}
              onChange={(homeMonitoring) =>
                onChange({
                  homeMonitoring:
                    homeMonitoring as DiabetesIntake["homeMonitoring"],
                })
              }
            />
            <TextField
              id={`${id}-recentFasting`}
              label="Recent fasting glucose (mg/dL)"
              value={value.recentFasting}
              placeholder="e.g. 142"
              inputMode="numeric"
              onChange={(recentFasting) => onChange({ recentFasting })}
            />
            <TextField
              id={`${id}-recentPp`}
              label="Recent PP glucose (mg/dL)"
              value={value.recentPp}
              placeholder="e.g. 210"
              inputMode="numeric"
              onChange={(recentPp) => onChange({ recentPp })}
            />
            <CheckOptions
              id={`${id}-hypo30d`}
              label="Hypoglycaemia in previous 30 days"
              value={value.hypo30d}
              options={["Yes", "No", "Uncertain"]}
              onChange={(hypo30d) =>
                onChange({ hypo30d: hypo30d as DiabetesIntake["hypo30d"] })
              }
            />
            <TextField
              id={`${id}-hypoEpisodes`}
              label="Number of episodes"
              value={value.hypoEpisodes}
              placeholder="e.g. 3"
              inputMode="numeric"
              onChange={(hypoEpisodes) => onChange({ hypoEpisodes })}
            />
            <CheckOptions
              id={`${id}-noctHypo`}
              label="Nocturnal hypoglycaemia"
              value={value.nocturnalHypo}
              options={["Yes", "No", "Unknown"]}
              onChange={(nocturnalHypo) =>
                onChange({
                  nocturnalHypo:
                    nocturnalHypo as DiabetesIntake["nocturnalHypo"],
                })
              }
            />
            <CheckOptions
              id={`${id}-hypoAssist`}
              label="Required another person's assistance"
              value={value.hypoRequiredAssistance}
              options={["Yes", "No", "Unknown"]}
              onChange={(hypoRequiredAssistance) =>
                onChange({
                  hypoRequiredAssistance:
                    hypoRequiredAssistance as DiabetesIntake["hypoRequiredAssistance"],
                })
              }
            />
            <CheckOptions
              id={`${id}-hypoUnaware`}
              label="Difficulty recognising hypoglycaemia"
              value={value.hypoUnawareness}
              options={["Yes", "No", "Unknown"]}
              onChange={(hypoUnawareness) =>
                onChange({
                  hypoUnawareness:
                    hypoUnawareness as DiabetesIntake["hypoUnawareness"],
                })
              }
            />
          </div>
        </section>

        <Separator />

        {/* 07 Associated medical conditions */}
        <section className="grid gap-4">
          <SectionHeading step="07" title="Associated medical conditions" />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {diabetesConditionOptions.map((option) => (
              <MultiCheckRow
                key={option.value}
                id={`${id}-cond-${option.value}`}
                label={option.label}
                checked={value.conditions.includes(option.value)}
                onCheckedChange={() =>
                  onChange({
                    conditions: toggleInList(value.conditions, option.value),
                  })
                }
              />
            ))}
          </div>
          {value.conditions.includes("other") && (
            <TextField
              id={`${id}-otherCondition`}
              label="Other condition"
              value={value.otherCondition}
              placeholder="Describe the condition"
              onChange={(otherCondition) => onChange({ otherCondition })}
            />
          )}
          <TextField
            id={`${id}-pregnancyNote`}
            label="Pregnancy / planning pregnancy, if applicable"
            value={value.pregnancyNote}
            placeholder="Leave blank if not applicable"
            onChange={(pregnancyNote) => onChange({ pregnancyNote })}
          />
        </section>

        <Separator />

        {/* 08 note — labs stay on visit */}
        <section className="grid gap-2">
          <SectionHeading
            step="08"
            title="Latest laboratory investigations"
            hint="Enter results in Lab reports on the visit (HbA1c, fasting/PP glucose, creatinine, eGFR, urine ACR, lipids, CBC, B12, TSH). Use NA if unavailable."
          />
        </section>

        <Separator />

        {/* 09 Complication surveillance */}
        <section className="grid gap-4">
          <SectionHeading
            step="09"
            title="Diabetes complication surveillance"
            hint="Mark Present, Absent or Unknown / not screened."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {complicationFields.map((field) => (
              <CheckOptions
                key={field.key}
                id={`${id}-${field.key}`}
                label={field.label}
                value={value[field.key]}
                options={["Present", "Absent", "Unknown"]}
                onChange={(next) =>
                  onChange({
                    [field.key]: next,
                  } as Partial<DiabetesIntake>)
                }
              />
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              id={`${id}-lastRetinal`}
              label="Last retinal examination"
              value={value.lastRetinalExam}
              placeholder="Date or NA"
              onChange={(lastRetinalExam) => onChange({ lastRetinalExam })}
            />
            <TextField
              id={`${id}-lastFoot`}
              label="Last comprehensive foot examination"
              value={value.lastFootExam}
              placeholder="Date or NA"
              onChange={(lastFootExam) => onChange({ lastFootExam })}
            />
            <TextField
              id={`${id}-lastAcr`}
              label="Last urine ACR"
              value={value.lastUrineAcr}
              placeholder="Date or NA"
              onChange={(lastUrineAcr) => onChange({ lastUrineAcr })}
            />
          </div>
        </section>

        <Separator />

        {/* 10 Lifestyle */}
        <section className="grid gap-4">
          <SectionHeading step="10" title="Lifestyle and behavioural assessment" />
          <div className="grid gap-3 sm:grid-cols-3">
            <CheckOptions
              id={`${id}-diet`}
              label="Diet"
              value={value.diet}
              options={["Vegetarian", "Non-vegetarian"]}
              onChange={(diet) =>
                onChange({ diet: diet as DiabetesIntake["diet"] })
              }
            />
            <CheckOptions
              id={`${id}-staple`}
              label="Staple food"
              value={value.staple}
              options={["Rice", "Roti", "Both"]}
              onChange={(staple) =>
                onChange({ staple: staple as DiabetesIntake["staple"] })
              }
            />
            <TextField
              id={`${id}-riceQty`}
              label="Rice/roti quantity per meal"
              value={value.riceRotiQty}
              placeholder="e.g. 2 rotis"
              onChange={(riceRotiQty) => onChange({ riceRotiQty })}
            />
            <TextField
              id={`${id}-sweetDrinks`}
              label="Sweetened tea/cold drinks per day"
              value={value.sweetenedDrinksPerDay}
              placeholder="e.g. 1"
              inputMode="numeric"
              onChange={(sweetenedDrinksPerDay) =>
                onChange({ sweetenedDrinksPerDay })
              }
            />
            <CheckOptions
              id={`${id}-sweets`}
              label="Sweets/biscuits/snacks"
              value={value.sweetsFrequency}
              options={["Daily", "Occasional", "Never"]}
              onChange={(sweetsFrequency) =>
                onChange({
                  sweetsFrequency:
                    sweetsFrequency as DiabetesIntake["sweetsFrequency"],
                })
              }
            />
            <TextField
              id={`${id}-activity`}
              label="Physical activity (minutes/day)"
              value={value.activityMinPerDay}
              placeholder="e.g. 30"
              inputMode="numeric"
              onChange={(activityMinPerDay) => onChange({ activityMinPerDay })}
            />
            <TextField
              id={`${id}-sleep`}
              label="Sleep duration (hours)"
              value={value.sleepHours}
              placeholder="e.g. 7"
              inputMode="decimal"
              onChange={(sleepHours) => onChange({ sleepHours })}
            />
            <CheckOptions
              id={`${id}-snoring`}
              label="Snoring/daytime sleepiness"
              value={value.snoring}
              options={["Yes", "No"]}
              onChange={(snoring) =>
                onChange({ snoring: snoring as DiabetesIntake["snoring"] })
              }
            />
            <CheckOptions
              id={`${id}-tobacco`}
              label="Tobacco"
              value={value.tobacco}
              options={["Never", "Current", "Former"]}
              onChange={(tobacco) =>
                onChange({ tobacco: tobacco as DiabetesIntake["tobacco"] })
              }
            />
            <CheckOptions
              id={`${id}-alcohol`}
              label="Alcohol"
              value={value.alcohol}
              options={["Never", "Occasional", "Regular"]}
              onChange={(alcohol) =>
                onChange({ alcohol: alcohol as DiabetesIntake["alcohol"] })
              }
            />
            <CheckOptions
              id={`${id}-distress`}
              label="Diabetes-related distress"
              value={value.distress}
              options={["Yes", "No"]}
              onChange={(distress) =>
                onChange({ distress: distress as DiabetesIntake["distress"] })
              }
            />
            <CheckOptions
              id={`${id}-afford`}
              label="Difficulty affording medications"
              value={value.difficultyAffording}
              options={["Yes", "No"]}
              onChange={(difficultyAffording) =>
                onChange({
                  difficultyAffording:
                    difficultyAffording as DiabetesIntake["difficultyAffording"],
                })
              }
            />
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">
              Main barrier to diabetes control
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {diabetesBarrierOptions.map((option) => (
                <MultiCheckRow
                  key={option.value}
                  id={`${id}-barrier-${option.value}`}
                  label={option.label}
                  checked={value.barriers.includes(option.value)}
                  onCheckedChange={() =>
                    onChange({
                      barriers: toggleInList(value.barriers, option.value),
                    })
                  }
                />
              ))}
            </div>
            {value.barriers.includes("other") && (
              <TextField
                id={`${id}-barrierOther`}
                label="Other barrier"
                value={value.barrierOther}
                placeholder="Describe the barrier"
                onChange={(barrierOther) => onChange({ barrierOther })}
              />
            )}
          </div>
        </section>

        <Separator />

        {/* 11 Preventive care */}
        <section className="grid gap-4">
          <SectionHeading step="11" title="Preventive care" />
          <div className="grid gap-3 sm:grid-cols-2">
            <CheckOptions
              id={`${id}-edu`}
              label="Previous diabetes education"
              value={value.diabetesEducation}
              options={["Yes", "No"]}
              onChange={(diabetesEducation) =>
                onChange({
                  diabetesEducation:
                    diabetesEducation as DiabetesIntake["diabetesEducation"],
                })
              }
            />
            <CheckOptions
              id={`${id}-vacc`}
              label="Vaccination status"
              value={value.vaccinationStatus}
              options={["Reviewed", "Unknown"]}
              onChange={(vaccinationStatus) =>
                onChange({
                  vaccinationStatus:
                    vaccinationStatus as DiabetesIntake["vaccinationStatus"],
                })
              }
            />
            <TextField
              id={`${id}-dental`}
              label="Last dental examination"
              value={value.lastDentalExam}
              placeholder="Date or NA"
              onChange={(lastDentalExam) => onChange({ lastDentalExam })}
            />
            <CheckOptions
              id={`${id}-nutrition`}
              label="Previous nutritional counselling"
              value={value.nutritionalCounselling}
              options={["Yes", "No"]}
              onChange={(nutritionalCounselling) =>
                onChange({
                  nutritionalCounselling:
                    nutritionalCounselling as DiabetesIntake["nutritionalCounselling"],
                })
              }
            />
          </div>
        </section>

        <Separator />

        {/* 12 Primary goal */}
        <section className="grid gap-4">
          <SectionHeading
            step="12"
            title="Patient's primary goal"
            hint="आज आप डॉक्टर साहब से अपनी किस समस्या का समाधान सबसे पहले चाहते हैं?"
          />
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-primaryGoal`}>
              What is the one problem you want the doctor to solve today?
            </Label>
            <Textarea
              id={`${id}-primaryGoal`}
              value={value.primaryGoal}
              placeholder="Patient's own words"
              onChange={(event) =>
                onChange({ primaryGoal: event.currentTarget.value })
              }
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              id={`${id}-completedBy`}
              label="Intake completed by"
              value={value.intakeCompletedBy}
              placeholder="e.g. Rajat Mishra"
              onChange={(intakeCompletedBy) => onChange({ intakeCompletedBy })}
            />
            <TextField
              id={`${id}-completionTime`}
              label="Completion time"
              value={value.completionTime}
              placeholder="e.g. 10:30 AM"
              onChange={(completionTime) => onChange({ completionTime })}
            />
          </div>
        </section>
      </CardContent>
    </Card>
  )
}
