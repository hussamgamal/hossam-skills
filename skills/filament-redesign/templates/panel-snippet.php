<?php

// Merge into the project's PanelProvider. Not a standalone file.

use App\Services\Admin\AdminNavigation;
use Filament\Navigation\NavigationBuilder;
use Filament\Panel;
use Filament\PanelProvider;
use Filament\Schemas\Components\Section;
use Filament\Support\Colors\Color;
use Filament\Support\Enums\Width;
use Filament\View\PanelsRenderHook;

class AdminPanelProvider extends PanelProvider
{
    public function boot(): void
    {
        // A lone Section in the default 2-column form grid fills only half the page.
        Section::configureUsing(fn (Section $section) => $section->columnSpanFull());
    }

    public function panel(Panel $panel): Panel
    {
        return $panel
            ->font('IBM Plex Sans Arabic')
            ->viteTheme('resources/css/filament/admin/theme.css')
            ->sidebarCollapsibleOnDesktop()
            ->maxContentWidth(Width::Full)
            ->brandLogo(fn () => view('filament.admin.logo')) // <span class="br-logo"><img ...></span>
            ->colors([
                // paste from scripts/palette.py
            ])
            ->renderHook(PanelsRenderHook::SIDEBAR_NAV_START, fn () => view('filament.admin.sidebar-search'))
            ->navigation(fn (NavigationBuilder $builder): NavigationBuilder => app(AdminNavigation::class)->build($builder));
    }
}
