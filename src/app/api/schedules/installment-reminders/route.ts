import { handleSchedule } from "@vercel/schedules";
import {
  runDueInstallmentReminders,
  runDueSubscriptionTrialReminders,
} from "@/lib/push";

export const POST = handleSchedule(async (metadata) => {
  const [installmentsResult, trialsResult] = await Promise.all([
    runDueInstallmentReminders(),
    runDueSubscriptionTrialReminders(),
  ]);
  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} installments(checked=${installmentsResult.checked} notified=${installmentsResult.notified} skipped=${installmentsResult.skipped}) trials(checked=${trialsResult.checked} notified=${trialsResult.notified} skipped=${trialsResult.skipped})`
  );
});
