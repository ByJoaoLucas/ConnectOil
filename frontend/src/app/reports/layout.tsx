'use client';

import { useAuth } from '@/contexts/AuthContext';
import { Layout } from '@/components/Layout';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    } else if (!isLoading && isAuthenticated && !['ADMIN', 'COLLECTOR', 'ESTABLISHMENT'].includes(user?.role || '')) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, isLoading, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="spinner w-8 h-8"></div>
      </div>
    );
  }

  if (!isAuthenticated || !['ADMIN', 'COLLECTOR', 'ESTABLISHMENT'].includes(user?.role || '')) {
    return null;
  }

  return <Layout>{children}</Layout>;
}