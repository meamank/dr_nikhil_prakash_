import { createFileRoute, redirect } from "@tanstack/react-router"
import { getSession } from "@/lib/auth-client"
import { PatientLayout } from "@/features/patient/components/PatientLayout"

export const Route = createFileRoute("/patient")({
  beforeLoad: async ({ location }) => {
    const { data: session } = await getSession()

    if (!session) {
      throw redirect({
        to: "/login",
        search: { redirect: location.href },
      })
    }

    // Staff and admins use the clinical portal, never the patient shell.
    if (session.user.role !== "user") {
      throw redirect({ to: "/" })
    }
  },
  component: PatientLayout,
})
