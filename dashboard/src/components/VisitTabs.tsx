import { useEffect, useRef, useState } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PatientOverview } from "@/features/patients/components/PatientOverview"
import { RxCaptureDialog } from "@/features/patients/components/RxCaptureDialog"
import { RxVerifyPanel } from "@/features/patients/components/RxVerifyPanel"
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api"
import { Printer } from "lucide-react"
import { toast } from "sonner"
import { emptyVisitValues } from "@/features/patients/lib/apply-extraction"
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
    scanId: details.scanId ?? null,
    id: visit.id,
    visitDate: visit.visitDate,
    label: formatVisitLabel(visit.visitDate),
    status: "saved",
  } as VisitData
}

function visitQueryKey(pid: string) {
  return ["patient", pid, "visits"] as const
}

const EMPTY_VISITS: VisitData[] = []

export function VisitTabs({
  patient,
  onAddVisit,
  autoOpenCapture,
  initialVisitId,
}: {
  patient: PatientTabInfo
  // Kept optional for backwards-compat: backend appointments are NOT
  // auto-rendered as tabs — the profile starts with Overview only.
  visits?: VisitTabItem[]
  onAddVisit?: () => void
  // ?addVisit=1 opens the Add Visit capture flow immediately (used by the
  // appointments queue "Add Visit" action).
  autoOpenCapture?: boolean
  // ?visit=<id> opens that saved visit tab (used after creating a visit).
  initialVisitId?: string
}) {
  const queryClient = useQueryClient()
  const [draftVisits, setDraftVisits] = useState<VisitData[]>([])
  const [active, setActive] = useState("overview")
  const [captureOpen, setCaptureOpen] = useState(false)
  const autoOpenedRef = useRef(false)
  const initialVisitApplied = useRef(false)
  const [verifying, setVerifying] = useState<{
    scanId: string
    visitId: string
    base: VisitValues
  } | null>(null)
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
  const savedVisits = visitsQuery.data ?? EMPTY_VISITS
  const visitsState = [...savedVisits, ...draftVisits]

  useEffect(() => {
    // A route-param change starts a distinct patient's tab workspace.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraftVisits([])
    setActive("overview")
    autoOpenedRef.current = false
    initialVisitApplied.current = false
  }, [patient.pid, initialVisitId])

  useEffect(() => {
    // Deep link from the appointments queue: open capture once per patient.
    if (autoOpenCapture && !autoOpenedRef.current) {
      autoOpenedRef.current = true
      setCaptureOpen(true)
    }
  }, [autoOpenCapture, patient.pid])

  useEffect(() => {
    // ?visit=<id> (e.g. just created via Add Visit flow) opens that saved tab
    // once the visits list contains it. Drafts are unaffected.
    if (
      initialVisitId &&
      !initialVisitApplied.current &&
      savedVisits.some((visit) => visit.id === initialVisitId)
    ) {
      initialVisitApplied.current = true
      setActive(initialVisitId)
    }
  }, [initialVisitId, savedVisits])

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
      setActive((current) => (current === id ? savedVisit.id : current))
      void queryClient.invalidateQueries({ queryKey: key })
    },
  })

  function createDraftVisit(scanId: string | null): {
    id: string
    values: VisitValues
  } {
    onAddVisit?.()
    const values: VisitValues = { ...emptyVisitValues(todayISTDate()), scanId }
    const id = `new-visit-${Date.now()}`
    setDraftVisits((prev) => [
      ...prev,
      {
        ...values,
        id,
        label: formatVisitLabel(values.visitDate),
        status: "draft",
      },
    ])
    setActive(id)
    return { id, values }
  }

  function handleAddVisit() {
    // Capture runs first: photo/upload of the paper prescription, then the
    // draft visit opens (photo-attached) or blank for manual entry.
    setCaptureOpen(true)
  }

  async function handleSaveVisit(id: string, values: VisitValues) {
    await saveVisitMutation.mutateAsync({ id, values })
  }

  async function applyVerifiedToDraft(visitId: string, values: VisitValues) {
    // Verification is the review step, so approved content saves straight
    // through — no second pass over the edit form. On failure the merged
    // draft is kept and staff save manually.
    setDraftVisits((current) =>
      current.map((visit) =>
        visit.id === visitId
          ? { ...values, id: visit.id, label: visit.label, status: "draft" as const }
          : visit
      )
    )
    setVerifying(null)
    setActive(visitId)
    try {
      await handleSaveVisit(visitId, values)
      toast.success("Verified & saved", {
        action: {
          label: "Print",
          onClick: () => {
            setActive("overview")
            window.setTimeout(() => window.print(), 350)
          },
        },
      })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Save failed — review the draft"
      )
    }
  }

  // Draft only: discard the tab (accidental-click escape).
  // Saved visits never reach here — their Cancel reverts to the
  // locked view inside VisitForm (Option A), data is kept.
  function handleCancelVisit(id: string) {
    const remaining = visitsState.filter((d) => d.id !== id)
    setDraftVisits((current) => current.filter((visit) => visit.id !== id))
    if (active === id) {
      setActive(
        remaining.length ? remaining[remaining.length - 1].id : "overview"
      )
    }
  }

  function removeVisitTab(id: string) {
    const remaining = visitsState.filter((d) => d.id !== id)
    setDraftVisits((current) => current.filter((visit) => visit.id !== id))
    queryClient.setQueryData<VisitData[]>(key, (current = []) =>
      current.filter((visit) => visit.id !== id)
    )
    if (active === id) {
      setActive(
        remaining.length ? remaining[remaining.length - 1].id : "overview"
      )
    }
  }

  async function handleDeleteVisit(id: string) {
    if (id.startsWith("new-visit-")) {
      // Never persisted — dropping the draft tab is the whole delete.
      removeVisitTab(id)
      return
    }
    await apiDelete(
      `/api/patients/${encodeURIComponent(patient.pid)}/visits/${encodeURIComponent(id)}`
    )
    removeVisitTab(id)
    toast.success("Visit deleted")
  }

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
            onSave={(values) => handleSaveVisit(d.id, values)}
            onCancel={() => handleCancelVisit(d.id)}
            onDelete={() => handleDeleteVisit(d.id)}
            onReviewScan={(scanId, values) =>
              setVerifying({ scanId, visitId: d.id, base: values })
            }
          />
        </TabsContent>
      ))}
      {captureOpen && (
        <RxCaptureDialog
          open
          onOpenChange={(next) => {
            if (!next) setCaptureOpen(false)
          }}
          patientPid={patient.pid}
          onUploaded={(scan) => {
            setCaptureOpen(false)
            const created = createDraftVisit(scan.id)
            // Extraction succeeded (incl. retake-flagged): jump straight
            // into side-by-side verification. Anything else (queued/failed
            // reads) falls back to the manual visit form.
            if (scan.status !== "uploaded") {
              setVerifying({
                scanId: scan.id,
                visitId: created.id,
                base: created.values,
              })
            }
          }}
          onSkip={() => {
            setCaptureOpen(false)
            createDraftVisit(null)
          }}
        />
      )}
      {verifying &&
        (() => {
          const target = visitsState.find(
            (visit) => visit.id === verifying.visitId
          )
          return target ? (
            <RxVerifyPanel
              scanId={verifying.scanId}
              visitId={verifying.visitId}
              baseValues={verifying.base}
              onClose={() => setVerifying(null)}
              onApproved={(visitId, values) => {
                void applyVerifiedToDraft(visitId, values)
              }}
            />
          ) : null
        })()}
    </Tabs>
  )
}
