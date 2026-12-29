import { handleSchedule } from "@vercel/schedules";
import {
  runDueInstallmentReminders,
  runDueSubscriptionBillingReminders,
  runDueSubscriptionTrialReminders,
} from "@/lib/push";

export const POST = handleSchedule(async (metadata) => {
  const [installmentsResult, trialsResult, billingResult] = await Promise.all([
    runDueInstallmentReminders(),
    runDueSubscriptionTrialReminders(),
    runDueSubscriptionBillingReminders(),
  ]);
  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} installments(checked=${installmentsResult.checked} notified=${installmentsResult.notified}) trials(checked=${trialsResult.checked} notified=${trialsResult.notified}) subBilling(checked=${billingResult.checked} notified=${billingResult.notified})`
  );
});
