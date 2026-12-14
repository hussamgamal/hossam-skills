<?php

/*
| Admin sidebar layout. Order here = order in the sidebar.
| Group by the admin's tasks. 3-7 items per group. Daily work open, setup collapsed.
| Group keys are translation keys.
*/

return [
    'dashboard' => [\Filament\Pages\Dashboard::class],
    'groups' => [
        'Sales & Payments' => [
            'collapsed' => false,
            'items' => [
                // \App\Filament\Resources\Orders\OrderResource::class,
            ],
        ],
        'Catalog & Content' => ['collapsed' => true, 'items' => []],
        'System' => ['collapsed' => true, 'items' => []],
    ],
];
