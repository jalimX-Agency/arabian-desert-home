"use client";

import { createContext, useContext } from "react";
import { isBeforeReveillon, reveillonYear } from "@/lib/reveillon";

const SaleYears = createContext<number[]>([]);

/** Tells every public page which editions of the New Year's Eve the admin has put on sale. */
export function ReveillonSaleProvider({ years, children }: { years: number[]; children: React.ReactNode }) {
  return <SaleYears.Provider value={years}>{children}</SaleYears.Provider>;
}

/** Whether to promote this year's night right now. */
export function useReveillonOnSale(): boolean {
  return useContext(SaleYears).includes(reveillonYear()) && isBeforeReveillon();
}
