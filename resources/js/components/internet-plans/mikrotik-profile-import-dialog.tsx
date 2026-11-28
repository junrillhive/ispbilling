import { router, useHttp } from '@inertiajs/react';
import { AlertCircle, DownloadCloud, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { commit, preview } from '@/routes/internet-plans/import';
import type {
    InternetPlanCategoryOption,
    InternetPlanCategoryValue,
    PlanRouterOption,
    ProfileImportPreviewResponse,
} from '@/types/internet-plans';

type EditableImportRow = {
    mikrotik_profile_id: string | null;
    mikrotik_profile_name: string;
    name: string;
    category: InternetPlanCategoryValue;
    rate_limit: string | null;
    download_mbps: number | null;
    upload_mbps: number | null;
    monthly_price: string;
    is_public: boolean;
    existing_plan_id: number | null;
    import: boolean;
};

export function MikrotikProfileImportDialog({
    open,
    onOpenChange,
    routers,
    categories,
    currencyCode,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    routers: PlanRouterOption[];
    categories: InternetPlanCategoryOption[];
    currencyCode: string;
}) {
    const defaultRouterId =
        routers.find((r) => r.is_default)?.id ?? routers[0]?.id ?? '';

    const [selectedRouterId, setSelectedRouterId] = useState<string>(
        defaultRouterId ? String(defaultRouterId) : '',
    );
    const [scope, setScope] = useState<'router' | 'global'>('router');
    const [committing, setCommitting] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [rows, setRows] = useState<EditableImportRow[]>([]);

    const previewHttp = useHttp<
        { mikrotik_router_id: number },
        ProfileImportPreviewResponse
    >({
        mikrotik_router_id: defaultRouterId ? Number(defaultRouterId) : 0,
    });

    const handleFetch = async () => {
        if (!selectedRouterId) {
            return;
        }

        setPreviewError(null);
        previewHttp.transform(() => ({
            mikrotik_router_id: Number(selectedRouterId),
        }));

        try {
            const data = await previewHttp.post(preview.url());

            if (!data.ok) {
                setPreviewError(
                    data.message ?? 'Could not fetch /ppp/profile entries.',
                );
                return;
            }

            setRows(
                (data.profiles ?? []).map((p) => ({
                    mikrotik_profile_id: p.mikrotik_profile_id,
                    mikrotik_profile_name: p.mikrotik_profile_name,
                    name: p.suggested_name,
                    category: p.category,
                    rate_limit: p.rate_limit,
                    download_mbps: p.download_mbps,
                    upload_mbps: p.upload_mbps,
                    monthly_price: String(p.monthly_price),
                    is_public: p.is_public,
                    existing_plan_id: p.existing_plan_id,
                    import: true,
                })),
            );
            setHasLoaded(true);
        } catch (error: unknown) {
            const err = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };
            setPreviewError(
                err.response?.data?.message ??
                    err.message ??
                    'Unable to connect to MikroTik router.',
            );
        }
    };

    const handleCommit = () => {
        if (!selectedRouterId) {
            return;
        }

        setCommitting(true);

        router.post(
            commit.url(),
            {
                mikrotik_router_id: Number(selectedRouterId),
                scope,
                profiles: rows.map((r) => ({
                    mikrotik_profile_id: r.mikrotik_profile_id,
                    mikrotik_profile_name: r.mikrotik_profile_name,
                    name: r.name,
                    category: r.category,
                    monthly_price: Number(r.monthly_price) || 0,
                    download_mbps: r.download_mbps,
                    upload_mbps: r.upload_mbps,
                    rate_limit: r.rate_limit,
                    is_public: r.is_public,
                    import: r.import,
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setHasLoaded(false);
                    onOpenChange(false);
                },
                onFinish: () => setCommitting(false),
            },
        );
    };

    const selectedCount = rows.filter((r) => r.import).length;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[88vh] flex-col gap-4 overflow-hidden sm:max-w-5xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <DownloadCloud className="size-5 text-blue-600" />
                        Import PPP Profiles from MikroTik
                    </DialogTitle>
                    <DialogDescription>
                        Pull existing{' '}
                        <code className="font-mono">/ppp/profile</code> entries
                        from RouterOS, configure their pricing, category, and
                        portal visibility, and import them into your catalog.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3.5">
                    <div className="grid min-w-[220px] flex-1 gap-1.5">
                        <Label htmlFor="imp-plan-router" className="text-xs">
                            Source MikroTik Router
                        </Label>
                        <Select
                            value={selectedRouterId}
                            onValueChange={(val) => {
                                setSelectedRouterId(val);
                                setHasLoaded(false);
                                setPreviewError(null);
                            }}
                        >
                            <SelectTrigger id="imp-plan-router" className="h-9">
                                <SelectValue placeholder="Choose router" />
                            </SelectTrigger>
                            <SelectContent>
                                {routers.map((r) => (
                                    <SelectItem key={r.id} value={String(r.id)}>
                                        {r.name} ({r.host})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid w-56 gap-1.5">
                        <Label htmlFor="imp-plan-scope" className="text-xs">
                            Save Imported Plans As
                        </Label>
                        <Select
                            value={scope}
                            onValueChange={(val) =>
                                setScope(val as 'router' | 'global')
                            }
                        >
                            <SelectTrigger id="imp-plan-scope" className="h-9">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="router">
                                    Scoped to Selected Router
                                </SelectItem>
                                <SelectItem value="global">
                                    All Active Routers (Global)
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <Button
                        type="button"
                        onClick={handleFetch}
                        disabled={!selectedRouterId || previewHttp.processing}
                        className="gap-2"
                    >
                        <RefreshCw
                            className={
                                previewHttp.processing
                                    ? 'size-4 animate-spin'
                                    : 'size-4'
                            }
                        />
                        {previewHttp.processing
                            ? 'Fetching...'
                            : 'Fetch /ppp/profile'}
                    </Button>
                </div>

                {previewError && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{previewError}</span>
                    </div>
                )}

                {hasLoaded && (
                    <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
                        {rows.length === 0 ? (
                            <p className="p-6 text-center text-sm text-muted-foreground">
                                No custom PPP profiles were found on this
                                router.
                            </p>
                        ) : (
                            <table className="w-full text-left text-xs">
                                <thead className="border-b bg-muted/40 text-muted-foreground">
                                    <tr>
                                        <th className="w-10 px-3 py-2">Add</th>
                                        <th className="px-3 py-2">
                                            PPP Profile
                                        </th>
                                        <th className="px-3 py-2">Plan Name</th>
                                        <th className="px-3 py-2">Category</th>
                                        <th className="px-3 py-2">
                                            Rate-Limit
                                        </th>
                                        <th className="w-32 px-3 py-2">
                                            Price ({currencyCode})
                                        </th>
                                        <th className="w-16 px-3 py-2 text-center">
                                            Public
                                        </th>
                                        <th className="px-3 py-2">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {rows.map((row, idx) => (
                                        <tr key={row.mikrotik_profile_name}>
                                            <td className="px-3 py-2">
                                                <Checkbox
                                                    checked={row.import}
                                                    onCheckedChange={(c) =>
                                                        setRows((prev) =>
                                                            prev.map((r, i) =>
                                                                i === idx
                                                                    ? {
                                                                          ...r,
                                                                          import:
                                                                              c ===
                                                                              true,
                                                                      }
                                                                    : r,
                                                            ),
                                                        )
                                                    }
                                                />
                                            </td>
                                            <td className="px-3 py-2 font-mono font-medium">
                                                {row.mikrotik_profile_name}
                                            </td>
                                            <td className="px-3 py-2">
                                                <Input
                                                    value={row.name}
                                                    onChange={(e) =>
                                                        setRows((prev) =>
                                                            prev.map((r, i) =>
                                                                i === idx
                                                                    ? {
                                                                          ...r,
                                                                          name: e
                                                                              .target
                                                                              .value,
                                                                      }
                                                                    : r,
                                                            ),
                                                        )
                                                    }
                                                    className="h-7 text-xs"
                                                />
                                            </td>
                                            <td className="px-3 py-2">
                                                <Select
                                                    value={row.category}
                                                    onValueChange={(val) =>
                                                        setRows((prev) =>
                                                            prev.map((r, i) =>
                                                                i === idx
                                                                    ? {
                                                                          ...r,
                                                                          category:
                                                                              val as InternetPlanCategoryValue,
                                                                      }
                                                                    : r,
                                                            ),
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger className="h-7 w-36 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {categories.map((c) => (
                                                            <SelectItem
                                                                key={c.value}
                                                                value={c.value}
                                                            >
                                                                {c.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </td>
                                            <td className="px-3 py-2 font-mono text-muted-foreground">
                                                {row.rate_limit ?? '—'}
                                            </td>
                                            <td className="px-3 py-2">
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={row.monthly_price}
                                                    onChange={(e) =>
                                                        setRows((prev) =>
                                                            prev.map((r, i) =>
                                                                i === idx
                                                                    ? {
                                                                          ...r,
                                                                          monthly_price:
                                                                              e
                                                                                  .target
                                                                                  .value,
                                                                      }
                                                                    : r,
                                                            ),
                                                        )
                                                    }
                                                    className="h-7 text-xs"
                                                />
                                            </td>
                                            <td className="px-3 py-2 text-center">
                                                <Checkbox
                                                    checked={row.is_public}
                                                    onCheckedChange={(c) =>
                                                        setRows((prev) =>
                                                            prev.map((r, i) =>
                                                                i === idx
                                                                    ? {
                                                                          ...r,
                                                                          is_public:
                                                                              c ===
                                                                              true,
                                                                      }
                                                                    : r,
                                                            ),
                                                        )
                                                    }
                                                />
                                            </td>
                                            <td className="px-3 py-2">
                                                {row.existing_plan_id ? (
                                                    <Badge variant="secondary">
                                                        Update
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="outline">
                                                        New
                                                    </Badge>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}

                <DialogFooter className="border-t pt-3">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={
                            !hasLoaded || selectedCount === 0 || committing
                        }
                        onClick={handleCommit}
                    >
                        {committing
                            ? 'Importing...'
                            : `Import ${selectedCount} Profile(s)`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
