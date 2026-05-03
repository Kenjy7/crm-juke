import { BillingPanel } from "@/features/billing/components/billing-panel";
import {
  describeStanding,
  getCurrentSubscription,
} from "@/features/billing/queries";
import { isBillingConfigured } from "@/features/billing/stripe-helpers";
import { requireWorkspace } from "@/lib/auth";

export default async function BillingSettingsPage() {
  const [subscription, ws] = await Promise.all([
    getCurrentSubscription(),
    requireWorkspace(),
  ]);
  return (
    <BillingPanel
      subscription={subscription}
      standing={describeStanding(subscription)}
      isOwner={ws.role === "owner"}
      billingConfigured={isBillingConfigured()}
    />
  );
}
