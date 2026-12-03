// Fills the LOCAL database with a fake demo clinic so the app can be tried
// out. Everything here is invented: no real people, numbers, prices or
// medical facts. The measurements are made-up round numbers for the demo
// charts and must not be read as normal values.
//
// Usage: pnpm db:start && pnpm env:local && pnpm db:seed
//
// The script signs up as an ordinary user and uses the same database
// functions as the app, so Row Level Security applies. It never uses the
// service-role key and refuses to run against anything but a local database.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

const EMAIL = "demo.owner@example.test";
const PASSWORD = "demo-clinic-password";

const out = (line) => process.stdout.write(`${line}\n`);
const fail = (line) => {
  process.stderr.write(`${line}\n`);
  process.exit(1);
};

function readEnv() {
  let text;
  try {
    text = readFileSync(".env.local", "utf8");
  } catch {
    fail("No .env.local found. Run `pnpm db:start` and `pnpm env:local` first.");
  }
  return Object.fromEntries(
    text
      .split("\n")
      .map((line) => /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()))
      .filter(Boolean)
      .map((match) => [match[1], match[2]]),
  );
}

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000)
    .toString()
    .padStart(6, "0");
}

const env = readEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url))
  fail("Refusing to seed: this script only runs against a local database.");

const db = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const must = ({ data, error }, what) => {
  if (error) fail(`Could not ${what}: ${error.message}`);
  return data;
};

const signedUp = await db.auth.signUp({ email: EMAIL, password: PASSWORD });
if (signedUp.error || !signedUp.data.session)
  fail(
    "The demo account already exists. Run `pnpm db:migrate` to start again from an empty database.",
  );
const userId = signedUp.data.user.id;

// Owners and doctors need two-step sign-in before the database lets them in.
const factor = must(await db.auth.mfa.enroll({ factorType: "totp" }), "start two-step");
must(
  await db.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: totp(factor.totp.secret),
  }),
  "confirm two-step",
);

const clinicId = must(
  await db.rpc("create_clinic", {
    p_name: "Demo Pedia Clinic (fake)",
    p_display_name: "Dr. Demo Owner",
    p_is_doctor: true,
    p_address: "1 Sample Street, Sampleville",
    p_phone: "0917 000 0000",
  }),
  "create the clinic",
);
must(
  await db.from("doctor_profiles").upsert({
    user_id: userId,
    full_name: "Dr. Demo Owner",
    specialty: "Pediatrics",
    prc_no: "0000000",
    ptr_no: "0000000",
  }),
  "save the doctor profile",
);

const families = [
  [
    "+639170001001",
    "Demo Parent One",
    "Mother",
    [
      ["Alpha", "Demo", "female", 3],
      ["Bravo", "Demo", "male", 20],
    ],
  ],
  ["+639170001002", "Demo Parent Two", "Father", [["Charlie", "Sample", "male", 8]]],
  [
    "+639170001003",
    "Demo Parent Three",
    "Mother",
    [
      ["Delta", "Example", "female", 30],
      ["Echo", "Example", "female", 54],
    ],
  ],
  [null, "Demo Parent Four", "Grandmother", [["Foxtrot", "Fake", "male", 1]]],
];
const monthsAgo = (months) => {
  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date.toISOString().slice(0, 10);
};
const patients = [];
for (const [mobile, guardian, relationship, children] of families) {
  for (const [first, last, sex, ageMonths] of children) {
    const id = must(
      await db.rpc("register_patient", {
        p_clinic_id: clinicId,
        p_first_name: first,
        p_last_name: last,
        p_sex: sex,
        p_dob: monthsAgo(ageMonths),
        p_guardian_name: guardian,
        p_guardian_relationship: relationship,
        ...(mobile ? { p_guardian_mobile: mobile } : {}),
        p_reminder_consent: mobile === "+639170001001",
      }),
      `register ${first}`,
    );
    patients.push(id);
  }
}

// Made-up measurements for the demo growth chart (not normal values).
must(
  await db.from("vitals").insert([
    { clinic_id: clinicId, patient_id: patients[1], weight_g: 10000, length_cm: 80 },
    { clinic_id: clinicId, patient_id: patients[2], weight_g: 8000, length_cm: 70 },
  ]),
  "add demo measurements",
);

const at = (daysAhead, hour) => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  date.setUTCHours(hour - 8, 0, 0, 0); // Manila is UTC+8.
  return date.toISOString();
};
must(
  await db.rpc("book_appointments", {
    p_clinic_id: clinicId,
    p_doctor_id: userId,
    p_patient_ids: [patients[0], patients[1]],
    p_starts_at: at(1, 9),
    p_duration_minutes: 20,
    p_visit_type: "well_child",
    p_notes: "Demo booking: siblings together",
  }),
  "book appointments",
);
must(
  await db.rpc("book_appointments", {
    p_clinic_id: clinicId,
    p_doctor_id: userId,
    p_patient_ids: [patients[3]],
    p_starts_at: at(2, 10),
    p_duration_minutes: 15,
    p_visit_type: "follow_up",
  }),
  "book appointments",
);
for (const [patient, type] of [
  [patients[2], "sick"],
  [patients[5], "well_child"],
]) {
  must(
    await db.rpc("add_to_queue", {
      p_clinic_id: clinicId,
      p_patient_id: patient,
      p_visit_type: type,
      p_doctor_id: userId,
    }),
    "add to today's queue",
  );
}

// Sample prices so billing can be tried. They are not suggestions.
must(
  await db.from("price_items").insert([
    {
      clinic_id: clinicId,
      name: "Sample consultation",
      category: "consult",
      price_centavos: 50000,
    },
    {
      clinic_id: clinicId,
      name: "Sample follow-up",
      category: "consult",
      price_centavos: 30000,
    },
    {
      clinic_id: clinicId,
      name: "Sample procedure",
      category: "procedure",
      price_centavos: 20000,
    },
  ]),
  "add sample prices",
);
must(
  await db.from("hmos").insert({ clinic_id: clinicId, name: "Sample HMO" }),
  "add an HMO",
);
const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
must(
  await db.from("charges").insert({
    clinic_id: clinicId,
    patient_id: patients[2],
    description: "Sample consultation",
    quantity: 1,
    unit_centavos: 50000,
    billed_on: today,
  }),
  "add a sample charge",
);
must(
  await db.from("payments").insert({
    clinic_id: clinicId,
    patient_id: patients[2],
    method: "cash",
    amount_centavos: 30000,
    paid_on: today,
  }),
  "add a sample payment",
);

out("Demo clinic created with fake data.");
out("");
out(`  Sign in:   ${EMAIL}`);
out(`  Password:  ${PASSWORD}`);
out("  Two-step:  add this key to an authenticator app (manual entry),");
out(`             then type the 6-digit code it shows: ${factor.totp.secret}`);
out("");
out("Local use only. Run `pnpm db:migrate` to wipe it.");
