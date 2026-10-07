import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getSession, supabaseServer } from "@/lib/auth";

export const dynamic = "force-dynamic";

// The one page behind the login.
//
// It exists because the login has to land somewhere: sign in, and the callback sends you to "/", so
// if "/" were not here the whole exercise would end on a 404. There is deliberately nothing else on
// it — this is the floor the next thing gets built on, not a product.
async function signOut() {
  "use server";
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-6xl mx-auto w-full">
      <Logo />
      <h1 className="display text-5xl md:text-6xl mt-16 mb-6">Signed in</h1>
      <p className="text-lg text-ink-soft">You are {session.email}.</p>
      <form action={signOut} className="mt-10">
        <button className="btn text-lg px-6 py-4" type="submit">Sign out</button>
      </form>
    </main>
  );
}
