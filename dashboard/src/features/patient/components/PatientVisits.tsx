import { Link } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, ClipboardList, NotebookText } from "lucide-react"
import { formatClinicalText } from "@repo/shared"
import { portalMeQueryOptions, portalVisitsQueryOptions } from "../portal-queries"
import { formatVisitDate } from "../portal-format"
import {
  PatientEmptyState,
  PatientError,
  PatientLoader,
  PatientPageHeader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

export function PatientVisits() {
  const meQuery = useQuery(portalMeQueryOptions())
  const visitsQuery = useQuery(portalVisitsQueryOptions())

  if (meQuery.isLoading || visitsQuery.isLoading) {
    return <PatientLoader rows={4} />
  }
  if (meQuery.error || visitsQuery.error) {
    const error = meQuery.error ?? visitsQuery.error
    return (
      <PatientError
        message={
          error instanceof Error
            ? error.message
            : "We couldn’t load your visit records."
        }
      />
    )
  }

  const visits = visitsQuery.data ?? []
  const me = meQuery.data

  return (
    <PatientScreen>
      <PatientPageHeader eyebrow="Your health history" title="Visit records" />

      {!me?.linked ? (
        <PatientEmptyState
          icon={<ClipboardList className="size-5" />}
          title="No clinic record linked yet"
          description="Visit the clinic reception with your mobile number to link your records to this account."
        />
      ) : visits.length === 0 ? (
        <PatientEmptyState
          icon={<NotebookText className="size-5" />}
          title="No visits recorded"
          description="After your first consultation, your diagnosis and visit notes will appear here."
        />
      ) : (
        <PatientSection title={`${visits.length} visit${visits.length === 1 ? "" : "s"}`}>
          <div className="relative grid gap-2.5 before:absolute before:top-5 before:bottom-5 before:left-[21px] before:w-px before:bg-patient-track lg:grid-cols-2 lg:gap-4 lg:before:hidden">
            {visits.map((visit) => {
              const diagnosis = visit.details.diagnosis ?? []
              const complaints = visit.details.chiefComplaint ?? []
              const vitals = [
                visit.details.bloodPressure
                  ? `BP ${visit.details.bloodPressure}`
                  : "",
                visit.details.weight ? `${visit.details.weight} kg` : "",
              ].filter(Boolean)
              return (
                <Link
                  key={visit.id}
                  to="/patient/visits/$visitId"
                  params={{ visitId: visit.id }}
                  className="relative flex gap-3"
                >
                  <span className="relative z-10 mt-4 flex size-[42px] shrink-0 flex-col items-center justify-center rounded-full bg-patient-mint text-patient-navy ring-4 ring-patient-page">
                    <span className="text-[12px] leading-4 font-extrabold">
                      {formatVisitDate(visit.visitDate).split(" ")[0]}
                    </span>
                    <span className="text-[8px] leading-3 font-bold uppercase opacity-55">
                      {formatVisitDate(visit.visitDate)
                        .split(" ")[1]
                        ?.replace(",", "")}
                    </span>
                  </span>
                  <div className="min-w-0 flex-1 rounded-[24px] bg-white p-4 shadow-[0_8px_22px_rgba(10,26,75,0.05)] transition-colors hover:bg-patient-track/15">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold tracking-[0.12em] text-patient-navy/35 uppercase">
                          {formatVisitDate(visit.visitDate)}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[14px] leading-5 font-bold">
                          {diagnosis.length > 0
                            ? diagnosis.map(formatClinicalText).join(", ")
                            : "General consultation"}
                        </p>
                      </div>
                      <ArrowRight className="mt-1 size-4 shrink-0 text-patient-navy/30" />
                    </div>

                    {complaints.length > 0 && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 font-medium text-patient-navy/55">
                        {complaints.map(formatClinicalText).join(" · ")}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {vitals.map((vital) => (
                        <PatientPill key={vital} tone="track">
                          {vital}
                        </PatientPill>
                      ))}
                      {visit.details.medicinesPrescribed &&
                        visit.details.medicinesPrescribed.length > 0 && (
                          <PatientPill tone="peri">
                            {visit.details.medicinesPrescribed.length} medicine
                            {visit.details.medicinesPrescribed.length === 1
                              ? ""
                              : "s"}
                          </PatientPill>
                        )}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </PatientSection>
      )}
    </PatientScreen>
  )
}
