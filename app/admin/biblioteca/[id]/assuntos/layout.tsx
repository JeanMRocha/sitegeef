import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function ObraAssuntosLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
