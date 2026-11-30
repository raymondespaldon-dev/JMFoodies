JMFOODIES FINANCIAL REPORTS UPDATE

This update expands the admin Reports page with:
- Financial Summary
- Sales & Revenue (completed events, package totals, daily/monthly/yearly summaries)
- Payment Report (collections, payment history, unpaid/partially paid bookings)
- Expense Report (category totals and expense transactions)
- Profit & Loss estimate
- Accounts Receivable (balances and event-date-based overdue indicator)
- Booking Register

INSTALLATION
1. Keep your original project folder as a backup.
2. Extract this ZIP into a NEW folder.
3. Copy your existing .env file into the extracted project root. Do not share or upload .env.
4. Open the extracted folder in VS Code.
5. In the terminal, run: npm install
6. Then run: npm run dev
7. Open the local URL printed by Vite and sign in using your admin account.

DATABASE
This update uses the existing public.bookings, public.packages, public.payments, and public.expenses tables. It does not require a new SQL migration if the payments and expenses pages are already working.

ACCOUNTING NOTES
- Sales revenue is based on estimated booking totals for bookings marked completed.
- Payments are counted by payment date.
- Expenses are counted by expense date.
- Food and ingredients are treated as cost of goods sold; other expense categories are treated as operating expenses.
- Overdue receivables are inferred from past event dates with a remaining balance because the current schema has no invoice due-date field.
- Profit and loss is an estimate, not a formal accrual-basis statement. Per-event inventory consumption and unpaid supplier invoices are not tracked by the current schema.

The financial reports are displayed only in the admin area and rely on the existing admin authorization and Supabase row-level security policies.
