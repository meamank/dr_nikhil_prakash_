export type T2dmAssessment = {
  symptomsDuration: string
  polyuria: boolean
  polydipsia: boolean
  polyphagia: boolean
  unexplainedWeightLoss: boolean
  blurredVision: boolean
  fatigueOrLethargy: boolean
  age35OrOlder: boolean
  overweightOrObese: boolean
  highRiskEthnicity: boolean
  firstDegreeRelative: boolean
  historyOfCvd: boolean
  hypertension: boolean
  historyOfGdm: boolean
  pcos: boolean
  physicalInactivity: boolean
  fruityBreathOdor: boolean
  kussmaulRespirations: boolean
  intractableNauseaVomiting: boolean
  alteredMentalStatus: boolean
  neuropathicSymptoms: boolean
  footComplications: boolean
  visionChangesOrFloaters: boolean
  exertionalChestPainOrSob: boolean
}

export const emptyT2dmAssessment = (): T2dmAssessment => ({
  symptomsDuration: "",
  polyuria: false,
  polydipsia: false,
  polyphagia: false,
  unexplainedWeightLoss: false,
  blurredVision: false,
  fatigueOrLethargy: false,
  age35OrOlder: false,
  overweightOrObese: false,
  highRiskEthnicity: false,
  firstDegreeRelative: false,
  historyOfCvd: false,
  hypertension: false,
  historyOfGdm: false,
  pcos: false,
  physicalInactivity: false,
  fruityBreathOdor: false,
  kussmaulRespirations: false,
  intractableNauseaVomiting: false,
  alteredMentalStatus: false,
  neuropathicSymptoms: false,
  footComplications: false,
  visionChangesOrFloaters: false,
  exertionalChestPainOrSob: false,
})

export type IbsAssessment = {
  romePainWeekly: boolean
  romeDefecationRelated: boolean
  romeStoolChange: boolean
  romeDurationSixMonths: boolean
  redFlagWeightLoss: boolean
  redFlagBleeding: boolean
  redFlagIronDeficiencyAnemia: boolean
  redFlagFever: boolean
  redFlagNocturnalSymptoms: boolean
  redFlagOnsetAfter50: boolean
  redFlagFamilyHistory: boolean
  bristolStoolType: "" | "1" | "2" | "3" | "4" | "5" | "6" | "7"
  subtype: "" | "IBS-C" | "IBS-D" | "IBS-M" | "IBS-U"
  painSeverity: number
  painFrequency: number
  bloating: number
  bowelDissatisfaction: number
  lifeInterference: number
  missedWork: boolean
  avoidsTravelOrSocial: boolean
  toiletAnxiety: boolean
  dominatesDailyThinking: boolean
  anxietySymptoms: boolean
  lowMoodOrDepression: boolean
}

export const emptyIbsAssessment = (): IbsAssessment => ({
  romePainWeekly: false,
  romeDefecationRelated: false,
  romeStoolChange: false,
  romeDurationSixMonths: false,
  redFlagWeightLoss: false,
  redFlagBleeding: false,
  redFlagIronDeficiencyAnemia: false,
  redFlagFever: false,
  redFlagNocturnalSymptoms: false,
  redFlagOnsetAfter50: false,
  redFlagFamilyHistory: false,
  bristolStoolType: "",
  subtype: "",
  painSeverity: 0,
  painFrequency: 0,
  bloating: 0,
  bowelDissatisfaction: 0,
  lifeInterference: 0,
  missedWork: false,
  avoidsTravelOrSocial: false,
  toiletAnxiety: false,
  dominatesDailyThinking: false,
  anxietySymptoms: false,
  lowMoodOrDepression: false,
})

export type TriStateYesNo = "" | "Yes" | "No"
export type TriStateYesNoUnknown = "" | "Yes" | "No" | "Unknown"
export type ComplicationStatus = "" | "Present" | "Absent" | "Unknown"

