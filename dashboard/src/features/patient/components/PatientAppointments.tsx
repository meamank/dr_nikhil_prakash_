import { Link } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Clock3,
  MapPin,
  Phone,
} from "lucide-react"
import {
  portalAppointmentsQueryOptions,
  portalMeQueryOptions,
  type PortalAppointment,
} from "../portal-queries"
import {
  appointmentStatusLabel,
  clinicLabel,
  formatAppointmentDate,
  formatAppointmentTime,
  isUpcomingAppointment,
} from "../portal-format"
import {
  PatientCard,
  PatientEmptyState,
  PatientError,
  PatientLoader,
  PatientPageHeader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

function UpcomingCard({ appointment }: { appointment: PortalAppointment }) {
  const confirmed = ["paid", "foc", "in_progress"].includes(
    appointment.status
  )
  return (
    <PatientCard className="p-4">
      <div className="flex items-center justify-between gap-3">
        <PatientPill tone={confirmed ? "mint" : "coral"}>
          {appointmentStatusLabel(appointment.status)}
        </PatientPill>
        {appointment.queueNumber > 0 && (
          <PatientPill tone="track">Queue {appointment.queueNumber}</PatientPill>
        )}
      </div>
      <p className="mt-3 text-[22px] leading-7 font-extrabold tracking-[-0.6px]">
        {formatAppointmentDate(appointment.scheduledAt)}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-semibold text-patient-navy/60">
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="size-3.5" />
          {formatAppointmentTime(appointment.scheduledAt)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5" />
          {clinicLabel(appointment.clinic)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-patient-track pt-3">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-bold">
            Dr (Maj) Nikhil Prakash
          </p>
          <p className="text-[10.5px] font-medium text-patient-navy/50">
            General Physician
          </p>
        </div>
        <a
          href="tel:+918235821231"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-patient-track px-3 text-[10.5px] font-bold text-patient-blue transition-colors hover:bg-patient-track/60"
        >
          <Phone className="size-3.5" />
          Call to change
        </a>
      </div>
    </PatientCard>
  )
}

function PastRow({ appointment }: { appointment: PortalAppointment }) {
  return (
    <Link
      to="/patient/visits"
      className="flex items-center gap-3 rounded-[20px] bg-white p-3 shadow-[0_6px_18px_rgba(10,26,75,0.04)] transition-colors hover:bg-patient-track/20"
    >
      <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-[14px] bg-patient-track text-patient-navy">
        <span className="text-[13px] leading-4 font-extrabold">
          {formatAppointmentDate(appointment.scheduledAt).split(" ")[1] ??
            "—"}
        </span>
        <span className="text-[8px] leading-3 font-bold tracking-wide uppercase opacity-55">
          {formatAppointmentDate(appointment.scheduledAt)
            .split(" ")[2]
            ?.replace(",", "") ?? ""}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-bold">
          {clinicLabel(appointment.clinic)} ·{" "}
          {formatAppointmentTime(appointment.scheduledAt)}
        </span>
        <span className="block truncate text-[10.5px] font-medium text-patient-navy/50">
          {appointmentStatusLabel(appointment.status)} · Dr (Maj) Nikhil
          Prakash
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-patient-navy/30" />
    </Link>
  )
}

export function PatientAppointments() {
  const meQuery = useQuery(portalMeQueryOptions())
  const appointmentsQuery = useQuery(portalAppointmentsQueryOptions())

  if (meQuery.isLoading || appointmentsQuery.isLoading) {
    return <PatientLoader rows={4} />
  }
  if (meQuery.error || appointmentsQuery.error) {
    const error = meQuery.error ?? appointmentsQuery.error
    return (
      <PatientError
        message={
          error instanceof Error
            ? error.message
            : "We couldn’t load your appointments."
        }
      />
    )
  }

  const appointments = appointmentsQuery.data ?? []
  const upcoming = appointments
    .filter((appointment) => isUpcomingAppointment(appointment))
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
    )
  const past = appointments
    .filter((appointment) => !isUpcomingAppointment(appointment))
    .sort(
      (a, b) =>
        new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
    )

  return (
    <PatientScreen>
      <PatientPageHeader
        eyebrow="Your schedule"
        title="My appointments"
        action={
          <Link
            to="/patient/book"
            aria-label="Book appointment"
            className="flex size-11 items-center justify-center rounded-full bg-patient-blue text-white shadow-[0_10px_22px_rgba(8,67,197,0.28)]"
          >
            <CalendarPlus className="size-5" />
          </Link>
        }
      />

      <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div>
      <PatientSection title="Upcoming">
        {upcoming.length === 0 ? (
          <PatientEmptyState
            icon={<CalendarDays className="size-5" />}
            title="No upcoming appointments"
            description="When you book a visit, it will appear here with your queue number."
            action={
              <Link
                to="/patient/book"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-patient-blue px-4 text-[12px] font-bold text-white"
              >
                Book appointment
                <ArrowRight className="size-4" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-2.5">
            {upcoming.map((appointment) => (
              <UpcomingCard key={appointment.id} appointment={appointment} />
            ))}
          </div>
        )}
      </PatientSection>
        </div>

        <div>
      <PatientSection title="Past appointments">
        {past.length === 0 ? (
          <p className="rounded-[20px] bg-white px-4 py-5 text-center text-[12px] font-medium text-patient-navy/45">
            Your previous appointments will be listed here.
          </p>
        ) : (
          <div className="grid gap-2">
            {past.map((appointment) => (
              <PastRow key={appointment.id} appointment={appointment} />
            ))}
          </div>
        )}
      </PatientSection>

      <div className="mt-5 flex items-center gap-3 rounded-[22px] bg-patient-mint p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold">Need another visit?</p>
          <p className="mt-0.5 text-[11px] font-medium text-patient-navy/60">
            Book online or call the clinic for help.
          </p>
        </div>
        <a
          href="tel:+918235821231"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-patient-navy px-3.5 text-[10.5px] font-bold text-white"
        >
          <Phone className="size-3.5" />
          Call
        </a>
      </div>
        </div>
      </div>
    </PatientScreen>
  )
}
