import { Archive, archiveMetadata, type BlogSearchParams } from "../../archive";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: BlogSearchParams;
};
export async function generateMetadata({ params, searchParams }: Props) {
  return archiveMetadata({ slug: (await params).slug, searchParams });
}
export default async function CategoryPage({ params, searchParams }: Props) {
  return <Archive slug={(await params).slug} searchParams={searchParams} />;
}
