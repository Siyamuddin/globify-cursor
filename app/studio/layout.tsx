import { ReactNode } from 'react';
import Sidebar from './components/Sidebar';

export default function StudioLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar />
      <main className="flex-1 ml-32 transition-all duration-300">
        {children}
      </main>
    </div>
  );
}


