import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import AuroraBg from "@/components/reactbits/AuroraBg";
import ClickSpark from "@/components/reactbits/ClickSpark";
import { isAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isAuthenticated()) {
    redirect("/");
  }

  return (
    <ClickSpark sparkColor="#1BD96A">
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#16181C] px-4 py-12">
        <AuroraBg />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative z-10 w-full max-w-md">
          <LoginForm />
        </div>
      </main>
    </ClickSpark>
  );
}
