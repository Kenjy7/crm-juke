import { describe, expect, it } from "vitest";
import {
  findBouncedAddress,
  headerValue,
  isBounce,
  normalizeSubject,
  parseMessageIds,
  repliesToSubject,
  sameBusinessDomain,
  websiteDomain,
} from "./inbound-rules";

describe("parseMessageIds", () => {
  it("reads one or more ids", () => {
    expect(parseMessageIds("<a@x.com>")).toEqual(["<a@x.com>"]);
    expect(parseMessageIds("<a@x.com> <b@y.com>\r\n <a@x.com>")).toEqual(["<a@x.com>", "<b@y.com>"]);
  });
  it("is empty without a header", () => {
    expect(parseMessageIds(null)).toEqual([]);
    expect(parseMessageIds("")).toEqual([]);
  });
});

describe("headerValue", () => {
  it("is case-insensitive", () => {
    expect(headerValue([{ name: "In-Reply-To", value: "<a@x>" }], "in-reply-to")).toBe("<a@x>");
    expect(headerValue([], "References")).toBeNull();
  });
});

describe("isBounce", () => {
  it("recognises delivery reports by sender", () => {
    expect(isBounce({ fromEmail: "MAILER-DAEMON@mail.example.com" })).toBe(true);
    expect(isBounce({ fromEmail: "postmaster@jukecoding.be" })).toBe(true);
    expect(isBounce({ fromEmail: "MicrosoftExchange329e71ec88ae4615bbc36ab6ce41109e@jukecoding.be" })).toBe(true);
    expect(isBounce({ fromEmail: "x@y.be", fromName: "Mail Delivery Subsystem" })).toBe(true);
  });
  it("recognises delivery reports by subject", () => {
    expect(isBounce({ fromEmail: "x@y.be", subject: "Undeliverable: Kennismaking" })).toBe(true);
    expect(isBounce({ fromEmail: "x@y.be", subject: "Onbestelbaar: Kennismaking" })).toBe(true);
    expect(isBounce({ fromEmail: "x@y.be", subject: "Delivery Status Notification (Failure)" })).toBe(true);
  });
  it("leaves human answers alone", () => {
    expect(isBounce({ fromEmail: "jan@bakkerij.be", subject: "Re: Kennismaking" })).toBe(false);
    expect(isBounce({ fromEmail: "info@bakkerij.be", fromName: "Bakkerij Jan", subject: "Afwezig" })).toBe(false);
  });
});

describe("findBouncedAddress", () => {
  const ours = ["info@bakkerij.be", "jan@kapper.be"];
  it("prefers Final-Recipient", () => {
    const text = "Delivery failed.\nFinal-Recipient: rfc822; jan@kapper.be\nAction: failed\ninfo@bakkerij.be";
    expect(findBouncedAddress(text, ours)).toBe("jan@kapper.be");
  });
  it("falls back to an address in the text", () => {
    expect(findBouncedAddress("Your message to INFO@bakkerij.be couldn't be delivered.", ours)).toBe("info@bakkerij.be");
  });
  it("is null when none of ours appears", () => {
    expect(findBouncedAddress("Couldn't deliver to someone@else.be", ours)).toBeNull();
  });
});

describe("domains", () => {
  it("extracts a site's domain", () => {
    expect(websiteDomain("https://www.Bakkerij.be/contact?x=1")).toBe("bakkerij.be");
    expect(websiteDomain("bakkerij.be")).toBe("bakkerij.be");
    expect(websiteDomain(null)).toBeNull();
  });
  it("matches the sender to the business site", () => {
    expect(sameBusinessDomain("jan@bakkerij.be", "https://www.bakkerij.be")).toBe(true);
    expect(sameBusinessDomain("jan@mail.bakkerij.be", "bakkerij.be")).toBe(true);
    expect(sameBusinessDomain("jan@bakkerij.be", "https://andere.be")).toBe(false);
  });
  it("never matches on free mail domains", () => {
    expect(sameBusinessDomain("jan@gmail.com", "https://gmail.com")).toBe(false);
    expect(sameBusinessDomain("jan@telenet.be", "telenet.be")).toBe(false);
  });
});

describe("subjects", () => {
  it("strips reply and forward prefixes", () => {
    expect(normalizeSubject("RE: Antw: Kennismaking  Juke")).toBe("kennismaking juke");
    expect(normalizeSubject("AW: Re[2]: Test")).toBe("test");
  });
  it("recognises a reply to one of our subjects", () => {
    expect(repliesToSubject("Re: Kennismaking Juke", ["Kennismaking Juke"])).toBe(true);
    expect(repliesToSubject("Antw: kennismaking juke", ["Re: Kennismaking Juke"])).toBe(true);
    expect(repliesToSubject("Kennismaking Juke", ["Kennismaking Juke"])).toBe(false);
    expect(repliesToSubject("Re: Factuur 12", ["Kennismaking Juke"])).toBe(false);
  });
});
