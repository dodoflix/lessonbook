import { router } from 'expo-router';

import { Sheet } from '@/ui/kit';

export default function Log() {
  return <Sheet title="Log lesson" onClose={() => router.back()}>{null}</Sheet>;
}
