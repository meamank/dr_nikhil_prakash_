import { createFileRoute } from "@tanstack/react-router"
import { PatientBook } from "@/features/patient/components/PatientBook"

export const Route = createFileRoute("/patient/book")({
  component: PatientBook,
})
