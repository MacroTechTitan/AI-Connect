import { PricingPage } from "../../components/PricingPage";
import { SubscriptionPanel } from "../../components/SubscriptionPanel";
import type { GetAccessToken } from "../../lib/api";

export function BillingPage({
  getAccessTokenSilently,
}: {
  getAccessTokenSilently: GetAccessToken;
}) {
  return (
    <>
      <h2>Billing</h2>
      <SubscriptionPanel getAccessTokenSilently={getAccessTokenSilently} />
      <PricingPage getAccessTokenSilently={getAccessTokenSilently} />
    </>
  );
}
