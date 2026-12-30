import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function TablePagination({ page, pageSize, total, onPageChange, loading = false }) {
  const pageCount = total == null ? null : Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav aria-label="Pagination" className="ml-auto flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      <Button aria-label="Previous page" variant="outline" size="icon-sm" disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}><ChevronLeft /></Button>
      <span aria-live="polite" className="min-w-12 text-center tabular-nums">
        <span className="sr-only">Page </span>{page} / {pageCount ?? '—'}
      </span>
      <Button aria-label="Next page" variant="outline" size="icon-sm" disabled={loading || pageCount == null || page >= pageCount}
        onClick={() => onPageChange(page + 1)}><ChevronRight /></Button>
    </nav>
  );
}
