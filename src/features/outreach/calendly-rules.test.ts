import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseBooking, verifyCalendlySignature } from "./calendly-rules";

const KEY = "test-signing-key";
const sign = (body: string, t: number) =>
  `t=${t},v1=${createHmac("sha256", KEY).update(`${t}.${body}`).digest("hex")}`;

describe("verifyCalendlySignature", () => {
  const now = new Date("2026-10-02T10:00:00Z");
  const t = Math.floor(now.getTime() / 1000);
  const body = '{"event":"invitee.created"}';

  it("accepts a correct signature", () => {
    expect(verifyCalendlySignature(sign(body, t), body, KEY, now)).toBe(true);
  });
  it("refuses a wrong key, body or header", () => {
    expect(verifyCalendlySignature(sign(body, t), body, "other-key", now)).toBe(false);
    expect(verifyCalendlySignature(sign(body, t), body + " ", KEY, now)).toBe(false);
    expect(verifyCalendlySignature(null, body, KEY, now)).toBe(false);
    expect(verifyCalendlySignature("t=abc,v1=zz", body, KEY, now)).toBe(false);
  });
  it("refuses a replayed (old) signature", () => {
    expect(verifyCalendlySignature(sign(body, t - 600), body, KEY, now)).toBe(false);
    expect(verifyCalendlySignature(sign(body, t - 60), body, KEY, now)).toBe(true);
  });
});

describe("parseBooking", () => {
  const payload = {
    event: "invitee.created",
    payload: {
      email: "Jan@Bakkerij.be",
      name: "Jan Peeters",
      scheduled_event: { start_time: "2026-10-09T09:00:00.000000Z", name: "Kennismaking 15 min" },
    },
  };
  it("reads a new booking", () => {
    const b = parseBooking(payload);
    expect(b).toMatchObject({ kind: "created", email: "jan@bakkerij.be", name: "Jan Peeters" });
    expect(b?.startTime?.toISOString()).toBe("2026-10-09T09:00:00.000Z");
  });
  it("reads a cancellation", () => {
    expect(parseBooking({ ...payload, event: "invitee.canceled" })?.kind).toBe("canceled");
  });
  it("ignores other events and junk", () => {
    expect(parseBooking({ ...payload, event: "routing_form_submission.created" })).toBeNull();
    expect(parseBooking({})).toBeNull();
    expect(parseBooking({ event: "invitee.created", payload: { email: "geen-mail" } })).toBeNull();
  });
});
