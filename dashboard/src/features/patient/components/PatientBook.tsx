import { useMemo, useState } from "react"
import { Link } from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Phone,
} from "lucide-react"
import { toast } from "sonner"
import { apiPost } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  portalKeys,
  portalMeQueryOptions,
} from "../portal-queries"
import {
  addIstDays,
  avatarFor,
  clinicLabel,
  formatBookingDay,
  formatPhone,
  isClinicClosed,
  istToday,
} from "../portal-format"
import {
  PatientCard,
  PatientError,
  PatientLoader,
  PatientPageHeader,
  PatientPill,
  PatientScreen,
  PatientSection,
} from "./patient-ui"

type BookingResponse = {
  ok: boolean
  appointmentId: string
  queueNumber: number
  status: string
}

const CLINICS = [
  { id: "bhagwanpur", label: "Fardo Gola" },
  { id: "juran_chhapra", label: "Juran Chhapra" },
] as const

type ClinicId = (typeof CLINICS)[number]["id"]

export function PatientBook() {
  const queryClient = useQueryClient()
  const meQuery = useQuery(portalMeQueryOptions())
  const today = useMemo(() => istToday(), [])
  const days = useMemo(
    () => [0, 1, 2].map((offset) => addIstDays(today, offset)),
    [today]
  )
  const [clinic, setClinic] = useState<ClinicId>("bhagwanpur")
  const [date, setDate] = useState(
    () =>
      days.find((day) => !isClinicClosed("bhagwanpur", day)) ??
      days[0]!
  )
  const [booking, setBooking] = useState<BookingResponse | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<BookingResponse>("/api/booking/appointments", {
        clinic,
        date,
      }),
    onSuccess: (data) => {
      setBooking(data)
      void queryClient.invalidateQueries({
        queryKey: portalKeys.appointments,
      })
      void queryClient.invalidateQueries({ queryKey: portalKeys.me })
      toast.success("Appointment booked")
    },
  })

  if (meQuery.isLoading) return <PatientLoader rows={3} />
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

  const closed = isClinicClosed(clinic, date)
  const selectedDay = formatBookingDay(date)
  const patientMobile = me.patient?.mobile ?? me.user.phoneNumber

  function selectClinic(next: ClinicId) {
    setClinic(next)
    if (isClinicClosed(next, date)) {
      setDate(days.find((day) => !isClinicClosed(next, day)) ?? date)
    }
  }

  return (
    <PatientScreen className="pt-5 lg:max-w-[760px]">
      <Link
        to="/patient"
        className="mb-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-bold text-patient-navy shadow-[0_6px_18px_rgba(10,26,75,0.06)]"
      >
        <ArrowLeft className="size-4" />
        Home
      </Link>

      <PatientPageHeader
        eyebrow="Plan your visit"
        title={booking ? "Appointment booked" : "Book appointment"}
        action={
          <span className="flex size-11 items-center justify-center rounded-full bg-patient-mint">
            {booking ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <CalendarDays className="size-5" />
            )}
          </span>
        }
      />

      {booking ? (
        <>
          <PatientCard className="p-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-patient-mint">
              <CheckCircle2 className="size-7 text-patient-navy" />
            </div>
            <p className="mt-3 text-[13px] font-semibold text-patient-navy/55">
              {selectedDay.weekday}, {selectedDay.day} {selectedDay.month} ·{" "}
              {clinicLabel(clinic)}
            </p>
            <p className="mt-2 text-[10px] font-bold tracking-[0.14em] text-patient-navy/35 uppercase">
              Your queue number
            </p>
            <p className="text-[54px] leading-[58px] font-extrabold tracking-[-2px] text-patient-blue">
              {booking.queueNumber}
            </p>
            <p className="mt-2 text-[11.5px] leading-4 font-medium text-patient-navy/55">
              Payment is collected at the clinic. No SMS or WhatsApp
              confirmation was sent.
            </p>
            <Link
              to="/patient/appointments"
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-patient-blue text-[13px] font-bold text-white"
            >
              View my appointments
              <ArrowRight className="size-4" />
            </Link>
            <button
              type="button"
              onClick={() => setBooking(null)}
              className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-full text-[12px] font-bold text-patient-blue"
            >
              Book another appointment
            </button>
          </PatientCard>

          <p className="mt-4 text-center text-[10px] leading-4 font-medium text-patient-navy/35">
            Queue numbers are based on the appointments already booked for that
            clinic and day.
          </p>
        </>
      ) : (
        <>
          <div className="rounded-[22px] bg-patient-mint/60 p-4">
            <p className="text-[12.5px] font-extrabold">Instant booking</p>
            <p className="mt-1 text-[11px] leading-4 font-medium text-patient-navy/60">
              Your queue number is assigned automatically for the selected day.
              No SMS or WhatsApp message will be sent.
            </p>
          </div>

          <PatientSection title="Clinic">
            <div className="grid grid-cols-2 gap-2">
              {CLINICS.map((item) => {
                const selected = clinic === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectClinic(item.id)}
                    className={cn(
                      "rounded-[20px] border p-3.5 text-left transition-colors",
                      selected
                        ? "border-patient-blue bg-patient-blue text-white"
                        : "border-patient-track bg-white text-patient-navy"
                    )}
                  >
                    <span className="block text-[12.5px] font-extrabold">
                      {item.label}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block text-[10px] font-semibold",
                        selected
                          ? "text-white/65"
                          : "text-patient-navy/45"
                      )}
                    >
                      {item.id === "bhagwanpur"
                        ? "6–10 pm · Sun closed"
                        : "11 am–6 pm · Sat closed"}
                    </span>
                  </button>
                )
              })}
            </div>
          </PatientSection>

          <PatientSection title="Date">
            <div className="grid grid-cols-3 gap-2">
              {days.map((day) => {
                const info = formatBookingDay(day)
                const disabled = isClinicClosed(clinic, day)
                const selected = date === day
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={disabled}
                    onClick={() => setDate(day)}
                    className={cn(
                      "rounded-[18px] border px-2 py-3 text-center transition-colors",
                      selected
                        ? "border-patient-blue bg-patient-mint"
                        : "border-patient-track bg-white",
                      disabled && "opacity-40"
                    )}
                  >
                    <span className="block text-[9px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                      {info.weekday}
                    </span>
                    <span className="mt-0.5 block text-[20px] leading-6 font-extrabold">
                      {info.day}
                    </span>
                    <span className="block text-[9px] font-semibold text-patient-navy/45">
                      {disabled ? "Closed" : info.month}
                    </span>
                  </button>
                )
              })}
            </div>
          </PatientSection>

          <PatientSection title="Patient">
            <PatientCard>
              <div className="flex items-center gap-3">
                <img
                  src={avatarFor(me.profile.gender)}
                  alt=""
                  className="size-11 rounded-full bg-patient-coral/40 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-extrabold">
                    {me.profile.fullName || me.user.name}
                  </p>
                  <p className="truncate text-[10.5px] font-medium text-patient-navy/50">
                    {me.profile.ageYears != null
                      ? `${me.profile.ageYears} years`
                      : "Age not added"}{" "}
                    · {formatPhone(patientMobile)}
                  </p>
                </div>
                <PatientPill tone="track">
                  {me.patient?.pid ?? "Portal account"}
                </PatientPill>
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-[16px] bg-patient-track/45 p-3 text-[10.5px] leading-4 font-medium text-patient-navy/55">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                {me.profile.address || "Address not added"}
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-[16px] bg-patient-track/45 p-3 text-[10.5px] font-medium text-patient-navy/55">
                <Clock3 className="size-3.5 shrink-0" />
                {selectedDay.weekday}, {selectedDay.day} {selectedDay.month} ·{" "}
                {clinicLabel(clinic)}
              </div>
            </PatientCard>
          </PatientSection>

          {mutation.error && (
            <p
              role="alert"
              className="mt-3 rounded-[16px] bg-patient-coral/50 px-3.5 py-2.5 text-[11.5px] font-semibold text-patient-navy"
            >
              {mutation.error instanceof Error
                ? mutation.error.message
                : "Unable to book the appointment."}
            </p>
          )}

          <button
            type="button"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || closed}
            className={cn(
              "mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-patient-blue text-[13px] font-bold text-white shadow-[0_12px_24px_rgba(8,67,197,0.24)] transition-opacity",
              (mutation.isPending || closed) && "opacity-60"
            )}
          >
            {mutation.isPending
              ? "Booking…"
              : closed
                ? "Clinic closed on this day"
                : "Confirm appointment"}
            {!mutation.isPending && !closed && <ArrowRight className="size-4" />}
          </button>

          <div className="mt-3 flex items-center justify-center gap-2 text-[11px] font-medium text-patient-navy/45">
            <Phone className="size-3.5" />
            Need help?{" "}
            <a
              href="tel:+918235821231"
              className="font-bold text-patient-blue"
            >
              Call the clinic
            </a>
          </div>
        </>
      )}
    </PatientScreen>
  )
}
