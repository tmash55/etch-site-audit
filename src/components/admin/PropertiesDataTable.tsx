"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDown, MoreHorizontal } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type Bucket = "todo" | "open" | "sent";
export type PropRow = {
  id: string;
  name: string;
  address: string;
  city: string;
  pmId: string | null;
  bucket: Bucket;
  coverUrl: string | null;
};
type Pm = { id: string; name: string };

const BUCKET_LABEL: Record<Bucket, string> = { todo: "To Do", open: "Open", sent: "Sent" };
const BUCKET_DOT: Record<Bucket, string> = {
  todo: "bg-gray-300",
  open: "bg-amber-400",
  sent: "bg-emerald-500",
};
const BUCKET_BADGE: Record<Bucket, string> = {
  todo: "bg-etch-soft text-gray-500",
  open: "bg-amber-100 text-amber-800",
  sent: "bg-emerald-100 text-emerald-800",
};
const ORDER: Record<Bucket, number> = { todo: 0, open: 1, sent: 2 };

export default function PropertiesDataTable({
  data,
  pms,
  kpis,
  statusFilter,
  setStatusFilter,
  pmFilter,
  setPmFilter,
  onReassign,
  onBulkReassign,
}: {
  data: PropRow[];
  pms: Pm[];
  kpis: { total: number; todo: number; open: number; sent: number };
  statusFilter: Bucket | null;
  setStatusFilter: (b: Bucket | null) => void;
  pmFilter: string | null;
  setPmFilter: (id: string | null) => void;
  onReassign: (id: string, pmId: string) => void;
  onBulkReassign: (ids: string[], pmId: string) => Promise<void>;
}) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [rowSelection, setRowSelection] = useState({});
  const [bulkPm, setBulkPm] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const pmName = (id: string | null) => pms.find((p) => p.id === id)?.name ?? "Unassigned";

  // Status + PM filters are owned upstream (KPI cards / per-PM drill-down);
  // search + sort + selection live in the table.
  const scoped = useMemo(
    () =>
      data.filter(
        (p) =>
          (!statusFilter || p.bucket === statusFilter) &&
          (!pmFilter || (p.pmId ?? "unassigned") === pmFilter)
      ),
    [data, statusFilter, pmFilter]
  );

  const columns = useMemo<ColumnDef<PropRow>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllRowsSelected() ||
              (table.getIsSomeRowsSelected() && "indeterminate")
            }
            onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(!!v)}
            aria-label="Select row"
          />
        ),
        enableSorting: false,
      },
      {
        accessorKey: "name",
        header: ({ column }) => (
          <button
            className="flex items-center gap-1 font-bold uppercase tracking-wider"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Property <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => {
          const p = row.original;
          return (
            <Link href={`/properties/${p.id}`} className="group flex items-center gap-2.5">
              {p.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.coverUrl} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-etch-bright/15 text-xs font-extrabold text-etch-mid">
                  {p.name.replace(/^TEST · /, "").charAt(0)}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-semibold group-hover:text-etch-mid">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground lg:hidden">{p.city}</span>
              </span>
            </Link>
          );
        },
      },
      {
        accessorKey: "address",
        header: () => <span className="hidden font-bold uppercase tracking-wider lg:inline">Address</span>,
        cell: ({ row }) => (
          <span className="hidden text-muted-foreground lg:inline">{row.original.address}</span>
        ),
      },
      {
        accessorKey: "bucket",
        header: ({ column }) => (
          <button
            className="flex items-center gap-1 font-bold uppercase tracking-wider"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Status <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        sortingFn: (a, b) => ORDER[a.original.bucket] - ORDER[b.original.bucket],
        cell: ({ row }) => {
          const bk = row.original.bucket;
          return (
            <Badge variant="secondary" className={`gap-1.5 font-bold ${BUCKET_BADGE[bk]}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[bk]}`} />
              {BUCKET_LABEL[bk]}
            </Badge>
          );
        },
      },
      {
        id: "manager",
        header: () => <span className="font-bold uppercase tracking-wider">Manager</span>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <Select value={p.pmId ?? undefined} onValueChange={(v) => onReassign(p.id, v)}>
              <SelectTrigger size="sm" className="w-[160px]">
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                {pms.map((pm) => (
                  <SelectItem key={pm.id} value={pm.id}>
                    {pm.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        },
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                  <span className="sr-only">Row actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{p.name.replace(/^TEST · /, "")}</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href={`/properties/${p.id}`}>Open property</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Reassign to
                </DropdownMenuLabel>
                {pms.map((pm) => (
                  <DropdownMenuItem key={pm.id} onClick={() => onReassign(p.id, pm.id)}>
                    {pm.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [pms, onReassign]
  );

  const table = useReactTable({
    data: scoped,
    columns,
    state: { sorting, globalFilter, rowSelection },
    getRowId: (r) => r.id,
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    globalFilterFn: (row, _col, value) => {
      const q = String(value).toLowerCase();
      return (
        row.original.name.toLowerCase().includes(q) ||
        row.original.address.toLowerCase().includes(q)
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const selectedIds = table.getSelectedRowModel().rows.map((r) => r.original.id);

  function exportCsv() {
    const rowsOut = table.getFilteredRowModel().rows.map((r) => r.original);
    const head = ["Property", "Address", "Status", "Manager"];
    const lines = rowsOut.map((p) =>
      [p.name, p.address, BUCKET_LABEL[p.bucket], pmName(p.pmId)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [head.join(","), ...lines].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "etch-properties.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function runBulk() {
    if (!bulkPm || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    await onBulkReassign(selectedIds, bulkPm);
    setRowSelection({});
    setBulkPm("");
    setBulkBusy(false);
  }

  const shown = table.getFilteredRowModel().rows.length;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Properties
        </h2>
        <p className="text-sm font-semibold tabular-nums text-muted-foreground">
          {shown}
          {shown !== data.length && <span className="opacity-50"> / {data.length}</span>}
        </p>
      </div>

      {/* Filter toolbar */}
      <div className="rounded-2xl border border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-muted p-1">
            {([null, "todo", "open", "sent"] as const).map((b) => {
              const active = statusFilter === b;
              const count = b === null ? kpis.total : kpis[b];
              return (
                <button
                  key={b ?? "all"}
                  onClick={() => setStatusFilter(b)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                    active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                >
                  {b && <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[b]}`} />}
                  {b === null ? "All" : BUCKET_LABEL[b]}
                  <span className="tabular-nums opacity-60">{count}</span>
                </button>
              );
            })}
          </div>

          <Select
            value={pmFilter ?? "all"}
            onValueChange={(v) => setPmFilter(v === "all" ? null : v)}
          >
            <SelectTrigger size="sm" className="w-[160px]">
              <SelectValue placeholder="All managers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All managers</SelectItem>
              {pms.map((pm) => (
                <SelectItem key={pm.id} value={pm.id}>
                  {pm.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Search name or address…"
            className="h-9 min-w-[180px] flex-1 rounded-full"
          />

          <Button variant="outline" size="sm" className="rounded-full" onClick={exportCsv}>
            Export CSV
          </Button>

          {(statusFilter || pmFilter || globalFilter) && (
            <button
              onClick={() => {
                setStatusFilter(null);
                setPmFilter(null);
                setGlobalFilter("");
              }}
              className="text-xs font-bold uppercase tracking-wider text-etch-mid"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="bg-muted/40 text-[10px] text-muted-foreground hover:bg-muted/40">
                {hg.headers.map((h) => (
                  <TableHead key={h.id} className="h-10">
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                  className="data-[state=selected]:bg-etch-bright/5"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className="py-2">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-28 text-center text-sm text-muted-foreground">
                  No properties match these filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Bulk reassign bar */}
      {selectedIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 py-3 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-0 lg:px-4">
            <p className="text-sm font-bold">{selectedIds.length} selected</p>
            <Select value={bulkPm} onValueChange={setBulkPm}>
              <SelectTrigger size="sm" className="w-[180px]">
                <SelectValue placeholder="Assign to…" />
              </SelectTrigger>
              <SelectContent>
                {pms.map((pm) => (
                  <SelectItem key={pm.id} value={pm.id}>
                    {pm.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="rounded-full" disabled={!bulkPm || bulkBusy} onClick={runBulk}>
              {bulkBusy ? "Assigning…" : `Reassign ${selectedIds.length}`}
            </Button>
            <button
              onClick={() => setRowSelection({})}
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
