import { useQuery } from "@tanstack/react-query"
import { FlaskConical } from "lucide-react"
import { portalMeQueryOptions, portalReportsQueryOptions } from "../portal-queries"
import { formatVisitDate } from "../portal-format"
import {
  PatientCard,
  PatientEmptyState,
  PatientError,
  PatientLoader,
  PatientPageHeader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

export function PatientReports() {
  const meQuery = useQuery(portalMeQueryOptions())
  const reportsQuery = useQuery(portalReportsQueryOptions())

  if (meQuery.isLoading || reportsQuery.isLoading) {
    return <PatientLoader rows={3} />
  }
  if (meQuery.error || reportsQuery.error) {
    const error = meQuery.error ?? reportsQuery.error
    return (
      <PatientError
        message={
          error instanceof Error ? error.message : "We couldn’t load your reports."
        }
      />
    )
  }

  const reports = reportsQuery.data ?? []
  const me = meQuery.data

  return (
    <PatientScreen>
      <PatientPageHeader eyebrow="Tests and results" title="Reports" />

      {!me?.linked ? (
        <PatientEmptyState
          icon={<FlaskConical className="size-5" />}
          title="No clinic record linked yet"
          description="Visit the clinic reception with your mobile number to link your reports to this account."
        />
      ) : reports.length === 0 ? (
        <PatientEmptyState
          icon={<FlaskConical className="size-5" />}
          title="No reports recorded"
          description="Lab tests and results noted during your visits will appear here."
        />
      ) : (
        <PatientSection title={`${reports.length} result${reports.length === 1 ? "" : "s"}`}>
          <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-4">
            {reports.map((report, index) => (
              <PatientCard
                key={`${report.test}-${report.visitDate}-${index}`}
                className="flex items-start gap-3"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-patient-teal">
                  <FlaskConical className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-extrabold">
                        {report.test}
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-medium text-patient-navy/50">
                        {report.reportDate
                          ? formatVisitDate(report.reportDate)
                          : formatVisitDate(report.visitDate)}
                      </p>
                    </div>
                    <PatientPill tone="track">Result</PatientPill>
                  </div>
                  <p className="mt-2 rounded-[14px] bg-patient-track/45 px-3 py-2 text-[11.5px] leading-4 font-semibold text-patient-navy/70">
                    {report.result || "Result not recorded"}
                  </p>
                </div>
              </PatientCard>
            ))}
          </div>
        </PatientSection>
      )}

      <p className="mt-6 text-center text-[10px] leading-4 font-medium text-patient-navy/35">
        Report values are entered by the clinic. Please discuss results with
        your doctor.
      </p>
    </PatientScreen>
  )
}
