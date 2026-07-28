import Link from "next/link";
import { Button } from "@/components/form";
import { HomeIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  // Self-contained: not-found.tsx renders in the bare root layout, without
  // the (app) page frame, so it brings its own centring and padding.
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md items-center justify-center px-4 py-10">
      <div className="w-full">
        <EmptyState
          icon={<HomeIcon className="h-10 w-10" />}
          title="Page not found"
          message="That property or page does not exist."
          action={
            <Link href="/">
              <Button>Back to dashboard</Button>
            </Link>
          }
        />
      </div>
    </div>
  );
}
