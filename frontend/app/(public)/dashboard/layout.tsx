"use client";

import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/Topbar";
import { UserRole } from "@/types/global";
import { useConvexUser } from "@/lib/useConvexUser";
import { Skeleton } from "@/components/ui/skeleton";
import { useConvexAuth } from "convex/react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoaded } = useUser();
  const { pensionerId, isLoaded: convexLoaded } = useConvexUser();
  const { isAuthenticated: convexAuthenticated } = useConvexAuth();
  const router = useRouter();

  const role = (user?.publicMetadata?.role ?? "officer") as UserRole;
  const isStaff = role === "admin" || role === "officer";
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authWaitExpired, setAuthWaitExpired] = useState(false);

  useEffect(() => {
    if (!isLoaded || !user || convexAuthenticated) {
      const reset = window.setTimeout(() => setAuthWaitExpired(false), 0);
      return () => window.clearTimeout(reset);
    }

    const timeout = window.setTimeout(() => setAuthWaitExpired(true), 20000);
    return () => window.clearTimeout(timeout);
  }, [isLoaded, user, convexAuthenticated]);

  useEffect(() => {
    if (!isLoaded || !convexLoaded) return;
    if (!user) {
      router.replace("/sign-in");
      return;
    }

    if (!isStaff && !pensionerId) router.replace("/onboarding");
  }, [isLoaded, convexLoaded, user, isStaff, pensionerId, router]);

  // Keep the dashboard frame visible while authentication resolves. Convex can
  // take longer to establish its production WebSocket than Clerk does.
  if (!isLoaded || !user) {
    return (
      <div className='min-h-screen bg-background'>
        <div className='fixed inset-y-0 left-0 hidden w-64 border-r bg-white p-5 md:block'>
          <Skeleton className='h-10 w-36' />
          <div className='mt-8 space-y-3'>
            {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className='h-10 w-full' />)}
          </div>
        </div>
        <div className='md:ml-64'>
          <div className='h-16 border-b bg-white px-5 flex items-center justify-between'>
            <Skeleton className='h-8 w-32' />
            <Skeleton className='h-8 w-8 rounded-full' />
          </div>
          <main className='p-4 md:p-6 space-y-4'>
            <Skeleton className='h-8 w-56' />
            <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
              {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className='h-28' />)}
            </div>
            <Skeleton className='h-64 w-full' />
          </main>
        </div>
      </div>
    );
  }

  if (authWaitExpired && !convexAuthenticated) {
    return (
      <div className='min-h-screen bg-background px-4 py-16'>
        <div className='mx-auto max-w-md rounded-xl border bg-white p-6 text-center shadow-sm'>
          <h1 className='text-lg font-semibold text-ink'>Secure connection is taking too long</h1>
          <p className='mt-2 text-sm text-muted-foreground'>
            Your sign-in worked, but the dashboard could not connect to your account data. Please try again. If this continues, contact support.
          </p>
          <button
            type='button'
            onClick={() => window.location.reload()}
            className='mt-5 rounded-md bg-g1 px-4 py-2 text-sm font-semibold text-white hover:opacity-90'>
            Try again
          </button>
        </div>
      </div>
    );
  }

  // The portal has its own data skeleton. Wait for the account link before
  // redirecting, but never hide the whole dashboard while Convex is connecting.
  if (!isStaff && convexLoaded && !pensionerId) return null;

  return (
    <div className='flex flex-col bg-background'>
      <TopBar role={role} onMenuClick={() => setSidebarOpen(true)} />
      <div className='flex flex-1'>
        <Sidebar role={role} open={sidebarOpen} onOpenChange={setSidebarOpen} />
        <main className='md:ml-64 mt-12 flex-1 p-4 md:p-6 space-y-5 min-w-0 md:pb-24 pb-12'>
          {children}
        </main>
      </div>
    </div>
  );
}