// Diabetes & Metabolic Clinic pre-consultation patient assessment (v1.0).
// Sections 01 (patient profile), 05 drug table and 08 lab table are intentionally
// excluded: the visit already captures demographics, prescribed medicines and lab
// reports. This assessment holds the diabetes-specific intake fields.
export type DiabetesIntake = {
  // 02 Diabetes history
  visitType: "" | "New" | "Follow-up"
  referredBy: string
  diagnosisYear: string
  durationYears: string
  diagnosedAs: "" | "T1DM" | "T2DM" | "Other" | "Uncertain"
  familyHistory: TriStateYesNoUnknown
  previousHospitalisation: TriStateYesNoUnknown
  historyDkaHhs: TriStateYesNoUnknown
  primaryReasons: string[]
  primaryReasonOther: string
  // 03 Vitals and anthropometry (BP/weight stay on the visit; extras live here)
  heightCm: string
  previousWeightKg: string
  waistCm: string
  pulseBpm: string
  capillaryGlucose: string
  glucoseTiming: "" | "Fasting" | "Random" | "Postprandial"
  // 04 Current symptoms
  symPolyuria: boolean
  symPolydipsia: boolean
  symIncreasedAppetite: boolean
  symWeightLoss: boolean
  symFatigue: boolean
  symBlurredVision: boolean
  symTinglingNumbnessFeet: boolean
  symBurningFeet: boolean
  symRecurrentInfections: boolean
  symErectileDysfunction: boolean
  symChestPain: boolean
  symExertionalBreathlessness: boolean
  symPedalOedema: boolean
  symFootWound: boolean
  symNoActiveSymptoms: boolean
  otherSymptoms: string
  // 05 Medication extras (drug table stays on the visit)
  onInsulin: TriStateYesNo
  insulinType: string
  insulinUnits: string
  insulinTiming: string
  adherence: "" | "Regular" | "Irregular" | "Stopped"
  missedDoses7d: string
  drugAllergies: string
  medicationSideEffects: string
  previousPrescriptionAvailable: TriStateYesNo
  // 06 Glycaemic assessment
  homeMonitoring: "" | "Regular" | "Occasional" | "Never"
  recentFasting: string
  recentPp: string
  hypo30d: "" | "Yes" | "No" | "Uncertain"
  hypoEpisodes: string
  nocturnalHypo: TriStateYesNoUnknown
  hypoRequiredAssistance: TriStateYesNoUnknown
  hypoUnawareness: TriStateYesNoUnknown
  // 07 Associated medical conditions
  conditions: string[]
  otherCondition: string
  pregnancyNote: string
  // 09 Diabetes complication surveillance
  compRetinopathy: ComplicationStatus
  compNephropathy: ComplicationStatus
  compPeripheralNeuropathy: ComplicationStatus
  compAutonomicNeuropathy: ComplicationStatus
  compCad: ComplicationStatus
  compHeartFailure: ComplicationStatus
  compPad: ComplicationStatus
  compFootDisease: ComplicationStatus
  lastRetinalExam: string
  lastFootExam: string
  lastUrineAcr: string
  // 10 Lifestyle and behavioural assessment
  diet: "" | "Vegetarian" | "Non-vegetarian"
  staple: "" | "Rice" | "Roti" | "Both"
  riceRotiQty: string
  sweetenedDrinksPerDay: string
  sweetsFrequency: "" | "Daily" | "Occasional" | "Never"
  activityMinPerDay: string
  sleepHours: string
  snoring: TriStateYesNo
  tobacco: "" | "Never" | "Current" | "Former"
  alcohol: "" | "Never" | "Occasional" | "Regular"
  distress: TriStateYesNo
  difficultyAffording: TriStateYesNo
  barriers: string[]
  barrierOther: string
  // 11 Preventive care
  diabetesEducation: TriStateYesNo
  vaccinationStatus: "" | "Reviewed" | "Unknown"
  lastDentalExam: string
  nutritionalCounselling: TriStateYesNo
  // 12 Patient's primary goal
  primaryGoal: string
  intakeCompletedBy: string
  completionTime: string
}

