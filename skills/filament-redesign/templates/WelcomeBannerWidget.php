<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use Filament\Widgets\Widget;

/** Brand hero at the top of the admin home: greeting, date and shortcuts the current admin may use. */
final class WelcomeBannerWidget extends Widget
{
    protected static bool $isDiscovered = false;

    protected static ?int $sort = -10;

    protected int|string|array $columnSpan = 'full';

    protected string $view = 'filament.widgets.welcome-banner';

    public function greeting(): string
    {
        $name = (string) (filament()->auth()->user()?->name ?? '');
        $hello = now()->hour < 12 ? __('Good morning') : __('Good evening');

        return trim($hello.' '.$name);
    }

    public function today(): string
    {
        return now()->locale(app()->getLocale())->isoFormat('dddd D MMMM Y');
    }

    /** @return list<array{label: string, url: string, icon: string}> */
    public function links(): array
    {
        // Replace with the 3-4 resources this admin opens most: [Resource::class, label, heroicon].
        $candidates = [
            // [\App\Filament\Resources\OrderResource::class, __('Orders'), 'heroicon-o-shopping-bag'],
        ];

        $links = [];
        foreach ($candidates as [$resource, $label, $icon]) {
            if (class_exists($resource) && $resource::canViewAny()) {
                $links[] = ['label' => $label, 'url' => $resource::getUrl(), 'icon' => $icon];
            }
        }

        return $links;
    }
}
