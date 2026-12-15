import { ReaderAccount } from "@/components/lake/reader-account";
import { Pixel } from "@/components/lake/frame";
export const metadata = {
  robots: { index: false, follow: false },
  title: "Reader",
};
export default function Page() {
  return (
    <main className="reader-room" id="reader-room">
      <ReaderAccount art={<Pixel kind={2} />} />
    </main>
  );
}
