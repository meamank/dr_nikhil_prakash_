import { useEffect, useRef, useState } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PatientOverview } from "@/features/patients/components/PatientOverview"
import { apiGet, apiPatch, apiPost } from "@/lib/api"
import { Printer } from "lucide-react"
import {
  VisitForm,
  type VisitData,
  type VisitValues,
} from "@/features/patients/components/VisitForm"

export type VisitTabItem = {
  id: string
  queueNumber: number | null
  scheduledAt: string | number
  clinic: string
  status: string
  paymentStatus: string
}

export type PatientTabInfo = {
  pid: string
  fullName: string
  mobile: string
  address: string | null
  ageYears: number | null
  gender: string | null
}

function todayISTDate(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

function formatVisitLabel(visitDate: string): string {
  const [year, month, day] = visitDate.split("-")
  if (!year || !month || !day) return visitDate
  return `${day}-${month}-${year.slice(-2)}`
}

type StoredVisit = {
  id: string
  visitDate: string
  details: VisitValues
}

function toVisitData(visit: StoredVisit): VisitData {
  const details = visit.details as Partial<VisitValues>
  return {
    ...details,
    t2dmAssessment: details.t2dmAssessment ?? null,
    ibsAssessment: details.ibsAssessment ?? null,
    diabetesIntake: details.diabetesIntake ?? null,
    id: visit.id,
    visitDate: visit.visitDate,
    label: formatVisitLabel(visit.visitDate),
    status: "saved",
  } as VisitData
}

function visitQueryKey(pid: string) {
  return ["patient", pid, "visits"] as const
}

const draftStorageKey = (pid: string) => `visit-drafts:v1:${pid}`

function loadStoredDrafts(pid: string): {
  drafts: VisitData[]
  carry: Record<string, string>
} {
  try {
    const raw = localStorage.getItem(draftStorageKey(pid))
    if (!raw) return { drafts: [], carry: {} }
    const parsed = JSON.parse(raw) as {
      drafts?: VisitData[]
      carry?: Record<string, string>
    }
    if (!Array.isArray(parsed.drafts)) return { drafts: [], carry: {} }
    return {
      drafts: parsed.drafts.filter((draft) => draft?.status === "draft"),
      carry: parsed.carry ?? {},
    }
  } catch {
    return { drafts: [], carry: {} }
  }
}

// A new visit starts as a copy of the most recent saved visit so follow-ups
// need review instead of re-typing. Lab reports are dated records and are
// intentionally not copied; remarks are encounter-specific and start blank.
function buildPrefilledDraft(
  last: VisitData | undefined,
  today: string,
  id: string
): VisitData {
  return {
    id,
    label: formatVisitLabel(today),
    visitDate: today,
    bloodPressure: last?.bloodPressure ?? "",
    weight: last?.weight ?? "",
    chestHeartSound: last?.chestHeartSound ?? "Normal",
    otherChestHeartSound: last?.otherChestHeartSound ?? "",
    chiefComplaint: [...(last?.chiefComplaint ?? [])],
    previousMedicalHistory: [...(last?.previousMedicalHistory ?? [])],
    diagnosis: [...(last?.diagnosis ?? [])],
    labReports: [],
    medicinesPrescribed: (last?.medicinesPrescribed ?? []).map((medicine) => ({
      ...medicine,
    })),
    remarks: "",
    t2dmAssessment: last?.t2dmAssessment ? { ...last.t2dmAssessment } : null,
    ibsAssessment: last?.ibsAssessment ? { ...last.ibsAssessment } : null,
    diabetesIntake: last?.diabetesIntake
      ? {
          ...last.diabetesIntake,
          primaryReasons: [...last.diabetesIntake.primaryReasons],
          conditions: [...last.diabetesIntake.conditions],
          barriers: [...last.diabetesIntake.barriers],
        }
      : null,
    status: "draft",
  }
}

export function VisitTabs({
  patient,
  onAddVisit,
  autoStartNewVisit,
}: {
  patient: PatientTabInfo
  // Kept optional for backwards-compat: backend appointments are NOT
  // auto-rendered as tabs — the profile starts with Overview only.
  visits?: VisitTabItem[]
  onAddVisit?: () => void
  // ?newVisit=1 (queue "Start visit") opens a pre-filled draft automatically.
  autoStartNewVisit?: boolean
}) {
  const queryClient = useQueryClient()
  const [draftVisits, setDraftVisits] = useState<VisitData[]>(
    () => loadStoredDrafts(patient.pid).drafts
  )
  const [carryInfo, setCarryInfo] = useState<Record<string, string>>(
    () => loadStoredDrafts(patient.pid).carry
  )
  const [active, setActive] = useState("overview")
  const autoStartConsumed = useRef(false)
  const key = visitQueryKey(patient.pid)
  const visitsQuery = useQuery({
    queryKey: key,
    queryFn: async () => {
      const data = await apiGet<{ visits?: StoredVisit[] }>(
        `/api/patients/${encodeURIComponent(patient.pid)}/visits`
      )
      return (data.visits ?? []).map(toVisitData)
    },
    staleTime: 30_000,
    // Do not replace data while a clinician is entering an active visit.
    refetchOnWindowFocus: false,
  })
  const savedVisits = visitsQuery.data ?? []
  const visitsState = [...savedVisits, ...draftVisits]

  useEffect(() => {
    // A route-param change starts a distinct patient's tab workspace.
    const stored = loadStoredDrafts(patient.pid)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraftVisits(stored.drafts)
    setCarryInfo(stored.carry)
    setActive("overview")
    autoStartConsumed.current = false
  }, [patient.pid])

  // Drafts autosave locally so a reload or accidental navigation never loses
  // entered work. Entries are removed as drafts are saved or discarded.
  useEffect(() => {
    try {
      if (draftVisits.length === 0) {
        localStorage.removeItem(draftStorageKey(patient.pid))
      } else {
        localStorage.setItem(
          draftStorageKey(patient.pid),
          JSON.stringify({ drafts: draftVisits, carry: carryInfo })
        )
      }
    } catch {
      // Quota or private mode — drafts stay in memory for this session.
    }
  }, [draftVisits, carryInfo, patient.pid])

  const saveVisitMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: VisitValues }) => {
      const isNewVisit = id.startsWith("new-visit-")
      const response = isNewVisit
        ? await apiPost<{ visit: StoredVisit }>(
            `/api/patients/${encodeURIComponent(patient.pid)}/visits`,
            values
          )
        : await apiPatch<{ visit: StoredVisit }>(
            `/api/patients/${encodeURIComponent(patient.pid)}/visits/${encodeURIComponent(id)}`,
            values
          )
      return { id, savedVisit: toVisitData(response.visit) }
    },
    onSuccess: ({ id, savedVisit }) => {
      queryClient.setQueryData<VisitData[]>(key, (current = []) => {
        const existingIndex = current.findIndex((visit) => visit.id === id)
        if (existingIndex === -1) return [...current, savedVisit]
        return current.map((visit) =>
          visit.id === id ? savedVisit : visit
        )
      })
      setDraftVisits((current) => current.filter((visit) => visit.id !== id))
      setCarryInfo((current) => {
        if (!(id in current)) return current
        const next = { ...current }
        delete next[id]
        return next
      })
      setActive((current) => (current === id ? savedVisit.id : current))
      void queryClient.invalidateQueries({ queryKey: key })
    },
  })

  function handleAddVisit() {
    onAddVisit?.()
    const today = todayISTDate()
    const id = `new-visit-${Date.now()}`
    const lastSaved = savedVisits[0]
    setDraftVisits((prev) => [...prev, buildPrefilledDraft(lastSaved, today, id)])
    if (lastSaved) {
      setCarryInfo((prev) => ({ ...prev, [id]: lastSaved.label }))
    }
    setActive(id)
  }

  async function handleSaveVisit(id: string, values: VisitValues) {
    await saveVisitMutation.mutateAsync({ id, values })
  }

  // Draft only: discard the tab (accidental-click escape).
  // Saved visits never reach here — their Cancel reverts to the
  // locked view inside VisitForm (Option A), data is kept.
  function handleCancelVisit(id: string) {
    const remaining = visitsState.filter((d) => d.id !== id)
    setDraftVisits((current) => current.filter((visit) => visit.id !== id))
    setCarryInfo((current) => {
      if (!(id in current)) return current
      const next = { ...current }
      delete next[id]
      return next
    })
    if (active === id) {
      setActive(
        remaining.length ? remaining[remaining.length - 1].id : "overview"
      )
    }
  }

  // Queue "Start visit" (?newVisit=1): open one pre-filled draft once visits
  // have loaded. Guarded so cancelling the draft doesn't re-trigger it.
  useEffect(() => {
    if (
      !autoStartNewVisit ||
      autoStartConsumed.current ||
      visitsQuery.isLoading ||
      draftVisits.length > 0
    ) {
      return
    }
    autoStartConsumed.current = true
    handleAddVisit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartNewVisit, visitsQuery.isLoading, draftVisits.length])

  return (
    <Tabs value={active} onValueChange={setActive} className="w-full">
      <div className="flex items-center gap-2">
        <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto overflow-y-hidden md:flex-none md:overflow-visible">
          <TabsList className="w-max min-w-full md:min-w-0">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {visitsState.map((d) => (
              <TabsTrigger key={d.id} value={d.id}>
                {d.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {active === "overview" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            disabled={visitsQuery.isLoading}
          >
            <Printer />
            Print
          </Button>
        )}
        <Button
          size="sm"
          onClick={handleAddVisit}
          className="ml-auto shrink-0"
        >
          + Add Visit
        </Button>
      </div>
      {visitsQuery.error && (
        <p role="alert" className="text-sm text-destructive">
          {visitsQuery.error instanceof Error
            ? visitsQuery.error.message
            : "Couldn’t load visits."}
        </p>
      )}
      <TabsContent value="overview" className="patient-overview-print">
        <PatientOverview patient={patient} visits={visitsState} />
      </TabsContent>
      {visitsState.map((d) => (
        <TabsContent key={d.id} value={d.id}>
          <VisitForm
            visit={d}
            lastSavedVisit={savedVisits[0] ?? null}
            prefilledFrom={carryInfo[d.id]}
            onSave={(values) => handleSaveVisit(d.id, values)}
            onCancel={() => handleCancelVisit(d.id)}
          />
        </TabsContent>
      ))}
    </Tabs>
  )
}
