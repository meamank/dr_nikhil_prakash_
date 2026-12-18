import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { apiBase, apiGet } from "@/lib/api"
import {
  canvasToJpeg,
  captureVideoFrame,
  decodeRxImage,
  renderProcessed,
} from "@/lib/rx-image"

export type RxScanRef = {
  id: string
  status: string
  imageUrl: string
}

type Step = "choose" | "camera" | "preview"

/**
 * Prescription capture (Pipeline 1) — runs right after "+ Add Visit".
 * Upload a file or shoot with the camera/document-camera, align inside the
 * A4/A5 guide, rotate if needed, then upload. The server stores the original
 * and opens a scan draft; text extraction lands in Phase 2.
 */
export function RxCaptureDialog({
  open,
  onOpenChange,
  patientPid,
  purpose = "visit",
  onUploaded,
  onSkip,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  // Omit for the new-patient flow: the scan stays unassigned until the
  // verified extraction creates the patient record.
  patientPid?: string
  purpose?: "visit" | "patient"
  onUploaded: (scan: RxScanRef) => void
  onSkip: () => void
}) {
  const [step, setStep] = useState<Step>("choose")
  const [rotation, setRotation] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [setupHint, setSetupHint] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  // The source bitmap is render input only (never rendered itself), so it
  // lives in a ref; previewUrl/rotation/steps stay in state.
  const bitmapRef = useRef<ImageBitmap | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  // The parent mounts this dialog only while it is open, so state starts
  // fresh on every capture. Release camera + bitmap memory on unmount.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      bitmapRef.current?.close()
      bitmapRef.current = null
    }
  }, [])

  function regenerate(source: ImageBitmap, rotationDeg: number) {
    try {
      setPreviewUrl(
        renderProcessed(source, rotationDeg).toDataURL("image/jpeg", 0.85)
      )
    } catch {
      setError("Could not process that photo")
    }
  }

  function takeBitmap(next: ImageBitmap) {
    bitmapRef.current?.close()
    bitmapRef.current = next
    setRotation(0)
    setStep("preview")
    regenerate(next, 0)
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      takeBitmap(await decodeRxImage(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file")
    }
  }

  async function startCamera() {
    setCameraError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1920 },
          height: { ideal: 2560 },
        },
        audio: false,
      })
      streamRef.current = stream
      setStep("camera")
      // Attach on the next frame so the <video> element exists.
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => null)
        }
      })
    } catch {
      setCameraError(
        "Camera is unavailable (needs HTTPS/localhost + permission). Use photo upload instead."
      )
    }
  }

  async function diagnoseSetup() {
    try {
      const debug = await apiGet<{
        keyConfigured?: boolean
        keyHint?: string | null
      }>("/api/v1/prescriptions/debug")
      if (!debug.keyConfigured) {
        setSetupHint(
          "No Gemini API key on the server — add it to worker/.dev.vars locally or `wrangler secret put GEMINI_API_KEY` in production, then retry."
        )
      } else {
        setSetupHint(
          `Key ${debug.keyHint ?? "set"} is configured — the failure is upstream. Check worker logs for “rx-extract upstream”.`
        )
      }
    } catch {
      // Diagnosis is best-effort; the upload error above stands on its own.
    }
  }

  async function shoot() {
    if (!videoRef.current) return
    setError(null)
    try {
      takeBitmap(await captureVideoFrame(videoRef.current))
      stopCamera()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not capture a frame")
    }
  }

  function rotate(delta: number) {
    const bitmap = bitmapRef.current
    if (!bitmap) return
    const next = rotation + delta
    setRotation(next)
    regenerate(bitmap, next)
  }

  async function upload() {
    const bitmap = bitmapRef.current
    if (!bitmap || uploading) return
    setUploading(true)
    setError(null)
    setSetupHint(null)
    try {
      const blob = await canvasToJpeg(renderProcessed(bitmap, rotation))
      const form = new FormData()
      form.append("image", blob, "prescription.jpg")
      if (patientPid) form.append("patientPid", patientPid)
      const res = await fetch(`${apiBase()}/api/v1/prescriptions/extract`, {
        method: "POST",
        credentials: "include",
        body: form,
      })
      const data = (await res.json().catch(() => null)) as {
        scan?: RxScanRef
        error?: string
      } | null
      if (res.status === 502 && data?.scan) {
        // Photo saved, machine reading failed — still start the visit with
        // the photo attached; extraction can be retried from the visit.
        toast.warning(
          purpose === "patient"
            ? "Photo saved, but reading failed — enter the patient manually"
            : "Photo saved, but reading failed — retry from the visit"
        )
        onUploaded(data.scan)
        return
      }
      if (!res.ok || !data?.scan) {
        throw new Error(data?.error ?? `Upload failed (${res.status})`)
      }
      onUploaded(data.scan)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed, try again")
      void diagnoseSetup()
    } finally {
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {purpose === "patient"
              ? "New patient — prescription photo"
              : "New visit — prescription photo"}
          </DialogTitle>
          <DialogDescription>
            {purpose === "patient"
              ? "Photograph the paper prescription first; patient details and the visit are filled from it. Or skip and enter the patient manually."
              : "Photograph the paper prescription first; its text will be extracted automatically. Or skip and enter the visit manually."}
          </DialogDescription>
        </DialogHeader>

        {step === "choose" && (
          <div className="grid gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Upload prescription photo"
              onChange={(event) => {
                void handleFile(event.target.files?.[0])
                event.target.value = ""
              }}
            />
            <Button type="button" onClick={() => fileRef.current?.click()}>
              Upload photo
            </Button>
            <Button type="button" variant="outline" onClick={startCamera}>
              Use camera
            </Button>
            {cameraError && (
              <p role="alert" className="text-xs text-destructive">
                {cameraError}
              </p>
            )}
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <button
              type="button"
              className="justify-self-center text-xs font-medium text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4"
              onClick={onSkip}
            >
              {purpose === "patient"
                ? "Skip — enter patient manually"
                : "Skip — enter visit manually"}
            </button>
          </div>
        )}

        {step === "camera" && (
          <div className="grid gap-3">
            <div className="relative overflow-hidden rounded-lg bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="aspect-[3/4] w-full object-cover"
              />
              {/* A4/A5 alignment guide (all A-series share the 1:√2 ratio). */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 grid place-items-center"
              >
                <div className="h-[86%] aspect-[0.7071] rounded-sm border-2 border-dashed border-white/90" />
              </div>
              <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-xs font-medium text-white drop-shadow">
                Fit the prescription inside the frame
              </p>
            </div>
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  stopCamera()
                  setStep("choose")
                }}
              >
                Back
              </Button>
              <Button type="button" className="flex-1" onClick={shoot}>
                Capture
              </Button>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="grid gap-3">
            <div className="grid place-items-center rounded-lg border bg-muted/40 p-2">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Processed prescription preview"
                  className="max-h-[46vh] w-auto rounded object-contain"
                />
              ) : (
                <p className="py-8 text-xs text-muted-foreground">
                  Processing…
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Rotate</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => rotate(-90)}
              >
                ⟲ 90°
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => rotate(90)}
              >
                90° ⟳
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => setStep("choose")}
              >
                Retake
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            {setupHint && (
              <p className="rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
                {setupHint}
              </p>
            )}
            <Button type="button" onClick={upload} disabled={uploading}>
              {uploading
                ? "Uploading & reading…"
                : purpose === "patient"
                  ? "Use photo — continue"
                  : "Use photo — start visit"}
            </Button>
            {!uploading && (
              <p className="text-xs text-muted-foreground">
                Reading the prescription takes a few seconds.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
