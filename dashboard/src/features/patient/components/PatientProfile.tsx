import { useState } from "react"
import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  LogOut,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react"
import doctorAvatar from "@/assets/avatars/dr-avatar.png"
import { signOut } from "@/lib/auth-client"
import { portalMeQueryOptions } from "../portal-queries"
import {
  avatarFor,
  clinicLabel,
  formatPhone,
  formatVisitDate,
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

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex items-center gap-3 border-b border-patient-track py-2.5 last:border-0 last:pb-0">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-patient-track text-patient-navy/55">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold tracking-[0.1em] text-patient-navy/35 uppercase">
          {label}
        </p>
        <p className="truncate text-[12.5px] font-semibold">{value}</p>
      </div>
    </div>
  )
}

export function PatientProfile() {
  const meQuery = useQuery(portalMeQueryOptions())
  const [signingOut, setSigningOut] = useState(false)

  async function handleLogout() {
    setSigningOut(true)
    try {
      await signOut()
    } finally {
      window.location.assign("/login")
    }
  }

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

  const patient = me.patient
  const name = me.profile.fullName || me.user.name
  const genderLabel = me.profile.gender
    ? me.profile.gender.charAt(0).toUpperCase() + me.profile.gender.slice(1)
    : "Not added"

  return (
    <PatientScreen>
      <PatientPageHeader eyebrow="Your account" title="Profile" />

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="lg:col-span-2">
      <PatientCard className="relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-patient-mint/40" />
        <div className="relative flex items-center gap-4">
          <img
            src={avatarFor(me.profile.gender)}
            alt=""
            className="size-[76px] rounded-[26px] bg-patient-coral/40 object-cover ring-4 ring-white"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[20px] leading-6 font-extrabold tracking-[-0.4px]">
              {name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <PatientPill tone={patient ? "mint" : "coral"}>
                {patient ? patient.pid : "Not linked"}
              </PatientPill>
              <PatientPill tone="track">
                {patient ? "Patient" : "Portal account"}
              </PatientPill>
            </div>
          </div>
        </div>
        {patient ? (
          <p className="relative mt-4 rounded-[16px] bg-patient-track/50 px-3.5 py-2.5 text-[11px] leading-4 font-medium text-patient-navy/60">
            Your clinic record is linked with mobile number{" "}
            {formatPhone(patient.mobile)}.
          </p>
        ) : (
          <p className="relative mt-4 rounded-[16px] bg-patient-coral/40 px-3.5 py-2.5 text-[11px] leading-4 font-medium text-patient-navy/65">
            We couldn’t find a clinic record for this account yet. Visit the
            reception with your mobile number to link it.
          </p>
        )}
      </PatientCard>
        </div>

        <div>
      <PatientSection title="Health details">
        <PatientCard className="py-1">
          <InfoRow
            icon={<UserRound className="size-4" />}
            label="Full name"
            value={name}
          />
          <InfoRow
            icon={<CalendarDays className="size-4" />}
            label="Age and gender"
            value={`${me.profile.ageYears != null ? `${me.profile.ageYears} years` : "Age not added"} · ${genderLabel}`}
          />
          <InfoRow
            icon={<Phone className="size-4" />}
            label="Mobile"
            value={formatPhone(patient?.mobile ?? me.user.phoneNumber)}
          />
          <InfoRow
            icon={<MapPin className="size-4" />}
            label="Address"
            value={me.profile.address || "Not added"}
          />
          <InfoRow
            icon={<BadgeCheck className="size-4" />}
            label="Email"
            value={me.user.email || "Not added"}
          />
        </PatientCard>
      </PatientSection>
        </div>

        <div>
      <PatientSection title="Linked clinic">
        <PatientCard className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-patient-peri">
            <ShieldCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold">Fardo Gola clinic</p>
            <p className="truncate text-[10.5px] font-medium text-patient-navy/55">
              Linked since{" "}
              {patient ? formatVisitDate(String(patient.createdAt).slice(0, 10)) : "—"}
            </p>
          </div>
          <a
            href="tel:+918235821231"
            aria-label="Call clinic"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-patient-track text-patient-blue"
          >
            <Phone className="size-4" />
          </a>
        </PatientCard>
      </PatientSection>

      <PatientSection title="Care team">
        <PatientCard className="flex items-center gap-3">
          <img
            src={doctorAvatar}
            alt=""
            className="size-12 shrink-0 rounded-2xl bg-patient-track object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold">
              Dr (Maj) Nikhil Prakash
            </p>
            <p className="text-[10.5px] font-medium text-patient-navy/55">
              General Physician · Fardo Gola
            </p>
          </div>
          <Stethoscope className="size-4 shrink-0 text-patient-navy/30" />
        </PatientCard>
      </PatientSection>
        </div>

        <div className="lg:col-span-2">
      <PatientSection title="Settings">
        <div className="overflow-hidden rounded-[26px] bg-white shadow-[0_8px_22px_rgba(10,26,75,0.05)]">
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-patient-track/30 disabled:opacity-60"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-patient-coral/50 text-patient-coral-deep">
              <LogOut className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold">
                {signingOut ? "Signing out…" : "Sign out"}
              </span>
              <span className="block text-[10.5px] font-medium text-patient-navy/50">
                Sign out of this device
              </span>
            </span>
            <ChevronRight className="size-4 text-patient-navy/30" />
          </button>
        </div>
      </PatientSection>

      <p className="mt-6 text-center text-[10px] font-semibold text-patient-navy/30">
        {patient ? `${clinicLabel("bhagwanpur")} · ${patient.pid}` : "Patient portal"}
      </p>
        </div>
      </div>
    </PatientScreen>
  )
}
