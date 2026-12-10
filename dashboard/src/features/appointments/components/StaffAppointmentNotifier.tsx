import { useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import { useSession } from "@/lib/auth-client"
import { apiGet } from "@/lib/api"
import type { AppointmentRow } from "../appointment-row"
import { todayIST } from "../appointment-queries"

const CLINIC_LABELS: Record<string, string> = {
  bhagwanpur: "Fardo Gola",
  juran_chhapra: "Juran Chhapra",
}

const CLINICS = ["bhagwanpur", "juran_chhapra"] as const

/**
 * While staff keep the portal open, poll today's queues and surface newly
 * booked appointments as in-app notifications. The first poll establishes the
 * baseline so existing appointments do not fire on page load.
 */
export function StaffAppointmentNotifier() {
  const { data: session } = useSession()
  const role = session?.user.role
  const currentUserId = session?.user.id
  const today = todayIST()
  const seen = useRef<Set<string> | null>(null)

  const appointmentsQuery = useQuery({
    queryKey: ["staff-new-appointments", today],
    queryFn: async () => {
      const responses = await Promise.all(
        CLINICS.map((clinic) =>
          apiGet<{ appointments?: AppointmentRow[] }>(
            `/api/booking/appointments?clinic=${clinic}&date=${today}`
          )
        )
      )
      return responses.flatMap((response) => response.appointments ?? [])
    },
    enabled: role === "staff" || role === "admin",
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 20_000,
  })

  useEffect(() => {
    seen.current = null
  }, [today, currentUserId])

  useEffect(() => {
    const appointments = appointmentsQuery.data
    if (!appointments) return

    const ids = new Set(appointments.map((appointment) => appointment.id))
    if (seen.current === null) {
      seen.current = ids
      return
    }

    const newAppointments = appointments.filter(
      (appointment) =>
        !seen.current!.has(appointment.id) &&
        (!currentUserId || appointment.bookedBy !== currentUserId)
    )
    seen.current = ids

    for (const appointment of newAppointments.slice(0, 3)) {
      toast.info("New appointment", {
        description: `${appointment.patientName} · ${
          CLINIC_LABELS[appointment.clinic] ?? appointment.clinic
        } · Queue ${appointment.queueNumber}`,
        duration: 8000,
      })
    }
  }, [appointmentsQuery.data, currentUserId])

  return null
}
