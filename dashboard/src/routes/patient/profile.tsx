import { createFileRoute } from "@tanstack/react-router"
import { PatientProfile } from "@/features/patient/components/PatientProfile"

export const Route = createFileRoute("/patient/profile")({
  component: PatientProfile,
})
