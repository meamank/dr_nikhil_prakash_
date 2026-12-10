import * as React from "react"
import { AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"

export function PatientScreen({
  className,
  children,
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[560px] px-5 pt-6 pb-10 font-patient text-patient-navy lg:max-w-[1120px] lg:px-10 lg:pt-9 lg:pb-14",
        className
      )}
    >
      {children}
    </div>
  )
}

export function PatientPageHeader({
  eyebrow,
  title,
  action,
  className,
}: {
  eyebrow?: string
  title: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <header
      className={cn("mb-5 flex items-end justify-between gap-4", className)}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-bold tracking-[0.14em] text-patient-navy/35 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-[32px] leading-[36px] font-extrabold tracking-[-1.2px]">
          {title}
        </h1>
      </div>
      {action}
    </header>
  )
}

export function PatientCard({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[26px] bg-white p-4 shadow-[0_8px_22px_rgba(10,26,75,0.05)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function PatientSection({
  title,
  action,
  className,
  children,
}: {
  title: string
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn("mt-5", className)}>
      <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
        <h2 className="text-[15px] font-extrabold tracking-[-0.2px]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

const pillTones = {
  mint: "bg-patient-mint text-patient-navy",
  coral: "bg-patient-coral text-patient-navy",
  peri: "bg-patient-peri text-patient-navy",
  track: "bg-patient-track text-patient-navy/65",
  blue: "bg-patient-blue text-white",
  glass: "bg-white/15 text-white",
  outline: "border border-patient-track text-patient-navy/60",
} as const

export function PatientPill({
  tone = "track",
  className,
  children,
}: {
  tone?: keyof typeof pillTones
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] leading-none font-bold whitespace-nowrap",
        pillTones[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function PatientEmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-[26px] border border-dashed border-patient-track bg-white/70 px-6 py-9 text-center",
        className
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-patient-track text-patient-navy/55">
        {icon}
      </div>
      <h3 className="mt-3 text-[15px] font-bold">{title}</h3>
      <p className="mt-1 max-w-[28ch] text-[12.5px] leading-[18px] font-medium text-patient-navy/55">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PatientLoader({ rows = 3 }: { rows?: number }) {
  return (
    <PatientScreen>
      <div className="animate-pulse">
        <div className="h-9 w-40 rounded-full bg-patient-track" />
        <div className="mt-5 h-42 rounded-[28px] bg-patient-track" />
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="h-20 rounded-[22px] bg-patient-track" />
          <div className="h-20 rounded-[22px] bg-patient-track" />
        </div>
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="mt-4 h-16 rounded-[22px] bg-patient-track"
          />
        ))}
      </div>
    </PatientScreen>
  )
}

export function PatientError({ message }: { message: string }) {
  return (
    <PatientScreen>
      <div
        role="alert"
        className="flex items-start gap-3 rounded-[22px] bg-patient-coral/50 p-4 text-[13px] leading-5 font-semibold text-patient-navy"
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <p>{message}</p>
      </div>
    </PatientScreen>
  )
}
