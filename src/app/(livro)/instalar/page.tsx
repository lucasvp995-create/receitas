import type { Metadata } from "next";
import { GuiaInstalar } from "@/components/GuiaInstalar";

export const metadata: Metadata = { title: "Instalar o app" };

export default function InstalarPage() {
  return <GuiaInstalar />;
}
