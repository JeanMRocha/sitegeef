import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function NovaReservaLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
