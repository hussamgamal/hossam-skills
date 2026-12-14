<div
    x-data="{
        q: '',
        items: [],
        active: 0,
        collect() {
            this.items = [...document.querySelectorAll('.fi-sidebar-nav .fi-sidebar-item > a')].map((a) => {
                const label = a.querySelector('.fi-sidebar-item-label')?.textContent.trim() ?? '';
                const group = a.closest('.fi-sidebar-group')?.dataset.groupLabel ?? '';
                return { label, group, href: a.href, icon: a.querySelector('svg')?.outerHTML ?? '', key: this.norm(label + ' ' + group) };
            }).filter((i) => i.label);
        },
        norm(s) {
            return (s || '').toLowerCase()
                .replace(/[ً-ٰٟـ]/g, '')
                .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
        },
        get results() {
            const terms = this.norm(this.q).split(/\s+/).filter(Boolean);
            if (!terms.length) return [];
            return this.items.filter((i) => terms.every((t) => i.key.includes(t))).slice(0, 12);
        },
        go() {
            const r = this.results[this.active];
            if (r) window.location.href = r.href;
        },
        clear() { this.q = ''; this.active = 0; },
    }"
    x-init="collect(); document.addEventListener('livewire:navigated', () => collect())"
    x-on:keydown.window="
        if (($event.key === 'k' && ($event.ctrlKey || $event.metaKey)) || ($event.key === '/' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable)) {
            $event.preventDefault();
            $store.sidebar.open();
            $nextTick(() => $refs.search.focus());
        }
    "
    x-show="$store.sidebar.isOpen"
    class="br-navsearch"
    x-bind:class="{ 'br-navsearch-on': q.trim() !== '' }"
>
    <label class="br-navsearch-box">
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.58 3.58a.75.75 0 1 1-1.06 1.06l-3.58-3.58A7 7 0 0 1 2 9Z" clip-rule="evenodd"/></svg>
        <input
            x-ref="search"
            x-model="q"
            type="search"
            autocomplete="off"
            placeholder="{{ __('Search the menu') }}"
            aria-label="{{ __('Search the menu') }}"
            x-on:input="active = 0"
            x-on:keydown.escape.prevent="clear(); $refs.search.blur()"
            x-on:keydown.arrow-down.prevent="active = Math.max(0, Math.min(active + 1, results.length - 1))"
            x-on:keydown.arrow-up.prevent="active = Math.max(active - 1, 0)"
            x-on:keydown.enter.prevent="go()"
        />
        <kbd x-show="q === ''" aria-hidden="true">/</kbd>
    </label>

    <ul x-show="q.trim() !== ''" x-cloak class="br-navsearch-results" role="listbox">
        <template x-for="(r, i) in results" :key="r.href">
            <li role="option" :aria-selected="i === active">
                <a :href="r.href" :class="{ 'is-active': i === active }" x-on:mouseenter="active = i">
                    <span class="br-navsearch-icon" x-html="r.icon"></span>
                    <span class="br-navsearch-text">
                        <span x-text="r.label"></span>
                        <small x-text="r.group"></small>
                    </span>
                </a>
            </li>
        </template>
        <li x-show="results.length === 0" class="br-navsearch-empty">{{ __('No matching pages') }}</li>
    </ul>
</div>
