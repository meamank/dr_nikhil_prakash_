import { createFileRoute } from "@tanstack/react-router"
import { PatientHome } from "@/features/patient/components/PatientHome"

export const Route = createFileRoute("/patient/")({
  component: PatientHome,
})
