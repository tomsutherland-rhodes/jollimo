import { BillingPanel } from "@/components/BillingPanel";
import { stripeConfigured } from "@/lib/env";

export default function BillingPage() {
  return <BillingPanel stripeReady={stripeConfigured} />;
}
