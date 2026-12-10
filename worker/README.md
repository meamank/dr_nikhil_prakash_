# Clinic Worker

Install dependencies, apply local migrations, and start the Worker:

```bash
bun install
bun run db:migrate:local
bun run dev
```

### Local assets and `spawn EBADF`

Production serves the built SPA from `../dashboard/dist`. That folder contains
roughly 15,000 generated medicine-catalogue JSON files, and `wrangler dev` can
fail with `spawn EBADF` on macOS while scanning it. The `dev` script therefore
overrides the assets directory with the empty `.dev-assets/` folder:

```bash
wrangler dev --assets .dev-assets
```

The Worker serves `/api/*`; run the dashboard separately with Vite on
`http://localhost:5173`. The full `[assets]` directory is still used by
`wrangler deploy`.

## SMS OTP login (APITxT)

Better Auth's phone-number plugin generates and verifies the code; the Worker
only delivers it through APITxT.

Local development (`.dev.vars`):

```dotenv
APITXT_AUTH_KEY=""
APITXT_DEV_LOG_OTP="true"
```

With the key empty and `APITXT_DEV_LOG_OTP=true`, the OTP is printed to the
Wrangler console instead of sending an SMS.

Production:

```bash
bunx wrangler secret put APITXT_AUTH_KEY
```

The code sends `POST https://apitxt.com/api/sendOTP` with the mobile number in
`91XXXXXXXXXX` form and `channel=sms`. Configure the default SMS OTP template
and sender in the APITxT dashboard, or set `APITXT_TEMPLATE_ID` to use a
specific SMS template. Sends are throttled to one per mobile per minute and five
per mobile per ten minutes.

Public password sign-up is disabled. A new patient signs in with OTP, then the
portal asks for name, age and address once. Staff and admins continue to use
password credentials; patient password sign-in is rejected by the Worker.

## WhatsApp booking OTP

Create `worker/.dev.vars` for local testing (this file is gitignored):

```dotenv
WHATSAPP_TOKEN=your_meta_access_token
WHATSAPP_PHONE_NUMBER_ID=your_test_phone_number_id
WHATSAPP_OTP_TEMPLATE=appointment_booking
WHATSAPP_BOOKING_TEMPLATE=appointment_confirm
WHATSAPP_TEMPLATE_LANGUAGE=en_US
WHATSAPP_API_VERSION=v21.0
WHATSAPP_WEBHOOK_VERIFY_TOKEN=generate_a_long_random_value
META_APP_SECRET=your_meta_app_secret
```

The WhatsApp Business Account ID is used to manage templates and phone numbers
in Meta. Sending messages uses the Phone Number ID. In Meta test mode, add the
mobile entered on the website to the allowed recipient list in the WhatsApp API
setup screen.

For production, store sensitive values as Worker secrets:

```bash
bunx wrangler secret put WHATSAPP_TOKEN
bunx wrangler secret put WHATSAPP_PHONE_NUMBER_ID
bunx wrangler secret put WHATSAPP_WEBHOOK_VERIFY_TOKEN
bunx wrangler secret put META_APP_SECRET
```

Template names, language, and Graph API version can be non-secret Worker vars.
The OTP template must be an approved Utility template with three body
parameters: patient name, doctor name, and the six-letter code. Its phone
number button is static and needs no send-time parameter. The booking
confirmation template is optional; failure to send it does not roll back a
confirmed appointment.

Configure the Meta production webhook with:

```text
Callback URL: https://portal.drnikhilprakash.com/api/whatsapp/webhook
Verify token: the exact WHATSAPP_WEBHOOK_VERIFY_TOKEN value
Webhook field: messages
```

The verification token is a secret value you create. The Meta App Secret is
found under App settings > Basic and is used to validate every POST webhook
signature. Leave the client-certificate option disabled.
