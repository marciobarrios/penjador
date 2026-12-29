import Link from "next/link";
import { LocaleSwitch } from "@/components/app/locale-switch";
import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <Link className="w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/">
        <Logo />
      </Link>
      {children}
      <LocaleSwitch />
    </main>
  );
}
