import { Link, Outlet, useMatchRoute, useRouterState } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import {
  Activity,
  CalendarDays,
  Home,
  LogOut,
  NotebookText,
  Phone,
  Pill,
  UserRound,
} from "lucide-react"
import { signOut } from "@/lib/auth-client"
import { cn } from "@/lib/utils"
import {
  portalMeQueryOptions,
  type PortalMe,
} from "../portal-queries"
import { avatarFor, formatPhone } from "../portal-format"
import { PatientLoader, PatientError } from "./patient-ui"
import { PatientOnboarding } from "./PatientOnboarding"

const tabs = [
  { to: "/patient", label: "Home", icon: Home, exact: true },
  {
    to: "/patient/appointments",
    label: "Appointments",
    icon: CalendarDays,
    exact: false,
  },
  { to: "/patient/visits", label: "Visits", icon: NotebookText, exact: false },
  { to: "/patient/medicines", label: "Medicines", icon: Pill, exact: false },
  { to: "/patient/profile", label: "Profile", icon: UserRound, exact: false },
] as const

function BottomNav() {
  const matchRoute = useMatchRoute()
  return (
    <nav
      aria-label="Patient"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[500px] -translate-x-1/2 rounded-full bg-white p-1.5 shadow-[0_18px_44px_rgba(10,26,75,0.18)] ring-1 ring-patient-navy/5"
    >
      <div className="grid grid-cols-5 gap-0.5">
        {tabs.map(({ to, label, icon: Icon, exact }) => {
          const active = Boolean(matchRoute({ to, fuzzy: !exact }))
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 rounded-full px-1 py-2 text-[9.5px] font-bold tracking-[0.01em] transition-colors",
                active
                  ? "bg-patient-mint text-patient-navy"
                  : "text-patient-navy/50 hover:bg-patient-track/60 hover:text-patient-navy"
              )}
            >
              <Icon className="size-[19px]" strokeWidth={active ? 2.2 : 1.9} />
              <span className="max-w-full truncate">{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function DesktopSidebar({ me }: { me: PortalMe }) {
  const matchRoute = useMatchRoute()

  async function handleSignOut() {
    await signOut()
    window.location.assign("/login")
  }

  return (
    <aside className="sticky top-0 hidden h-svh w-[264px] shrink-0 flex-col border-r border-patient-track bg-white/70 px-4 py-6 lg:flex">
      <Link to="/patient" className="flex items-center gap-3 px-2">
        <span className="flex size-10 items-center justify-center rounded-[14px] bg-patient-blue text-white shadow-[0_8px_18px_rgba(8,67,197,0.24)]">
          <Activity className="size-5" strokeWidth={2.2} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] leading-5 font-extrabold">
            Patient Portal
          </span>
          <span className="block truncate text-[10.5px] font-semibold text-patient-navy/45">
            Dr (Maj) Nikhil Prakash
          </span>
        </span>
      </Link>

      <p className="mt-8 px-3 text-[9px] font-bold tracking-[0.16em] text-patient-navy/30 uppercase">
        Your care
      </p>
      <nav className="mt-2 grid gap-1" aria-label="Patient">
        {tabs.map(({ to, label, icon: Icon, exact }) => {
          const active = Boolean(matchRoute({ to, fuzzy: !exact }))
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-3 rounded-full px-4 text-[13px] font-bold transition-colors",
                active
                  ? "bg-patient-mint text-patient-navy"
                  : "text-patient-navy/60 hover:bg-patient-track/60 hover:text-patient-navy"
              )}
            >
              <Icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.9} />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto">
        <div className="rounded-[22px] bg-patient-track/45 p-3">
          <div className="flex items-center gap-3">
            <img
              src={avatarFor(me.profile.gender)}
              alt=""
              className="size-10 rounded-full bg-patient-coral/40 object-cover ring-2 ring-white"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-bold">
                {me.profile.fullName || me.user.name}
              </p>
              <p className="truncate text-[10px] font-semibold text-patient-navy/45">
                {me.patient?.pid ?? "Portal account"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <a
              href="tel:+918235821231"
              className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-patient-track bg-white text-[10.5px] font-bold text-patient-blue"
            >
              <Phone className="size-3.5" />
              Clinic
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-patient-track bg-white px-3 text-[10.5px] font-bold text-patient-navy/60 transition-colors hover:text-patient-navy"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </div>
        </div>
        <p className="mt-3 px-2 text-[9.5px] font-medium text-patient-navy/30">
          {formatPhone(me.patient?.mobile ?? me.user.phoneNumber)}
        </p>
      </div>
    </aside>
  )
}

export function PatientLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const meQuery = useQuery(portalMeQueryOptions())

  if (meQuery.isLoading && !meQuery.data) return <PatientLoader />
  if (meQuery.error && !meQuery.data) {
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
  if (!me.onboarded) return <PatientOnboarding me={me} />

  const hideNav =
    pathname.startsWith("/patient/book") ||
    /^\/patient\/visits\/[^/]+$/.test(pathname)

  return (
    <div className="min-h-svh bg-[#F1EDE4] font-patient text-patient-navy">
      <div className="mx-auto flex min-h-svh w-full max-w-[1600px]">
        <DesktopSidebar me={me} />
        <div className="relative min-w-0 flex-1 bg-patient-page">
          <div className="mx-auto min-h-svh w-full max-w-[560px] bg-patient-page shadow-[0_0_80px_rgba(10,26,75,0.08)] lg:max-w-none lg:shadow-none">
            <div className={hideNav ? "" : "pb-28 lg:pb-0"}>
              <Outlet />
            </div>
          </div>
          {!hideNav && (
            <div className="lg:hidden">
              <BottomNav />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
