import { Link } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowRight,
  CalendarPlus,
  ChevronRight,
  FlaskConical,
  HeartPulse,
  Hospital,
  NotebookText,
  Phone,
  Pill,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  portalAppointmentsQueryOptions,
  portalMeQueryOptions,
  portalMedicinesQueryOptions,
} from "../portal-queries"
import {
  appointmentStatusLabel,
  avatarFor,
  clinicLabel,
  firstName,
  formatAppointmentDate,
  formatAppointmentTime,
  greeting,
  isUpcomingAppointment,
  medicineFrequencyLabel,
} from "../portal-format"
import {
  PatientCard,
  PatientError,
  PatientLoader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

const quickActions = [
  {
    to: "/patient/book",
    label: "Book appointment",
    icon: CalendarPlus,
    tone: "bg-patient-mint",
  },
  {
    to: "/patient/visits",
    label: "My visits",
    icon: NotebookText,
    tone: "bg-patient-peri",
  },
  {
    to: "/patient/medicines",
    label: "Medicines",
    icon: Pill,
    tone: "bg-patient-coral",
  },
  {
    to: "/patient/reports",
    label: "Reports",
    icon: FlaskConical,
    tone: "bg-patient-teal",
  },
] as const

export function PatientHome() {
  const meQuery = useQuery(portalMeQueryOptions())
  const appointmentsQuery = useQuery(portalAppointmentsQueryOptions())
  const medicinesQuery = useQuery(portalMedicinesQueryOptions())

  if (meQuery.isLoading) return <PatientLoader />
  if (meQuery.error) {
    return (
      <PatientError
        message={
          meQuery.error instanceof Error
            ? meQuery.error.message
            : "We couldn’t load your profile."
        }
      />
    )
  }

  const me = meQuery.data
  if (!me) return null

  const appointments = appointmentsQuery.data ?? []
  const upcoming = [...appointments]
    .filter((appointment) => isUpcomingAppointment(appointment))
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
    )[0]
  const nextMedicine = (medicinesQuery.data ?? []).find(
    (medicine) => medicine.active
  )
  const patientName = me.profile.fullName || me.user.name
  const avatar = avatarFor(me.profile.gender)

  return (
    <PatientScreen className="pt-7">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div>
      <header className="mb-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.14em] text-patient-navy/35 uppercase">
            {greeting()}
          </p>
          <h1 className="mt-0.5 truncate text-[36px] leading-10 font-extrabold tracking-[-1.5px]">
            {firstName(patientName)}
          </h1>
        </div>
        <Link
          to="/patient/profile"
          aria-label="Open profile"
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-patient-blue"
        >
          <img
            src={avatar}
            alt=""
            className="size-14 rounded-full bg-patient-coral/40 object-cover ring-4 ring-white shadow-[0_6px_18px_rgba(10,26,75,0.12)]"
          />
        </Link>
      </header>

      <section className="relative flex h-[168px] flex-col justify-between overflow-hidden rounded-[28px] bg-patient-blue p-4 text-white shadow-[0_18px_36px_rgba(8,67,197,0.22)]">
        <div className="pointer-events-none absolute -top-[74px] -right-[54px] size-[220px] rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute top-[106px] right-[54px] size-[150px] rounded-full bg-white/[0.04]" />
        <div className="relative flex items-center justify-between">
          <PatientPill tone="glass">Next appointment</PatientPill>
          <Link
            to="/patient/appointments"
            aria-label="See all appointments"
            className="flex size-8 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
          >
            <ArrowRight className="size-4" />
          </Link>
        </div>
        {upcoming ? (
          <>
            <div className="relative">
              <p className="text-[28px] leading-8 font-extrabold tracking-[-0.9px]">
                {formatAppointmentDate(upcoming.scheduledAt)}
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-white/80">
                {formatAppointmentTime(upcoming.scheduledAt)}
                {upcoming.queueNumber > 0
                  ? ` · Queue ${upcoming.queueNumber}`
                  : ""}
              </p>
            </div>
            <div className="relative flex items-center justify-between gap-3 text-[9.5px] font-semibold text-white/70">
              <span>Dr (Maj) Nikhil Prakash</span>
              <span>{clinicLabel(upcoming.clinic)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="relative">
              <p className="text-[26px] leading-8 font-extrabold tracking-[-0.8px]">
                No upcoming visit
              </p>
              <p className="mt-1 text-[12px] font-semibold text-white/80">
                Book a slot when you’re ready to see the doctor.
              </p>
            </div>
            <Link
              to="/patient/book"
              className="relative inline-flex h-10 w-fit items-center gap-2 rounded-full bg-white px-4 text-[12px] font-bold text-patient-blue"
            >
              Book appointment
              <ArrowRight className="size-4" />
            </Link>
          </>
        )}
      </section>

      <PatientSection title="Quick actions">
        <div className="grid grid-cols-2 gap-2.5">
          {quickActions.map(({ to, label, icon: Icon, tone }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "group relative flex min-h-20 flex-col justify-between overflow-hidden rounded-[22px] p-3 text-patient-navy transition-transform active:scale-[0.98]",
                tone
              )}
            >
              <span className="flex size-[30px] items-center justify-center rounded-full bg-white/50">
                <Icon className="size-4" strokeWidth={2} />
              </span>
              <span className="max-w-[9ch] text-[11.5px] leading-[14px] font-bold">
                {label}
              </span>
              <ChevronRight className="absolute top-3 right-3 size-4 opacity-45" />
            </Link>
          ))}
        </div>
      </PatientSection>
        </div>

        <div className="lg:sticky lg:top-9">
      {nextMedicine && (
        <div className="mt-2.5 flex items-center gap-2.5 rounded-[20px] bg-white p-2.5 shadow-[0_6px_18px_rgba(10,26,75,0.04)]">
          <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-patient-mint">
            <Pill className="size-[19px]" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold">Medicine reminder</p>
            <p className="truncate text-[10.5px] font-medium text-patient-navy/55">
              {nextMedicine.name} ·{" "}
              {medicineFrequencyLabel(nextMedicine.frequency)}
            </p>
          </div>
          <PatientPill tone="track">
            {nextMedicine.duration || "As directed"}
          </PatientPill>
        </div>
      )}

      <PatientCard className="mt-3.5 flex items-center gap-2.5">
        <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-patient-track">
          <Hospital className="size-[19px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold">Fardo Gola clinic</p>
          <p className="truncate text-[10.5px] font-medium text-patient-navy/55">
            Dr (Maj) Nikhil Prakash · General Physician
          </p>
        </div>
        <a
          href="tel:+918235821231"
          aria-label="Call the clinic"
          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-patient-track text-patient-blue transition-colors hover:bg-patient-track/60"
        >
          <Phone className="size-4" />
        </a>
      </PatientCard>

      <div className="mt-2.5 flex items-center gap-2.5 rounded-[20px] bg-white p-2.5 shadow-[0_6px_18px_rgba(10,26,75,0.04)]">
        <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-patient-peri">
          <HeartPulse className="size-[19px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold">
            Small steps, better days
          </p>
          <p className="truncate text-[10.5px] font-medium text-patient-navy/55">
            Drink water and take your medicines on time.
          </p>
        </div>
      </div>

      {appointmentsQuery.data && appointments.length > 0 && (
        <p className="mt-5 text-center text-[10px] font-semibold text-patient-navy/35">
          {upcoming
            ? `${appointmentStatusLabel(upcoming.status)} · ${clinicLabel(upcoming.clinic)}`
            : "No upcoming appointments"}
        </p>
      )}
        </div>
      </div>
    </PatientScreen>
  )
}
