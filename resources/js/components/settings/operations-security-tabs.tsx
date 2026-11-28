import { useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import PasswordInput from '@/components/password-input';
import {
    SettingsCard,
    SettingsField,
    SettingsSaveBar,
    SettingsToggleRow,
} from '@/components/settings/settings-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { update as updateSettings } from '@/routes/settings';
import type {
    GeoMappingSettings,
    InstallationTrackerSettings,
    InternetPlansSettings,
    RequestsSettings,
    SecurityPrivacySettings,
    SubscribersSettings,
} from '@/types/settings';

type GeoMappingFormValues = Omit<GeoMappingSettings, 'has_map_api_key'> & {
    clear_map_api_key: boolean;
};

export function GeoMappingTabForm({
    initialValues,
}: {
    initialValues: GeoMappingSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<GeoMappingFormValues>({
            map_provider: initialValues.map_provider,
            map_api_key: '',
            clear_map_api_key: false,
            default_latitude: initialValues.default_latitude,
            default_longitude: initialValues.default_longitude,
            default_zoom: initialValues.default_zoom,
            distance_unit: initialValues.distance_unit,
            show_nap_boxes: initialValues.show_nap_boxes,
            show_fiber_routes: initialValues.show_fiber_routes,
            show_subscriber_pins: initialValues.show_subscriber_pins,
        });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('geo-mapping'), { preserveScroll: true });
    };

    const hasSavedApiKey =
        initialValues.has_map_api_key && !data.clear_map_api_key;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Map Provider & Default Viewport"
                description="Set the tile service, center coordinates, and zoom level for fiber and subscriber maps."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Map Tile Provider"
                        htmlFor="map_provider"
                        error={errors.map_provider}
                    >
                        <Select
                            value={data.map_provider}
                            onValueChange={(
                                value: GeoMappingSettings['map_provider'],
                            ) => setData('map_provider', value)}
                        >
                            <SelectTrigger
                                id="map_provider"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="openstreetmap">
                                    OpenStreetMap (No API key required)
                                </SelectItem>
                                <SelectItem value="google_maps">
                                    Google Maps Platform
                                </SelectItem>
                                <SelectItem value="mapbox">
                                    Mapbox Streets / Satellite
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>

                    <SettingsField
                        label="Distance Measurement Unit"
                        htmlFor="distance_unit"
                        error={errors.distance_unit}
                    >
                        <Select
                            value={data.distance_unit}
                            onValueChange={(value: 'km' | 'mi') =>
                                setData('distance_unit', value)
                            }
                        >
                            <SelectTrigger
                                id="distance_unit"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="km">
                                    Kilometers / Meters (km / m)
                                </SelectItem>
                                <SelectItem value="mi">
                                    Miles / Feet (mi / ft)
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>
                </div>

                {data.map_provider !== 'openstreetmap' && (
                    <SettingsField
                        label="Provider API Key / Access Token"
                        htmlFor="map_api_key"
                        description={
                            hasSavedApiKey
                                ? 'Encrypted API key stored. Leave blank to keep existing key.'
                                : 'Encrypted at rest before saving.'
                        }
                        error={errors.map_api_key}
                    >
                        <div className="flex items-center gap-2">
                            <PasswordInput
                                id="map_api_key"
                                value={data.map_api_key}
                                onChange={(event) =>
                                    setData((previous) => ({
                                        ...previous,
                                        map_api_key: event.target.value,
                                        clear_map_api_key: false,
                                    }))
                                }
                                placeholder={
                                    hasSavedApiKey
                                        ? '••••••••••••'
                                        : 'Enter API key'
                                }
                                className="h-10 rounded-lg"
                            />
                            {hasSavedApiKey && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setData('clear_map_api_key', true)
                                    }
                                >
                                    Clear
                                </Button>
                            )}
                        </div>
                        {hasSavedApiKey && (
                            <Badge
                                variant="secondary"
                                className="mt-1 text-[11px]"
                            >
                                Saved & encrypted
                            </Badge>
                        )}
                    </SettingsField>
                )}

                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Default Latitude"
                        htmlFor="default_latitude"
                        error={errors.default_latitude}
                    >
                        <Input
                            id="default_latitude"
                            type="number"
                            step="0.000001"
                            min={-90}
                            max={90}
                            value={data.default_latitude}
                            onChange={(event) =>
                                setData(
                                    'default_latitude',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default Longitude"
                        htmlFor="default_longitude"
                        error={errors.default_longitude}
                    >
                        <Input
                            id="default_longitude"
                            type="number"
                            step="0.000001"
                            min={-180}
                            max={180}
                            value={data.default_longitude}
                            onChange={(event) =>
                                setData(
                                    'default_longitude',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default Zoom (1–20)"
                        htmlFor="default_zoom"
                        error={errors.default_zoom}
                    >
                        <Input
                            id="default_zoom"
                            type="number"
                            min={1}
                            max={20}
                            value={data.default_zoom}
                            onChange={(event) =>
                                setData(
                                    'default_zoom',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>
            </SettingsCard>

            <SettingsCard
                title="Network Topology Layers"
                description="Control which Outside Plant (OSP) overlays are visible by default."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="show_nap_boxes"
                        label="Show NAP / LCP splitter boxes"
                        description="Display port utilization and splitter locations on the network map."
                        checked={data.show_nap_boxes}
                        onCheckedChange={(checked) =>
                            setData('show_nap_boxes', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="show_fiber_routes"
                        label="Show backbone & drop fiber routes"
                        description="Render fiber cable polylines between OLT, NAP boxes, and customer premises."
                        checked={data.show_fiber_routes}
                        onCheckedChange={(checked) =>
                            setData('show_fiber_routes', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="show_subscriber_pins"
                        label="Show subscriber status pins"
                        description="Color-code customer markers by live online, offline, or suspended status."
                        checked={data.show_subscriber_pins}
                        onCheckedChange={(checked) =>
                            setData('show_subscriber_pins', checked)
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

export function SubscribersTabForm({
    initialValues,
}: {
    initialValues: SubscribersSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<SubscribersSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('subscribers'), { preserveScroll: true });
    };

    const previewNumber = `${data.account_number_prefix}${'1'.padStart(Math.max(3, Math.min(10, data.account_number_padding || 5)), '0')}`;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Account Numbering & Provisioning Defaults"
                description={`Example generated account number: ${previewNumber}`}
            >
                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Account Number Prefix"
                        htmlFor="account_number_prefix"
                        error={errors.account_number_prefix}
                    >
                        <Input
                            id="account_number_prefix"
                            value={data.account_number_prefix}
                            onChange={(event) =>
                                setData(
                                    'account_number_prefix',
                                    event.target.value,
                                )
                            }
                            placeholder="SUB-"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Zero-Padding Digits"
                        htmlFor="account_number_padding"
                        error={errors.account_number_padding}
                    >
                        <Input
                            id="account_number_padding"
                            type="number"
                            min={3}
                            max={10}
                            value={data.account_number_padding}
                            onChange={(event) =>
                                setData(
                                    'account_number_padding',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default Access Protocol"
                        htmlFor="default_connection_type"
                        error={errors.default_connection_type}
                    >
                        <Select
                            value={data.default_connection_type}
                            onValueChange={(
                                value: SubscribersSettings['default_connection_type'],
                            ) => setData('default_connection_type', value)}
                        >
                            <SelectTrigger
                                id="default_connection_type"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="pppoe">PPPoE</SelectItem>
                                <SelectItem value="hotspot">
                                    Hotspot / Captive Portal
                                </SelectItem>
                                <SelectItem value="static_ip">
                                    Static IP
                                </SelectItem>
                                <SelectItem value="dhcp">DHCP Lease</SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>
                </div>
            </SettingsCard>

            <SettingsCard
                title="Subscriber Portal & Onboarding Rules"
                description="Control self-service access, required registration fields, and automated reconnection."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="enable_subscriber_portal"
                        label="Enable self-service subscriber portal"
                        description="Allow subscribers to view Statements of Account, payment history, and submit tickets online."
                        checked={data.enable_subscriber_portal}
                        onCheckedChange={(checked) =>
                            setData('enable_subscriber_portal', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="require_phone_number"
                        label="Require mobile phone number during registration"
                        description="Ensure every subscriber record includes a contact number for field technicians and billing alerts."
                        checked={data.require_phone_number}
                        onCheckedChange={(checked) =>
                            setData('require_phone_number', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="require_gps_coordinates"
                        label="Require GPS coordinates before activating account"
                        description="Enforce map pin placement during subscriber onboarding for accurate NAP port tracking."
                        checked={data.require_gps_coordinates}
                        onCheckedChange={(checked) =>
                            setData('require_gps_coordinates', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="auto_reconnect_on_payment"
                        label="Automatically reconnect suspended accounts upon full payment"
                        description="Restore router profile speeds immediately once overdue invoices are settled."
                        checked={data.auto_reconnect_on_payment}
                        onCheckedChange={(checked) =>
                            setData('auto_reconnect_on_payment', checked)
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

export function InternetPlansTabForm({
    initialValues,
}: {
    initialValues: InternetPlansSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<InternetPlansSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('internet-plans'), { preserveScroll: true });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Plan Defaults & Proration"
                description="Set default billing intervals, bandwidth units, and mid-cycle plan change rules."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Default Plan Billing Cycle"
                        htmlFor="default_billing_cycle"
                        error={errors.default_billing_cycle}
                    >
                        <Select
                            value={data.default_billing_cycle}
                            onValueChange={(
                                value: InternetPlansSettings['default_billing_cycle'],
                            ) => setData('default_billing_cycle', value)}
                        >
                            <SelectTrigger
                                id="default_billing_cycle"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="monthly">Monthly</SelectItem>
                                <SelectItem value="quarterly">
                                    Quarterly (Every 3 months)
                                </SelectItem>
                                <SelectItem value="semi_annual">
                                    Semi-Annual (Every 6 months)
                                </SelectItem>
                                <SelectItem value="annual">Annual</SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>

                    <SettingsField
                        label="Bandwidth Display & Queue Unit"
                        htmlFor="speed_unit"
                        error={errors.speed_unit}
                    >
                        <Select
                            value={data.speed_unit}
                            onValueChange={(
                                value: InternetPlansSettings['speed_unit'],
                            ) => setData('speed_unit', value)}
                        >
                            <SelectTrigger
                                id="speed_unit"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="mbps">
                                    Megabits per second (Mbps)
                                </SelectItem>
                                <SelectItem value="kbps">
                                    Kilobits per second (Kbps)
                                </SelectItem>
                                <SelectItem value="gbps">
                                    Gigabits per second (Gbps)
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>
                </div>

                <div className="space-y-3">
                    <SettingsToggleRow
                        id="prorate_plan_changes"
                        label="Calculate prorated charges on mid-cycle plan upgrades/downgrades"
                        description="Automatically compute daily credits and adjustments on the next Statement of Account."
                        checked={data.prorate_plan_changes}
                        onCheckedChange={(checked) =>
                            setData('prorate_plan_changes', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="allow_subscriber_plan_upgrade"
                        label="Allow subscribers to request plan changes from portal"
                        description="Show available fiber/wireless plans in the subscriber self-service portal."
                        checked={data.allow_subscriber_plan_upgrade}
                        onCheckedChange={(checked) =>
                            setData('allow_subscriber_plan_upgrade', checked)
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsCard
                title="Fair Usage Policy (FUP) & Burst Controls"
                description="Configure MikroTik / RADIUS burst profiles and data cap throttling behavior."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="enable_burst_limit"
                        label="Enable MikroTik burst speed fields on plans"
                        description="Expose burst-limit, burst-threshold, and burst-time parameters when creating plans."
                        checked={data.enable_burst_limit}
                        onCheckedChange={(checked) =>
                            setData('enable_burst_limit', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="enable_data_cap"
                        label="Enable monthly data quota / Fair Usage Policy (FUP)"
                        description="Throttle bandwidth instead of cutting off service when a subscriber exceeds their monthly quota."
                        checked={data.enable_data_cap}
                        onCheckedChange={(checked) =>
                            setData('enable_data_cap', checked)
                        }
                    />
                </div>

                <SettingsField
                    label="Default FUP Throttled Speed (% of subscribed speed)"
                    htmlFor="fup_throttle_percentage"
                    description="Applied when monthly data cap is reached (5% to 100%)."
                    error={errors.fup_throttle_percentage}
                >
                    <Input
                        id="fup_throttle_percentage"
                        type="number"
                        min={5}
                        max={100}
                        disabled={!data.enable_data_cap}
                        value={data.fup_throttle_percentage}
                        onChange={(event) =>
                            setData(
                                'fup_throttle_percentage',
                                Number(event.target.value),
                            )
                        }
                        className="h-10 max-w-xs rounded-lg"
                    />
                </SettingsField>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

export function InstallationTrackerTabForm({
    initialValues,
}: {
    initialValues: InstallationTrackerSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<InstallationTrackerSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('installation-tracker'), {
            preserveScroll: true,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Job Orders & SLA Scheduling"
                description="Configure dispatch numbering, turnaround targets, and standard installation charges."
            >
                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Job Order Prefix"
                        htmlFor="job_order_prefix"
                        error={errors.job_order_prefix}
                    >
                        <Input
                            id="job_order_prefix"
                            value={data.job_order_prefix}
                            onChange={(event) =>
                                setData('job_order_prefix', event.target.value)
                            }
                            placeholder="JO-"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Target Turnaround SLA (Hours)"
                        htmlFor="target_sla_hours"
                        error={errors.target_sla_hours}
                    >
                        <Input
                            id="target_sla_hours"
                            type="number"
                            min={1}
                            max={720}
                            value={data.target_sla_hours}
                            onChange={(event) =>
                                setData(
                                    'target_sla_hours',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Default Installation Fee"
                        htmlFor="default_installation_fee"
                        error={errors.default_installation_fee}
                    >
                        <Input
                            id="default_installation_fee"
                            type="number"
                            step="0.01"
                            min={0}
                            value={data.default_installation_fee}
                            onChange={(event) =>
                                setData(
                                    'default_installation_fee',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <SettingsToggleRow
                    id="allow_weekend_scheduling"
                    label="Allow weekend installation dispatch slots"
                    description="Include Saturday and Sunday time slots on the technician installation calendar."
                    checked={data.allow_weekend_scheduling}
                    onCheckedChange={(checked) =>
                        setData('allow_weekend_scheduling', checked)
                    }
                />
            </SettingsCard>

            <SettingsCard
                title="Technician Closeout Checklist"
                description="Enforce quality verification steps before an installation can be marked completed."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="require_completion_photos"
                        label="Require ONU / NAP installation photos"
                        description="Technicians must upload proof-of-installation photos before closing the job order."
                        checked={data.require_completion_photos}
                        onCheckedChange={(checked) =>
                            setData('require_completion_photos', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="require_customer_signature"
                        label="Require digital subscriber sign-off"
                        description="Capture subscriber acceptance signature on completion."
                        checked={data.require_customer_signature}
                        onCheckedChange={(checked) =>
                            setData('require_customer_signature', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="require_optical_power_reading"
                        label="Require optical RX power reading (dBm)"
                        description="Record fiber signal attenuation at the ONU during turn-up."
                        checked={data.require_optical_power_reading}
                        onCheckedChange={(checked) =>
                            setData('require_optical_power_reading', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="auto_activate_billing_on_complete"
                        label="Automatically start billing cycle when installation completes"
                        description="Set the subscriber's activation date and generate initial charges upon job completion."
                        checked={data.auto_activate_billing_on_complete}
                        onCheckedChange={(checked) =>
                            setData(
                                'auto_activate_billing_on_complete',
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

export function RequestsTabForm({
    initialValues,
}: {
    initialValues: RequestsSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<RequestsSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('requests'), { preserveScroll: true });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Support Tickets & Service Requests"
                description="Manage ticket numbering, routing, and automatic closure rules."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Request / Ticket Prefix"
                        htmlFor="ticket_prefix"
                        error={errors.ticket_prefix}
                    >
                        <Input
                            id="ticket_prefix"
                            value={data.ticket_prefix}
                            onChange={(event) =>
                                setData('ticket_prefix', event.target.value)
                            }
                            placeholder="REQ-"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Auto-Close Resolved Requests After (Days)"
                        htmlFor="auto_close_resolved_days"
                        description="Set to 0 to disable automatic closing."
                        error={errors.auto_close_resolved_days}
                    >
                        <Input
                            id="auto_close_resolved_days"
                            type="number"
                            min={0}
                            max={90}
                            value={data.auto_close_resolved_days}
                            onChange={(event) =>
                                setData(
                                    'auto_close_resolved_days',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <div className="space-y-3">
                    <SettingsToggleRow
                        id="auto_assign_requests"
                        label="Round-robin assign incoming requests to on-duty staff"
                        description="Distribute new tickets evenly across active support agents."
                        checked={data.auto_assign_requests}
                        onCheckedChange={(checked) =>
                            setData('auto_assign_requests', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="notify_staff_on_new_request"
                        label="Notify staff immediately when a new request arrives"
                        description="Trigger in-app and email alerts for support personnel."
                        checked={data.notify_staff_on_new_request}
                        onCheckedChange={(checked) =>
                            setData('notify_staff_on_new_request', checked)
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsCard
                title="Allowed Subscriber Self-Service Requests"
                description="Choose which request forms are available to customers and prospective applicants."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="allow_public_plan_application"
                        label="Accept online new-connection applications"
                        description="Allow prospective customers to submit installation applications online."
                        checked={data.allow_public_plan_application}
                        onCheckedChange={(checked) =>
                            setData('allow_public_plan_application', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="allow_plan_change_requests"
                        label="Allow bandwidth upgrade / downgrade requests"
                        description="Subscribers can request plan tier changes for approval."
                        checked={data.allow_plan_change_requests}
                        onCheckedChange={(checked) =>
                            setData('allow_plan_change_requests', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="allow_relocation_requests"
                        label="Allow service transfer / relocation requests"
                        description="Subscribers can request moving their ONU/line to a new address."
                        checked={data.allow_relocation_requests}
                        onCheckedChange={(checked) =>
                            setData('allow_relocation_requests', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="allow_temporary_disconnection_requests"
                        label="Allow temporary vacation hold / disconnection requests"
                        description="Subscribers can request scheduled account suspension."
                        checked={data.allow_temporary_disconnection_requests}
                        onCheckedChange={(checked) =>
                            setData(
                                'allow_temporary_disconnection_requests',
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

export function SecurityPrivacyTabForm({
    initialValues,
}: {
    initialValues: SecurityPrivacySettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<SecurityPrivacySettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('security-privacy'), { preserveScroll: true });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Tenant Authentication & Access Control"
                description="Harden staff sign-in policies, idle session timeouts, and IP restrictions."
            >
                <SettingsToggleRow
                    id="enforce_two_factor_for_staff"
                    label="Require Two-Factor Authentication (2FA) for all staff accounts"
                    description="Prompt admins, cashiers, and dispatchers to enroll in 2FA or passkeys before accessing tenant data."
                    checked={data.enforce_two_factor_for_staff}
                    onCheckedChange={(checked) =>
                        setData('enforce_two_factor_for_staff', checked)
                    }
                />

                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Idle Session Timeout (Minutes)"
                        htmlFor="session_timeout_minutes"
                        error={errors.session_timeout_minutes}
                    >
                        <Input
                            id="session_timeout_minutes"
                            type="number"
                            min={5}
                            max={1440}
                            value={data.session_timeout_minutes}
                            onChange={(event) =>
                                setData(
                                    'session_timeout_minutes',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Max Failed Login Attempts Before Lockout"
                        htmlFor="max_login_attempts"
                        error={errors.max_login_attempts}
                    >
                        <Input
                            id="max_login_attempts"
                            type="number"
                            min={3}
                            max={20}
                            value={data.max_login_attempts}
                            onChange={(event) =>
                                setData(
                                    'max_login_attempts',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <SettingsField
                    label="Admin Panel IP Allowlist (Optional)"
                    htmlFor="ip_allowlist"
                    description="Enter one IPv4/IPv6 address or CIDR range per line. Leave empty to allow access from any network."
                    error={errors.ip_allowlist}
                >
                    <textarea
                        id="ip_allowlist"
                        rows={3}
                        value={data.ip_allowlist}
                        onChange={(event) =>
                            setData('ip_allowlist', event.target.value)
                        }
                        placeholder={'203.0.113.10\n198.51.100.0/24'}
                        className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 font-mono text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                </SettingsField>
            </SettingsCard>

            <SettingsCard
                title="Data Privacy & Audit Retention"
                description="Control subscriber PII visibility, audit log retention, and privacy contact disclosures."
            >
                <SettingsToggleRow
                    id="mask_subscriber_pii_for_techs"
                    label="Mask subscriber email and billing history for field technicians"
                    description="Show only service address, contact phone, and technical ONU/PPPoE details on field job orders."
                    checked={data.mask_subscriber_pii_for_techs}
                    onCheckedChange={(checked) =>
                        setData('mask_subscriber_pii_for_techs', checked)
                    }
                />

                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Audit Log Retention (Days)"
                        htmlFor="audit_log_retention_days"
                        error={errors.audit_log_retention_days}
                    >
                        <Input
                            id="audit_log_retention_days"
                            type="number"
                            min={30}
                            max={3650}
                            value={data.audit_log_retention_days}
                            onChange={(event) =>
                                setData(
                                    'audit_log_retention_days',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Privacy Policy URL"
                        htmlFor="privacy_policy_url"
                        error={errors.privacy_policy_url}
                    >
                        <Input
                            id="privacy_policy_url"
                            type="url"
                            value={data.privacy_policy_url}
                            onChange={(event) =>
                                setData(
                                    'privacy_policy_url',
                                    event.target.value,
                                )
                            }
                            placeholder="https://example.com/privacy"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Data Protection Contact Email"
                        htmlFor="data_protection_email"
                        error={errors.data_protection_email}
                    >
                        <Input
                            id="data_protection_email"
                            type="email"
                            value={data.data_protection_email}
                            onChange={(event) =>
                                setData(
                                    'data_protection_email',
                                    event.target.value,
                                )
                            }
                            placeholder="privacy@example.com"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}