export const emptyDiabetesIntake = (): DiabetesIntake => ({
  visitType: "",
  referredBy: "",
  diagnosisYear: "",
  durationYears: "",
  diagnosedAs: "",
  familyHistory: "",
  previousHospitalisation: "",
  historyDkaHhs: "",
  primaryReasons: [],
  primaryReasonOther: "",
  heightCm: "",
  previousWeightKg: "",
  waistCm: "",
  pulseBpm: "",
  capillaryGlucose: "",
  glucoseTiming: "",
  symPolyuria: false,
  symPolydipsia: false,
  symIncreasedAppetite: false,
  symWeightLoss: false,
  symFatigue: false,
  symBlurredVision: false,
  symTinglingNumbnessFeet: false,
  symBurningFeet: false,
  symRecurrentInfections: false,
  symErectileDysfunction: false,
  symChestPain: false,
  symExertionalBreathlessness: false,
  symPedalOedema: false,
  symFootWound: false,
  symNoActiveSymptoms: false,
  otherSymptoms: "",
  onInsulin: "",
  insulinType: "",
  insulinUnits: "",
  insulinTiming: "",
  adherence: "",
  missedDoses7d: "",
  drugAllergies: "",
  medicationSideEffects: "",
  previousPrescriptionAvailable: "",
  homeMonitoring: "",
  recentFasting: "",
  recentPp: "",
  hypo30d: "",
  hypoEpisodes: "",
  nocturnalHypo: "",
  hypoRequiredAssistance: "",
  hypoUnawareness: "",
  conditions: [],
  otherCondition: "",
  pregnancyNote: "",
  compRetinopathy: "",
  compNephropathy: "",
  compPeripheralNeuropathy: "",
  compAutonomicNeuropathy: "",
  compCad: "",
  compHeartFailure: "",
  compPad: "",
  compFootDisease: "",
  lastRetinalExam: "",
  lastFootExam: "",
  lastUrineAcr: "",
  diet: "",
  staple: "",
  riceRotiQty: "",
  sweetenedDrinksPerDay: "",
  sweetsFrequency: "",
  activityMinPerDay: "",
  sleepHours: "",
  snoring: "",
  tobacco: "",
  alcohol: "",
  distress: "",
  difficultyAffording: "",
  barriers: [],
  barrierOther: "",
  diabetesEducation: "",
  vaccinationStatus: "",
  lastDentalExam: "",
  nutritionalCounselling: "",
  primaryGoal: "",
  intakeCompletedBy: "",
  completionTime: "",
})

// Shared labels used by the intake form, visit summary and overview print.
export const diabetesPrimaryReasonOptions = [
  { value: "newly_diagnosed", label: "Newly diagnosed diabetes" },
  { value: "uncontrolled", label: "Uncontrolled blood glucose" },
  { value: "routine_followup", label: "Routine follow-up" },
  { value: "suspected_complications", label: "Suspected complications" },
  { value: "weight_management", label: "Weight management" },
  { value: "medication_problems", label: "Medication-related problems" },
  { value: "other", label: "Other" },
] as const

export const diabetesConditionOptions = [
  { value: "hypertension", label: "Hypertension" },
  { value: "dyslipidaemia", label: "Dyslipidaemia" },
  { value: "cad_mi", label: "Coronary artery disease/MI" },
  { value: "angioplasty_cabg", label: "Previous angioplasty/CABG" },
  { value: "stroke_tia", label: "Stroke/TIA" },
  { value: "heart_failure", label: "Heart failure" },
  { value: "ckd", label: "Chronic kidney disease" },
  { value: "fatty_liver", label: "Fatty liver disease" },
  { value: "thyroid", label: "Thyroid disorder" },
  { value: "pad", label: "Peripheral arterial disease" },
  { value: "obesity", label: "Obesity" },
  { value: "foot_ulcer_amputation", label: "Previous foot ulcer/amputation" },
  { value: "other", label: "Other" },
] as const

export const diabetesBarrierOptions = [
  { value: "lack_understanding", label: "Lack of understanding" },
  { value: "dietary_habits", label: "Dietary habits" },
  { value: "medication_cost", label: "Medication cost" },
  { value: "forgetfulness", label: "Forgetfulness" },
  { value: "fear_insulin", label: "Fear of insulin/injections" },
  { value: "fear_hypo", label: "Fear of hypoglycaemia" },
  { value: "lack_activity", label: "Lack of physical activity" },
  { value: "other", label: "Other" },
] as const
