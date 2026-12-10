import { Link } from 'react-router-dom';
import { FileQuestion, ArrowLeft } from 'lucide-react';
import PublicLayout from '../../layouts/PublicLayout.jsx';
import { Button, Card } from '../../components/ui/index.js';

export default function NotFound() {
  return (
    <PublicLayout>
      <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <Card className="w-full p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-500/20 bg-brand-500/10 text-brand-500">
            <FileQuestion className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-950">Page not found</h1>
          <p className="mt-1.5 text-[13px] text-ink-500">The page you requested does not exist or has been moved.</p>
          <Link to="/" className="mt-5 inline-block">
            <Button icon={ArrowLeft}>Back to home</Button>
          </Link>
        </Card>
      </main>
    </PublicLayout>
  );
}
