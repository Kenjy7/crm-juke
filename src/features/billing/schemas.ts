import { z } from "zod";

export const BILLING_TIERS = ["starter", "pro"] as const;
export const billingTierEnum = z.enum(BILLING_TIERS);
export type BillingTier = z.infer<typeof billingTierEnum>;

export const TIER_LABELS: Record<BillingTier, string> = {
  starter: "Starter",
  pro: "Pro",
};

export const TIER_PRICES: Record<BillingTier, { eur: number; label: string }> =
  {
    starter: { eur: 19, label: "€19 / user / month" },
    pro: { eur: 39, label: "€39 / user / month" },
  };

export const startCheckoutSchema = z.object({
  tier: billingTierEnum,
});
