import { handleSchedule } from "@vercel/schedules";
import {
  runDueInstallmentReminders,
  runDueScheduledIncomeReminders,
  runDueSubscriptionBillingReminders,
  runDueSubscriptionTrialReminders,
} from "@/lib/push";

export const POST = handleSchedule(async (metadata) => {
  const [installmentsResult, trialsResult, billingResult, scheduledIncomesResult] =
    await Promise.all([
      runDueInstallmentReminders(),
      runDueSubscriptionTrialReminders(),
      runDueSubscriptionBillingReminders(),
      runDueScheduledIncomeReminders(),
    ]);
  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} installments(checked=${installmentsResult.checked} notified=${installmentsResult.notified}) trials(checked=${trialsResult.checked} notified=${trialsResult.notified}) subBilling(checked=${billingResult.checked} notified=${billingResult.notified}) scheduledIncomes(checked=${scheduledIncomesResult.checked} notified=${scheduledIncomesResult.notified})`
  );
});
