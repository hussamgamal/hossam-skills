<?php

declare(strict_types=1);

namespace Tests\Concerns;

use Illuminate\Support\Facades\Lang;

/**
 * Fails the current test when a translation key is missing in a strict locale.
 * Use it in the base TestCase: Laravel calls setUp<TraitName>/tearDown<TraitName> automatically.
 * Needs Laravel 11+ (Translator::handleMissingKeysUsing).
 */
trait FailsOnMissingTranslations
{
    /** Locales where every key must exist. An English key may be missing in 'en' (the key is the text). */
    protected array $strictTranslationLocales = ['ar'];

    /** @var array<string, true> */
    private array $missingTranslations = [];

    protected function setUpFailsOnMissingTranslations(): void
    {
        $this->missingTranslations = [];

        Lang::handleMissingKeysUsing(function (string $key, array $replace, ?string $locale): string {
            $locale ??= app()->getLocale();
            $isArabicKey = preg_match('/\p{Arabic}/u', $key) === 1;
            $strict = in_array($locale, $this->strictTranslationLocales, true);

            // An Arabic key needs a translation in non-Arabic locales; any other key in strict locales.
            if (($isArabicKey && $locale !== 'ar') || (! $isArabicKey && $strict)) {
                $this->missingTranslations["[{$locale}] {$key}"] = true;
            }

            return $key;
        });

        $this->beforeApplicationDestroyed(function (): void {
            Lang::handleMissingKeysUsing(null);
            $this->assertSame(
                [],
                array_keys($this->missingTranslations),
                "Missing translations:\n".implode("\n", array_keys($this->missingTranslations)),
            );
        });
    }
}
