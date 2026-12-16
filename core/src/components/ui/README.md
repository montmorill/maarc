# Material Design 3 UI kit

Shared UI primitives extracted from `@maarc/web` / `@maarc/core` pages. Components
contain logic and semantic `.md-*` classes only; all visual styling lives in the
replaceable theme layer (`core/src/styles/theme.scss` → `themes/material.scss`).

| Component | Usage |
| --- | --- |
| `M3Button` | `variant`: `filled` / `tonal` / `outlined` / `text` / `elevated` / `danger` / `success`; `size`: `sm` / `md` / `lg`; `block`; `disabled` |
| `M3IconButton` | `variant`: `standard` / `filled` / `tonal` / `outlined`; `selected`; `size`; `label` (aria-label/title) |
| `M3TextField` | `v-model`; `label`; `variant` (`filled` / `outlined`); `multiline`; `rows`; `hint`; `error` |
| `M3Select` | `v-model`; `options: { label, value }[]`; `label`; `hint`; `error` |
| `M3Card` | `variant`: `elevated` / `filled` / `outlined`; `title`; `subtitle`; `interactive`; slots `header` / `default` / `actions` |
| `M3Chip` | `label`; `selected`; `tonal`; `clickable` |
| `M3Switch` | `v-model` boolean; `label`; `disabled` |
| `M3Dialog` | `v-model` open state; `title`; `persistent`; slots `header` / `default` / `actions` |

CSS-only compatibility classes (`.md-btn`, `.md-icon-btn`, `.md-card`, `.md-chip`, `.md-tab`,
`.md-field`, `.md-dialog`, etc.) and Material-styled native `input` / `select` / checkbox
controls live in `core/src/styles/themes/material.scss`. To change the visual skin, replace
the file imported by `core/src/styles/theme.scss` or override the `--md-sys-*` tokens.
