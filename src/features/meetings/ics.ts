import "server-only";
import type { Meeting, MeetingAttendee } from "@/lib/db/schema";

// Generates a minimal RFC 5545-compliant iCalendar (.ics) document for a
// single meeting. We include attendees as informational ATTENDEE lines —
// receivers can drag the file into Apple Calendar / Outlook / Google.
function fmtUtc(d: Date): string {
  const iso = d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return iso; // e.g. 20260430T143000Z
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function escIcs(value: string | null | undefined): string {
  if (value == null) return "";
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

// RFC 5545 lines must be ≤75 octets — fold longer lines.
function fold(line: string): string {
  if (line.length <= 73) return line;
  const out: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    out.push(rest.slice(0, 73));
    rest = " " + rest.slice(73);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function buildMeetingIcs(
  meeting: Meeting & { attendees: MeetingAttendee[] },
  opts: { hostName?: string; hostEmail?: string } = {},
): string {
  const now = new Date();
  const stamp = fmtUtc(now);
  const uid = `${meeting.id}@crm-juke`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CRM Juke//Meetings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
  ];

  if (meeting.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${fmtDate(meeting.startsAt)}`);
    lines.push(`DTEND;VALUE=DATE:${fmtDate(meeting.endsAt)}`);
  } else {
    lines.push(`DTSTART:${fmtUtc(meeting.startsAt)}`);
    lines.push(`DTEND:${fmtUtc(meeting.endsAt)}`);
  }

  lines.push(`SUMMARY:${escIcs(meeting.title)}`);
  if (meeting.description) {
    lines.push(`DESCRIPTION:${escIcs(meeting.description)}`);
  }
  if (meeting.location) {
    lines.push(`LOCATION:${escIcs(meeting.location)}`);
  }
  if (meeting.conferenceUrl) {
    lines.push(`URL:${escIcs(meeting.conferenceUrl)}`);
  }
  if (meeting.cancelledAt) {
    lines.push("STATUS:CANCELLED");
  } else {
    lines.push("STATUS:CONFIRMED");
  }

  if (opts.hostEmail) {
    lines.push(
      `ORGANIZER;CN=${escIcs(opts.hostName ?? opts.hostEmail)}:mailto:${opts.hostEmail}`,
    );
  }

  for (const a of meeting.attendees) {
    if (!a.email) continue;
    const cn = a.name ? `;CN=${escIcs(a.name)}` : "";
    const partstat =
      a.response === "accepted"
        ? "ACCEPTED"
        : a.response === "declined"
          ? "DECLINED"
          : a.response === "tentative"
            ? "TENTATIVE"
            : "NEEDS-ACTION";
    lines.push(
      `ATTENDEE${cn};PARTSTAT=${partstat};RSVP=TRUE:mailto:${a.email}`,
    );
  }

  lines.push("END:VEVENT");
  lines.push("END:VCALENDAR");

  return lines.map(fold).join("\r\n") + "\r\n";
}
