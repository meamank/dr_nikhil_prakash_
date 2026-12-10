import { createFileRoute } from "@tanstack/react-router"
import { PatientVisits } from "@/features/patient/components/PatientVisits"

export const Route = createFileRoute("/patient/visits/")({
  component: PatientVisits,
})
