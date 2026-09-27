import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  segments,
  sequenceEnrollments,
  sequenceSteps,
  sequences,
} from "@/lib/db/schema";

export async function listSequences() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: sequences.id,
        name: sequences.name,
        description: sequences.description,
        enabled: sequences.enabled,
        autoEnroll: sequences.autoEnroll,
        segmentName: segments.name,
        stepCount: sql<number>`(
          select count(*)::int from sequence_steps s
          where s.sequence_id = ${sequences.id}
        )`,
        activeCount: sql<number>`(
          select count(*)::int from sequence_enrollments e
          where e.sequence_id = ${sequences.id} and e.status = 'active'
        )`,
        completedCount: sql<number>`(
          select count(*)::int from sequence_enrollments e
          where e.sequence_id = ${sequences.id} and e.status = 'completed'
        )`,
        createdAt: sequences.createdAt,
      })
      .from(sequences)
      .leftJoin(segments, eq(segments.id, sequences.segmentId))
      .orderBy(asc(sequences.name)),
  );
}

export type SequenceListItem = Awaited<
  ReturnType<typeof listSequences>
>[number];

export async function getSequence(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(sequences)
      .where(eq(sequences.id, id))
      .limit(1);
    return row ?? null;
  });
}

export async function listSteps(sequenceId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, sequenceId))
      .orderBy(asc(sequenceSteps.position)),
  );
}

export async function listEnrollments(sequenceId: string, limit = 100) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: sequenceEnrollments.id,
        status: sequenceEnrollments.status,
        currentStep: sequenceEnrollments.currentStep,
        nextRunAt: sequenceEnrollments.nextRunAt,
        lastSentAt: sequenceEnrollments.lastSentAt,
        stopReason: sequenceEnrollments.stopReason,
        error: sequenceEnrollments.error,
        contactId: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        email: contacts.email,
        companyName: companies.name,
      })
      .from(sequenceEnrollments)
      .innerJoin(contacts, eq(contacts.id, sequenceEnrollments.contactId))
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(eq(sequenceEnrollments.sequenceId, sequenceId))
      .orderBy(
        asc(sequenceEnrollments.status),
        asc(sequenceEnrollments.nextRunAt),
        desc(sequenceEnrollments.createdAt),
      )
      .limit(limit),
  );
}

export type EnrollmentRow = Awaited<ReturnType<typeof listEnrollments>>[number];

/** The sequences one contact is in — for the contact detail page. */
export async function listEnrollmentsForContact(contactId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: sequenceEnrollments.id,
        sequenceId: sequences.id,
        sequenceName: sequences.name,
        status: sequenceEnrollments.status,
        currentStep: sequenceEnrollments.currentStep,
        nextRunAt: sequenceEnrollments.nextRunAt,
      })
      .from(sequenceEnrollments)
      .innerJoin(sequences, eq(sequences.id, sequenceEnrollments.sequenceId))
      .where(eq(sequenceEnrollments.contactId, contactId))
      .orderBy(desc(sequenceEnrollments.createdAt)),
  );
}

export async function countActiveEnrollments(sequenceId: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(sequenceEnrollments)
      .where(
        and(
          eq(sequenceEnrollments.sequenceId, sequenceId),
          eq(sequenceEnrollments.status, "active"),
        ),
      );
    return row?.count ?? 0;
  });
}
