import { useEffect, useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { normalizePhone } from "@repo/shared/phone"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient, getSession } from "@/lib/auth-client"
import { Logo } from "./Logo"

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const navigate = useNavigate()
  const [otpPhone, setOtpPhone] = useState("")
  const [otpCode, setOtpCode] = useState("")
  const [otpStep, setOtpStep] = useState<"phone" | "code">("phone")
  const [otpBusy, setOtpBusy] = useState<"send" | "verify" | null>(null)
  const [otpError, setOtpError] = useState<string | null>(null)
  const [otpNotice, setOtpNotice] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(
      () => setResendIn((current) => Math.max(0, current - 1)),
      1000
    )
    return () => window.clearTimeout(timer)
  }, [resendIn])

  function resetOtpNumber() {
    setOtpStep("phone")
    setOtpCode("")
    setOtpNotice(null)
    setOtpError(null)
    setResendIn(0)
  }

  async function handleSendOtp() {
    const phone = normalizePhone(otpPhone)
    if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
      setOtpError("Enter a valid 10-digit mobile number.")
      return
    }

    setOtpBusy("send")
    setOtpError(null)
    setOtpNotice(null)

    try {
      const res = await authClient.phoneNumber.sendOtp({
        phoneNumber: phone,
      })
      if (res.error) {
        setOtpError(
          res.error.message || "Unable to send the code. Please try again."
        )
        return
      }
      setOtpPhone(phone)
      setOtpStep("code")
      setOtpCode("")
      setOtpNotice(`A 6-digit code was sent to ${phone}.`)
      setResendIn(60)
    } catch (err: unknown) {
      setOtpError(
        err instanceof Error
          ? err.message
          : "Unable to send the code. Please try again."
      )
    } finally {
      setOtpBusy(null)
    }
  }

  async function handleVerifyOtp() {
    const phone = normalizePhone(otpPhone)
    const code = otpCode.trim()
    if (!phone) {
      setOtpError("Enter a valid 10-digit mobile number.")
      return
    }
    if (!/^\d{6}$/.test(code)) {
      setOtpError("Enter the 6-digit code from the SMS.")
      return
    }

    setOtpBusy("verify")
    setOtpError(null)

    try {
      const res = await authClient.phoneNumber.verify({
        phoneNumber: phone,
        code,
      })
      if (res.error) {
        setOtpError(
          res.error.message || "The code is incorrect or has expired."
        )
        return
      }

      const { data: session } = await getSession()
      navigate({
        to: session?.user.role === "user" ? "/patient" : "/",
      })
    } catch (err: unknown) {
      setOtpError(
        err instanceof Error
          ? err.message
          : "Unable to verify the code. Please try again."
      )
    } finally {
      setOtpBusy(null)
    }
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="overflow-hidden p-0">
        <CardContent className="grid p-0 md:grid-cols-2">
          <form
            className="p-6 md:p-8"
            onSubmit={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (otpStep === "phone") {
                void handleSendOtp()
              } else {
                void handleVerifyOtp()
              }
            }}
          >
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h1 className="text-2xl font-bold">Patient login</h1>
                <p className="text-sm text-balance text-muted-foreground">
                  Enter your mobile number to receive a one-time code.
                </p>
              </div>

              {otpError && (
                <div className="rounded-md bg-destructive/15 p-3 text-sm font-medium text-destructive">
                  {otpError}
                </div>
              )}
              {otpNotice && (
                <div className="rounded-md bg-muted p-3 text-sm font-medium text-muted-foreground">
                  {otpNotice}
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="otp-phone">Mobile number</FieldLabel>
                <Input
                  id="otp-phone"
                  name="otp-phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="9123456789"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  disabled={otpStep === "code" || otpBusy !== null}
                  autoComplete="tel"
                />
                <FieldDescription>
                  We’ll text a 6-digit login code to this number. New patients
                  are signed up automatically.
                </FieldDescription>
              </Field>

              {otpStep === "code" && (
                <Field>
                  <FieldLabel htmlFor="otp-code">6-digit code</FieldLabel>
                  <Input
                    id="otp-code"
                    name="otp-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    autoComplete="one-time-code"
                  />
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={resetOtpNumber}
                      disabled={otpBusy !== null}
                      className="font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      Use a different number
                    </button>
                    {resendIn > 0 ? (
                      <span className="text-muted-foreground">
                        Resend in {resendIn}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={otpBusy !== null}
                        className="font-medium text-primary hover:underline disabled:opacity-50"
                      >
                        Resend code
                      </button>
                    )}
                  </div>
                </Field>
              )}

              <Field>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    otpBusy !== null ||
                    (otpStep === "code" && otpCode.length !== 6)
                  }
                >
                  {otpStep === "phone"
                    ? otpBusy === "send"
                      ? "Sending OTP..."
                      : "Send OTP"
                    : otpBusy === "verify"
                      ? "Verifying..."
                      : "Verify & sign in"}
                </Button>
              </Field>

              <FieldDescription className="text-center">
                Clinic staff?{" "}
                <Link to="/staff/login">Sign in with staff credentials</Link>
              </FieldDescription>
            </FieldGroup>
          </form>

          <div className="relative hidden items-center justify-center bg-muted p-8 md:flex">
            <Logo className="size-60 text-primary" />
          </div>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center text-xs">
        By clicking continue, you agree to our <a href="#">Terms of Service</a>{" "}
        and <a href="#">Privacy Policy</a>.
      </FieldDescription>
    </div>
  )
}
