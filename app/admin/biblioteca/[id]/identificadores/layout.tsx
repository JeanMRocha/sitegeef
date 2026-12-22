import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function ObraIdentificadoresLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
