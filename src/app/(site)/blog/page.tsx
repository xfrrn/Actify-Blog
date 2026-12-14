import { Archive, archiveMetadata, type BlogSearchParams } from "./archive";
type Props = { searchParams: BlogSearchParams };
export function generateMetadata({ searchParams }: Props) {
  return archiveMetadata({ searchParams });
}
export default function BlogPage({ searchParams }: Props) {
  return <Archive searchParams={searchParams} />;
}
