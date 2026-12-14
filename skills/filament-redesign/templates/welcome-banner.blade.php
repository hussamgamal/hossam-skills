<x-filament-widgets::widget>
    <div class="br-hero">
        <h2 class="br-hero-title">{{ $this->greeting() }}</h2>
        <p class="br-hero-sub">{{ $this->today() }} · {{ __('Here is what is happening today.') }}</p>

        @if ($this->links())
            <div class="br-hero-actions">
                @foreach ($this->links() as $link)
                    <a href="{{ $link['url'] }}" class="br-hero-link">
                        <x-filament::icon :icon="$link['icon']" />
                        <span>{{ $link['label'] }}</span>
                    </a>
                @endforeach
            </div>
        @endif
    </div>
</x-filament-widgets::widget>
