import { Line } from '@yellobox/ui';

import { inr } from './domain';
import type { OrderBill, PayMethod } from './types';

export const PAID_BY: Record<PayMethod | 'online', string> = { cash: 'cash', upi: 'UPI', card: 'card', online: 'online payment' };

/** What a bill is made of, then its total. */
export function BillLines({ bill }: { bill: OrderBill }) {
  return (
    <>
      {bill.lines.map((l) => <Line key={l.label} label={l.label} value={Number(l.amount) ? inr(Number(l.amount)) : 'Free'} />)}
      {bill.lines.length > 1 ? <Line label="Total" value={inr(Number(bill.total))} /> : null}
    </>
  );
}
