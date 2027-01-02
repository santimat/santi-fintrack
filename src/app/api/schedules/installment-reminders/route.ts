import {
  ScheduleEventParseError,
  parseScheduleEvent,
} from "@vercel/schedules";
import {
  runDueInstallmentReminders,
  runDueScheduledIncomeReminders,
  runDueSubscriptionBillingReminders,
  runDueSubscriptionTrialReminders,
  sendFeedbackPromptNotifications,
} from "@/lib/push";

export async function POST(request: Request) {
  let metadata;
  try {
    metadata = await parseScheduleEvent(request);
  } catch (error) {
    if (error instanceof ScheduleEventParseError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return Response.json(
      { error: "Failed to parse schedule dispatch" },
      { status: 500 }
    );
  }

  const [
    installmentsResult,
    trialsResult,
    billingResult,
    scheduledIncomesResult,
    feedbackPromptResult,
  ] = await Promise.all([
    runDueInstallmentReminders(),
    runDueSubscriptionTrialReminders(),
    runDueSubscriptionBillingReminders(),
    runDueScheduledIncomeReminders(),
    sendFeedbackPromptNotifications(),
  ]);

  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} installments(checked=${installmentsResult.checked} notified=${installmentsResult.notified}) trials(checked=${trialsResult.checked} notified=${trialsResult.notified}) subBilling(checked=${billingResult.checked} notified=${billingResult.notified}) scheduledIncomes(checked=${scheduledIncomesResult.checked} notified=${scheduledIncomesResult.notified}) feedbackPrompt(checked=${feedbackPromptResult.checked} notified=${feedbackPromptResult.notified})`
  );

  return Response.json({
    ok: true,
    executionId: metadata.executionId,
    installments: installmentsResult,
    trials: trialsResult,
    subscriptionBilling: billingResult,
    scheduledIncomes: scheduledIncomesResult,
    feedbackPrompt: feedbackPromptResult,
  });
}
