// Lo que la feature ofrece al resto de la app. Desde afuera se importa de acá, nunca de sus carpetas internas.
export { expenseKeys, expensesQueryOptions, useExpenses, getExpenses } from './api/get-expenses.ts';
export { useSaveExpense, useDeleteExpense, expenseErrorText, type ExpenseRow } from './api/save-expense.ts';
export { ExpensesPage } from './components/expenses-page.tsx';
export type { Expense, ExpenseDraft, ExpensesData } from './types.ts';
