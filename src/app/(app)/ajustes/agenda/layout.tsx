import type { ReactNode } from "react";
import { GuardaModulo } from "@/components/licenca/guarda-modulo";

export default function Layout({ children }: { children: ReactNode }) {
  return <GuardaModulo modulo="agenda_online">{children}</GuardaModulo>;
}
