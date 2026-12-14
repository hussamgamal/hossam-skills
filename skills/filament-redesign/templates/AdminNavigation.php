<?php

declare(strict_types=1);

namespace App\Services\Admin;

use Filament\Facades\Filament;
use Filament\Navigation\NavigationBuilder;
use Filament\Navigation\NavigationGroup;
use Filament\Navigation\NavigationItem;

/**
 * Builds the admin sidebar from config/admin-navigation.php so the whole layout
 * (groups, order, which groups start collapsed) lives in one place.
 */
final class AdminNavigation
{
    public function build(NavigationBuilder $builder): NavigationBuilder
    {
        $config = config('admin-navigation');
        $placed = [];

        foreach ($config['dashboard'] as $class) {
            foreach ($this->itemsFor($class, $placed) as $item) {
                $builder->item($item);
            }
        }

        foreach ($config['groups'] as $label => $group) {
            $items = [];
            foreach ($group['items'] as $position => $class) {
                foreach ($this->itemsFor($class, $placed) as $item) {
                    $items[] = $item->sort($position + 1);
                }
            }

            if ($items !== []) {
                $builder->group(
                    NavigationGroup::make(__($label))->items($items)->collapsed((bool) $group['collapsed'])
                );
            }
        }

        // Anything not listed above keeps its own group so a new resource never disappears.
        $leftovers = [];
        $panel = Filament::getCurrentOrDefaultPanel();
        foreach ([...$panel->getPages(), ...$panel->getResources()] as $class) {
            foreach ($this->itemsFor($class, $placed) as $item) {
                $leftovers[(string) $item->getGroup()][] = $item;
            }
        }
        foreach ($leftovers as $label => $items) {
            $label === ''
                ? $builder->items($items)
                : $builder->group(NavigationGroup::make($label)->items($items)->collapsed());
        }

        return $builder;
    }

    /**
     * @param  array<string, true>  $placed
     * @return list<NavigationItem>
     */
    private function itemsFor(string $class, array &$placed): array
    {
        if (isset($placed[$class]) || ! class_exists($class)) {
            return [];
        }
        $placed[$class] = true;

        if (filled($class::getCluster()) || ! $class::shouldRegisterNavigation() || ! $class::canAccess()) {
            return [];
        }

        return array_values($class::getNavigationItems());
    }
}
