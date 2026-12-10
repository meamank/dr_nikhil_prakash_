import { createFileRoute } from "@tanstack/react-router"
import { PatientVisitDetail } from "@/features/patient/components/PatientVisitDetail"

export const Route = createFileRoute("/patient/visits/$visitId")({
  component: VisitDetailRoute,
})

function VisitDetailRoute() {
  const { visitId } = Route.useParams()
  return <PatientVisitDetail visitId={visitId} />
}
