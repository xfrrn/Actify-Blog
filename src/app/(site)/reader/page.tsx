import { ReaderAccount } from "@/components/lake/reader-account";
export const metadata = {
  robots: { index: false, follow: false },
  title: "Reader",
};
export default function Page() {
  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <ReaderAccount />
    </main>
  );
}
