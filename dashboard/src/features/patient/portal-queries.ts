import { queryOptions } from "@tanstack/react-query"
import { apiGet } from "@/lib/api"

export type PortalUser = {
  id: string
  name: string
  email: string | null
  phoneNumber: string | null
  username: string | null
}

export type PortalPatient = {
  pid: string
  fullName: string
  mobile: string
  address: string | null
  ageYears: number | null
  gender: string | null
  createdAt: string | number
}

export type PortalProfile = {
  fullName: string
  ageYears: number | null
  address: string | null
  gender: string | null
  onboarded: boolean
}

export type PortalMe = {
  user: PortalUser
  patient: PortalPatient | null
  linked: boolean
  profile: PortalProfile
  onboarded: boolean
}

export type PortalAppointment = {
  id: string
  patientPid: string | null
  patientName: string
  clinic: string
  queueNumber: number
  scheduledAt: string | number
  status: string
  paymentStatus: string
}

export type PortalMedicineEntry = {
  name: string
  frequency: string
  duration: string
  notes: string
}

export type PortalLabReport = {
  test: string
  result: string
  reportDate: string
}

export type PortalVisitDetails = {
  visitDate?: string
  bloodPressure?: string
  weight?: string
  chestHeartSound?: string
  otherChestHeartSound?: string
  chiefComplaint?: string[]
  previousMedicalHistory?: string[]
  diagnosis?: string[]
  labReports?: PortalLabReport[]
  medicinesPrescribed?: PortalMedicineEntry[]
  remarks?: string
  t2dmAssessment?: unknown
  ibsAssessment?: unknown
}

export type PortalVisit = {
  id: string
  visitDate: string
  details: PortalVisitDetails
  createdAt: string | number
}

export type PortalMedicine = {
  name: string
  frequency: string
  duration: string
  notes: string
  visitDate: string
  diagnosis: string[]
  active: boolean
}

export type PortalReport = {
  test: string
  result: string
  reportDate: string
  visitDate: string
}

export const portalKeys = {
  all: ["portal"] as const,
  me: ["portal", "me"] as const,
  appointments: ["portal", "appointments"] as const,
  visits: ["portal", "visits"] as const,
  visit: (visitId: string) => ["portal", "visits", visitId] as const,
  medicines: ["portal", "medicines"] as const,
  reports: ["portal", "reports"] as const,
}

export function portalMeQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.me,
    queryFn: async ({ signal }) =>
      apiGet<PortalMe>("/api/portal/me", { signal }),
    staleTime: 60_000,
  })
}

export function portalAppointmentsQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.appointments,
    queryFn: async ({ signal }) => {
      const data = await apiGet<{ appointments?: PortalAppointment[] }>(
        "/api/portal/appointments",
        { signal }
      )
      return data.appointments ?? []
    },
    staleTime: 30_000,
  })
}

export function portalVisitsQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.visits,
    queryFn: async ({ signal }) => {
      const data = await apiGet<{ visits?: PortalVisit[] }>(
        "/api/portal/visits",
        { signal }
      )
      return data.visits ?? []
    },
    staleTime: 30_000,
  })
}

export function portalVisitQueryOptions(visitId: string) {
  return queryOptions({
    queryKey: portalKeys.visit(visitId),
    queryFn: async ({ signal }) => {
      const data = await apiGet<{ visit?: PortalVisit }>(
        `/api/portal/visits/${encodeURIComponent(visitId)}`,
        { signal }
      )
      if (!data.visit) throw new Error("Visit not found")
      return data.visit
    },
    staleTime: 30_000,
  })
}

export function portalMedicinesQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.medicines,
    queryFn: async ({ signal }) => {
      const data = await apiGet<{ medicines?: PortalMedicine[] }>(
        "/api/portal/medicines",
        { signal }
      )
      return data.medicines ?? []
    },
    staleTime: 30_000,
  })
}

export function portalReportsQueryOptions() {
  return queryOptions({
    queryKey: portalKeys.reports,
    queryFn: async ({ signal }) => {
      const data = await apiGet<{ reports?: PortalReport[] }>(
        "/api/portal/reports",
        { signal }
      )
      return data.reports ?? []
    },
    staleTime: 30_000,
  })
}
