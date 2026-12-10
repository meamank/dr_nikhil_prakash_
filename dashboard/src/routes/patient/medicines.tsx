import { createFileRoute } from "@tanstack/react-router"
import { PatientMedicines } from "@/features/patient/components/PatientMedicines"

export const Route = createFileRoute("/patient/medicines")({
  component: PatientMedicines,
})
