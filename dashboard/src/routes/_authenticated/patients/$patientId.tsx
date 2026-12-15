import PatientDetail from "@/features/patients/components/PatientDetail"
import { createFileRoute } from "@tanstack/react-router"
import { patientQueryOptions } from "@/features/patients/patient-queries"

type PatientDetailSearch = {
  // ?addVisit=1 opens the Add Visit capture flow immediately (used by the
  // appointments queue "Add Visit" action).
  addVisit?: 1
}

export const Route = createFileRoute("/_authenticated/patients/$patientId")({
  validateSearch: (search: Record<string, unknown>): PatientDetailSearch => ({
    addVisit: search.addVisit === 1 ? 1 : undefined,
  }),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(patientQueryOptions(params.patientId)),
  component: PatientDetail,
})
