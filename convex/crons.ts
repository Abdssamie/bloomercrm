import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.cron(
  "mark overdue invoices",
  "0 8 * * *",
  internal.revenueOps.markOverdueInvoices,
  {},
);

crons.interval(
  "expire stale Composio connections",
  { minutes: 10 },
  internal.composioJobs.expireStaleConnections,
  {},
);

crons.interval(
  "prune old Composio trigger events",
  { hours: 24 },
  internal.composioJobs.pruneTriggerEvents,
  {},
);

export default crons;
