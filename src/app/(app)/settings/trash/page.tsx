import { TrashSection } from "@/features/settings/components/trash-section";
import { listTrash } from "@/features/settings/queries";

const fullName = (c: { firstName: string; lastName: string | null }) =>
  [c.firstName, c.lastName].filter(Boolean).join(" ");

export default async function TrashPage() {
  const trash = await listTrash();

  return (
    <div className="flex flex-col gap-8">
      <p className="text-muted-foreground text-sm">
        Restore deleted items or remove them permanently. Permanent deletion
        cannot be undone.
      </p>

      <TrashSection
        type="company"
        items={trash.companies.map((c) => ({
          id: c.id,
          label: c.name,
          deletedAt: c.deletedAt!,
        }))}
      />

      <TrashSection
        type="contact"
        items={trash.contacts.map((c) => ({
          id: c.id,
          label: fullName(c) || c.email || "Unnamed contact",
          deletedAt: c.deletedAt!,
        }))}
      />

      <TrashSection
        type="deal"
        items={trash.deals.map((d) => ({
          id: d.id,
          label: d.title,
          deletedAt: d.deletedAt!,
        }))}
      />
    </div>
  );
}
