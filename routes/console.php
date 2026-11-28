<?php

use App\Enums\SettingsTab;
use App\Services\Billing\BillingService;
use App\Services\SettingsManager;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('billing:generate-statements', function (BillingService $billingService): void {
    $result = $billingService->generateDueStatements();

    $this->info(sprintf(
        'Generated %d Prepaid SOA(s), %d auto-settled by credit, %d skipped.',
        $result['generated_count'],
        $result['auto_paid_by_credit_count'],
        $result['skipped_count'],
    ));
})->purpose('Generate upcoming Prepaid Statements of Account for eligible Paid Active subscribers');

Artisan::command('billing:enforce-overdue', function (BillingService $billingService): void {
    $result = $billingService->enforceOverdueAccounts();

    $this->info(sprintf(
        'Marked %d overdue, applied %d late fee(s), disconnected %d subscriber(s), skipped %d exempt/held.',
        $result['marked_overdue_count'],
        $result['late_fees_applied_count'],
        $result['suspended_count'],
        $result['skipped_exempt_or_held_count'],
    ));
})->purpose('Mark past-due statements overdue, apply late fees, and auto-disconnect overdue subscribers on MikroTik');

$autoDisconnectTime = '07:00';

try {
    $configuredTime = (string) (app(SettingsManager::class)->all()[SettingsTab::Billing->value]['auto_disconnect_time'] ?? '07:00');

    if (preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $configuredTime) === 1) {
        $autoDisconnectTime = $configuredTime;
    }
} catch (Throwable) {
    $autoDisconnectTime = '07:00';
}

Schedule::command('billing:generate-statements')->dailyAt('06:00');
Schedule::command('billing:enforce-overdue')->dailyAt($autoDisconnectTime);
