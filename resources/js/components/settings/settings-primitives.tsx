import type { ReactNode } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

export function SettingsCard({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    return (
        <section className="rounded-xl border border-border bg-card p-6 text-card-foreground">
            <div className="border-b border-border pb-3">
                <h2 className="text-[15px] font-semibold text-foreground">
                    {title}
                </h2>
                {description && (
                    <p className="mt-1 text-xs text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>

            <div className="mt-5 space-y-5">{children}</div>
        </section>
    );
}

export function SettingsField({
    label,
    htmlFor,
    description,
    descriptionPosition = 'bottom',
    error,
    children,
}: {
    label: string;
    htmlFor?: string;
    description?: string;
    descriptionPosition?: 'top' | 'bottom';
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <Label
                htmlFor={htmlFor}
                className="text-[13px] font-semibold text-foreground"
            >
                {label}
            </Label>

            {description && descriptionPosition === 'top' && (
                <p className="text-xs text-muted-foreground">{description}</p>
            )}

            {children}

            {description && descriptionPosition === 'bottom' && (
                <p className="text-xs text-muted-foreground">{description}</p>
            )}

            <InputError message={error} />
        </div>
    );
}

export function SettingsToggleRow({
    id,
    label,
    description,
    checked,
    onCheckedChange,
}: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
            <Checkbox
                id={id}
                checked={checked}
                onCheckedChange={(value) => onCheckedChange(value === true)}
                className="mt-0.5"
            />
            <div className="grid gap-1 leading-none">
                <Label
                    htmlFor={id}
                    className="cursor-pointer text-sm font-medium text-foreground"
                >
                    {label}
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {description}
                </p>
            </div>
        </div>
    );
}

export function SettingsSaveBar({ processing }: { processing: boolean }) {
    return (
        <div className="pt-1">
            <Button
                type="submit"
                disabled={processing}
                className="h-10 rounded-lg px-4 text-sm font-semibold"
                data-test="save-settings-button"
            >
                {processing && <Spinner />}
                Save Settings
            </Button>
        </div>
    );
}
