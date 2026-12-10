import avatarFemale from "@/assets/avatars/avatar-female.svg"
import avatarMale from "@/assets/avatars/avatar-male.svg"

const IST = "Asia/Kolkata"

export const CLINIC_LABELS: Record<string, string> = {
  bhagwanpur: "Fardo Gola",
  juran_chhapra: "Juran Chhapra",
}

export function clinicLabel(value: string | null | undefined): string {
  if (!value) return "Clinic"
  return CLINIC_LABELS[value] ?? value
}

export function firstName(name: string | null | undefined): string {
  const trimmed = name?.trim()
  if (!trimmed) return "there"
  return trimmed.split(/\s+/)[0]!
}

export function greeting(date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      hour12: false,
      timeZone: IST,
    }).format(date)
  )
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

function toDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatAppointmentDate(value: string | number): string {
  const date = toDate(value)
  if (!date) return "Date to be confirmed"
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: IST,
  }).format(date)
}

export function formatAppointmentTime(value: string | number): string {
  const date = toDate(value)
  if (!date) return ""
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: IST,
  })
    .format(date)
    .toUpperCase()
}

export function formatLongDate(value: string | number): string {
  const date = toDate(value)
  if (!date) return "Date to be confirmed"
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: IST,
  }).format(date)
}

export function formatVisitDate(value: string): string {
  const date = toDate(`${value}T00:00:00+05:30`)
  if (!date) return value
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: IST,
  }).format(date)
}

export function formatVisitDay(value: string): string {
  const date = toDate(`${value}T00:00:00+05:30`)
  if (!date) return value
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: IST,
  }).format(date)
}

export function isUpcomingAppointment(appointment: {
  scheduledAt: string | number
  status: string
}): boolean {
  const date = toDate(appointment.scheduledAt)
  if (!date) return false
  return (
    istDateString(date) >= istToday() &&
    ["not_paid", "paid", "foc", "in_progress"].includes(appointment.status)
  )
}

export function appointmentStatusLabel(status: string): string {
  switch (status) {
    case "not_paid":
      return "Payment pending"
    case "paid":
    case "foc":
      return "Confirmed"
    case "refunded":
      return "Refunded"
    case "in_progress":
      return "In consultation"
    case "done":
      return "Completed"
    case "no_show":
      return "Missed"
    default:
      return status
  }
}

export function medicineFrequencyLabel(frequency: string): string {
  switch (frequency.toUpperCase()) {
    case "OD":
      return "Once a day"
    case "BD":
      return "Twice a day"
    case "TDS":
      return "Three times a day"
    case "BBF":
      return "Before breakfast"
    case "SOS":
      return "When needed"
    default:
      return frequency || "As directed"
  }
}

export function avatarFor(gender: string | null | undefined): string {
  return gender === "female" ? avatarFemale : avatarMale
}

export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "Not added"
  const digits = phone.replace(/\D/g, "")
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits
  return /^\d{10}$/.test(ten) ? `${ten.slice(0, 5)} ${ten.slice(5)}` : phone
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "P"
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("")
}

/** Current calendar date in Asia/Kolkata as YYYY-MM-DD. */
export function istToday(): string {
  return istDateString(new Date())
}

function istDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? ""
  return `${value("year")}-${value("month")}-${value("day")}`
}

export function addIstDays(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00+05:30`)
  date.setUTCDate(date.getUTCDate() + days)
  return istDateString(date)
}

export function istWeekdayShort(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: IST,
  }).format(new Date(`${value}T12:00:00+05:30`))
}

export function formatBookingDay(value: string): {
  weekday: string
  day: string
  month: string
} {
  const date = new Date(`${value}T12:00:00+05:30`)
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { ...options, timeZone: IST }).format(date)
  return {
    weekday: format({ weekday: "short" }),
    day: format({ day: "numeric" }),
    month: format({ month: "short" }),
  }
}

/** Juran Chhapra is closed Saturday; Fardo Gola is closed Sunday. */
export function isClinicClosed(
  clinic: string,
  date: string
): boolean {
  const weekday = istWeekdayShort(date)
  if (clinic === "juran_chhapra") return weekday === "Sat"
  if (clinic === "bhagwanpur") return weekday === "Sun"
  return false
}
