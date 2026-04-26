import "server-only";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { listQuotes } from "@/features/quotes/queries";
import { listTasksForSelect } from "@/features/tasks/queries";

export async function loadCommandIndex() {
  const [companies, contacts, deals, tasks, quotes] = await Promise.all([
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
    listTasksForSelect(),
    listQuotes(),
  ]);

  return {
    companies: companies.map((c) => ({ id: c.id, name: c.name })),
    contacts: contacts.map((c) => ({
      id: c.id,
      name: [c.firstName, c.lastName].filter(Boolean).join(" "),
    })),
    deals: deals.map((d) => ({ id: d.id, title: d.title })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      completed: t.completed,
    })),
    quotes: quotes.map((q) => ({
      id: q.id,
      number: q.number,
      title: q.title,
      companyName: q.companyName,
    })),
  };
}

export type CommandIndex = Awaited<ReturnType<typeof loadCommandIndex>>;
