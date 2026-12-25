import { revalidatePath, revalidateTag } from "next/cache";

export function invalidateUserAreaCache() {
  revalidateTag("user-area", { expire: 0 });
  revalidatePath("/minha-area");
  revalidatePath("/biblioteca/leitor");
}
