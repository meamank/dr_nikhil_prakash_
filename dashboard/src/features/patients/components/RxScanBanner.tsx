import { useQuery } from "@tanstack/react-query"
import { apiGet, apiBase } from "@/lib/api"

type ScanDetails = {
  id: string
  status: string
  imageUrl: string
}

/**
 * Attached-photo strip at the top of a photo-started visit draft.
 * Phase 1 shows the thumbnail + queued state; Phase 4 turns this into the
 * verification entry point (review extracted fields against the photo).
 */
export function RxScanBanner({
  scanId,
  onReview,
}: {
  scanId: string
  onReview?: (scanId: string) => void
}) {
  const scanQuery = useQuery({
    queryKey: ["rx-scan", scanId],
    queryFn: () =>
      apiGet<{ scan: ScanDetails }>(
        `/api/v1/prescriptions/${encodeURIComponent(scanId)}`
      ),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
  const scan = scanQuery.data?.scan

  return (
    <div className="mb-4 flex items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 p-2.5 dark:border-sky-900 dark:bg-sky-950">
      {scan ? (
        <img
          src={`${apiBase()}${scan.imageUrl}`}
          alt="Attached prescription photo"
          className="h-16 w-12 shrink-0 rounded border object-cover"
        />
      ) : (
        <div className="h-16 w-12 shrink-0 animate-pulse rounded border bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-sky-900 dark:text-sky-100">
          Prescription photo attached
        </p>
        <p className="text-xs text-sky-800 dark:text-sky-200">
          {scanQuery.isLoading
            ? "Loading photo…"
            : scanQuery.isError
              ? "Could not load the photo."
              : scan?.status === "uploaded"
                ? "Queued for text extraction — enter details manually for now."
                : scan?.status === "retake_required"
                  ? "Photo is unusable for reading — please retake it."
                  : scan?.status === "draft_extracted"
                    ? "Text extracted — verification opens in the next update."
                    : `Extraction status: ${scan?.status}`}
        </p>
      </div>
      {scan && (
        <a
          href={`${apiBase()}${scan.imageUrl}`}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-xs font-medium text-sky-900 hover:underline hover:underline-offset-4 dark:text-sky-100"
        >
          View
        </a>
      )}
      {scan && onReview && scan.status !== "uploaded" && (
        <button
          type="button"
          onClick={() => onReview(scan.id)}
          className="shrink-0 rounded-md bg-sky-700 px-2 py-1 text-xs font-semibold text-white hover:bg-sky-800"
        >
          Review & verify
        </button>
      )}
    </div>
  )
}
