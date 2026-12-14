<?php

declare(strict_types=1);

namespace Tests\Feature;

use Filament\Facades\Filament;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Opens every Filament page in every locale and fails on raw keys, English text in the
 * Arabic UI, or error responses. Fill in the two hooks at the bottom for the project.
 */
final class FilamentPagesTranslatedTest extends TestCase
{
    use RefreshDatabase;

    private const PANEL = 'admin';

    private const GUARD = 'admin';

    /** @var list<string> */
    private const LOCALES = ['ar', 'en'];

    /** Latin words allowed inside the Arabic UI (brands, formats, abbreviations). */
    private const ALLOWED_LATIN = ['PDF', 'Excel', 'CSV', 'VAT', 'SMS', 'OTP', 'URL', 'ID', 'API', 'WhatsApp', 'Telegram', 'Filament', 'Laravel'];

    public function test_every_panel_page_renders_translated(): void
    {
        $this->seed(); // or a smaller seeder that creates at least one record per resource
        $panel = Filament::getPanel(self::PANEL);
        Filament::setCurrentPanel($panel);
        $this->actingAs($this->superAdmin(), self::GUARD);

        $problems = [];
        foreach (self::LOCALES as $locale) {
            $this->useLocale($locale);
            foreach ($this->urls($panel) as $label => $url) {
                $response = $this->get($url);
                if ($response->status() !== 200) {
                    $problems[] = "[{$locale}] {$label}: HTTP {$response->status()}";

                    continue;
                }
                foreach ($this->untranslated($response->getContent(), $locale) as $text) {
                    $problems[] = "[{$locale}] {$label}: {$text}";
                }
            }
        }

        $this->assertSame([], $problems, "Untranslated or broken admin pages:\n".implode("\n", array_unique($problems)));
    }

    /** @return array<string, string> label => url */
    private function urls(\Filament\Panel $panel): array
    {
        $urls = [];
        foreach ($panel->getResources() as $resource) {
            $pages = $resource::getPages();
            $record = $resource::getModel()::query()->first();
            foreach (array_keys($pages) as $name) {
                // Try without parameters, then with the first record; pages needing more get a dedicated test.
                foreach ([[], $record ? ['record' => $record] : null] as $params) {
                    if ($params === null) {
                        continue;
                    }
                    try {
                        $urls["{$resource}::{$name}"] = $resource::getUrl($name, $params);
                        break;
                    } catch (\Throwable) {
                    }
                }
            }
        }
        foreach ($panel->getPages() as $page) {
            $urls[$page] = $page::getUrl();
        }

        return $urls;
    }

    /** @return list<string> */
    private function untranslated(string $html, string $locale): array
    {
        $html = preg_replace('#<(script|style|svg|template)\b.*?</\1>#si', ' ', $html) ?? $html;
        preg_match_all('/\s(?:placeholder|title|aria-label|alt)="([^"]*)"/i', $html, $attrs);
        $text = html_entity_decode(strip_tags(str_replace('<', ' <', $html)).' '.implode(' ', $attrs[1]));
        $found = [];

        // Raw keys: package::key or a.b.c
        preg_match_all('/\b[a-z][a-z0-9_-]*(?:::[a-z0-9_.-]+|\.[a-z0-9_-]+\.[a-z0-9_.-]+)\b/', $text, $keys);
        foreach ($keys[0] as $key) {
            if (! preg_match('/\.(com|sa|net|org|io|png|jpg|svg|pdf)$|@/', $key)) {
                $found[] = "raw key \"{$key}\"";
            }
        }

        // Two or more English words in a row inside the Arabic UI.
        if ($locale === 'ar') {
            preg_match_all("/\b[A-Za-z][A-Za-z'-]+(?:\s+[A-Za-z][A-Za-z'-]+)+\b/", $text, $runs);
            foreach ($runs[0] as $run) {
                $words = preg_split('/\s+/', $run) ?: [];
                if (array_diff($words, self::ALLOWED_LATIN) !== []) {
                    $found[] = "English text \"{$run}\"";
                }
            }
        }

        return array_values(array_unique($found));
    }

    // ---- project hooks -------------------------------------------------------

    private function superAdmin(): Authenticatable
    {
        // Return a user that can open every page, e.g.:
        // return \Modules\Admin\Models\Admin::factory()->create()->assignRole('super_admin');
        $this->markTestIncomplete('Implement superAdmin() for this project.');
    }

    private function useLocale(string $locale): void
    {
        // Make the next requests render in $locale the way the app chooses it
        // (user column, session key, header or URL prefix), e.g.:
        // auth(self::GUARD)->user()->forceFill(['locale' => $locale])->save();
        app()->setLocale($locale);
        $this->withSession(['locale' => $locale]);
    }
}
