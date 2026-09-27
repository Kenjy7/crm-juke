// Integration check for the customer history timeline. Run it with
//   pnpm check:history
// which preloads scripts/script-env.cjs (env + the "server-only" alias).
// Everything it writes happens inside a transaction that is rolled back.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { buildHistory } from "../src/features/history/queries";
import * as schema from "../src/lib/db/schema";
import {
  attachments,
  companies,
  contacts,
  emailMessages,
  invoices,
  meetings,
  notes,
  quotes,
  workspaces,
} from "../src/lib/db/schema";

const client = postgres(process.env.DIRECT_URL!, { prepare: false, max: 1 });
const db = drizzle(client, { schema, casing: "snake_case" });

const d = (iso: string) => new Date(iso);

class Rollback extends Error {}

async function main() {
  try {
    await db.transaction(async (tx) => {
      const [ws] = await tx
        .insert(workspaces)
        .values({ name: "History test" })
        .returning();
      const [company] = await tx
        .insert(companies)
        .values({ workspaceId: ws!.id, name: "Acme NV" })
        .returning();
      const [contact] = await tx
        .insert(contacts)
        .values({
          workspaceId: ws!.id,
          firstName: "Jan",
          lastName: "Peeters",
          companyId: company!.id,
          email: "jan@acme.be",
        })
        .returning();
      const [other] = await tx
        .insert(contacts)
        .values({
          workspaceId: ws!.id,
          firstName: "Els",
          lastName: "Vermeulen",
          companyId: company!.id,
        })
        .returning();
      // A contact at a different company — must never leak into the history.
      const [outsider] = await tx
        .insert(contacts)
        .values({ workspaceId: ws!.id, firstName: "Buiten", lastName: "Staander" })
        .returning();

      await tx.insert(notes).values([
        {
          workspaceId: ws!.id,
          contactId: contact!.id,
          content: "Gebeld over de offerte, wil korting op regel 2.",
          kind: "call",
          direction: "outbound",
          durationMinutes: 12,
          occurredAt: d("2026-09-10T09:30:00Z"),
        },
        {
          workspaceId: ws!.id,
          contactId: contact!.id,
          content: "Appje: stuurt vanavond de BTW-gegevens door.",
          kind: "whatsapp",
          direction: "inbound",
          occurredAt: d("2026-09-15T17:05:00Z"),
        },
        {
          workspaceId: ws!.id,
          companyId: company!.id,
          content: "Interne notitie over het bedrijf.",
          occurredAt: d("2026-09-01T08:00:00Z"),
        },
        {
          workspaceId: ws!.id,
          contactId: other!.id,
          content: "Vergaderverslag met Els.",
          kind: "meeting",
          durationMinutes: 45,
          occurredAt: d("2026-09-12T13:00:00Z"),
        },
        {
          workspaceId: ws!.id,
          contactId: outsider!.id,
          content: "MAG NIET ZICHTBAAR ZIJN",
          occurredAt: d("2026-09-16T10:00:00Z"),
        },
      ]);

      await tx.insert(emailMessages).values({
        workspaceId: ws!.id,
        direction: "inbound",
        fromEmail: "jan@acme.be",
        toEmails: ["info@juke.be"],
        subject: "Re: offerte",
        textBody: "Dag, hierbij mijn akkoord.",
        sentAt: d("2026-09-14T11:00:00Z"),
        contactId: contact!.id,
      });

      await tx.insert(meetings).values({
        workspaceId: ws!.id,
        title: "Kick-off",
        startsAt: d("2026-09-18T10:00:00Z"),
        endsAt: d("2026-09-18T11:00:00Z"),
        companyId: company!.id,
      });

      await tx.insert(quotes).values({
        workspaceId: ws!.id,
        number: "Q-2026-001",
        title: "Website",
        status: "sent",
        issueDate: "2026-09-05",
        companyId: company!.id,
        totalCents: 250000n,
      });

      await tx.insert(invoices).values({
        workspaceId: ws!.id,
        number: "F-2026-001",
        status: "paid",
        issueDate: "2026-09-19",
        dueDate: "2026-10-19",
        companyId: company!.id,
        totalCents: 250000n,
      });

      await tx.insert(attachments).values({
        workspaceId: ws!.id,
        entity: "company",
        entityId: company!.id,
        fileName: "contract-acme.pdf",
        category: "contract",
        storagePath: "x/contract-acme.pdf",
        sizeBytes: 1024,
        createdAt: d("2026-09-17T09:00:00Z"),
      });

      console.log("\n=== BEDRIJFSHISTORIE (Acme NV) ===");
      const companyHistory = await buildHistory(tx, { companyId: company!.id });
      for (const i of companyHistory) {
        const label =
          i.type === "note"
            ? `${i.note.kind}${i.note.direction ? `/${i.note.direction}` : ""}: ${i.note.content.slice(0, 40)}`
            : i.type === "email"
              ? `email: ${i.subject}`
              : i.type === "meeting"
                ? `meeting: ${i.title}`
                : i.type === "quote"
                  ? `quote ${i.number}`
                  : i.type === "invoice"
                    ? `invoice ${i.number}`
                    : `file: ${i.fileName} (${i.category})`;
        console.log(`  ${i.at.toISOString().slice(0, 16)}  ${label}`);
      }

      console.log("\n=== CONTACTHISTORIE (Jan Peeters) ===");
      const contactHistory = await buildHistory(tx, { contactId: contact!.id });
      for (const i of contactHistory) {
        console.log(
          `  ${i.at.toISOString().slice(0, 16)}  ${i.type}${i.type === "note" ? `/${i.note.kind}` : ""}`,
        );
      }

      // --- assertions ---
      const problems: string[] = [];
      const sorted = companyHistory.every(
        (i, n) => n === 0 || companyHistory[n - 1]!.at >= i.at,
      );
      if (!sorted) problems.push("bedrijfshistorie staat niet op datum gesorteerd");

      if (companyHistory.length !== 9)
        problems.push(`verwacht 9 items voor het bedrijf, kreeg ${companyHistory.length}`);

      if (
        companyHistory.some(
          (i) => i.type === "note" && i.note.content.includes("MAG NIET"),
        )
      )
        problems.push("notitie van een contact buiten het bedrijf lekt door");

      if (
        !companyHistory.some(
          (i) => i.type === "note" && i.note.content.startsWith("Vergaderverslag"),
        )
      )
        problems.push("notitie van een collega-contact ontbreekt in de bedrijfshistorie");

      const call = companyHistory.find(
        (i) => i.type === "note" && i.note.kind === "call",
      );
      if (!call || call.type !== "note") problems.push("gelogd telefoontje ontbreekt");
      else if (call.note.durationMinutes !== 12 || call.note.direction !== "outbound")
        problems.push("duur of richting van het telefoontje klopt niet");

      // The call happened on the 10th, the e-mail on the 14th: the older call
      // must sit below the newer e-mail.
      const idxCall = companyHistory.findIndex(
        (i) => i.type === "note" && i.note.kind === "call",
      );
      const idxMail = companyHistory.findIndex((i) => i.type === "email");
      if (idxMail > idxCall)
        problems.push("oudere telefoonlog staat boven nieuwere e-mail");

      if (contactHistory.length !== 3)
        problems.push(
          `verwacht 3 items voor het contact, kreeg ${contactHistory.length}`,
        );

      console.log("\n=== RESULTAAT ===");
      if (problems.length === 0) console.log("  ✓ alle controles geslaagd");
      else for (const p of problems) console.log("  ✗", p);

      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
    console.log("\n(testdata teruggerold — database blijft leeg)");
  }
  await client.end();
}

main().catch(async (e) => {
  console.error("FOUT:", e.message);
  await client.end();
  process.exit(1);
});
