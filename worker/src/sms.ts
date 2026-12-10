import { normalizePhone } from "@repo/shared"
import type { Env } from "./auth"

const APITXT_OTP_URL = "https://apitxt.com/api/sendOTP"

type ApiTxtResponse = {
  status?: string | number
  message?: string
  data?: { request_id?: string }
}

function normalizeIndianMobile(value: string): string | null {
  const normalized = normalizePhone(value)
  return normalized && /^[6-9]\d{9}$/.test(normalized) ? normalized : null
}

/**
 * Sends an OTP SMS through APITxT.
 *
 * APITxT is send-only: Better Auth generates and stores the code, and this
 * helper just delivers it. The same key is used for every channel, so the
 * `channel` parameter keeps this path on SMS even if WhatsApp is added later.
 */
export async function sendSmsOtp(
  env: Pick<
    Env,
    "APITXT_AUTH_KEY" | "APITXT_DEV_LOG_OTP" | "APITXT_TEMPLATE_ID"
  >,
  phoneNumber: string,
  code: string,
): Promise<void> {
  const mobile = normalizeIndianMobile(phoneNumber)
  if (!mobile) {
    throw new Error("Enter a valid 10-digit mobile number.")
  }

  if (!env.APITXT_AUTH_KEY) {
    // Local development can still exercise the full OTP flow without spending
    // SMS credits. Production must configure APITXT_AUTH_KEY.
    if (env.APITXT_DEV_LOG_OTP === "true") {
      console.log(`[sms-otp] ${mobile} → ${code}`)
      return
    }
    throw new Error("SMS OTP is not configured. Set APITXT_AUTH_KEY.")
  }

  const body = new URLSearchParams({
    authkey: env.APITXT_AUTH_KEY,
    mobile: `91${mobile}`,
    otp: code,
    channel: "sms",
    country: "91",
  })
  if (env.APITXT_TEMPLATE_ID) {
    body.set("template_id", env.APITXT_TEMPLATE_ID)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)

  let response: Response
  try {
    response = await fetch(APITXT_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: controller.signal,
    })
  } catch (error) {
    throw new Error(
      error instanceof Error && error.name === "AbortError"
        ? "The SMS provider timed out. Please try again."
        : "Unable to reach the SMS provider. Please try again.",
    )
  } finally {
    clearTimeout(timer)
  }

  const text = await response.text().catch(() => "")
  let payload: ApiTxtResponse | null = null
  try {
    payload = text ? (JSON.parse(text) as ApiTxtResponse) : null
  } catch {
    // APITxT sometimes returns an HTML error page for gateway failures.
  }

  const success =
    response.ok &&
    (payload?.status === "success" || payload?.status === 200)

  if (!success) {
    const detail = payload?.message?.trim() || text.trim().slice(0, 140)
    throw new Error(
      detail
        ? `SMS provider error: ${detail}`
        : `The SMS provider rejected the request (${response.status}).`,
    )
  }

  if (payload?.data?.request_id) {
    console.log(`[sms-otp] sent ${payload.data.request_id} to ${mobile}`)
  }
}
