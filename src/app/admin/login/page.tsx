import { LoginForm } from "@/components/admin/login";
import { ownerState } from "@/lib/admin-auth";
import { database } from "@/lib/cms-db";
export default async function LoginPage() {
  const owner = await ownerState(await database());
  return (
    <LoginForm
      bound={!!owner.reader_id}
      passwordRequired={!!owner.password_hash}
    />
  );
}
