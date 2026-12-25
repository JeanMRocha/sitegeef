import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function RenovarAssociacaoLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
