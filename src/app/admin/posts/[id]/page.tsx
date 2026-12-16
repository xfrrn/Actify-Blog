import { EditEntry } from "./entry";

export default async function EditPost({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <EditEntry id={(await params).id} />;
}
