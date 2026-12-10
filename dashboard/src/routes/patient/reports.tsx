import { createFileRoute } from "@tanstack/react-router"
import { PatientReports } from "@/features/patient/components/PatientReports"

export const Route = createFileRoute("/patient/reports")({
  component: PatientReports,
})
