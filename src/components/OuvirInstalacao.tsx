"use client";

import { useEffect } from "react";
import { ouvirPedidoInstalar } from "@/lib/instalar";

export function OuvirInstalacao() {
  useEffect(() => ouvirPedidoInstalar(), []);
  return null;
}
