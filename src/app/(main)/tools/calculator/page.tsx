import { createProductPageMetadata } from "@/lib/seo/metadata";

import { Suspense } from "react";
import CalculatorClient from "./CalculatorClient";

export const metadata = createProductPageMetadata({
  title: "Multi Calculator & Converter",
  description: "Calculate percentages, pricing markups, loans, dates and unit conversions. Currency conversions clearly identify their rate source and timestamp.",
  path: "/tools/calculator",
  keywords: ["multi calculator","percentage calculator","pricing markup","loan calculator","unit converter","currency converter"],
  
});

export default function CalculatorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-pw-muted text-xs">Loading Calculator...</div>}>
      <CalculatorClient />
    </Suspense>
  );
}
