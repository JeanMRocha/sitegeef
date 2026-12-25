import { GET as exportMarcCatalog } from "../exportar-marc/route";

export async function GET(request: Request) {
  return exportMarcCatalog(request);
}
