/**
 * What Booking.com keeps on a reservation, worked out from the total the guest pays. Safe for
 * the browser. Checked against the extranet (Nov 2026): the total includes a city tax of 10 %
 * of the price before VAT (20 %), so it is 13/12 of the price the commission applies to.
 *   191,00 € → commission on 176,31 € → 29,97 + 3,82 of payment fee = 33,79 €
 *   106,88 € → commission on  98,66 € → 16,77 € (paid at the camp: no payment fee)
 * If Booking changes a rate or the tax, change it here; one reservation can also be typed by hand.
 */
import { roundMoney } from "@/lib/money";

/** Contract commission, on the price without city tax. */
export const BOOKING_COMMISSION_PERCENT = 17;
/** Payments by Booking.com fee, on the total collected from the guest. */
export const BOOKING_PAYMENT_FEE_PERCENT = 2;
/** The guest's total is this many times the commissionable price. */
const TOTAL_OVER_COMMISSIONABLE = 13 / 12;

export function bookingCommission(total: number, paidViaBooking: boolean): number {
  const commission = roundMoney((total / TOTAL_OVER_COMMISSIONABLE) * (BOOKING_COMMISSION_PERCENT / 100));
  const fee = paidViaBooking ? roundMoney(total * (BOOKING_PAYMENT_FEE_PERCENT / 100)) : 0;
  return roundMoney(commission + fee);
}
