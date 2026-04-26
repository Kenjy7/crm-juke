import { notFound } from "next/navigation";
import { IssuerForm } from "@/features/settings/components/issuer-form";
import { getWorkspace } from "@/features/settings/queries";

export default async function IssuerSettingsPage() {
  const workspace = await getWorkspace();
  if (!workspace) notFound();
  return <IssuerForm workspace={workspace} />;
}
