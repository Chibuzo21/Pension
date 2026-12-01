"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard failed to load");
  }, []);

  return (
    <main className='min-h-[60vh] flex items-center justify-center px-4'>
      <div className='max-w-md text-center space-y-4'>
        <h1 className='text-xl font-semibold text-[#001a08]'>We couldn’t load this page</h1>
        <p className='text-sm text-muted-foreground'>Check your connection and try loading your dashboard again.</p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
