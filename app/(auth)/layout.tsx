import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-bg flex flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-3">
        <Image
          src="/assets/logo.jpg"
          alt="Prestige Bottles"
          width={40}
          height={40}
          className="rounded-md"
        />
        <span className="text-xl font-semibold text-charcoal">Prestige Bottles</span>
      </Link>
      {children}
    </div>
  );
}
