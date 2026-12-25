import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function NovaAssociacaoLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
