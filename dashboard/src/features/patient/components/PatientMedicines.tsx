import { useQuery } from "@tanstack/react-query"
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  Pill,
  ShieldAlert,
} from "lucide-react"
import { formatClinicalText } from "@repo/shared"
import { portalMeQueryOptions, portalMedicinesQueryOptions } from "../portal-queries"
import { formatVisitDate, medicineFrequencyLabel } from "../portal-format"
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

export function PatientMedicines() {
  const meQuery = useQuery(portalMeQueryOptions())
  const medicinesQuery = useQuery(portalMedicinesQueryOptions())

  if (meQuery.isLoading || medicinesQuery.isLoading) {
    return <PatientLoader rows={4} />
  }
  if (meQuery.error || medicinesQuery.error) {
    const error = meQuery.error ?? medicinesQuery.error
    return (
      <PatientError
        message={
          error instanceof Error
            ? error.message
            : "We couldn’t load your medicines."
        }
      />
    )
  }

  const medicines = medicinesQuery.data ?? []
  const active = medicines.filter((medicine) => medicine.active)
  const past = medicines.filter((medicine) => !medicine.active)
  const me = meQuery.data

  return (
    <PatientScreen>
      <PatientPageHeader eyebrow="Your prescriptions" title="Medicines" />

      {!me?.linked ? (
        <PatientEmptyState
          icon={<Pill className="size-5" />}
          title="No clinic record linked yet"
          description="Visit the clinic reception with your mobile number to link your prescriptions to this account."
        />
      ) : medicines.length === 0 ? (
        <PatientEmptyState
          icon={<Pill className="size-5" />}
          title="No medicines prescribed"
          description="Medicines from your consultations will appear here with dose and duration."
        />
      ) : (
        <>
          <PatientSection title="Active">
            {active.length === 0 ? (
              <p className="rounded-[20px] bg-white px-4 py-5 text-center text-[12px] font-medium text-patient-navy/45">
                No active medicines right now.
              </p>
            ) : (
              <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-4">
                {active.map((medicine, index) => (
                  <PatientCard key={`${medicine.name}-${index}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-patient-mint">
                          <Pill className="size-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-extrabold">
                            {medicine.name}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-patient-navy/55">
                            {medicineFrequencyLabel(medicine.frequency)}
                            {medicine.duration
                              ? ` · ${medicine.duration}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <PatientPill tone="mint">Active</PatientPill>
                    </div>

                    {medicine.notes && (
                      <p className="mt-2.5 rounded-[14px] bg-patient-track/50 px-3 py-2 text-[11px] leading-4 font-medium text-patient-navy/65">
                        {medicine.notes}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-patient-track pt-2.5 text-[10px] font-semibold text-patient-navy/45">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="size-3.5" />
                        Started {formatVisitDate(medicine.visitDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5" />
                        {medicine.duration || "As directed"}
                      </span>
                    </div>

                    {medicine.diagnosis.length > 0 && (
                      <p className="mt-2 line-clamp-1 text-[10px] font-medium text-patient-navy/40">
                        For{" "}
                        {medicine.diagnosis.map(formatClinicalText).join(", ")}
                      </p>
                    )}
                  </PatientCard>
                ))}
              </div>
            )}
          </PatientSection>

          {past.length > 0 && (
            <PatientSection title="Past">
              <div className="grid gap-2 lg:grid-cols-2 lg:gap-4">
                {past.map((medicine, index) => (
                  <div
                    key={`${medicine.name}-past-${index}`}
                    className="flex items-center gap-3 rounded-[20px] bg-white p-3 shadow-[0_6px_18px_rgba(10,26,75,0.04)]"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-patient-track text-patient-navy/45">
                      <Pill className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold">
                        {medicine.name}
                      </p>
                      <p className="truncate text-[10.5px] font-medium text-patient-navy/50">
                        {medicineFrequencyLabel(medicine.frequency)} ·{" "}
                        {formatVisitDate(medicine.visitDate)}
                      </p>
                    </div>
                    {medicine.duration && (
                      <span className="shrink-0 text-[10px] font-semibold text-patient-navy/40">
                        {medicine.duration}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </PatientSection>
          )}
        </>
      )}

      <div className="mt-5 flex items-start gap-3 rounded-[22px] bg-patient-coral/45 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/65 text-patient-coral-deep">
          <ShieldAlert className="size-[18px]" />
        </span>
        <div>
          <p className="text-[12.5px] font-extrabold">
            Tell us about your allergies
          </p>
          <p className="mt-0.5 text-[11px] leading-4 font-medium text-patient-navy/60">
            If you react to any medicine, inform the clinic before your next
            prescription.
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex items-center gap-2.5 rounded-[20px] bg-white p-2.5 shadow-[0_6px_18px_rgba(10,26,75,0.04)]">
        <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-patient-peri">
          <AlertTriangle className="size-[19px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold">Take medicines on time</p>
          <p className="truncate text-[10.5px] font-medium text-patient-navy/55">
            Finish the full course unless the doctor advises otherwise.
          </p>
        </div>
      </div>
    </PatientScreen>
  )
}
