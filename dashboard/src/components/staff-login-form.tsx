import { useState } from "react"
import { useForm } from "@tanstack/react-form"
import { Link, useNavigate } from "@tanstack/react-router"
import { z } from "zod"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldDescription,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { getSession, loginWithIdentifier } from "@/lib/auth-client"
import { Logo } from "./Logo"

const identifierSchema = z
  .string()
  .trim()
  .min(3, "Username or email is required")

const passwordSchema = z
  .string()
  .min(1, "Password is required")
  .min(8, "Password must be at least 8 characters")

const staffLoginSchema = z.object({
  identifier: identifierSchema,
  password: passwordSchema,
})

export type StaffLoginFormValues = z.infer<typeof staffLoginSchema>

export function StaffLoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm({
    defaultValues: {
      identifier: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      setServerError(null)

      const parsed = staffLoginSchema.safeParse(value)
      if (!parsed.success) {
        setServerError(parsed.error.issues[0]?.message || "Validation failed")
        return
      }

      try {
        const res = await loginWithIdentifier(
          parsed.data.identifier,
          parsed.data.password
        )

        if (res?.error) {
          setServerError(
            res.error.message || "Invalid credentials. Please try again."
          )
          return
        }

        const { data: session } = await getSession()
        navigate({
          to: session?.user.role === "user" ? "/patient" : "/",
        })
      } catch (err: unknown) {
        setServerError(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred during login."
        )
      }
    },
  })

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="overflow-hidden p-0">
        <CardContent className="grid p-0 md:grid-cols-2">
          <form
            className="p-6 md:p-8"
            onSubmit={(e) => {
              e.preventDefault()
              e.stopPropagation()
              form.handleSubmit()
            }}
          >
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h1 className="text-2xl font-bold">Staff login</h1>
                <p className="text-sm text-balance text-muted-foreground">
                  Use your clinic credentials to open the workspace.
                </p>
              </div>

              {serverError && (
                <div className="rounded-md bg-destructive/15 p-3 text-sm font-medium text-destructive">
                  {serverError}
                </div>
              )}

              <form.Field
                name="identifier"
                validators={{
                  onChange: ({ value }) => {
                    const result = identifierSchema.safeParse(value)
                    return result.success
                      ? undefined
                      : result.error.issues[0]?.message
                  },
                }}
              >
                {(field) => {
                  const hasError =
                    field.state.meta.isTouched &&
                    field.state.meta.errors.length > 0
                  return (
                    <Field data-invalid={hasError}>
                      <FieldLabel htmlFor={field.name}>
                        Username / Email / Phone
                      </FieldLabel>
                      <Input
                        id={field.name}
                        name={field.name}
                        type="text"
                        placeholder="admin or staff@example.com"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        autoComplete="username"
                      />
                      {hasError && (
                        <FieldError
                          errors={field.state.meta.errors.map((msg) => ({
                            message: msg,
                          }))}
                        />
                      )}
                    </Field>
                  )
                }}
              </form.Field>

              <form.Field
                name="password"
                validators={{
                  onChange: ({ value }) => {
                    const result = passwordSchema.safeParse(value)
                    return result.success
                      ? undefined
                      : result.error.issues[0]?.message
                  },
                }}
              >
                {(field) => {
                  const hasError =
                    field.state.meta.isTouched &&
                    field.state.meta.errors.length > 0
                  return (
                    <Field data-invalid={hasError}>
                      <div className="flex items-center justify-between">
                        <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                        <Link
                          to="/forgot-password"
                          className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:underline"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <Input
                        id={field.name}
                        name={field.name}
                        type="password"
                        placeholder="••••••••"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        autoComplete="current-password"
                      />
                      {hasError && (
                        <FieldError
                          errors={field.state.meta.errors.map((msg) => ({
                            message: msg,
                          }))}
                        />
                      )}
                    </Field>
                  )
                }}
              </form.Field>

              <form.Subscribe
                selector={(state) => [state.canSubmit, state.isSubmitting]}
              >
                {([canSubmit, isSubmitting]) => (
                  <Field>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={!canSubmit || isSubmitting}
                    >
                      {isSubmitting ? "Signing in..." : "Sign in"}
                    </Button>
                  </Field>
                )}
              </form.Subscribe>

              <FieldDescription className="text-center">
                Patient?{" "}
                <Link to="/login">Sign in with your mobile OTP</Link>
              </FieldDescription>
            </FieldGroup>
          </form>

          <div className="relative hidden items-center justify-center bg-muted p-8 md:flex">
            <Logo className="size-60 text-primary" />
          </div>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center text-xs">
        Staff access is limited to clinic administrators and staff.
      </FieldDescription>
    </div>
  )
}
