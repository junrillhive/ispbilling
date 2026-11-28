import { Head, setLayoutProps, usePage } from '@inertiajs/react';
import Heading from '@/components/heading';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { PlaceholderPattern } from '@/components/ui/placeholder-pattern';
import { dashboard } from '@/routes';

type ModulePlaceholderProps = {
    title: string;
    description: string;
    moduleKey: string;
};

export default function ModulePlaceholder({
    title,
    description,
}: ModulePlaceholderProps) {
    const page = usePage();

    setLayoutProps({
        breadcrumbs: [
            {
                title: 'Dashboard',
                href: dashboard(),
            },
            {
                title,
                href: page.url,
            },
        ],
    });

    return (
        <>
            <Head title={title} />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading title={title} description={description} />
                    <Badge variant="secondary">Ready for Implementation</Badge>
                </div>

                <Card className="relative flex-1 overflow-hidden border-dashed">
                    <PlaceholderPattern className="pointer-events-none absolute inset-0 size-full stroke-neutral-900/10 dark:stroke-neutral-100/10" />
                    <CardHeader className="relative">
                        <CardTitle className="text-base">
                            {title} Module Workspace
                        </CardTitle>
                        <CardDescription>
                            Navigation and routing for {title} are wired and
                            ready for feature implementation.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="relative" />
                </Card>
            </div>
        </>
    );
}
