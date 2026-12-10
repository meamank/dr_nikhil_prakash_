import { createFileRoute } from "@tanstack/react-router"
import { PatientAppointments } from "@/features/patient/components/PatientAppointments"

export const Route = createFileRoute("/patient/appointments")({
  component: PatientAppointments,
})
