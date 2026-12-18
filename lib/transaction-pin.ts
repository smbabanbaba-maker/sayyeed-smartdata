/** One PIN policy for every wallet debit, shared by checkout, settings and server. */
export const TRANSACTION_PIN_LENGTH = 4;
export const TRANSACTION_PIN_PATTERN = '[0-9]{' + TRANSACTION_PIN_LENGTH + '}';
export function isTransactionPin(value: unknown): value is string {
 return typeof value === 'string' && new RegExp('^' + TRANSACTION_PIN_PATTERN + '$').test(value);
}
export function normalizeTransactionPin(value: string): string {
 return value.replace(/[^0-9]/g, '').slice(0, TRANSACTION_PIN_LENGTH);
}
