import { router, useForm } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
    SettingsCard,
    SettingsField,
    SettingsSaveBar,
} from '@/components/settings/settings-primitives';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
    edit as editSettings,
    update as updateSettings,
} from '@/routes/settings';
import type {
    GeneralSettings,
    RouterOption,
    ThemeColorOption,
    ThemeColorValue,
} from '@/types/settings';

type GeneralFormValues = {
    router_id: number | null;
    company_scope: 'all' | 'per_router';
    company_name: string;
    company_logo: File | null;
    remove_company_logo: boolean;
    theme_color: ThemeColorValue;
};

export function GeneralTabForm({
    initialValues,
    themeColors,
    routers,
    selectedRouterId,
    savedThemeColor,
}: {
    initialValues: GeneralSettings;
    themeColors: ThemeColorOption[];
    routers: RouterOption[];
    selectedRouterId: number | null;
    savedThemeColor: ThemeColorValue;
}) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    const { data, setData, post, processing, errors } =
        useForm<GeneralFormValues>({
            router_id: selectedRouterId,
            company_scope: initialValues.company_scope,
            company_name: initialValues.company_name,
            company_logo: null,
            remove_company_logo: false,
            theme_color: initialValues.theme_color,
        });

    useEffect(() => {
        document.documentElement.dataset.themeColor = data.theme_color;

        return () => {
            document.documentElement.dataset.themeColor = savedThemeColor;
        };
    }, [data.theme_color, savedThemeColor]);

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0] ?? null;

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }

        if (file) {
            setPreviewUrl(URL.createObjectURL(file));
            setData((previous) => ({
                ...previous,
                company_logo: file,
                remove_company_logo: false,
            }));
        } else {
            setPreviewUrl(null);
            setData('company_logo', null);
        }
    };

    const handleClearLogo = () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }

        setData((previous) => ({
            ...previous,
            company_logo: null,
            remove_company_logo: Boolean(initialValues.company_logo_url),
        }));
    };

    const handleRouterChange = (value: string) => {
        const nextRouterId = value === 'none' ? null : Number(value);
        setData('router_id', nextRouterId);

        router.get(
            editSettings.url(undefined, {
                query: nextRouterId ? { router_id: nextRouterId } : {},
            }),
            {},
            { preserveScroll: true },
        );
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        post(updateSettings.url('general'), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                if (previewUrl) {
                    URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                }

                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            },
        });
    };

    const activeLogoUrl =
        previewUrl ??
        (!data.remove_company_logo ? initialValues.company_logo_url : null);

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard title="Company Details">
                <SettingsField
                    label="Apply company name and logo to"
                    htmlFor="company_scope"
                    description={
                        data.company_scope === 'all'
                            ? "The same name and logo appear for every router's subscribers. Per-router details you saved before are kept."
                            : 'Customize a dedicated company name and logo for each router. Global defaults are used when a router has no override.'
                    }
                    error={errors.company_scope}
                >
                    <Select
                        value={data.company_scope}
                        onValueChange={(value: 'all' | 'per_router') =>
                            setData('company_scope', value)
                        }
                    >
                        <SelectTrigger
                            id="company_scope"
                            className="h-10 w-full rounded-lg"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                All routers (one name and logo)
                            </SelectItem>
                            <SelectItem value="per_router">
                                Each router individually (per-router name and
                                logo)
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </SettingsField>

                {data.company_scope === 'per_router' && (
                    <SettingsField
                        label="Router"
                        htmlFor="router_id"
                        description={
                            routers.length > 0
                                ? 'Select which router branding to edit.'
                                : 'No routers have been added yet. Any details saved now will serve as the fallback until routers are configured.'
                        }
                        error={errors.router_id}
                    >
                        {routers.length > 0 ? (
                            <Select
                                value={
                                    data.router_id
                                        ? String(data.router_id)
                                        : 'none'
                                }
                                onValueChange={handleRouterChange}
                            >
                                <SelectTrigger
                                    id="router_id"
                                    className="h-10 w-full rounded-lg"
                                >
                                    <SelectValue placeholder="Select a router" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">
                                        Default fallback (all unassigned
                                        routers)
                                    </SelectItem>
                                    {routers.map((routerItem) => (
                                        <SelectItem
                                            key={routerItem.id}
                                            value={String(routerItem.id)}
                                        >
                                            {routerItem.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : null}
                    </SettingsField>
                )}

                <SettingsField
                    label="Company Name"
                    htmlFor="company_name"
                    error={errors.company_name}
                >
                    <Input
                        id="company_name"
                        name="company_name"
                        value={data.company_name}
                        onChange={(event) =>
                            setData('company_name', event.target.value)
                        }
                        placeholder="Enter company name"
                        className="h-10 rounded-lg"
                    />
                </SettingsField>

                <SettingsField
                    label="Company Logo"
                    description="Shown on the Statement of Account PDF. PNG, JPG, GIF or WebP, up to 10 MB."
                    descriptionPosition="top"
                    error={errors.company_logo}
                >
                    <input
                        ref={fileInputRef}
                        id="company_logo"
                        type="file"
                        accept="image/png,image/jpeg,image/gif,image/webp"
                        onChange={handleFileSelect}
                        className="sr-only"
                    />

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        {activeLogoUrl ? (
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-28 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30 p-1">
                                    <img
                                        src={activeLogoUrl}
                                        alt="Company logo preview"
                                        className="max-h-full max-w-full object-contain"
                                    />
                                </div>
                                {data.company_logo && (
                                    <span className="max-w-48 truncate text-xs text-muted-foreground">
                                        {data.company_logo.name}
                                    </span>
                                )}
                            </div>
                        ) : (
                            <span className="text-xs text-muted-foreground">
                                No logo uploaded.
                            </span>
                        )}

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-md px-3 text-xs font-medium"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {activeLogoUrl ? 'Change Logo' : 'Upload Logo'}
                        </Button>

                        {activeLogoUrl && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-destructive"
                                onClick={handleClearLogo}
                            >
                                <Trash2 className="size-3.5" />
                                Remove
                            </Button>
                        )}
                    </div>
                </SettingsField>
            </SettingsCard>

            <SettingsCard title="Appearance">
                <SettingsField
                    label="Theme Color"
                    description="Applies to everyone in your tenant."
                    error={errors.theme_color}
                >
                    <div
                        role="radiogroup"
                        aria-label="Theme Color"
                        className="flex flex-wrap items-center gap-3 py-1"
                    >
                        {themeColors.map((color) => {
                            const isSelected = data.theme_color === color.value;

                            return (
                                <button
                                    key={color.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={isSelected}
                                    aria-label={color.label}
                                    title={color.label}
                                    onClick={() =>
                                        setData('theme_color', color.value)
                                    }
                                    className={cn(
                                        'size-8 rounded-full transition-transform focus-visible:outline-none',
                                        !isSelected && 'hover:scale-105',
                                    )}
                                    style={{
                                        backgroundColor: color.hex,
                                        boxShadow: isSelected
                                            ? `0 0 0 2px var(--card), 0 0 0 4px ${color.hex}`
                                            : undefined,
                                    }}
                                    data-test={`theme-color-${color.value}`}
                                />
                            );
                        })}
                    </div>
                </SettingsField>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}
