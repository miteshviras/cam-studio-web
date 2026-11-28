import { Suspense } from 'react';
import { ObsOutputView } from '@/components/studio/ObsOutputView';

export default function ObsOutputPage() {
  return (
    <Suspense fallback={<div className="w-screen h-screen bg-transparent" />}>
      <ObsOutputView />
    </Suspense>
  );
}
