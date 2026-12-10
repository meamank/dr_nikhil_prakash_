import PatientDetail from "@/features/patients/components/PatientDetail"
import { createFileRoute } from "@tanstack/react-router"
import { patientQueryOptions } from "@/features/patients/patient-queries"

type PatientDetailSearch = {
  newVisit?: 1
}

export const Route = createFileRoute("/_authenticated/patients/$patientId")({
  validateSearch: (search: Record<string, unknown>): PatientDetailSearch =>
    // ?newVisit=1 starts a pre-filled draft visit (queue "Start visit" flow).
    search.newVisit === 1 ? { newVisit: 1 } : {},
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(patientQueryOptions(params.patientId)),
  component: PatientDetail,
})
