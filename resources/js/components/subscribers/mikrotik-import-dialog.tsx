import { router, useHttp } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    DownloadCloud,
    Gift,
    RefreshCw,
} from 'lucide-react';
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
import { commit, preview } from '@/routes/subscribers/import';
import type {
    ImportPreviewResponse,
    ImportSecretAction,
    SubscriberRouterOption,
} from '@/types/subscribers';

type EditableProfileRow = {
    mikrotik_profile_name: string;
    name: string;
    rate_limit: string | null;
    download_mbps: number | null;
    upload_mbps: number | null;
    existing_plan_id: number | null;
    monthly_price: string;
    import: boolean;
};

type EditableSecretRow = {
    mikrotik_secret_id: string | null;
    pppoe_username: string;
    pppoe_password: string;
    profile_name: string;
    disabled: boolean;
    remote_address: string | null;
    caller_id: string | null;
    comment: string;
    full_name: string;
    phone: string;
    action: ImportSecretAction;
    existing_status: string | null;
};

export function MikrotikImportDialog({
    open,
    onOpenChange,
    routers,
    currencyCode,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    routers: SubscriberRouterOption[];
    currencyCode: string;
}) {
    const defaultRouterId =
        routers.find((r) => r.is_default)?.id ?? routers[0]?.id ?? '';

    const [selectedRouterId, setSelectedRouterId] = useState<string>(
        defaultRouterId ? String(defaultRouterId) : '',
    );
    const [committing, setCommitting] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [hasLoadedPreview, setHasLoadedPreview] = useState(false);

    const previewHttp = useHttp<
        { mikrotik_router_id: number },
        ImportPreviewResponse
    >({
        mikrotik_router_id: defaultRouterId ? Number(defaultRouterId) : 0,
    });
    const loadingPreview = previewHttp.processing;

    const [profiles, setProfiles] = useState<EditableProfileRow[]>([]);
    const [secrets, setSecrets] = useState<EditableSecretRow[]>([]);
    const [secretFilter, setSecretFilter] = useState<
        'all' | 'new' | 'complimentary' | 'existing'
    >('all');

    const handleFetchPreview = async () => {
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
                    data.message ??
                        'Failed to fetch PPPoE records from router.',
                );
                return;
            }

            setProfiles(
                (data.profiles ?? []).map((p) => ({
                    mikrotik_profile_name: p.mikrotik_profile_name,
                    name: p.suggested_name,
                    rate_limit: p.rate_limit,
                    download_mbps: p.download_mbps,
                    upload_mbps: p.upload_mbps,
                    existing_plan_id: p.existing_plan_id,
                    monthly_price: String(p.monthly_price),
                    import: true,
                })),
            );

            setSecrets(
                (data.secrets ?? []).map((s) => ({
                    mikrotik_secret_id: s.mikrotik_secret_id,
                    pppoe_username: s.pppoe_username,
                    pppoe_password: s.pppoe_password,
                    profile_name: s.profile_name,
                    disabled: s.disabled,
                    remote_address: s.remote_address,
                    caller_id: s.caller_id,
                    comment: s.comment,
                    full_name: s.suggested_full_name,
                    phone: s.suggested_phone,
                    action: s.suggested_action,
                    existing_status: s.existing_status,
                })),
            );

            setHasLoadedPreview(true);
        } catch (error: unknown) {
            const maybeError = error as {
                response?: { data?: { message?: string } };
                message?: string;
            };
            setPreviewError(
                maybeError.response?.data?.message ??
                    maybeError.message ??
                    'Could not connect to the selected MikroTik router.',
            );
        }
    };

    const handleCommitImport = () => {
        if (!selectedRouterId) {
            return;
        }

        setCommitting(true);

        router.post(
            commit.url(),
            {
                mikrotik_router_id: Number(selectedRouterId),
                profiles: profiles.map((p) => ({
                    mikrotik_profile_name: p.mikrotik_profile_name,
                    name: p.name,
                    monthly_price: Number(p.monthly_price) || 0,
                    download_mbps: p.download_mbps,
                    upload_mbps: p.upload_mbps,
                    rate_limit: p.rate_limit,
                    import: p.import,
                })),
                secrets: secrets.map((s) => ({
                    pppoe_username: s.pppoe_username,
                    pppoe_password: s.pppoe_password,
                    profile_name: s.profile_name,
                    mikrotik_secret_id: s.mikrotik_secret_id,
                    remote_address: s.remote_address,
                    caller_id: s.caller_id,
                    comment: s.comment,
                    full_name: s.full_name,
                    phone: s.phone,
                    action: s.action,
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setHasLoadedPreview(false);
                    onOpenChange(false);
                },
                onFinish: () => setCommitting(false),
            },
        );
    };

    const filteredSecrets = secrets.filter((s) => {
        if (secretFilter === 'new') {
            return s.existing_status === null;
        }
        if (secretFilter === 'complimentary') {
            return s.action === 'complimentary';
        }
        if (secretFilter === 'existing') {
            return s.existing_status !== null;
        }
        return true;
    });

    const summaryCounts = {
        waitingList: secrets.filter((s) => s.action === 'waiting_list').length,
        complimentary: secrets.filter((s) => s.action === 'complimentary')
            .length,
        ignore: secrets.filter((s) => s.action === 'ignore').length,
        plans: profiles.filter((p) => p.import).length,
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col gap-4 overflow-hidden sm:max-w-5xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <DownloadCloud className="size-5 text-blue-600" />
                        Import PPPoE Profiles &amp; Secrets from MikroTik
                    </DialogTitle>
                    <DialogDescription>
                        Preview discovered{' '}
                        <code className="font-mono">/ppp/profile</code> plans
                        and <code className="font-mono">/ppp/secret</code>{' '}
                        accounts. Imported accounts enter the{' '}
                        <strong>Waiting List</strong> for onboarding, and you
                        can tag Free/Employee accounts or ignore test secrets
                        right away.
                    </DialogDescription>
                </DialogHeader>

                {/* Router selector bar */}
                <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3.5">
                    <div className="grid min-w-[260px] flex-1 gap-1.5">
                        <Label htmlFor="import-router" className="text-xs">
                            Target MikroTik Router
                        </Label>
                        <Select
                            value={selectedRouterId}
                            onValueChange={(val) => {
                                setSelectedRouterId(val);
                                setHasLoadedPreview(false);
                                setPreviewError(null);
                            }}
                        >
                            <SelectTrigger id="import-router" className="h-9">
                                <SelectValue placeholder="Choose a configured router" />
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

                    <Button
                        type="button"
                        onClick={handleFetchPreview}
                        disabled={!selectedRouterId || loadingPreview}
                        className="gap-2"
                    >
                        <RefreshCw
                            className={
                                loadingPreview
                                    ? 'size-4 animate-spin'
                                    : 'size-4'
                            }
                        />
                        {loadingPreview
                            ? 'Fetching from RouterOS...'
                            : hasLoadedPreview
                              ? 'Re-fetch Preview'
                              : 'Fetch Profiles & Secrets'}
                    </Button>
                </div>

                {previewError && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{previewError}</span>
                    </div>
                )}

                {hasLoadedPreview && (
                    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
                        {/* Step 1: PPP Profiles -> Internet Plans */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-semibold">
                                    1. Discovered PPP Profiles (
                                    {profiles.length})
                                </h4>
                                <span className="text-xs text-muted-foreground">
                                    Set monthly prices ({currencyCode}) to
                                    auto-link imported subscribers to their plan
                                </span>
                            </div>

                            {profiles.length === 0 ? (
                                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                                    No custom PPP profiles found on this router.
                                </p>
                            ) : (
                                <div className="overflow-x-auto rounded-lg border">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b bg-muted/40 text-muted-foreground">
                                            <tr>
                                                <th className="w-10 px-3 py-2">
                                                    Sync
                                                </th>
                                                <th className="px-3 py-2">
                                                    PPP Profile
                                                </th>
                                                <th className="px-3 py-2">
                                                    Plan Display Name
                                                </th>
                                                <th className="px-3 py-2">
                                                    Rate Limit
                                                </th>
                                                <th className="w-36 px-3 py-2">
                                                    Monthly Price (
                                                    {currencyCode})
                                                </th>
                                                <th className="px-3 py-2">
                                                    Status
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {profiles.map((prof, idx) => (
                                                <tr
                                                    key={
                                                        prof.mikrotik_profile_name
                                                    }
                                                >
                                                    <td className="px-3 py-2">
                                                        <Checkbox
                                                            checked={
                                                                prof.import
                                                            }
                                                            onCheckedChange={(
                                                                checked,
                                                            ) =>
                                                                setProfiles(
                                                                    (prev) =>
                                                                        prev.map(
                                                                            (
                                                                                row,
                                                                                i,
                                                                            ) =>
                                                                                i ===
                                                                                idx
                                                                                    ? {
                                                                                          ...row,
                                                                                          import:
                                                                                              checked ===
                                                                                              true,
                                                                                      }
                                                                                    : row,
                                                                        ),
                                                                )
                                                            }
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 font-mono font-medium">
                                                        {
                                                            prof.mikrotik_profile_name
                                                        }
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <Input
                                                            value={prof.name}
                                                            onChange={(e) =>
                                                                setProfiles(
                                                                    (prev) =>
                                                                        prev.map(
                                                                            (
                                                                                row,
                                                                                i,
                                                                            ) =>
                                                                                i ===
                                                                                idx
                                                                                    ? {
                                                                                          ...row,
                                                                                          name: e
                                                                                              .target
                                                                                              .value,
                                                                                      }
                                                                                    : row,
                                                                        ),
                                                                )
                                                            }
                                                            className="h-7 text-xs"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-muted-foreground">
                                                        {prof.rate_limit ?? '—'}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            value={
                                                                prof.monthly_price
                                                            }
                                                            onChange={(e) =>
                                                                setProfiles(
                                                                    (prev) =>
                                                                        prev.map(
                                                                            (
                                                                                row,
                                                                                i,
                                                                            ) =>
                                                                                i ===
                                                                                idx
                                                                                    ? {
                                                                                          ...row,
                                                                                          monthly_price:
                                                                                              e
                                                                                                  .target
                                                                                                  .value,
                                                                                      }
                                                                                    : row,
                                                                        ),
                                                                )
                                                            }
                                                            className="h-7 text-xs"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {prof.existing_plan_id ? (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-[11px]"
                                                            >
                                                                Updates Existing
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="outline"
                                                                className="text-[11px]"
                                                            >
                                                                New Plan
                                                            </Badge>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* Step 2: PPP Secrets -> Subscribers Waiting List */}
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-sm font-semibold">
                                    2. Discovered PPPoE Secrets (
                                    {secrets.length})
                                </h4>
                                <div className="flex flex-wrap gap-1.5">
                                    {(
                                        [
                                            ['all', `All (${secrets.length})`],
                                            [
                                                'new',
                                                `New (${secrets.filter((s) => !s.existing_status).length})`,
                                            ],
                                            [
                                                'complimentary',
                                                `Free / Employee (${summaryCounts.complimentary})`,
                                            ],
                                            [
                                                'existing',
                                                `Already Imported (${secrets.filter((s) => s.existing_status).length})`,
                                            ],
                                        ] as const
                                    ).map(([key, label]) => (
                                        <Button
                                            key={key}
                                            type="button"
                                            size="sm"
                                            variant={
                                                secretFilter === key
                                                    ? 'secondary'
                                                    : 'ghost'
                                            }
                                            className="h-7 px-2.5 text-xs"
                                            onClick={() => setSecretFilter(key)}
                                        >
                                            {label}
                                        </Button>
                                    ))}
                                </div>
                            </div>

                            {filteredSecrets.length === 0 ? (
                                <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                                    No PPPoE secrets match this filter.
                                </p>
                            ) : (
                                <div className="overflow-x-auto rounded-lg border">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b bg-muted/40 text-muted-foreground">
                                            <tr>
                                                <th className="px-3 py-2">
                                                    PPPoE Username
                                                </th>
                                                <th className="px-3 py-2">
                                                    Profile
                                                </th>
                                                <th className="px-3 py-2">
                                                    Pre-filled Name (from
                                                    Comment)
                                                </th>
                                                <th className="px-3 py-2">
                                                    Phone
                                                </th>
                                                <th className="w-52 px-3 py-2">
                                                    Import Action
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {filteredSecrets.map((sec) => {
                                                const masterIdx =
                                                    secrets.findIndex(
                                                        (r) =>
                                                            r.pppoe_username ===
                                                            sec.pppoe_username,
                                                    );

                                                return (
                                                    <tr
                                                        key={sec.pppoe_username}
                                                    >
                                                        <td className="px-3 py-2">
                                                            <div className="font-mono font-medium">
                                                                {
                                                                    sec.pppoe_username
                                                                }
                                                            </div>
                                                            {sec.comment && (
                                                                <div className="max-w-[200px] truncate text-[11px] text-muted-foreground">
                                                                    {
                                                                        sec.comment
                                                                    }
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 font-mono">
                                                            {sec.profile_name}
                                                            {sec.disabled && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="ml-1.5 text-[10px] text-rose-600"
                                                                >
                                                                    disabled
                                                                </Badge>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            {sec.existing_status ? (
                                                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                                                    <CheckCircle2 className="size-3.5" />
                                                                    Already in
                                                                    DB (
                                                                    {
                                                                        sec.existing_status
                                                                    }
                                                                    )
                                                                </span>
                                                            ) : (
                                                                <Input
                                                                    value={
                                                                        sec.full_name
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setSecrets(
                                                                            (
                                                                                prev,
                                                                            ) =>
                                                                                prev.map(
                                                                                    (
                                                                                        r,
                                                                                        i,
                                                                                    ) =>
                                                                                        i ===
                                                                                        masterIdx
                                                                                            ? {
                                                                                                  ...r,
                                                                                                  full_name:
                                                                                                      e
                                                                                                          .target
                                                                                                          .value,
                                                                                              }
                                                                                            : r,
                                                                                ),
                                                                        )
                                                                    }
                                                                    placeholder="Add name now or later..."
                                                                    className="h-7 text-xs"
                                                                />
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            {!sec.existing_status && (
                                                                <Input
                                                                    value={
                                                                        sec.phone
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setSecrets(
                                                                            (
                                                                                prev,
                                                                            ) =>
                                                                                prev.map(
                                                                                    (
                                                                                        r,
                                                                                        i,
                                                                                    ) =>
                                                                                        i ===
                                                                                        masterIdx
                                                                                            ? {
                                                                                                  ...r,
                                                                                                  phone: e
                                                                                                      .target
                                                                                                      .value,
                                                                                              }
                                                                                            : r,
                                                                                ),
                                                                        )
                                                                    }
                                                                    placeholder="09..."
                                                                    className="h-7 w-32 text-xs"
                                                                />
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            {sec.existing_status ? (
                                                                <Badge variant="secondary">
                                                                    Skipped
                                                                    (Existing)
                                                                </Badge>
                                                            ) : (
                                                                <Select
                                                                    value={
                                                                        sec.action
                                                                    }
                                                                    onValueChange={(
                                                                        val,
                                                                    ) =>
                                                                        setSecrets(
                                                                            (
                                                                                prev,
                                                                            ) =>
                                                                                prev.map(
                                                                                    (
                                                                                        r,
                                                                                        i,
                                                                                    ) =>
                                                                                        i ===
                                                                                        masterIdx
                                                                                            ? {
                                                                                                  ...r,
                                                                                                  action: val as ImportSecretAction,
                                                                                              }
                                                                                            : r,
                                                                                ),
                                                                        )
                                                                    }
                                                                >
                                                                    <SelectTrigger className="h-7 text-xs">
                                                                        <SelectValue />
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        <SelectItem value="waiting_list">
                                                                            Waiting
                                                                            List
                                                                            (Paid)
                                                                        </SelectItem>
                                                                        <SelectItem value="complimentary">
                                                                            Free
                                                                            /
                                                                            Employee
                                                                        </SelectItem>
                                                                        <SelectItem value="ignore">
                                                                            Ignore
                                                                            (Test
                                                                            Account)
                                                                        </SelectItem>
                                                                        <SelectItem value="skip">
                                                                            Skip
                                                                            for
                                                                            Now
                                                                        </SelectItem>
                                                                    </SelectContent>
                                                                </Select>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                <DialogFooter className="flex-wrap items-center justify-between gap-2 border-t pt-3 sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {hasLoadedPreview && (
                            <>
                                <Badge variant="secondary">
                                    {summaryCounts.waitingList} Waiting List
                                </Badge>
                                <Badge
                                    variant="outline"
                                    className="gap-1 border-violet-200 text-violet-700 dark:text-violet-300"
                                >
                                    <Gift className="size-3" />
                                    {summaryCounts.complimentary} Free /
                                    Employee
                                </Badge>
                                <Badge variant="outline">
                                    {summaryCounts.ignore} Ignored
                                </Badge>
                                <Badge variant="outline">
                                    {summaryCounts.plans} Plans
                                </Badge>
                            </>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={!hasLoadedPreview || committing}
                            onClick={handleCommitImport}
                        >
                            {committing
                                ? 'Importing...'
                                : 'Confirm & Import Selected'}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
