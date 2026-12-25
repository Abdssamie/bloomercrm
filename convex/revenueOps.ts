import { internalMutation } from "./_generated/server";

const BATCH_LIMIT = 100;
const ELIGIBLE_STATUSES = ["generated", "sent"] as const;

export const markOverdueInvoices = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    const now = Date.now();
    let updatedCount = 0;

    for (const status of ELIGIBLE_STATUSES) {
      const candidates = await ctx.db
        .query("deals")
        .withIndex("by_invoice_status_due_date", (q) =>
          q.eq("invoiceStatus", status).lt("invoiceDueDate", today),
        )
        .take(BATCH_LIMIT);

      for (const deal of candidates) {
        if (!deal.invoiceDueDate) {
          continue;
        }
        await ctx.db.patch("deals", deal._id, {
          invoiceStatus: "overdue",
          updatedAt: now,
        });
        updatedCount += 1;
      }
    }

    return { updatedCount, checkedDate: today };
  },
});
