import { createFileRoute } from "@tanstack/react-router"
import { StaffLoginForm } from "@/components/staff-login-form"

export const Route = createFileRoute("/_auth/staff/login")({
  component: StaffLoginForm,
})
