import { useState } from "react"
import type { FormEvent } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Activity, ArrowRight, CalendarDays, MapPin, UserRound } from "lucide-react"
import { toast } from "sonner"
import { apiPatch } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  portalKeys,
  type PortalMe,
  type PortalProfile,
} from "../portal-queries"

type ProfileResponse = {
  profile: PortalProfile
  onboarded: boolean
}

export function PatientOnboarding({ me }: { me: PortalMe }) {
  const queryClient = useQueryClient()
  const [fullName, setFullName] = useState(me.profile.fullName)
  const [age, setAge] = useState(
    me.profile.ageYears != null ? String(me.profile.ageYears) : ""
  )
  const [address, setAddress] = useState(me.profile.address ?? "")
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      apiPatch<ProfileResponse>("/api/portal/profile", {
        fullName: fullName.trim(),
        ageYears: Number(age),
        address: address.trim(),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<PortalMe>(portalKeys.me, (current) =>
        current
          ? {
              ...current,
              onboarded: true,
              profile: data.profile,
              user: { ...current.user, name: data.profile.fullName },
            }
          : current
      )
      void queryClient.invalidateQueries({ queryKey: portalKeys.all })
      toast.success("Profile saved")
    },
    onError: (err) => {
      setError(
        err instanceof Error ? err.message : "Unable to save your profile."
      )
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const cleanName = fullName.trim()
    if (cleanName.length < 2) {
      setError("Enter your full name.")
      return
    }
    const ageNumber = Number(age)
    if (!Number.isInteger(ageNumber) || ageNumber < 0 || ageNumber > 130) {
      setError("Enter a valid age.")
      return
    }
    if (address.trim().length < 3) {
      setError("Enter your address.")
      return
    }

    mutation.mutate()
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-patient-page px-5 py-10 font-patient text-patient-navy">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-[22px] bg-patient-blue text-white shadow-[0_12px_28px_rgba(8,67,197,0.24)]">
            <Activity className="size-7" strokeWidth={2.2} />
          </div>
          <p className="mt-4 text-[10px] font-bold tracking-[0.16em] text-patient-navy/35 uppercase">
            Patient portal
          </p>
          <h1 className="mt-1 text-[30px] leading-9 font-extrabold tracking-[-1px]">
            Tell us about you
          </h1>
          <p className="mt-2 max-w-sm text-[12.5px] leading-5 font-medium text-patient-navy/55">
            This is saved once so you never have to enter it again. You can
            update it at the clinic later.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[28px] bg-white p-5 shadow-[0_18px_44px_rgba(10,26,75,0.10)] sm:p-6"
        >
          <div className="grid gap-4">
            <label className="grid gap-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                <UserRound className="size-3.5" />
                Full name
              </span>
              <Input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Your full name"
                autoComplete="name"
                className="h-12 rounded-full border-0 bg-patient-track/45 px-4 text-[13px] font-semibold shadow-none placeholder:font-medium placeholder:text-patient-navy/35 focus-visible:ring-2 focus-visible:ring-patient-blue/40"
              />
            </label>

            <label className="grid gap-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                <CalendarDays className="size-3.5" />
                Age
              </span>
              <Input
                value={age}
                onChange={(event) =>
                  setAge(event.target.value.replace(/[^\d]/g, "").slice(0, 3))
                }
                placeholder="Age in years"
                inputMode="numeric"
                className="h-12 rounded-full border-0 bg-patient-track/45 px-4 text-[13px] font-semibold shadow-none placeholder:font-medium placeholder:text-patient-navy/35 focus-visible:ring-2 focus-visible:ring-patient-blue/40"
              />
            </label>

            <label className="grid gap-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-patient-navy/40 uppercase">
                <MapPin className="size-3.5" />
                Address
              </span>
              <Textarea
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="House, street, area, city"
                rows={3}
                className="min-h-24 resize-none rounded-[20px] border-0 bg-patient-track/45 px-4 py-3 text-[13px] font-semibold shadow-none placeholder:font-medium placeholder:text-patient-navy/35 focus-visible:ring-2 focus-visible:ring-patient-blue/40"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-[16px] bg-patient-coral/50 px-3.5 py-2.5 text-[11.5px] font-semibold text-patient-navy"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              disabled={mutation.isPending}
              className={cn(
                "h-12 w-full rounded-full bg-patient-blue text-[13px] font-bold text-white shadow-[0_12px_24px_rgba(8,67,197,0.24)] hover:bg-patient-blue-deep",
                mutation.isPending && "opacity-70"
              )}
            >
              {mutation.isPending ? "Saving…" : "Continue to portal"}
              {!mutation.isPending && <ArrowRight className="ml-1 size-4" />}
            </Button>
          </div>
        </form>

        <p className="mt-4 text-center text-[10px] font-medium text-patient-navy/35">
          Your mobile number is already verified.
        </p>
      </div>
    </div>
  )
}
