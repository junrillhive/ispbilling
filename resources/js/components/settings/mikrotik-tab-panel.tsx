import { router, useForm, useHttp } from '@inertiajs/react';
import {
    Activity,
    Check,
    CheckCircle2,
    Copy,
    MapPin,
    Pencil,
    Plus,
    Router,
    Server,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import {
    destroy as destroyRouter,
    store as storeRouter,
    testDraft,
    testSaved,
    update as updateRouter,
} from '@/actions/App/Http/Controllers/Settings/MikrotikRouterController';
import PasswordInput from '@/components/password-input';
import {
    SettingsCard,
    SettingsField,
    SettingsSaveBar,
    SettingsToggleRow,
} from '@/components/settings/settings-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useClipboard } from '@/hooks/use-clipboard';
import { cn } from '@/lib/utils';
import { update as updateSettings } from '@/routes/settings';
import type {
    MikrotikConfigSettings,
    MikrotikDraftTestResponse,
    MikrotikProtocolOption,
    MikrotikProtocolValue,
    MikrotikRouterItem,
} from '@/types/settings';

type RouterFormValues = {
    name: string;
    host: string;
    protocol: MikrotikProtocolValue;
    port: number;
    username: string;
    password: string;
    verify_ssl: boolean;
    timeout_seconds: number;
    is_active: boolean;
    is_default: boolean;
    location: string;
    disconnection_profile_name: string;
    notes: string;
};

type DraftTestPayload = {
    router_id: number | null;
    host: string;
    protocol: MikrotikProtocolValue;
    port: number;
    username: string;
    password: string;
    verify_ssl: boolean;
    timeout_seconds: number;
};

const ROUTEROS_CLI_SNIPPET = `/ip service enable api
/user group add name=billing-api policy=local,read,write,api,test,!telnet,!ssh,!ftp,!reboot,!winbox,!web,!sniff,!sensitive,!romon
/user add name=billing-api group=billing-api password="ChangeThisStrongPassword!" comment="ISP Billing API"`;

function splitHostAndPort(
    rawHost: string,
    fallbackPort: number,
): { host: string; port: number } {
    const trimmed = rawHost.trim();
    const withoutScheme = trimmed
        .replace(/^(?:https?|tcp|tls):\/\//i, '')
        .replace(/\/+$/, '');

    const ipv6BracketMatch = withoutScheme.match(/^\[([^\]]+)\]:(\d{1,5})$/);

    if (ipv6BracketMatch) {
        const parsedPort = Number(ipv6BracketMatch[2]);

        return {
            host: ipv6BracketMatch[1],
            port:
                parsedPort >= 1 && parsedPort <= 65535
                    ? parsedPort
                    : fallbackPort,
        };
    }

    const hostPortMatch = withoutScheme.match(/^([^:\[\]\s]+):(\d{1,5})$/);

    if (hostPortMatch) {
        const parsedPort = Number(hostPortMatch[2]);

        return {
            host: hostPortMatch[1],
            port:
                parsedPort >= 1 && parsedPort <= 65535
                    ? parsedPort
                    : fallbackPort,
        };
    }

    return {
        host: withoutScheme,
        port: fallbackPort,
    };
}

function emptyRouterForm(
    hasRouters: boolean,
    defaults: MikrotikConfigSettings,
): RouterFormValues {
    return {
        name: '',
        host: '',
        protocol: defaults.use_ssl_by_default ? 'api_ssl' : 'api',
        port: defaults.use_ssl_by_default
            ? defaults.default_ssl_port
            : defaults.default_api_port,
        username: 'billing-api',
        password: '',
        verify_ssl: false,
        timeout_seconds: Math.min(
            30,
            Math.max(1, defaults.connection_timeout_seconds || 5),
        ),
        is_active: true,
        is_default: !hasRouters,
        location: '',
        disconnection_profile_name: '',
        notes: '',
    };
}

export function MikrotikTabPanel({
    routers,
    protocols,
    initialSettings,
}: {
    routers: MikrotikRouterItem[];
    protocols: MikrotikProtocolOption[];
    initialSettings: MikrotikConfigSettings;
}) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingRouter, setEditingRouter] =
        useState<MikrotikRouterItem | null>(null);
    const [deletingRouter, setDeletingRouter] =
        useState<MikrotikRouterItem | null>(null);
    const [testingRouterId, setTestingRouterId] = useState<number | null>(null);
    const [deletingInFlight, setDeletingInFlight] = useState(false);
    const [copiedText, copyToClipboard] = useClipboard();

    const onlineCount = routers.filter(
        (item) => item.last_status === 'online',
    ).length;

    const openCreateDialog = () => {
        setEditingRouter(null);
        setDialogOpen(true);
    };

    const openEditDialog = (routerItem: MikrotikRouterItem) => {
        setEditingRouter(routerItem);
        setDialogOpen(true);
    };

    const handleTestSaved = (routerItem: MikrotikRouterItem) => {
        setTestingRouterId(routerItem.id);

        router.post(
            testSaved.url(routerItem.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setTestingRouterId(null),
            },
        );
    };

    const handleConfirmDelete = () => {
        if (!deletingRouter) {
            return;
        }

        setDeletingInFlight(true);

        router.delete(destroyRouter.url(deletingRouter.id), {
            preserveScroll: true,
            onFinish: () => {
                setDeletingInFlight(false);
                setDeletingRouter(null);
            },
        });
    };

    return (
        <div className="space-y-6">
            <SettingsCard
                title="MikroTik RouterOS API Connections"
                description="Add your MikroTik routers to enable automated PPPoE/Hotspot provisioning, bandwidth queues, overdue suspension, and per-router SOA branding."
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary">
                            {routers.length}{' '}
                            {routers.length === 1 ? 'Router' : 'Routers'}
                        </Badge>
                        {routers.length > 0 && (
                            <Badge
                                variant="outline"
                                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            >
                                {onlineCount} Online
                            </Badge>
                        )}
                    </div>

                    <Button
                        type="button"
                        size="sm"
                        className="h-9 rounded-lg px-3.5 text-xs font-semibold"
                        onClick={openCreateDialog}
                        data-test="add-mikrotik-router-button"
                    >
                        <Plus className="size-4" />
                        Add MikroTik Router
                    </Button>
                </div>

                {routers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-6 py-10 text-center">
                        <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Router className="size-5" />
                        </div>
                        <h3 className="mt-3 text-sm font-semibold text-foreground">
                            No MikroTik routers configured yet
                        </h3>
                        <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                            Connect your RouterOS v6 or v7 core routers using
                            Binary API (8728 / 8729 SSL) or RouterOS v7 REST API
                            (HTTPS / HTTP).
                        </p>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-4 h-9 rounded-lg px-4 text-xs font-medium"
                            onClick={openCreateDialog}
                        >
                            <Plus className="size-4" />
                            Add Your First Router
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {routers.map((routerItem) => {
                            const isTesting = testingRouterId === routerItem.id;

                            return (
                                <div
                                    key={routerItem.id}
                                    className="rounded-xl border border-border bg-background p-4 transition-colors hover:border-border/90"
                                    data-test={`mikrotik-router-card-${routerItem.id}`}
                                >
                                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                        <div className="min-w-0 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <div className="flex items-center gap-2">
                                                    <Server className="size-4 shrink-0 text-primary" />
                                                    <h3 className="text-sm font-semibold text-foreground">
                                                        {routerItem.name}
                                                    </h3>
                                                </div>

                                                {routerItem.is_default && (
                                                    <Badge className="text-[11px]">
                                                        Default
                                                    </Badge>
                                                )}

                                                {!routerItem.is_active && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="text-[11px]"
                                                    >
                                                        Disabled
                                                    </Badge>
                                                )}

                                                <RouterStatusBadge
                                                    status={
                                                        routerItem.last_status
                                                    }
                                                />
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                                <span className="font-mono font-medium text-foreground">
                                                    {routerItem.host}:
                                                    {routerItem.port}
                                                </span>
                                                <Badge
                                                    variant="outline"
                                                    className="text-[11px] font-medium"
                                                >
                                                    {routerItem.protocol_badge}
                                                </Badge>
                                                <span>
                                                    User:{' '}
                                                    <strong className="font-medium text-foreground">
                                                        {routerItem.username}
                                                    </strong>
                                                </span>
                                                {routerItem.location && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <MapPin className="size-3" />
                                                        {routerItem.location}
                                                    </span>
                                                )}
                                            </div>

                                            {(routerItem.router_identity ||
                                                routerItem.routeros_version ||
                                                routerItem.board_name) && (
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                                                    {routerItem.router_identity && (
                                                        <span>
                                                            Identity:{' '}
                                                            <strong className="font-medium text-foreground">
                                                                {
                                                                    routerItem.router_identity
                                                                }
                                                            </strong>
                                                        </span>
                                                    )}
                                                    {routerItem.routeros_version && (
                                                        <span>
                                                            RouterOS:{' '}
                                                            <strong className="font-medium text-foreground">
                                                                {
                                                                    routerItem.routeros_version
                                                                }
                                                            </strong>
                                                        </span>
                                                    )}
                                                    {routerItem.board_name && (
                                                        <span>
                                                            Board:{' '}
                                                            <strong className="font-medium text-foreground">
                                                                {
                                                                    routerItem.board_name
                                                                }
                                                            </strong>
                                                        </span>
                                                    )}
                                                    {routerItem.uptime && (
                                                        <span>
                                                            Uptime:{' '}
                                                            <strong className="font-medium text-foreground">
                                                                {
                                                                    routerItem.uptime
                                                                }
                                                            </strong>
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {routerItem.last_status ===
                                                'offline' &&
                                                routerItem.last_error && (
                                                    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                                                        {routerItem.last_error}
                                                    </p>
                                                )}
                                        </div>

                                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={isTesting}
                                                onClick={() =>
                                                    handleTestSaved(routerItem)
                                                }
                                                className="h-8 rounded-md px-3 text-xs font-medium"
                                                data-test={`test-router-${routerItem.id}`}
                                            >
                                                {isTesting ? (
                                                    <Spinner />
                                                ) : (
                                                    <Activity className="size-3.5" />
                                                )}
                                                Test Connection
                                            </Button>

                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    openEditDialog(routerItem)
                                                }
                                                className="h-8 rounded-md px-2.5 text-xs font-medium"
                                                data-test={`edit-router-${routerItem.id}`}
                                            >
                                                <Pencil className="size-3.5" />
                                                Edit
                                            </Button>

                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() =>
                                                    setDeletingRouter(
                                                        routerItem,
                                                    )
                                                }
                                                className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:text-destructive"
                                                data-test={`delete-router-${routerItem.id}`}
                                            >
                                                <Trash2 className="size-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </SettingsCard>

            <MikrotikSyncDefaultsForm initialValues={initialSettings} />

            <SettingsCard
                title="RouterOS API Setup Quick Reference"
                description="Run these commands in your MikroTik WinBox Terminal to enable the API service and create a dedicated billing API user."
            >
                <div className="relative rounded-lg border border-border bg-muted/40 p-3.5">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="absolute top-2.5 right-2.5 h-7 px-2.5 text-[11px]"
                        onClick={() =>
                            void copyToClipboard(ROUTEROS_CLI_SNIPPET)
                        }
                    >
                        {copiedText === ROUTEROS_CLI_SNIPPET ? (
                            <>
                                <Check className="size-3" />
                                Copied
                            </>
                        ) : (
                            <>
                                <Copy className="size-3" />
                                Copy CLI
                            </>
                        )}
                    </Button>
                    <pre className="overflow-x-auto pr-24 font-mono text-xs leading-relaxed text-foreground">
                        {ROUTEROS_CLI_SNIPPET}
                    </pre>
                </div>
            </SettingsCard>

            <RouterFormDialog
                key={
                    dialogOpen
                        ? `router-dialog-${editingRouter?.id ?? 'create'}`
                        : 'router-dialog-closed'
                }
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                editingRouter={editingRouter}
                protocols={protocols}
                hasRouters={routers.length > 0}
                defaults={initialSettings}
            />

            <Dialog
                open={deletingRouter !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeletingRouter(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Remove MikroTik Router</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to remove{' '}
                            <strong className="text-foreground">
                                {deletingRouter?.name}
                            </strong>{' '}
                            ({deletingRouter?.host}:{deletingRouter?.port})? Any
                            per-router branding overrides saved for this router
                            will also be removed.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingRouter(null)}
                            disabled={deletingInFlight}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={handleConfirmDelete}
                            disabled={deletingInFlight}
                            data-test="confirm-delete-router"
                        >
                            {deletingInFlight && <Spinner />}
                            Remove Router
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function MikrotikSyncDefaultsForm({
    initialValues,
}: {
    initialValues: MikrotikConfigSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<MikrotikConfigSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('mikrotik-config'), { preserveScroll: true });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Default API & Provisioning Behavior"
                description="Global defaults applied when adding new routers and synchronizing PPPoE / Hotspot subscribers."
            >
                <div className="grid gap-5 sm:grid-cols-4">
                    <SettingsField
                        label="Default API Port"
                        htmlFor="default_api_port"
                        error={errors.default_api_port}
                    >
                        <Input
                            id="default_api_port"
                            type="number"
                            min={1}
                            max={65535}
                            value={data.default_api_port}
                            onChange={(event) =>
                                setData(
                                    'default_api_port',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg font-mono"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default API-SSL Port"
                        htmlFor="default_ssl_port"
                        error={errors.default_ssl_port}
                    >
                        <Input
                            id="default_ssl_port"
                            type="number"
                            min={1}
                            max={65535}
                            value={data.default_ssl_port}
                            onChange={(event) =>
                                setData(
                                    'default_ssl_port',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg font-mono"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default Timeout (s)"
                        htmlFor="connection_timeout_seconds"
                        error={errors.connection_timeout_seconds}
                    >
                        <Input
                            id="connection_timeout_seconds"
                            type="number"
                            min={1}
                            max={120}
                            value={data.connection_timeout_seconds}
                            onChange={(event) =>
                                setData(
                                    'connection_timeout_seconds',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Sync Interval (Min)"
                        htmlFor="sync_interval_minutes"
                        error={errors.sync_interval_minutes}
                    >
                        <Input
                            id="sync_interval_minutes"
                            type="number"
                            min={1}
                            max={1440}
                            value={data.sync_interval_minutes}
                            onChange={(event) =>
                                setData(
                                    'sync_interval_minutes',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <div className="space-y-3">
                    <SettingsToggleRow
                        id="use_ssl_by_default"
                        label="Prefer API-SSL (TLS) by default when adding routers"
                        description="Pre-select encrypted API-SSL transport on new router forms."
                        checked={data.use_ssl_by_default}
                        onCheckedChange={(checked) =>
                            setData('use_ssl_by_default', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="auto_sync_profiles"
                        label="Automatically push Internet Plan profiles to MikroTik"
                        description="Keep PPPoE and Hotspot bandwidth profiles synchronized whenever plans are created or updated."
                        checked={data.auto_sync_profiles}
                        onCheckedChange={(checked) =>
                            setData('auto_sync_profiles', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="disconnect_active_session_on_suspend"
                        label="Terminate active PPPoE / Hotspot session immediately upon suspension"
                        description="Force immediate session reconnect into the suspended profile or address-list when a bill becomes overdue."
                        checked={data.disconnect_active_session_on_suspend}
                        onCheckedChange={(checked) =>
                            setData(
                                'disconnect_active_session_on_suspend',
                                checked,
                            )
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

function RouterStatusBadge({
    status,
}: {
    status: MikrotikRouterItem['last_status'];
}) {
    if (status === 'online') {
        return (
            <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-400"
            >
                <span className="mr-1 size-1.5 rounded-full bg-emerald-500" />
                Online
            </Badge>
        );
    }

    if (status === 'offline') {
        return (
            <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-[11px] text-destructive"
            >
                <span className="mr-1 size-1.5 rounded-full bg-destructive" />
                Unreachable
            </Badge>
        );
    }

    return (
        <Badge variant="outline" className="text-[11px] text-muted-foreground">
            Untested
        </Badge>
    );
}

function RouterFormDialog({
    open,
    onOpenChange,
    editingRouter,
    protocols,
    hasRouters,
    defaults,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    editingRouter: MikrotikRouterItem | null;
    protocols: MikrotikProtocolOption[];
    hasRouters: boolean;
    defaults: MikrotikConfigSettings;
}) {
    const normalizedEditingHost = editingRouter
        ? splitHostAndPort(editingRouter.host, editingRouter.port)
        : null;

    const initialData: RouterFormValues = editingRouter
        ? {
              name: editingRouter.name,
              host: normalizedEditingHost?.host ?? editingRouter.host,
              protocol: editingRouter.protocol,
              port: normalizedEditingHost?.port ?? editingRouter.port,
              username: editingRouter.username,
              password: '',
              verify_ssl: editingRouter.verify_ssl,
              timeout_seconds: editingRouter.timeout_seconds,
              is_active: editingRouter.is_active,
              is_default: editingRouter.is_default,
              location: editingRouter.location,
              disconnection_profile_name:
                  editingRouter.disconnection_profile_name,
              notes: editingRouter.notes,
          }
        : emptyRouterForm(hasRouters, defaults);

    const { data, setData, post, patch, processing, errors } =
        useForm<RouterFormValues>(initialData);

    const draftTestHttp = useHttp<DraftTestPayload, MikrotikDraftTestResponse>({
        router_id: editingRouter?.id ?? null,
        host: initialData.host,
        protocol: initialData.protocol,
        port: initialData.port,
        username: initialData.username,
        password: initialData.password,
        verify_ssl: initialData.verify_ssl,
        timeout_seconds: initialData.timeout_seconds,
    });

    const selectedProtocolMeta = protocols.find(
        (item) => item.value === data.protocol,
    );

    const resolveDefaultPort = (protocol: MikrotikProtocolValue): number => {
        if (protocol === 'api') {
            return defaults.default_api_port || 8728;
        }

        if (protocol === 'api_ssl') {
            return defaults.default_ssl_port || 8729;
        }

        return (
            protocols.find((item) => item.value === protocol)?.defaultPort ??
            8728
        );
    };

    const handleProtocolChange = (nextProtocol: MikrotikProtocolValue) => {
        const previousDefault = resolveDefaultPort(data.protocol);
        const nextDefault = resolveDefaultPort(nextProtocol);

        setData((previous) => ({
            ...previous,
            protocol: nextProtocol,
            port:
                previous.port === previousDefault ? nextDefault : previous.port,
        }));
    };

    const handleRunDraftTest = () => {
        const parsedHostPort = splitHostAndPort(data.host, data.port);

        if (
            parsedHostPort.host !== data.host ||
            parsedHostPort.port !== data.port
        ) {
            setData((previous) => ({
                ...previous,
                host: parsedHostPort.host,
                port: parsedHostPort.port,
            }));
        }

        draftTestHttp.transform(() => ({
            router_id: editingRouter?.id ?? null,
            host: parsedHostPort.host,
            protocol: data.protocol,
            port: parsedHostPort.port,
            username: data.username,
            password: data.password,
            verify_ssl: data.verify_ssl,
            timeout_seconds: data.timeout_seconds,
        }));

        void draftTestHttp.post(testDraft.url()).catch(() => {
            // Validation errors are populated on draftTestHttp.errors automatically.
        });
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (editingRouter) {
            patch(updateRouter.url(editingRouter.id), {
                preserveScroll: true,
                onSuccess: () => onOpenChange(false),
            });

            return;
        }

        post(storeRouter.url(), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    const testResult = draftTestHttp.response;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {editingRouter
                            ? `Edit Router — ${editingRouter.name}`
                            : 'Add MikroTik Router'}
                    </DialogTitle>
                    <DialogDescription>
                        Enter your MikroTik RouterOS IP/hostname and API
                        credentials. Passwords are encrypted at rest.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SettingsField
                            label="Router Name"
                            htmlFor="router_name"
                            description="Friendly name shown in dropdowns and subscriber records."
                            error={errors.name}
                        >
                            <Input
                                id="router_name"
                                value={data.name}
                                onChange={(event) =>
                                    setData('name', event.target.value)
                                }
                                placeholder="Main Core CCR2004"
                                className="h-10 rounded-lg"
                                required
                            />
                        </SettingsField>

                        <SettingsField
                            label="Location / POP Site (Optional)"
                            htmlFor="router_location"
                            description="Tower, barangay, or data center cabinet."
                            error={errors.location}
                        >
                            <Input
                                id="router_location"
                                value={data.location}
                                onChange={(event) =>
                                    setData('location', event.target.value)
                                }
                                placeholder="North Tower POP"
                                className="h-10 rounded-lg"
                            />
                        </SettingsField>
                    </div>

                    <SettingsField
                        label="Disconnection PPP Profile Override (Optional)"
                        htmlFor="router_disconnection_profile"
                        description="Leave blank to use the global profile in Settings → Billing (e.g. PaymentDisconnection)."
                        error={errors.disconnection_profile_name}
                    >
                        <Input
                            id="router_disconnection_profile"
                            value={data.disconnection_profile_name}
                            onChange={(event) =>
                                setData(
                                    'disconnection_profile_name',
                                    event.target.value,
                                )
                            }
                            placeholder="PaymentDisconnection"
                            className="h-10 rounded-lg font-mono"
                        />
                    </SettingsField>

                    <div className="grid gap-4 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                            <SettingsField
                                label="Host / IP / VPN Address"
                                htmlFor="router_host"
                                error={errors.host ?? draftTestHttp.errors.host}
                            >
                                <Input
                                    id="router_host"
                                    value={data.host}
                                    onChange={(event) =>
                                        setData('host', event.target.value)
                                    }
                                    onBlur={() => {
                                        const parsed = splitHostAndPort(
                                            data.host,
                                            data.port,
                                        );

                                        if (
                                            parsed.host !== data.host ||
                                            parsed.port !== data.port
                                        ) {
                                            setData((previous) => ({
                                                ...previous,
                                                host: parsed.host,
                                                port: parsed.port,
                                            }));
                                        }
                                    }}
                                    placeholder="192.168.88.1 or remote.example.com:31937"
                                    className="h-10 rounded-lg font-mono"
                                    required
                                />
                            </SettingsField>
                        </div>

                        <div className="sm:col-span-4">
                            <SettingsField
                                label="API Protocol"
                                htmlFor="router_protocol"
                                error={
                                    errors.protocol ??
                                    draftTestHttp.errors.protocol
                                }
                            >
                                <Select
                                    value={data.protocol}
                                    onValueChange={(
                                        value: MikrotikProtocolValue,
                                    ) => handleProtocolChange(value)}
                                >
                                    <SelectTrigger
                                        id="router_protocol"
                                        className="h-10 w-full rounded-lg"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {protocols.map((protocol) => (
                                            <SelectItem
                                                key={protocol.value}
                                                value={protocol.value}
                                            >
                                                {protocol.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </SettingsField>
                        </div>

                        <div className="sm:col-span-3">
                            <SettingsField
                                label="Port"
                                htmlFor="router_port"
                                error={errors.port ?? draftTestHttp.errors.port}
                            >
                                <Input
                                    id="router_port"
                                    type="number"
                                    min={1}
                                    max={65535}
                                    value={data.port}
                                    onChange={(event) =>
                                        setData(
                                            'port',
                                            Number(event.target.value),
                                        )
                                    }
                                    className="h-10 rounded-lg font-mono"
                                    required
                                />
                            </SettingsField>
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                            <SettingsField
                                label="API Username"
                                htmlFor="router_username"
                                error={
                                    errors.username ??
                                    draftTestHttp.errors.username
                                }
                            >
                                <Input
                                    id="router_username"
                                    value={data.username}
                                    onChange={(event) =>
                                        setData('username', event.target.value)
                                    }
                                    placeholder="billing-api"
                                    autoComplete="off"
                                    className="h-10 rounded-lg"
                                    required
                                />
                            </SettingsField>
                        </div>

                        <div className="sm:col-span-5">
                            <SettingsField
                                label="API Password"
                                htmlFor="router_password"
                                description={
                                    editingRouter
                                        ? 'Leave blank to keep saved password.'
                                        : undefined
                                }
                                error={
                                    errors.password ??
                                    draftTestHttp.errors.password
                                }
                            >
                                <PasswordInput
                                    id="router_password"
                                    value={data.password}
                                    onChange={(event) =>
                                        setData('password', event.target.value)
                                    }
                                    placeholder={
                                        editingRouter
                                            ? '••••••••••••'
                                            : 'Enter RouterOS password'
                                    }
                                    autoComplete="new-password"
                                    className="h-10 rounded-lg"
                                    required={!editingRouter}
                                />
                            </SettingsField>
                        </div>

                        <div className="sm:col-span-2">
                            <SettingsField
                                label="Timeout (s)"
                                htmlFor="router_timeout"
                                error={errors.timeout_seconds}
                            >
                                <Input
                                    id="router_timeout"
                                    type="number"
                                    min={1}
                                    max={30}
                                    value={data.timeout_seconds}
                                    onChange={(event) =>
                                        setData(
                                            'timeout_seconds',
                                            Number(event.target.value),
                                        )
                                    }
                                    className="h-10 rounded-lg"
                                />
                            </SettingsField>
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <SettingsToggleRow
                            id="router_is_active"
                            label="Active for API provisioning"
                            description="Enable automated PPPoE/Hotspot sync and billing disconnection on this router."
                            checked={data.is_active}
                            onCheckedChange={(checked) =>
                                setData('is_active', checked)
                            }
                        />

                        <SettingsToggleRow
                            id="router_is_default"
                            label="Set as default primary router"
                            description="Pre-select this router when onboarding new subscribers."
                            checked={data.is_default}
                            onCheckedChange={(checked) =>
                                setData('is_default', checked)
                            }
                        />
                    </div>

                    {selectedProtocolMeta?.usesSsl && (
                        <SettingsToggleRow
                            id="router_verify_ssl"
                            label="Verify TLS/SSL certificate authority"
                            description="Leave unchecked when connecting to a private LAN/VPN IP or self-signed MikroTik certificate."
                            checked={data.verify_ssl}
                            onCheckedChange={(checked) =>
                                setData('verify_ssl', checked)
                            }
                        />
                    )}

                    <SettingsField
                        label="Notes (Optional)"
                        htmlFor="router_notes"
                        error={errors.notes}
                    >
                        <textarea
                            id="router_notes"
                            rows={2}
                            value={data.notes}
                            onChange={(event) =>
                                setData('notes', event.target.value)
                            }
                            placeholder="WireGuard tunnel IP, VLAN notes, or maintenance window..."
                            className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        />
                    </SettingsField>

                    {testResult && (
                        <div
                            className={cn(
                                'flex items-start gap-2.5 rounded-lg border p-3.5 text-xs',
                                testResult.online
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                    : 'border-destructive/30 bg-destructive/10 text-destructive',
                            )}
                            data-test="draft-test-result"
                        >
                            {testResult.online ? (
                                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                            ) : (
                                <XCircle className="mt-0.5 size-4 shrink-0" />
                            )}
                            <div className="space-y-1">
                                <p className="font-semibold">
                                    {testResult.message}
                                </p>
                                {testResult.online && (
                                    <p className="opacity-90">
                                        Board: {testResult.board_name} • Uptime:{' '}
                                        {testResult.uptime}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    <DialogFooter className="gap-2 pt-2 sm:justify-between">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleRunDraftTest}
                            disabled={draftTestHttp.processing || processing}
                            data-test="test-draft-connection-button"
                        >
                            {draftTestHttp.processing ? (
                                <Spinner />
                            ) : (
                                <Activity className="size-4" />
                            )}
                            Test Connection
                        </Button>

                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                                disabled={processing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                data-test="save-mikrotik-router-button"
                            >
                                {processing && <Spinner />}
                                {editingRouter ? 'Save Changes' : 'Add Router'}
                            </Button>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
