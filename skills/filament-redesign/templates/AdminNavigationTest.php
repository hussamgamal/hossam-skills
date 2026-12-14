<?php

declare(strict_types=1);

namespace Tests\Feature;

use Filament\Facades\Filament;
use Tests\TestCase;

/** Nothing navigable may be missing from config/admin-navigation.php. */
final class AdminNavigationTest extends TestCase
{
    public function test_every_navigable_page_is_placed(): void
    {
        $config = config('admin-navigation');
        $placed = array_merge($config['dashboard'], ...array_values(array_column($config['groups'], 'items')));
        $panel = Filament::getPanel('admin');
        Filament::setCurrentPanel($panel);

        foreach ([...$panel->getPages(), ...$panel->getResources()] as $class) {
            if (filled($class::getCluster()) || ! $class::shouldRegisterNavigation()) {
                continue;
            }
            $this->assertContains($class, $placed, "Add {$class} to config/admin-navigation.php");
        }
    }

    public function test_configured_classes_exist(): void
    {
        foreach (config('admin-navigation.groups') as $label => $group) {
            foreach ($group['items'] as $class) {
                $this->assertTrue(class_exists($class), "[{$label}] references missing class {$class}");
            }
        }
    }
}
