// Run independently: the other route suites mock the auth module globally.
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { Database, type SQLQueryBindings } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { URL } from "node:url";
import { createAuth, type Env } from "../src/auth";
import app from "../src/index";

// Exercise the production Drizzle D1 adapter and Better Auth against a disposable
// SQLite database; no remote D1, staff credentials, or patient data are used.
const sqlite = new Database(":memory:");
class Statement {
  constructor(
    private sql: string,
    private values: SQLQueryBindings[] = [],
  ) {}
  bind(...values: SQLQueryBindings[]) {
    return new Statement(this.sql, values);
  }
  async raw() {
    return sqlite.query(this.sql).values(...this.values);
  }
  async all() {
    return {
      success: true,
      results: sqlite.query(this.sql).all(...this.values),
      meta: {},
    };
  }
  async run() {
    const result = sqlite.query(this.sql).run(...this.values);
    return {
      success: true,
      results: [],
      meta: {
        changes: result.changes,
        last_row_id: Number(result.lastInsertRowid),
      },
    };
  }
}
const database = {
  prepare: (sql: string) => new Statement(sql),
  batch: (statements: Statement[]) =>
    sqlite.transaction(() => statements.map((statement) => statement.all()))(),
};
const base = "https://portal.drnikhilprakash.com";
const env: Env = {
  DB: database as unknown as D1Database,
  BETTER_AUTH_URL: base,
  BETTER_AUTH_SECRET: "local-integration-test-secret-0123456789-abcdef",
  APITXT_DEV_LOG_OTP: "true",
};
const password = "Local-test-password-8137";
const accounts: Record<string, string> = {};
const request = (path: string, options?: RequestInit) =>
  app.fetch(new Request(base + path, options), env);
const authorization = (token: string) => ({ Authorization: `Bearer ${token}` });
async function signIn(
  username = "native_staff",
  extraHeaders: Record<string, string> = {},
) {
  return request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify({ username, password }),
  });
}
async function otpSignIn(phone: string): Promise<string> {
  const send = await request("/api/auth/phone-number/send-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: phone }),
  });
  expect(send.status).toBe(200);

  const row = sqlite
    .query(
      "SELECT value FROM verification WHERE identifier = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(phone) as { value: string } | null;
  expect(row?.value).toBeTruthy();
  const code = row!.value.split(":")[0]!;

  const verify = await request("/api/auth/phone-number/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: phone, code }),
  });
  expect(verify.status).toBe(200);
  const token = verify.headers.get("set-auth-token");
  expect(token).toBeTruthy();
  return token!;
}

beforeAll(async () => {
  const directory = new URL("../drizzle/", import.meta.url);
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    sqlite.exec(readFileSync(new URL(file, directory), "utf8"));
  }
  const auth = createAuth(env);
  for (const [role, username] of [
    ["staff", "native_staff"],
    ["admin", "native_admin"],
    ["user", "native_patient"],
  ]) {
    const result = await auth.api.signUpEmail({
      body: {
        name: `Test ${role}`,
        email: `${username}@example.test`,
        password,
        username,
      },
    });
    accounts[role!] = result.user.id;
    sqlite
      .query("UPDATE user SET role = ? WHERE id = ?")
      .run(role!, result.user.id);
  }
  sqlite
    .query("UPDATE user SET phone_number = '9000000001' WHERE id = ?")
    .run(accounts.staff!);
  sqlite
    .query("UPDATE user SET phone_number = '9000000002' WHERE id = ?")
    .run(accounts.user!);

  // A second patient number keeps OTP rate limits independent across tests.
  const patientB = await auth.api.signUpEmail({
    body: {
      name: "Test patient B",
      email: "native_patient_b@example.test",
      password,
      username: "native_patient_b",
    },
  });
  sqlite
    .query(
      "UPDATE user SET role = 'user', phone_number = '9000000004' WHERE id = ?",
    )
    .run(patientB.user.id);
});
beforeEach(() => {
  sqlite.exec("DELETE FROM session");
});

test("native username sign-in returns a signed bearer token and a minimal staff session", async () => {
  const response = await signIn();
  expect(response.status).toBe(200);
  const token = response.headers.get("set-auth-token");
  expect(token).toBeTruthy();
  expect(token).toContain(".");
  const session = await request("/api/session", {
    headers: authorization(token!),
  });
  expect(session.status).toBe(200);
  expect(session.headers.get("Cache-Control")).toBe("no-store");
  const body = (await session.json()) as {
    user: { id: string; role: string };
    session: { expiresAt: string };
  };
  expect(body.user.id).toBe(accounts.staff!);
  expect(body.user.role).toBe("staff");
  expect(Number.isFinite(Date.parse(body.session.expiresAt))).toBe(true);
  expect(Object.keys(body.session)).toEqual(["expiresAt"]);
  expect(JSON.stringify(body)).not.toContain(token!);
  expect(
    (
      await request("/api/booking/appointments", {
        headers: authorization(token!),
      })
    ).status,
  ).toBe(200);
  expect(
    (await request("/api/patients", { headers: authorization(token!) })).status,
  ).toBe(200);
});

