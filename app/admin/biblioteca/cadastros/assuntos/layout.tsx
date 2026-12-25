import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

export default function CatalogSubjectRelationsLayout({ children }: { children: React.ReactNode }) {
  return <BibliotecaOperationGate>{children}</BibliotecaOperationGate>;
}
