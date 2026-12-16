import { EditEntry } from "../../posts/[id]/entry";

export default async function EditNote({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <EditEntry id={(await params).id} note />;
}
