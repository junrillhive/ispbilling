<?php

namespace App\Http\Controllers\Settings;

use App\Enums\MikrotikProtocol;
use App\Enums\SettingsTab;
use App\Enums\ThemeColor;
use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\UpdateSystemSettingsRequest;
use App\Models\MikrotikRouter;
use App\Services\SettingsManager;
use Illuminate\Database\QueryException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SystemSettingsController extends Controller
{
    public function __construct(public SettingsManager $settingsManager) {}

    /**
     * Display the tabbed system settings page.
     */
    public function edit(Request $request, ?SettingsTab $tab = null): Response
    {
        $activeTab = $tab ?? SettingsTab::General;
        $routerId = $request->integer('router_id') ?: null;

        try {
            $routers = MikrotikRouter::query()
                ->orderByDesc('is_default')
                ->orderBy('name')
                ->get()
                ->map(static fn (MikrotikRouter $router): array => $router->toClientArray())
                ->values()
                ->all();
        } catch (QueryException) {
            $routers = [];
        }

        return Inertia::render('settings/index', [
            'activeTab' => $activeTab->value,
            'tabs' => SettingsTab::options(),
            'themeColors' => ThemeColor::options(),
            'mikrotikProtocols' => MikrotikProtocol::options(),
            'routers' => $routers,
            'selectedRouterId' => $routerId,
            'settings' => $this->settingsManager->forClient(routerId: $routerId),
        ]);
    }

    /**
     * Update the settings for a specific tab.
     */
    public function update(UpdateSystemSettingsRequest $request, SettingsTab $tab): RedirectResponse
    {
        $routerId = $tab === SettingsTab::General && $request->input('company_scope') === 'per_router'
            ? ($request->integer('router_id') ?: null)
            : null;

        $this->settingsManager->updateTab(
            tab: $tab,
            values: $request->validatedSettings(),
            routerId: $routerId,
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => __(':tab settings saved.', ['tab' => $tab->label()]),
        ]);

        $parameters = $tab === SettingsTab::General ? [] : ['tab' => $tab->value];

        if ($routerId !== null) {
            $parameters['router_id'] = $routerId;
        }

        return to_route('settings.edit', $parameters);
    }
}
