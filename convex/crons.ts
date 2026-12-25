import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.cron(
  "mark overdue invoices",
  "0 8 * * *",
  internal.revenueOps.markOverdueInvoices,
  {},
);

export default crons;
