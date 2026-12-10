import { Link } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  FlaskConical,
  Pill,
  Stethoscope,
  Weight,
} from "lucide-react"
import { formatClinicalText } from "@repo/shared"
import { portalVisitQueryOptions } from "../portal-queries"
import {
  formatVisitDate,
  medicineFrequencyLabel,
} from "../portal-format"
import {
  PatientCard,
  PatientEmptyState,
  PatientError,
  PatientLoader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

function ListBlock({
  icon,
  title,
  items,
}: {
  icon: ReactNode
  title: string
  items: string[]
}) {
  if (items.length === 0) return null
  return (
    <PatientCard>
      <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
        {icon}
        {title}
      </div>
      <ul className="mt-2.5 grid gap-1.5">
        {items.map((item, index) => (
          <li
            key={`${item}-${index}`}
            className="flex gap-2 text-[12.5px] leading-5 font-medium text-patient-navy/75"
          >
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-patient-blue/40" />
            <span>{formatClinicalText(item)}</span>
          </li>
        ))}
      </ul>
    </PatientCard>
  )
}

export function PatientVisitDetail({ visitId }: { visitId: string }) {
  const visitQuery = useQuery(portalVisitQueryOptions(visitId))

  if (visitQuery.isLoading) return <PatientLoader rows={3} />
  if (visitQuery.error) {
    return (
      <PatientScreen>
        <Link
          to="/patient/visits"
          className="mb-4 inline-flex items-center gap-1.5 text-[12px] font-bold text-patient-blue"
        >
          <ArrowLeft className="size-4" />
          Visit records
        </Link>
        <PatientError
          message={
            visitQuery.error instanceof Error
              ? visitQuery.error.message
              : "We couldn’t load this visit."
          }
        />
      </PatientScreen>
    )
  }

  const visit = visitQuery.data
  if (!visit) return null

  const details = visit.details
  const diagnosis = details.diagnosis ?? []
  const complaints = details.chiefComplaint ?? []
  const history = details.previousMedicalHistory ?? []
  const medicines = details.medicinesPrescribed ?? []
  const reports = details.labReports ?? []

  return (
    <PatientScreen className="pt-5 lg:max-w-[900px]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link
          to="/patient/visits"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-bold text-patient-navy shadow-[0_6px_18px_rgba(10,26,75,0.06)]"
        >
          <ArrowLeft className="size-4" />
          Visits
        </Link>
        <PatientPill tone="track">{formatVisitDate(visit.visitDate)}</PatientPill>
      </div>

      <section className="relative overflow-hidden rounded-[28px] bg-patient-blue p-5 text-white shadow-[0_18px_36px_rgba(8,67,197,0.22)]">
        <div className="pointer-events-none absolute -top-16 -right-12 size-48 rounded-full bg-white/[0.06]" />
        <p className="text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
          Diagnosis
        </p>
        <h1 className="mt-2 text-[26px] leading-8 font-extrabold tracking-[-0.8px]">
          {diagnosis.length > 0
            ? diagnosis.map(formatClinicalText).join(", ")
            : "General consultation"}
        </h1>
        <p className="mt-2 text-[11px] font-semibold text-white/65">
          Dr (Maj) Nikhil Prakash · Fardo Gola
        </p>
      </section>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          {
            icon: <Activity className="size-4" />,
            label: "Blood pressure",
            value: details.bloodPressure || "—",
          },
          {
            icon: <Weight className="size-4" />,
            label: "Weight",
            value: details.weight ? `${details.weight} kg` : "—",
          },
          {
            icon: <Stethoscope className="size-4" />,
            label: "Chest / heart",
            value: details.chestHeartSound || "—",
          },
        ].map((tile) => (
          <div
            key={tile.label}
            className="rounded-[20px] bg-white p-3 shadow-[0_6px_18px_rgba(10,26,75,0.04)]"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-patient-track text-patient-navy/60">
              {tile.icon}
            </span>
            <p className="mt-2 text-[9px] font-bold tracking-[0.1em] text-patient-navy/35 uppercase">
              {tile.label}
            </p>
            <p className="mt-0.5 text-[12.5px] font-extrabold">{tile.value}</p>
          </div>
        ))}
      </div>

      <PatientSection title="Your record">
        {complaints.length === 0 &&
        history.length === 0 &&
        !details.remarks &&
        medicines.length === 0 &&
        reports.length === 0 ? (
          <PatientEmptyState
            icon={<ClipboardList className="size-5" />}
            title="No notes for this visit"
            description="Clinical notes were not recorded for this visit."
          />
        ) : (
          <div className="grid gap-2.5">
            <ListBlock
              icon={<ClipboardList className="size-3.5" />}
              title="What you reported"
              items={complaints}
            />
            <ListBlock
              icon={<ClipboardList className="size-3.5" />}
              title="Medical history"
              items={history}
            />

            {details.remarks && (
              <PatientCard>
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                  <Stethoscope className="size-3.5" />
                  Doctor’s notes
                </div>
                <p className="mt-2 text-[12.5px] leading-5 font-medium text-patient-navy/75">
                  {details.remarks}
                </p>
              </PatientCard>
            )}

            {medicines.length > 0 && (
              <PatientCard>
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                  <Pill className="size-3.5" />
                  Prescribed medicines
                </div>
                <ul className="mt-2.5 grid gap-2">
                  {medicines.map((medicine, index) => (
                    <li
                      key={`${medicine.name}-${index}`}
                      className="flex items-start gap-2.5 rounded-[16px] bg-patient-track/45 p-2.5"
                    >
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-patient-mint">
                        <Pill className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold">
                          {medicine.name}
                        </p>
                        <p className="text-[10.5px] font-medium text-patient-navy/55">
                          {medicineFrequencyLabel(medicine.frequency)}
                          {medicine.duration ? ` · ${medicine.duration}` : ""}
                        </p>
                        {medicine.notes && (
                          <p className="mt-0.5 text-[10.5px] font-medium text-patient-navy/55">
                            {medicine.notes}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </PatientCard>
            )}

            {reports.length > 0 && (
              <PatientCard>
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                  <FlaskConical className="size-3.5" />
                  Tests
                </div>
                <ul className="mt-2.5 grid gap-2">
                  {reports.map((report, index) => (
                    <li
                      key={`${report.test}-${index}`}
                      className="flex items-start justify-between gap-3 border-b border-patient-track pb-2 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold">{report.test}</p>
                        <p className="text-[10.5px] font-medium text-patient-navy/55">
                          {report.reportDate
                            ? formatVisitDate(report.reportDate)
                            : "Date not recorded"}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-[11px] font-semibold text-patient-navy/65">
                        {report.result || "—"}
                      </p>
                    </li>
                  ))}
                </ul>
              </PatientCard>
            )}
          </div>
        )}
      </PatientSection>

      <p className="mt-6 text-center text-[10px] leading-4 font-medium text-patient-navy/35">
        This is a summary of your clinic record. For medical advice, contact the
        clinic.
      </p>
    </PatientScreen>
  )
}