test("web cookie login and session access continue working", async () => {
  const response = await signIn("native_staff", { Origin: base });
  expect(response.status).toBe(200);
  const sessionCookie = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("__Secure-better-auth.session_token="))
    ?.split(";")[0];
  expect(sessionCookie).toBeTruthy();
  const session = await request("/api/session", {
    headers: { Cookie: sessionCookie! },
  });
  expect(session.status).toBe(200);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(base);
  expect(response.headers.get("Access-Control-Expose-Headers")).toContain(
    "set-auth-token",
  );
});

test("email and phone/password sign-in also issue usable bearer sessions", async () => {
  for (const [path, body] of [
    ["email", { email: "native_staff@example.test", password }],
    ["phone-number", { phoneNumber: "9000000001", password }],
  ] as const) {
    const response = await request(`/api/auth/sign-in/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(200);
    const token = response.headers.get("set-auth-token");
    expect(token).toBeTruthy();
    expect(
      (await request("/api/session", { headers: authorization(token!) }))
        .status,
    ).toBe(200);
  }
});

test("untrusted web origins remain rejected for cookie-authenticated requests", async () => {
  const login = await signIn();
  const cookie = login.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Secure-better-auth.session_token="))!
    .split(";")[0]!;
  const response = await signIn("native_staff", {
    Origin: "https://untrusted.example",
    Cookie: cookie,
  });
  expect(response.status).toBe(403);
  expect(response.headers.get("set-auth-token")).toBeNull();
});

test("missing, forged, raw unsigned, expired and revoked bearer sessions are rejected", async () => {
  expect((await request("/api/session")).status).toBe(401);
  expect(
    (
      await request("/api/session", {
        headers: authorization("forged.invalid"),
      })
    ).status,
  ).toBe(401);
  const response = await signIn();
  const token = response.headers.get("set-auth-token")!;
  const rawToken = ((await response.json()) as { token: string }).token;
  expect(
    (await request("/api/session", { headers: authorization(rawToken) }))
      .status,
  ).toBe(401);
  sqlite.query("UPDATE session SET expires_at = 1").run();
  expect(
    (await request("/api/session", { headers: authorization(token) })).status,
  ).toBe(401);
  const active = await signIn();
  const activeToken = active.headers.get("set-auth-token")!;
  const logout = await request("/api/auth/sign-out", {
    method: "POST",
    headers: {
      ...authorization(activeToken),
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  expect(logout.status).toBe(200);
  expect(
    (await request("/api/session", { headers: authorization(activeToken) }))
      .status,
  ).toBe(401);
});

test("patients cannot access staff session, clinical records or appointment mutations", async () => {
  const token = await otpSignIn("9000000004");
  const headers = {
    ...authorization(token),
    "Content-Type": "application/json",
  };
  const routes = [
    ["GET", "/api/session"],
    ["GET", "/api/patients"],
    ["POST", "/api/patients"],
    ["GET", "/api/patients/DEMO/visits"],
    ["POST", "/api/patients/DEMO/visits"],
    ["PATCH", "/api/patients/DEMO"],
    ["DELETE", "/api/patients/DEMO"],
    ["GET", "/api/booking/appointments"],
    ["PATCH", "/api/booking/appointments/demo"],
    ["DELETE", "/api/booking/appointments/demo"],
    ["POST", "/api/booking/appointments/demo/mark-paid"],
  ];
  for (const [method, path] of routes) {
    expect((await request(path!, { method: method!, headers })).status).toBe(
      403,
    );
    expect(
      (
        await request(path!, {
          method: method!,
          headers: { "Content-Type": "application/json" },
        })
      ).status,
    ).toBe(401);
  }
});

test("patient password sign-in is disabled", async () => {
  const response = await signIn("native_patient");
  expect(response.status).toBe(403);
  const body = (await response.json()) as { message: string };
  expect(body.message).toContain("mobile OTP");
});

test("patient portal only exposes the signed-in patient's own record", async () => {
  const now = Math.floor(Date.now() / 1000)
  sqlite
    .query(
      "INSERT INTO patients (pid, user_id, full_name, mobile, is_first_login, created_at) VALUES (?, NULL, ?, ?, 1, ?)",
    )
    .run("PID900001", "Portal Patient", "9000000002", now)
  sqlite
    .query(
      "INSERT INTO patient_visits (id, patient_pid, visit_date, details, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      "visit-portal-1",
      "PID900001",
      "2026-01-05",
      JSON.stringify({
        visitDate: "2026-01-05",
        bloodPressure: "120/80",
        weight: "70",
        chestHeartSound: "Normal",
        otherChestHeartSound: "",
        chiefComplaint: ["Fever"],
        previousMedicalHistory: [],
        diagnosis: ["Viral fever"],
        labReports: [
          { test: "CBC", result: "Normal", reportDate: "2026-01-05" },
        ],
        medicinesPrescribed: [
          {
            name: "Paracetamol",
            frequency: "TDS",
            duration: "30 days",
            notes: "After food",
          },
        ],
        remarks: "Rest well",
        t2dmAssessment: null,
        ibsAssessment: null,
      }),
      now,
      now,
    )

  const headers = authorization(await otpSignIn("9000000002"))
  const me = await request("/api/portal/me", { headers })
  expect(me.status).toBe(200)
  expect(me.headers.get("Cache-Control")).toBe("no-store")
  const meBody = (await me.json()) as {
    linked: boolean
    onboarded: boolean
    patient: { pid: string; userId?: string }
    profile: { fullName: string; onboarded: boolean }
  }
  expect(meBody.linked).toBe(true)
  expect(meBody.patient.pid).toBe("PID900001")
  expect(meBody.patient.userId).toBeUndefined()
  expect(meBody.profile.fullName).toBe("Portal Patient")
  expect(meBody.profile.onboarded).toBe(false)
  expect(meBody.onboarded).toBe(false)

  const visits = (await (
    await request("/api/portal/visits", { headers })
  ).json()) as { visits: Array<{ id: string; details: { diagnosis: string[] } }> }
  expect(visits.visits.map((visit) => visit.id)).toEqual(["visit-portal-1"])
  expect(visits.visits[0]!.details.diagnosis).toEqual(["Viral fever"])

  const medicines = (await (
    await request("/api/portal/medicines", { headers })
  ).json()) as { medicines: Array<{ name: string; active: boolean }> }
  expect(medicines.medicines[0]?.name).toBe("Paracetamol")

  const reports = (await (
    await request("/api/portal/reports", { headers })
  ).json()) as { reports: Array<{ test: string }> }
  expect(reports.reports.map((report) => report.test)).toEqual(["CBC"])

  const staff = await signIn("native_staff")
  expect(
    (
      await request("/api/portal/me", {
        headers: authorization(staff.headers.get("set-auth-token")!),
      })
    ).status,
  ).toBe(403)
})

test("patient onboarding saves name, age and address once", async () => {
  const token = await otpSignIn("9000000002")
  const headers = {
    ...authorization(token),
    "Content-Type": "application/json",
  }

  const update = await request("/api/portal/profile", {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      fullName: "Portal Patient",
      ageYears: 34,
      address: "Rewa Road, Muzaffarpur",
    }),
  })
  expect(update.status).toBe(200)
  const updated = (await update.json()) as {
    onboarded: boolean
    profile: {
      fullName: string
      ageYears: number
      address: string
      onboarded: boolean
    }
  }
  expect(updated.onboarded).toBe(true)
  expect(updated.profile.fullName).toBe("Portal Patient")
  expect(updated.profile.ageYears).toBe(34)
  expect(updated.profile.address).toBe("Rewa Road, Muzaffarpur")
  expect(updated.profile.onboarded).toBe(true)

  const me = await request("/api/portal/me", { headers })
  const meBody = (await me.json()) as {
    onboarded: boolean
    profile: { ageYears: number; address: string }
  }
  expect(meBody.onboarded).toBe(true)
  expect(meBody.profile.ageYears).toBe(34)
  expect(meBody.profile.address).toBe("Rewa Road, Muzaffarpur")

  const userRow = sqlite
    .query("SELECT age_years, address, onboarded_at FROM user WHERE id = ?")
    .get(accounts.user!) as {
    age_years: number
    address: string
    onboarded_at: number | null
  }
  expect(userRow.age_years).toBe(34)
  expect(userRow.address).toBe("Rewa Road, Muzaffarpur")
  expect(userRow.onboarded_at).not.toBeNull()

  const patientRow = sqlite
    .query(
      "SELECT full_name, age_years, address FROM patients WHERE pid = 'PID900001'",
    )
    .get() as { full_name: string; age_years: number; address: string }
  expect(patientRow.full_name).toBe("Portal Patient")
  expect(patientRow.age_years).toBe(34)
  expect(patientRow.address).toBe("Rewa Road, Muzaffarpur")
})

test("signed-in patient can book and receives the next queue number", async () => {
  const token = await otpSignIn("9000000002")
  const headers = {
    ...authorization(token),
    "Content-Type": "application/json",
  }

  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  const date = istNow.toISOString().slice(0, 10)
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  // Juran is closed on Saturday, Fardo Gola on Sunday.
  const clinic = weekday === 0 ? "juran_chhapra" : "bhagwanpur"

  const response = await request("/api/booking/appointments", {
    method: "POST",
    headers,
    body: JSON.stringify({ clinic, date }),
  })
  expect(response.status).toBe(201)
  const booking = (await response.json()) as {
    appointmentId: string
    queueNumber: number
  }
  expect(booking.queueNumber).toBeGreaterThan(0)

  const row = sqlite
    .query(
      "SELECT patient_pid, booked_by, clinic, queue_number, status FROM appointments WHERE id = ?",
    )
    .get(booking.appointmentId) as {
    patient_pid: string
    booked_by: string
    clinic: string
    queue_number: number
    status: string
  }
  expect(row.patient_pid).toBe("PID900001")
  expect(row.booked_by).toBe(accounts.user!)
  expect(row.clinic).toBe(clinic)
  expect(row.queue_number).toBe(booking.queueNumber)
  expect(row.status).toBe("not_paid")

  const portal = await request("/api/portal/appointments", {
    headers: authorization(token),
  })
  const portalBody = (await portal.json()) as {
    appointments: Array<{ id: string }>
  }
  expect(
    portalBody.appointments.some(
      (appointment) => appointment.id === booking.appointmentId,
    ),
  ).toBe(true)
})

test("phone OTP login sends an SMS code, verifies it, and opens the patient portal", async () => {
  const send = await request("/api/auth/phone-number/send-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: "9000000002" }),
  })
  expect(send.status).toBe(200)

  const row = sqlite
    .query(
      "SELECT value FROM verification WHERE identifier = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get("9000000002") as { value: string } | null
  expect(row?.value).toBeTruthy()
  const code = row!.value.split(":")[0]!

  const verify = await request("/api/auth/phone-number/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: "9000000002", code }),
  })
  expect(verify.status).toBe(200)
  const token = verify.headers.get("set-auth-token")
  expect(token).toBeTruthy()

  const me = await request("/api/portal/me", {
    headers: authorization(token!),
  })
  expect(me.status).toBe(200)
  const body = (await me.json()) as {
    user: { id: string }
    linked: boolean
    patient: { pid: string }
  }
  expect(body.user.id).toBe(accounts.user!)
  expect(body.linked).toBe(true)
  expect(body.patient.pid).toBe("PID900001")

  // A fresh code can be requested after a successful verification, but the
  // immediate resend window is enforced.
  expect(
    (
      await request("/api/auth/phone-number/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: "9000000002" }),
      })
    ).status,
  ).toBe(200)
  expect(
    (
      await request("/api/auth/phone-number/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: "9000000002" }),
      })
    ).status,
  ).toBe(429)
})

test("phone OTP verification creates a patient account with the user role", async () => {
  const phone = "9000000003"
  const send = await request("/api/auth/phone-number/send-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: phone }),
  })
  expect(send.status).toBe(200)

  const row = sqlite
    .query(
      "SELECT value FROM verification WHERE identifier = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(phone) as { value: string } | null
  const code = row!.value.split(":")[0]!

  const verify = await request("/api/auth/phone-number/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: phone, code }),
  })
  expect(verify.status).toBe(200)

  const created = sqlite
    .query("SELECT role, phone_number_verified FROM user WHERE phone_number = ?")
    .get(phone) as
    | { role: string; phone_number_verified: number }
    | null
  expect(created?.role).toBe("user")
  expect(created?.phone_number_verified).toBe(1)

  const me = await request("/api/portal/me", {
    headers: authorization(verify.headers.get("set-auth-token")!),
  })
  expect(me.status).toBe(200)
  expect(((await me.json()) as { linked: boolean }).linked).toBe(false)
})

test("admin access works; failed passwords do not issue a bearer token", async () => {
  const admin = await signIn("native_admin");
  expect(
    (
      await request("/api/session", {
        headers: authorization(admin.headers.get("set-auth-token")!),
      })
    ).status,
  ).toBe(200);
  const failed = await request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "native_staff",
      password: "wrong-password",
    }),
  });
  expect(failed.status).toBe(401);
  expect(failed.headers.get("set-auth-token")).toBeNull();
});
