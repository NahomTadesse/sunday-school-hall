import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Primary "add" action for the header of a list page; links to the page that creates the item. */
export function AddButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button asChild size="sm" className="gap-1.5">
      <Link href={href}>
        <Plus className="h-4 w-4" />
        {children}
      </Link>
    </Button>
  );
}
