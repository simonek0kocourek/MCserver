import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import AuroraShaderBg from "@/components/reactbits/AuroraShaderBg";
import ClickSpark from "@/components/reactbits/ClickSpark";
import { isAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isAuthenticated()) {
    redirect("/");
  }

  return (
    <ClickSpark sparkColor="#1BD96A">
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#090B0E] px-4 py-12">
        <AuroraShaderBg />
        <div className="relative z-10 w-full max-w-md">
          <LoginForm />
        </div>
      </main>
    </ClickSpark>
  );
}
