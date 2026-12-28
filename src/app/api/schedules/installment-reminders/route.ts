import { handleSchedule } from "@vercel/schedules";
import { runDueInstallmentReminders } from "@/lib/push";

export const POST = handleSchedule(async (metadata) => {
  const result = await runDueInstallmentReminders();
  console.log(
    `[schedule:${metadata.name}] execution=${metadata.executionId} checked=${result.checked} notified=${result.notified} skipped=${result.skipped}${result.reason ? ` reason=${result.reason}` : ""}`
  );
});
