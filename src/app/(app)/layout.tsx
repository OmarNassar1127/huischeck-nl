import { NavBar } from "@/components/NavBar";
import { requireUser } from "@/lib/auth";

/**
 * Layout for every authenticated page. `requireUser()` redirects to /login
 * when there is no valid session, so nothing nested here ever renders for an
 * unauthenticated visitor. Every real page lives under this group.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return (
    <>
      <NavBar username={user.username} />
      <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-3 sm:px-5 sm:pt-5">
        {children}
      </main>
    </>
  );
}
