import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function TablePagination({ page, pageSize, total, onPageChange, onPageSizeChange, loading = false }) {
  const pageCount = total == null ? null : Math.max(1, Math.ceil(total / pageSize));
  const first = total ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, total ?? 0);

  return (
    <nav aria-label="Table pagination" className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
      <span aria-live="polite" className="tabular-nums">
        {loading ? 'Loading rows…' : total ? `${first}–${last} of ${total}` : '0 results'}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
          <SelectTrigger aria-label="Rows per page" className="h-8 w-auto"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[5, 10, 25, 50].map((size) => <SelectItem key={size} value={String(size)}>{size} rows</SelectItem>)}
          </SelectContent>
        </Select>
        <Button aria-label="Previous page" variant="outline" size="icon-sm" disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}><ChevronLeft /></Button>
        <span className="tabular-nums">Page {page}{pageCount && ` of ${pageCount}`}</span>
        <Button aria-label="Next page" variant="outline" size="icon-sm" disabled={loading || pageCount == null || page >= pageCount}
          onClick={() => onPageChange(page + 1)}><ChevronRight /></Button>
      </div>
    </nav>
  );
}
