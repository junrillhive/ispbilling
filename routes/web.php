<?php

use App\Http\Controllers\Billing\InvoiceController;
use App\Http\Controllers\Billing\TransactionController;
use App\Http\Controllers\InternetPlans\InternetPlanController;
use App\Http\Controllers\InternetPlans\InternetPlanImportController;
use App\Http\Controllers\Subscribers\SubscriberController;
use App\Http\Controllers\Subscribers\SubscriberImportController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');

    Route::prefix('internet-plans')->name('internet-plans.')->group(function () {
        Route::get('/', [InternetPlanController::class, 'index'])->name('index');
        Route::post('/', [InternetPlanController::class, 'store'])->name('store');
        Route::post('import/preview', [InternetPlanImportController::class, 'preview'])->name('import.preview');
        Route::post('import/commit', [InternetPlanImportController::class, 'commit'])->name('import.commit');
        Route::put('{internetPlan}', [InternetPlanController::class, 'update'])->name('update');
        Route::delete('{internetPlan}', [InternetPlanController::class, 'destroy'])->name('destroy');
        Route::post('{internetPlan}/toggle-active', [InternetPlanController::class, 'toggleActive'])->name('toggle-active');
        Route::post('{internetPlan}/sync', [InternetPlanController::class, 'sync'])->name('sync');
    });

    Route::prefix('subscribers')->name('subscribers.')->group(function () {
        Route::get('/', [SubscriberController::class, 'index'])->name('index');
        Route::post('/', [SubscriberController::class, 'store'])->name('store');
        Route::post('plans', [SubscriberController::class, 'storePlan'])->name('plans.store');
        Route::post('import/preview', [SubscriberImportController::class, 'preview'])->name('import.preview');
        Route::post('import/commit', [SubscriberImportController::class, 'commit'])->name('import.commit');
        Route::get('{subscriber}', [SubscriberController::class, 'show'])->name('show');
        Route::put('{subscriber}', [SubscriberController::class, 'update'])->name('update');
        Route::delete('{subscriber}', [SubscriberController::class, 'destroy'])->name('destroy');
        Route::post('{subscriber}/suspend', [SubscriberController::class, 'suspend'])->name('suspend');
        Route::post('{subscriber}/disconnection-controls', [SubscriberController::class, 'updateDisconnectionControls'])->name('disconnection-controls');
        Route::post('{subscriber}/reconnect', [SubscriberController::class, 'reconnect'])->name('reconnect');
        Route::post('{subscriber}/disconnect', [SubscriberController::class, 'disconnect'])->name('disconnect');
        Route::post('{subscriber}/sync', [SubscriberController::class, 'sync'])->name('sync');
        Route::post('{subscriber}/kick-session', [SubscriberController::class, 'kickSession'])->name('kick-session');
    });

    Route::prefix('billing')->name('billing.')->group(function () {
        Route::get('/', [InvoiceController::class, 'index'])->name('index');
        Route::post('/', [InvoiceController::class, 'store'])->name('store');
        Route::post('generate', [InvoiceController::class, 'generate'])->name('generate');
        Route::get('disconnection-queue', [InvoiceController::class, 'disconnectionQueue'])->name('disconnection-queue');
        Route::post('enforce-overdue', [InvoiceController::class, 'enforceOverdue'])->name('enforce-overdue');
        Route::post('{invoice}/items', [InvoiceController::class, 'storeItem'])->name('items.store');
        Route::post('{invoice}/void', [InvoiceController::class, 'void'])->name('void');
        Route::get('{invoice}/print', [InvoiceController::class, 'print'])->name('print');
    });

    Route::inertia('payment-reminder', 'modules/placeholder', [
        'title' => 'Payment Reminder',
        'description' => 'Automate pre-due, due-date, and overdue SMS and email payment reminders for subscribers.',
        'moduleKey' => 'payment-reminder',
    ])->name('payment-reminder.index');

    Route::inertia('geo-mapping', 'modules/placeholder', [
        'title' => 'Geo Mapping',
        'description' => 'Visualize subscriber pins, NAP boxes, OLT coverage, and live outage clusters on an interactive map.',
        'moduleKey' => 'geo-mapping',
    ])->name('geo-mapping.index');

    Route::inertia('ftth-designer', 'modules/placeholder', [
        'title' => 'FTTH Designer',
        'description' => 'Design fiber routes, ODF/NAP splitter topologies, core splices, and optical link budgets.',
        'moduleKey' => 'ftth-designer',
    ])->name('ftth-designer.index');

    Route::prefix('transactions')->name('transactions.')->group(function () {
        Route::get('/', [TransactionController::class, 'index'])->name('index');
        Route::post('/', [TransactionController::class, 'store'])->name('store');
        Route::post('{transaction}/void', [TransactionController::class, 'void'])->name('void');
        Route::get('{transaction}/receipt', [TransactionController::class, 'receipt'])->name('receipt');
    });

    Route::inertia('accounting', 'modules/placeholder', [
        'title' => 'Accounting',
        'description' => 'Track ISP revenue, operating expenses, AR aging reports, tax summaries, and net profit.',
        'moduleKey' => 'accounting',
    ])->name('accounting.index');

    Route::inertia('inventory', 'modules/placeholder', [
        'title' => 'Inventory',
        'description' => 'Track ONUs/ONTs, routers, fiber cables, splitters, NAP boxes, and technician equipment assignments.',
        'moduleKey' => 'inventory',
    ])->name('inventory.index');

    Route::inertia('requests', 'modules/placeholder', [
        'title' => 'Requests',
        'description' => 'Manage online plan applications, plan upgrades, relocations, and temporary disconnection requests.',
        'moduleKey' => 'requests',
    ])->name('requests.index');

    Route::inertia('support-tickets', 'modules/placeholder', [
        'title' => 'Support Tickets',
        'description' => 'Handle subscriber trouble tickets, SLA timers, diagnostic notes, and technician escalations.',
        'moduleKey' => 'support-tickets',
    ])->name('support-tickets.index');

    Route::inertia('installation-tracker', 'modules/placeholder', [
        'title' => 'Installation Tracker',
        'description' => 'Track new fiber installations from survey and scheduling through ONU provisioning and activation.',
        'moduleKey' => 'installation-tracker',
    ])->name('installation-tracker.index');

    Route::inertia('job-orders', 'modules/placeholder', [
        'title' => 'Job Orders',
        'description' => 'Dispatch field technicians, capture completion photos, optical Rx readings, and customer signatures.',
        'moduleKey' => 'job-orders',
    ])->name('job-orders.index');

    Route::inertia('network-advisory', 'modules/placeholder', [
        'title' => 'Network Advisory',
        'description' => 'Broadcast scheduled maintenance and fiber-cut outage advisories across portal, SMS, and email.',
        'moduleKey' => 'network-advisory',
    ])->name('network-advisory.index');

    Route::inertia('system-logs', 'modules/placeholder', [
        'title' => 'System Logs',
        'description' => 'Audit staff actions, MikroTik API provisioning events, webhook callbacks, and login history.',
        'moduleKey' => 'system-logs',
    ])->name('system-logs.index');

    Route::prefix('tools')->name('tools.')->group(function () {
        Route::inertia('ip-calculator', 'modules/placeholder', [
            'title' => 'IP Subnet Calculator',
            'description' => 'Calculate IPv4 CIDR blocks, usable host ranges, subnet masks, and pool allocations.',
            'moduleKey' => 'tools-ip-calculator',
        ])->name('ip-calculator');

        Route::inertia('pon-calculator', 'modules/placeholder', [
            'title' => 'PON Optical Budget Calculator',
            'description' => 'Calculate FTTH splitter loss, fiber splice/connector attenuation, and expected ONU optical Rx levels.',
            'moduleKey' => 'tools-pon-calculator',
        ])->name('pon-calculator');

        Route::inertia('bandwidth-calculator', 'modules/placeholder', [
            'title' => 'MikroTik Rate-Limit Calculator',
            'description' => 'Build MikroTik queue and PPP profile rate-limit expressions with burst rates, thresholds, and times.',
            'moduleKey' => 'tools-bandwidth-calculator',
        ])->name('bandwidth-calculator');
    });

    Route::inertia('payment-gateways', 'modules/placeholder', [
        'title' => 'Payment Gateways',
        'description' => 'Accept automated online subscriber payments via GCash, Maya, PayMongo, Xendit, and Dragonpay.',
        'moduleKey' => 'payment-gateways',
    ])->name('payment-gateways.index');
});

require __DIR__.'/settings.php';
